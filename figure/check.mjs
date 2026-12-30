#!/usr/bin/env node
/**
 * Figure lab: check.mjs
 *
 * Validates SVG figures (paths.figures in labs.config.json) and sims (paths.sims)
 * against the visual tokens (paths.tokens). A sim is also run on its defaults and
 * limits, see sim/contract.mjs. Without file arguments the lessons (paths.lessons) are read
 * too: each page has to show the figures in its own language.
 *
 * Run:   brisingo check-figures [file ...]     (npm run check-figures)
 *
 * Files listed in the baseline (paths.figureBaseline) under "knownDrift" are reported
 * as warnings instead of errors until they are redrawn. Paths under "exempt"
 * only get the encoding checks. Exit code 1 when any error remains.
 */

import { readFileSync, readdirSync, existsSync, statSync } from 'fs';
import { join, resolve, relative, extname, basename, dirname, sep } from 'path';
import { PROJECT, paths } from '../config.mjs';
import { stop } from '../stop.mjs';
import { languages, simIssues } from '../sim/contract.mjs';
import { loadSims } from '../sim/load.mjs';
import { hasText, pageIssues, smallText, twinIssues } from './rules.mjs';
import { elements } from './svg.mjs';
import { listIssues } from './words.mjs';

const FIGURES = paths.figures;
const SIMS = paths.sims;

const tokens = JSON.parse(readFileSync(paths.tokens, 'utf8'));
const baseline = paths.figureBaseline && existsSync(paths.figureBaseline) ? JSON.parse(readFileSync(paths.figureBaseline, 'utf8')) : {};

const PALETTE = new Set(Object.values(tokens.colors).map((h) => h.toLowerCase()));
const MOTION = tokens.motion;
const FONT = tokens.font.family;
const SMALLEST = Math.min(...Object.values(tokens.font.size ?? {}).flat().filter(Number.isFinite));
const LANGS = languages(paths);
// nl counts also before the config names the lessons.
const ENDS = [...new Set(['nl', ...LANGS])].filter((l) => l !== 'en').map((l) => `_${l}`);
const NAMED_OK = new Set(['none', 'currentcolor', 'transparent', 'inherit']);
const EM_DASH = /\u2014|\\u2014|&#8212;|&#x2014;|&mdash;/i;
const MOJIBAKE = /\u00e2\u20ac|\u00c3[\u0080-\u00bf]|\ufffd/;

const toPosix = (p) => p.split('\\').join('/');

function walk(dir, ext) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full, ext));
    else if (extname(entry) === ext) out.push(full);
  }
  return out;
}

function readUtf8(file, issues) {
  const bytes = readFileSync(file);
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (MOJIBAKE.test(text)) issues.push('mojibake found (file was saved with the wrong encoding)');
    return text;
  } catch {
    issues.push('not valid UTF-8');
    return null;
  }
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`));
  return m ? m[1] : null;
}

function checkColours(text, issues) {
  const body = text.replace(/<!--[\s\S]*?-->/g, '');
  const colourRe = /(?:^|[\s;{"'])(fill|stroke|color|stop-color|flood-color)\s*[=:]\s*["']?([^"';}\s>]+)/g;
  const seen = new Set();
  for (const [, prop, raw] of body.matchAll(colourRe)) {
    const value = raw.toLowerCase();
    if (value.startsWith('url(') || NAMED_OK.has(value)) continue;
    if (/^#[0-9a-f]{3,8}$/.test(value)) {
      if (!PALETTE.has(value) && !seen.has(value)) {
        seen.add(value);
        issues.push(`${prop}="${raw}" is not in the token palette`);
      }
    } else if (!seen.has(value)) {
      seen.add(value);
      issues.push(`${prop}="${raw}": use a palette hex or currentColor, not named/rgb/hsl colours`);
    }
  }
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// Rules for CSS-animated figures (see figure-lab.instructions.md).
function checkAnimation(file, text, issues) {
  if (!/-animated(_nl)?\.svg$/.test(basename(file))) {
    issues.push('animated figures must be named <name>-animated.svg (Dutch: <name>-animated_nl.svg)');
  }
  const bytes = statSync(file).size;
  if (bytes > MOTION.maxAnimatedBytes) {
    issues.push(`animated figure is ${bytes} bytes; the limit is ${MOTION.maxAnimatedBytes}`);
  }

  const style = [...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)]
    .map((m) => m[1])
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // The reduced-motion block only switches animations off; skip it.
    .replace(/@media[^{]*prefers-reduced-motion[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');

  const tenths = new Set();
  for (const [, value] of style.matchAll(/(?:^|[;{\s])animation\s*:\s*([^;}]+)/g)) {
    for (const part of value.split(/,(?![^(]*\))/)) {
      if (part.trim() === 'none') continue;
      const times = [...part.matchAll(/(-?\d*\.?\d+)(ms|s)\b/g)].map(([, n, u]) => (u === 'ms' ? n / 1000 : Number(n)));
      if (!times.length) {
        issues.push(`animation "${part.trim()}" has no duration`);
        continue;
      }
      const duration = times[0];
      if (!MOTION.durationsSeconds.includes(duration)) {
        issues.push(`animation duration ${duration}s is not one of ${MOTION.durationsSeconds.join(', ')} s`);
      } else {
        tenths.add(Math.round(duration * 10));
      }
      if (!/\binfinite\b/.test(part)) issues.push(`animation "${part.trim()}" must loop (add infinite)`);
      if (!/\b(linear|step-end|step-start|steps\(|ease-in-out)/.test(part)) {
        issues.push(`animation "${part.trim()}" needs an explicit timing function (linear, step-end, steps(), ease-in-out)`);
      }
    }
  }
  if (/animation-(duration|timing-function|iteration-count)\s*:/.test(style)) {
    issues.push('use the animation shorthand (duration, timing, infinite) so the checker can read it');
  }
  if (tenths.size) {
    const loop = [...tenths].reduce((a, b) => (a * b) / gcd(a, b)) / 10;
    if (loop > MOTION.maxLoopSeconds) {
      issues.push(`full loop is ${loop}s (least common multiple of the durations); keep it at most ${MOTION.maxLoopSeconds}s`);
    }
  }
}

function checkSvg(file, text, issues, notes, exempt) {
  if (EM_DASH.test(text)) issues.push('contains an em dash (U+2014); use " - " or rephrase');
  if (exempt) return;
  // XML comments may mention forbidden things ("no <marker>"); check the markup only.
  // CSS comments are not stripped: in XML, a tag inside <style> is a real element.
  text = text.replace(/<!--[\s\S]*?-->/g, '');

  const root = text.match(/<svg\b[^>]*>/);
  if (!root) {
    issues.push('no <svg> root element');
    return;
  }
  const tag = root[0];
  for (const name of ['xmlns', 'width', 'height', 'viewBox']) {
    if (!attr(tag, name)) issues.push(`root <svg> is missing ${name}`);
  }
  const canvas = tokens.figure?.width;
  const except = tokens.figure?.except ?? [];
  if (canvas && !except.some((p) => toPosix(relative(FIGURES, file)).startsWith(p))) {
    const viewBoxWidth = Number((attr(tag, 'viewBox') ?? '').trim().split(/[\s,]+/)[2]);
    if (Number(attr(tag, 'width')) !== canvas || viewBoxWidth !== canvas) {
      issues.push(`width and viewBox must be ${canvas} wide (the page column): centre narrower content with <g transform="translate(dx 0)"> instead of shrinking the canvas`);
    }
  }
  if (attr(tag, 'color')?.toLowerCase() !== tokens.ink) issues.push(`root <svg> needs color="${tokens.ink}"`);
  if (attr(tag, 'role') !== 'img') issues.push('root <svg> needs role="img"');

  const labelledBy = attr(tag, 'aria-labelledby');
  if (!labelledBy) {
    issues.push('root <svg> needs aria-labelledby="<title-id> <desc-id>"');
  } else {
    for (const id of labelledBy.split(/\s+/)) {
      if (!new RegExp(`<(title|desc)\\b[^>]*\\sid="${id}"`).test(text)) {
        issues.push(`aria-labelledby id "${id}" has no matching <title> or <desc>`);
      }
    }
  }
  if (!/<title\b/.test(text)) issues.push('missing <title>');
  if (!/<desc\b/.test(text)) issues.push('missing <desc>');

  if (/<marker\b/.test(text)) issues.push('uses <marker>; draw arrowheads as <polygon> (see figure-lab.instructions.md)');
  if (/<(animate|animateTransform|animateMotion|set)\b/.test(text)) {
    issues.push('uses SMIL animation; use CSS @keyframes so prefers-reduced-motion can stop it');
  }
  if (/@keyframes/.test(text)) {
    if (!/prefers-reduced-motion/.test(text)) issues.push('animated but has no @media (prefers-reduced-motion: reduce) rule');
    checkAnimation(file, text, issues);
  }

  for (const m of text.matchAll(/font-family\s*[=:]\s*["']?([^"';}>]+)/g)) {
    if (m[1].trim() !== FONT) {
      issues.push(`font-family "${m[1].trim()}" should be "${FONT}"`);
      break;
    }
  }

  checkColours(text, issues);

  const list = elements(text);
  issues.push(...smallText(list, SMALLEST));

  for (const end of ENDS) issues.push(...listIssues(file, end.slice(1)));

  // A translation is the same drawing with other words.
  const end = ENDS.find((e) => basename(file, '.svg').endsWith(e));
  if (end) {
    const partner = join(dirname(file), `${basename(file, '.svg').slice(0, -end.length)}.svg`);
    if (!existsSync(partner)) issues.push(`no English partner ${basename(partner)}`);
    else {
      const twin = twinIssues(list, elements(readFileSync(partner, 'utf8')), basename(partner));
      issues.push(...twin.issues);
      notes.push(...twin.warnings);
    }
  }
}

function checkSim(text, issues) {
  if (EM_DASH.test(text)) issues.push('contains an em dash (U+2014)');
  const seen = new Set();
  for (const [hex] of text.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
    const v = hex.toLowerCase();
    if (!PALETTE.has(v) && !seen.has(v)) {
      seen.add(v);
      issues.push(`colour ${hex} is not in the token palette (use a token name such as "accent" or a palette hex)`);
    }
  }
}

function checkContract(file, issues) {
  try {
    const { SIMS, Sim, ids } = loadSims([file]);
    if (!ids[file].length) issues.push('defines no SIMS entry');
    for (const id of ids[file]) issues.push(...simIssues({ id, sim: SIMS[id], Sim, file, langs: languages(paths), colors: tokens.colors }));
  } catch (e) {
    issues.push(`does not load: ${e.message}`);
  }
}

// ---------------------------------------------------------------------------

const args = process.argv.slice(2).map((a) => resolve(process.cwd(), a));
for (const [i, f] of args.entries()) if (!existsSync(f)) stop(`File not found: ${process.argv[i + 2]}`);
const files = args.length
  ? args
  : [...walk(FIGURES, '.svg'), ...walk(SIMS, '.js')];
// A folder of lessons can hold another one, such as the translations inside the site.
const pages = args.length ? [] : LANGS.flatMap((lang) => {
  const dir = paths.lessons[lang];
  if (!dir) return [];
  const others = LANGS.map((l) => paths.lessons[l]).filter((d) => d && d !== dir && d.startsWith(dir + sep));
  return ['.md', '.mdx'].flatMap((ext) => walk(dir, ext)).filter((f) => !others.some((d) => f.startsWith(d + sep))).map((file) => ({ file, lang }));
});

const knownDrift = new Set(baseline.knownDrift ?? []);
const exemptPrefixes = baseline.exempt ?? [];
let errors = 0;
let warnings = 0;

// The dark colours, used by sims: the same names as the light ones.
if (tokens.colorsDark) {
  const names = (o) => Object.keys(o).sort().join(', ');
  if (names(tokens.colorsDark) !== names(tokens.colors)) {
    console.log(`ERROR ${toPosix(relative(PROJECT, paths.tokens))}: colorsDark needs the same names as colors`);
    errors++;
  }
}

// Left over from visual-labs 1.
for (const file of args.length ? [] : walk(SIMS, '.py')) {
  console.log(`WARN  ${toPosix(relative(PROJECT, file))}: Python sims stopped in visual-labs 2.0 (see CHANGELOG.md of Brisingo)`);
  warnings++;
}

for (const file of files) {
  const rel = toPosix(relative(PROJECT, file));
  const key = toPosix(relative(dirname(extname(file) === '.svg' ? FIGURES : SIMS), file));
  const issues = [];
  const notes = [];
  const text = readUtf8(file, issues);
  if (text !== null) {
    if (extname(file) === '.svg') checkSvg(file, text, issues, notes, exemptPrefixes.some((p) => key.startsWith(p)));
    else checkSim(text, issues);
    if (extname(file) === '.js') checkContract(file, issues);
  }

  for (const note of notes) {
    console.log(`WARN  ${rel}: ${note}`);
    warnings++;
  }

  const drift = knownDrift.has(key);
  if (drift && issues.length === 0) {
    console.log(`WARN  ${rel}: passes now; remove "${key}" from ${toPosix(relative(PROJECT, paths.figureBaseline))}`);
    warnings++;
  }
  for (const issue of issues) {
    console.log(`${drift ? 'WARN ' : 'ERROR'} ${rel}: ${issue}`);
    if (drift) warnings++;
    else errors++;
  }
}

for (const file of args.length ? [] : walk(FIGURES, '.json')) {
  const end = ENDS.find((e) => file.endsWith(`.${e.slice(1)}.json`));
  if (!end || existsSync(`${file.slice(0, -end.length - 5)}.svg`)) continue;
  console.log(`ERROR ${toPosix(relative(PROJECT, file))}: there is no figure for these words`);
  errors++;
}

if (pages.length) {
  const figures = new Map(files.filter((f) => extname(f) === '.svg').map((f) => [toPosix(relative(FIGURES, f)).replace(/\.svg$/, ''), hasText(elements(readFileSync(f, 'utf8')))]));
  for (const { file, lang } of pages) {
    for (const { line, text } of pageIssues(readFileSync(file, 'utf8'), { lang, langs: LANGS, figures, folder: basename(FIGURES) })) {
      console.log(`ERROR ${toPosix(relative(PROJECT, file))}:${line}: ${text}`);
      errors++;
    }
  }
}

console.log(`\ncheck-figures: ${files.length} files${pages.length ? ` and ${pages.length} pages` : ''}, ${errors} errors, ${warnings} warnings.`);
process.exit(errors ? 1 : 0);
