#!/usr/bin/env node
/**
 * Slide lab: build.mjs
 *
 * Turns a deck (<paths.decks>/<deck>/deck.mjs) into one self-contained HTML file, and reviews it.
 *
 * Run:   brisingo slides <deck>            write <work>/slide/out/<deck>/<deck>.html
 *        brisingo slides <deck> --open     ... and open it in the default browser
 *        brisingo slides <deck> --sheets   ... and photograph every clicker step (sheets.mjs)
 *
 * The HTML holds everything: reveal.js, the theme, the font, the visual core, the scenes and sims of the deck and,
 * when they write equations, KaTeX. It works without internet.
 * In the slideshow: F or F5 fullscreen, S speaker view with notes, Esc overview, B black screen.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { pathToFileURL } from 'url';
import { open } from '../browser.mjs';
import { BRAND, PROJECT, TAGLINE, TOOL, WORK, paths } from '../config.mjs';
import { simIssues } from '../sim/contract.mjs';
import { STYLE_JS, fontFallback, tokens, uiFallback } from '../look.mjs';
import { CORE_FILES, loadSims } from '../sim/load.mjs';
import { katex } from '../sim/preview.mjs';

const read = (file) => readFileSync(file, 'utf8');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// "<!--" in a script (the speaker view of reveal.js has one) would keep </script> from ending it.
const script = (js) => `<script>${js.replace(/<!--/g, '<\\!--').replace(/<\/script/gi, '<\\/script')}</script>`;
// Data in a script or attribute.
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
// Escaped text, with **bold** and k_B as a subscript.
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\b([A-Za-z])_([A-Za-z0-9])\b/g, '$1<sub>$2</sub>');

// ---------------------------------------------------------------- the deck and its mistakes
const DECK_KEYS = ['title', 'course', 'lang', 'files', 'slides'];
const SLIDE_KEYS = ['title', 'scene', 'sim', 'figure', 'alt', 'values', 'steps', 'caption', 'notes'];

export async function loadDeck(name) {
  const dir = join(paths.decks, name);
  const deck = (await import(`${pathToFileURL(join(dir, 'deck.mjs'))}?${statSync(join(dir, 'deck.mjs')).mtimeMs}`)).default;
  const issues = [];
  if (!deck?.title || !Array.isArray(deck.slides)) throw new Error('deck.mjs needs: export default { title, slides: [...] }');
  const unknown = (o, keys, what) => Object.keys(o).filter((k) => !keys.includes(k)).forEach((k) => issues.push(`${what}: unknown field "${k}" (it can have ${keys.join(', ')})`));
  unknown(deck, DECK_KEYS, 'deck');

  // The listed files first, then the deck's own: a sim of the deck may use one of the site.
  const own = join(dir, 'sims');
  const files = [
    ...(deck.files ?? []).map((f) => resolve(PROJECT, f)),
    ...(existsSync(own) ? readdirSync(own).filter((f) => f.endsWith('.js')).sort().map((f) => join(own, f)) : []),
    ...[join(dir, 'scenes.js')].filter(existsSync),
  ];
  const missing = files.filter((f) => !existsSync(f));
  if (missing.length) throw new Error(`file not found: ${missing.join(', ')}`);

  const lang = deck.lang ?? 'en';
  const { colors } = tokens;
  const { SIMS, SCENES, Sim, ids } = loadSims(files, { wrap: true });
  for (const [file, list] of Object.entries(ids)) for (const id of list) {
    issues.push(...simIssues({ id, sim: SIMS[id], Sim, file, langs: [lang], colors }).map((m) => `sim ${id}: ${m}`));
  }

  const slides = deck.slides.map((s, i) => {
    const what = `slide ${i + 1}${s.title ? ` "${s.title}"` : ''}`;
    unknown(s, SLIDE_KEYS, what);
    const captions = [s.caption ?? []].flat();
    if (['scene', 'sim', 'figure'].filter((k) => s[k]).length > 1) issues.push(`${what}: choose one of scene, sim and figure`);
    if (s.scene && !SCENES[s.scene]) issues.push(`${what}: no scene "${s.scene}" in the files of the deck`);
    if (s.figure && !existsSync(join(paths.figures, s.figure))) issues.push(`${what}: no figure ${s.figure} in ${paths.figures}`);
    if (s.figure && !s.alt) issues.push(`${what}: a figure needs an alt text`);
    if (s.scene && s.steps !== undefined && !Number.isInteger(s.steps)) issues.push(`${what}: steps of a scene is a number`);
    if (s.values && !s.sim) issues.push(`${what}: values are for a sim`);
    let steps = s.scene ? s.steps ?? Math.max(0, captions.length - 1) : 0;
    if (s.sim) {
      if (!SIMS[s.sim]) issues.push(`${what}: no sim "${s.sim}" in the files of the deck`);
      else {
        steps = s.steps ?? defaultSteps(SIMS[s.sim], Sim.values(SIMS[s.sim], s.values));
        issues.push(...stepIssues(SIMS[s.sim], s.values ?? {}, steps).map((m) => `${what}: ${m}`));
      }
    }
    return { ...s, captions, steps };
  });
  return { ...deck, lang, course: deck.course ?? deck.title, files, slides, issues };
}

// Without steps, Next plays the only slider, or walks through the options after the starting one.
function defaultSteps(sim, start) {
  const [p, ...more] = sim.params ?? [];
  if (!p || more.length) return [];
  if (p.type === 'range') return [{ play: p.id }];
  return p.options.slice(p.options.findIndex((o) => o.value === start[p.id]) + 1).map((o) => ({ set: { [p.id]: o.value } }));
}

function stepIssues(sim, values, steps) {
  if (!Array.isArray(steps)) return ['steps of a sim is a list of { set: { param: value } } and { play: param }'];
  const param = (id) => sim.params.find((p) => p.id === id);
  const bad = (id, v) => {
    const p = param(id);
    if (!p) return `the sim has no param "${id}"`;
    if (p.type === 'choice' ? !p.options.some((o) => o.value === v) : !(typeof v === 'number' && v >= p.min && v <= p.max)) return `${id} cannot be ${JSON.stringify(v)}`;
    return '';
  };
  const all = (o) => Object.entries(o).map(([id, v]) => bad(id, v));
  return [
    ...all(values),
    ...steps.flatMap((s) => {
      if (s.play) return [param(s.play)?.type === 'range' ? '' : `the sim has no slider "${s.play}" to play`];
      return s.set ? all(s.set) : [`a step is { set: { param: value } } or { play: param }, not ${JSON.stringify(s)}`];
    }),
  ].filter(Boolean);
}

// ---------------------------------------------------------------- the page
function section(slide, index, total, course) {
  const { title, scene, sim, figure, captions, steps, notes } = slide;
  const n = Array.isArray(steps) ? steps.length : steps;
  const parts = [];
  if (title) {
    parts.push(`<header class="cop-head"><h2>${inline(title)}</h2></header>`);
    parts.push(`<footer class="cop-foot"><div class="cop-track"><span style="width:${((100 * index) / Math.max(1, total - 1)).toFixed(1)}%"></span></div>`
      + `<span class="cop-brand">${esc(BRAND)}</span><span class="cop-course">${esc(course)}</span><span class="cop-num">${index + 1} / ${total}</span>`
      + '<button class="cop-nav" data-nav="prev" aria-label="Previous slide">\u2039</button><button class="cop-nav" data-nav="next" aria-label="Next slide">\u203a</button></footer>');
  }
  if (scene) parts.push(`<div class="cop-scene" role="img" aria-label="${esc(title ?? captions[0] ?? scene)}" data-scene="${esc(scene)}" data-steps="${n}"></div>`);
  if (sim) parts.push(`<div class="cop-sim" data-sim="${esc(json({ id: sim, values: slide.values ?? {}, steps }))}"></div>`);
  if (figure) {
    // In a shadow root, so the ids and styles of two figures do not meet.
    const svg = read(join(paths.figures, figure)).replace(/<\?xml[^>]*\?>/, '').replace(/font-family="[^"]*"/g, `font-family="'Inter Variable', ${fontFallback.replace(/"/g, "'")}"`);
    const [w, h] = svg.match(/viewBox="([^"]*)"/)[1].trim().split(/[\s,]+/).slice(2).map(Number);
    const k = Math.min(1152 / w, 440 / h, 1.6);
    parts.push(`<div class="cop-figure" role="img" aria-label="${esc(slide.alt)}" style="width:${w * k}px;height:${h * k}px"><template shadowrootmode="open">`
      + `<style>svg{display:block;width:100%;height:100%}</style>${svg}</template></div>`);
  }
  for (let k = 1; k <= n; k++) parts.push(`<span class="fragment cop-step" data-step="${k}"></span>`);
  captions.forEach((c, k) => parts.push(captions.length > 1
    ? `<p class="cop-caption${k ? '' : ' on'}" data-step="${k}">${inline(c)}</p>` : `<p class="cop-caption">${inline(c)}</p>`));
  if (notes) parts.push(`<aside class="notes">${notes.trim().split(/\r?\n\s*\n/).map((p) => `<p>${inline(p.trim())}</p>`).join('')}</aside>`);
  return `<section data-title="${esc(title ?? 'Title')}">${parts.join('')}</section>`;
}

export function page(deck) {
  const reveal = (f) => read(join(TOOL, 'slide', 'vendor', 'reveal.js-6.0.2', f));
  const sources = deck.files.map(read);
  const tex = katex(PROJECT, sources.join('\n'));
  const style = `@font-face{font-family:'Inter Variable';font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${readFileSync(paths.font).toString('base64')}) format('woff2');}`
    + `:root{${Object.entries(tokens.colors).map(([k, v]) => `--cop-${k}:${v};`).join('')}--cop-paper-page:${tokens.page.lightBackground};--cop-corner:${tokens.shape?.corner ?? 14}px;--cop-font:'Inter Variable',${uiFallback.replace(/"/g, "'")};}`;
  return `<!doctype html>
<html lang="${esc(deck.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(deck.title)}</title>
<style>${reveal('reveal.css')}</style>
<style>${style}${read(join(TOOL, 'slide', 'theme.css'))}${tex.css}</style>
</head>
<body>
<div class="reveal"><div class="slides">
${deck.slides.map((s, i) => section(s, i, deck.slides.length, deck.course)).join('\n')}
</div></div>
${[
    tex.js,
    `window.DECK = ${json({ colors: tokens.colors })}; window.BRAND = ${json(BRAND)}; window.TAGLINE = ${json(TAGLINE)}; ${STYLE_JS}`,
    ...CORE_FILES.map(read),
    // A scenes.js declares names at the top (const { ramp } = V): a function keeps two files apart.
    ...sources.map((s) => `(function () {\n${s}\n})();`),
    reveal('reveal.js'),
    reveal('notes.js'),
    read(join(TOOL, 'slide', 'present.js')),
  ].filter(Boolean).map(script).join('\n')}
</body>
</html>
`;
}

// ---------------------------------------------------------------- the command
async function main() {
  const args = process.argv.slice(2);
  const [name, ...more] = args.filter((a) => !a.startsWith('--'));
  const wrong = args.find((a) => a.startsWith('--') && !['--open', '--sheets'].includes(a));
  const fail = (m) => { console.error(m); process.exit(1); };
  if (!name || more.length || wrong) fail(`${wrong ? `Unknown option: ${wrong}\n` : ''}Usage: brisingo slides <deck> [--open] [--sheets]`);

  const dir = join(paths.decks, name);
  if (!existsSync(join(dir, 'deck.mjs'))) {
    if (existsSync(join(dir, 'deck.py'))) fail(`${name} is a deck.py. Python decks stopped in visual-labs 2.0: CHANGELOG.md of Brisingo says how to convert one.`);
    fail(`No ${name}/deck.mjs in ${paths.decks}. Start one: npx brisingo template use deck ${name}`);
  }

  let deck;
  try { deck = await loadDeck(name); } catch (e) { fail(`ERROR ${name}: ${e.message}`); }
  deck.issues.forEach((m) => console.log(`ERROR ${m}`));
  if (deck.issues.length) process.exit(1);

  const out = join(WORK, 'slide', 'out', name);
  mkdirSync(out, { recursive: true });
  const html = join(out, `${name}.html`);
  writeFileSync(html, page(deck));
  console.log(`${html}  ${(statSync(html).size / 1e6).toFixed(1)} MB, ${deck.slides.length} slides`);
  if (args.includes('--open')) open(html);
  if (args.includes('--sheets')) {
    const { sheets } = await import('./sheets.mjs');
    process.exit((await sheets(html, out)) ? 1 : 0);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === join(TOOL, 'slide', 'build.mjs')) await main();
