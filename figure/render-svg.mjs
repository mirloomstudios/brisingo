#!/usr/bin/env node
/**
 * Figure lab: render-svg.mjs
 *
 * Renders SVG figures to PNG previews the way readers see them: on the site's
 * light background, and on the dark background with the dark-mode filter from
 * reading-theme.css. Animated figures get one row per sampled time plus a
 * separate prefers-reduced-motion render. Used by people and by the
 * figure lab (figure-lab.instructions.md) to look at a figure before committing it.
 *
 * Run:   brisingo render-figures [name-or-path ...] [--frames 4] [--scale 1.5] [--out dir]
 *        npm run render-figures -- accelerator-cyclotron
 *
 * Names are looked up in paths.figures, then paths.figureDrafts, the project's templates and the package's templates and fragments.
 * A figure's other languages (<name>_nl.svg beside it) are rendered with it.
 * Without file arguments every SVG in paths.figures is rendered.
 * Output: <work>/figure/out/<name>.png (+ <name>.reduced.png)
 * It also measures the letters in the font of the project. Error: text that runs out of the figure.
 * Warnings: texts that overlap, text on a line. Exit code 1 on an error.
 * Needs Microsoft Edge or Google Chrome installed (playwright-core drives it);
 * set PW_CHANNEL to pick one, e.g. PW_CHANNEL=chrome.
 */

import { readFileSync, readdirSync, existsSync, mkdirSync, rmSync, statSync } from 'fs';
import { join, resolve, basename, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { PROJECT, WORK, paths } from '../config.mjs';
import { languages } from '../sim/contract.mjs';
import { stop } from '../stop.mjs';
import { darkBackground, darkFilter, darkSvg, fontFace, fontFamily, lightBackground } from '../look.mjs';
import { overlaps } from './overlap.mjs';
import { listIssues } from './words.mjs';

const LAB = resolve(fileURLToPath(new URL('.', import.meta.url)));
const FIGURES = paths.figures;
const require = createRequire(join(PROJECT, 'package.json'));
const { chromium } = require('playwright-core');

// ---------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------
const opts = { frames: 4, scale: 1.5, out: join(WORK, 'figure', 'out') };
const names = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--frames') opts.frames = Math.max(1, parseInt(argv[++i], 10));
  else if (a === '--scale') opts.scale = parseFloat(argv[++i]);
  else if (a === '--out') opts.out = resolve(argv[++i]);
  else names.push(a);
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (extname(entry) === '.svg') out.push(full);
  }
  return out;
}

function resolveFigure(name) {
  const dirs = [FIGURES, paths.figureDrafts, join(paths.templates, 'figure'), join(LAB, 'templates'), join(LAB, 'fragments')];
  const candidates = [resolve(name), ...dirs.flatMap((d) => [join(d, name), join(d, `${name}.svg`)])];
  const hit = candidates.find((p) => existsSync(p) && statSync(p).isFile());
  if (!hit) stop(`Figure not found: ${name}`);
  return hit;
}

// nl counts also before the config names the lessons, as it does for the checker.
const suffixes = [...new Set(['nl', ...languages(paths)])].map((l) => `_${l}`);
const twins = (file) => [file, ...suffixes.map((s) => join(dirname(file), `${basename(file, '.svg')}${s}.svg`)).filter((f) => existsSync(f))];
const files = names.length ? [...new Set(names.map(resolveFigure).flatMap(twins))] : walk(FIGURES);

// ---------------------------------------------------------------------------
// Page template
// ---------------------------------------------------------------------------
// Without a filter the site shows the files of site-figures.mjs: the dark colours, with the font inside.
const FONT = darkFilter ? '' : fontFace(fontFamily);

function pageHtml(rows) {
  const row = (t) => `
    <div class="row" data-t="${t}">
      <div class="cell light"><div class="lbl">light${t === null ? '' : `, t = ${(t / 1000).toFixed(2)} s`}</div><div class="fig"></div></div>
      <div class="cell dark"><div class="lbl">dark${t === null ? '' : `, t = ${(t / 1000).toFixed(2)} s`}</div><div class="fig"></div></div>
    </div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    ${FONT}
    body { margin: 0; font: 11px system-ui, sans-serif; background: #888; }
    #sheet { display: inline-flex; flex-direction: column; gap: 4px; padding: 4px; }
    .row { display: flex; gap: 4px; }
    .cell { padding: 8px 12px 12px; }
    .light { background: ${lightBackground}; color: #555; }
    .dark { background: ${darkBackground}; color: #aaa; }
    ${darkFilter ? `.dark .fig { filter: ${darkFilter}; }` : ''}
    .lbl { margin-bottom: 6px; }
    .fig svg { display: block; }
  </style></head><body><div id="sheet">${rows.map(row).join('')}</div></body></html>`;
}

// Load the page and insert the figure. The SVG goes through the XML parser,
// as it does on the site (<img src="...svg">); the HTML parser would treat
// text inside <style> as markup.
async function mount(page, svg, rows) {
  await page.setContent(pageHtml(rows));
  const error = await page.evaluate(([light, dark]) => {
    for (const [cells, source] of [['.light .fig', light], ['.dark .fig', dark]]) {
      const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
      const fail = doc.querySelector('parsererror');
      if (fail) return fail.textContent;
      for (const fig of document.querySelectorAll(cells)) fig.appendChild(document.importNode(doc.documentElement, true));
    }
    return null;
  }, [svg, darkFilter ? svg : darkSvg(svg)]);
  if (error) throw new Error(`SVG is not well-formed XML: ${error}`);
}

// Pause every CSS and SMIL animation inside each row at that row's time.
async function seekRows(page) {
  await page.evaluate(() => {
    for (const row of document.querySelectorAll('.row')) {
      const t = row.dataset.t === 'null' ? 0 : Number(row.dataset.t);
      for (const anim of row.getAnimations({ subtree: true })) {
        anim.pause();
        anim.currentTime = t;
      }
      for (const svg of row.querySelectorAll('svg')) {
        if (typeof svg.pauseAnimations === 'function') {
          svg.pauseAnimations();
          svg.setCurrentTime(t / 1000);
        }
      }
    }
  });
}

async function longestAnimation(page, svg) {
  await mount(page, svg, [0]);
  return page.evaluate(() => {
    let max = 0;
    for (const anim of document.getAnimations()) {
      const d = anim.effect?.getComputedTiming().duration;
      if (typeof d === 'number' && d > max) max = d;
    }
    for (const el of document.querySelectorAll('animate, animateTransform, animateMotion, set')) {
      const dur = parseFloat(el.getAttribute('dur') ?? '0');
      if (dur * 1000 > max) max = dur * 1000;
    }
    return max;
  });
}

// The mistakes of overlap.mjs, each once, with the time where it first shows.
async function mistakes(page, svg, times) {
  const found = new Map();
  await page.setContent(`<style>${fontFace(fontFamily)} body { margin: 0; } svg { display: block; }</style><div class="row"></div>`);
  await page.evaluate(async ([source, family]) => {
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
    document.querySelector('.row').appendChild(document.importNode(doc.documentElement, true));
    await document.fonts.load(`16px "${family}"`);
  }, [svg, fontFamily]);
  for (const t of times) {
    await page.evaluate((v) => { document.querySelector('.row').dataset.t = String(v); }, t);
    await seekRows(page);
    for (const m of await page.locator('svg').first().evaluate(overlaps)) {
      const key = m.replace(/, \d+ px\)$/, ')');
      if (!found.has(key)) found.set(key, `${m}${t === null ? '' : ` at ${(t / 1000).toFixed(2)} s`}`);
    }
  }
  return [...found.values()];
}

async function shoot(page, svg, rows, file) {
  await mount(page, svg, rows);
  await page.evaluate(() => document.fonts.ready);
  await seekRows(page);
  await page.locator('#sheet').screenshot({ path: file });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function launch() {
  const channels = [process.env.PW_CHANNEL, 'msedge', 'chrome', undefined].filter((c, i, a) => a.indexOf(c) === i);
  for (const channel of channels) {
    try {
      return await chromium.launch(channel ? { channel } : {});
    } catch {
      // try the next browser
    }
  }
  stop('No browser found. Install Microsoft Edge or Google Chrome, or set PW_CHANNEL.');
}

mkdirSync(opts.out, { recursive: true });
const browser = await launch();
const context = await browser.newContext({ deviceScaleFactor: opts.scale });
const page = await context.newPage();

let errors = 0;
let warnings = 0;
const used = new Set();
for (const file of files) {
  const svg = readFileSync(file, 'utf8');
  let name = basename(file, '.svg');
  if (used.has(name)) name = `${basename(dirname(file))}-${name}`;
  used.add(name);
  // The old pictures go first: none stays behind for a figure that stopped moving, lost a twin or no longer renders.
  for (const stem of [name, ...suffixes.map((s) => name + s)]) {
    if (stem !== name && files.some((f) => basename(f, '.svg') === stem)) continue;
    for (const end of ['.png', '.reduced.png']) rmSync(join(opts.out, stem + end), { force: true });
  }
  const duration = await longestAnimation(page, svg);
  const animated = duration > 0;
  const times = animated
    ? Array.from({ length: opts.frames }, (_, k) => Math.round((duration * k) / opts.frames))
    : [null];

  const outFile = join(opts.out, `${name}.png`);
  await shoot(page, svg, times, outFile);
  console.log(`${outFile}${animated ? `  (${times.length} frames over ${duration / 1000} s)` : ''}`);

  if (animated) {
    const reducedFile = join(opts.out, `${name}.reduced.png`);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(page, svg, [null]);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#sheet').screenshot({ path: reducedFile });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    console.log(`${reducedFile}  (prefers-reduced-motion)`);
  }

  for (const s of suffixes.filter((x) => x !== '_en')) for (const i of listIssues(file, s.slice(1))) {
    console.log(`WARN  ${name}: ${i}`);
    warnings++;
  }
  for (const m of await mistakes(page, svg, times)) {
    console.log(m.replace(/^(ERROR|WARN ) /, `$1 ${name}: `));
    if (m.startsWith('ERROR')) errors++;
    else warnings++;
  }
}

await browser.close();
console.log(`\nrender-figures: ${files.length} figures, ${errors} errors, ${warnings} warnings.`);
process.exit(errors ? 1 : 0);
