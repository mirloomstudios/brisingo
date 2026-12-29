#!/usr/bin/env node
/**
 * Sim lab: sheets.mjs
 *
 * Contact sheets and a preview page for the JavaScript sims in paths.sims: one row per case (the defaults, every
 * slider at both ends, every option of a choice), light, dark and, when the sim has one, its narrow layout.
 *
 * A name is looked up in paths.sims, then in paths.simDrafts. Without names, only the published sims are rendered.
 *
 * Run:   brisingo render-sims [name-or-path ...] [--lang nl] [--params '{"id": value}'] [--scale 1] [--open]
 *
 * Output: <work>/sim/out/<id>[.<lang>].png, one per language, and <id>.html to try it by hand (--open opens it).
 * Errors: a broken rule of the sim (contract.mjs), a page error, NaN in the drawing, text below 13 px, text outside
 * the frame. Warnings: texts that overlap, colours that are not in the tokens. Exit code 1 on an error.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'fs';
import { basename, extname, join, resolve } from 'path';
import { alike, launch, open } from '../browser.mjs';
import { PROJECT, WORK, paths } from '../config.mjs';
import { STYLE_JS, darkBackground, lightBackground, tokens, uiFallback } from '../look.mjs';
import { cases, languages, simIssues } from './contract.mjs';
import { CORE_FILES, loadSims } from './load.mjs';
import { katex, preview } from './preview.mjs';

const OUT = join(WORK, 'sim', 'out');
const argv = process.argv.slice(2);
const names = [], opts = { scale: 1 };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--open') opts.open = true;
  else if (a === '--scale') opts.scale = parseFloat(argv[++i]);
  else if (a === '--lang') opts.lang = argv[++i];
  else if (a === '--params') opts.params = argv[++i];
  else if (a.startsWith('--')) { console.error(`Unknown option: ${a}`); process.exit(1); }
  else names.push(a);
}

const walk = (dir) => (existsSync(dir) ? readdirSync(dir).flatMap((e) => { const f = join(dir, e); return statSync(f).isDirectory() ? walk(f) : [f]; }) : []);
const scripts = (dir) => walk(dir).filter((f) => extname(f) === '.js');
const published = scripts(paths.sims), drafts = scripts(paths.simDrafts);
const js = names.length ? [] : published;
for (const n of names) {
  const direct = resolve(n);
  const named = (f) => basename(f, extname(f)) === basename(n, extname(n)) && ['', '.js'].includes(extname(n));
  const found = published.filter(named);
  const hits = existsSync(direct) && statSync(direct).isFile() ? [direct] : found.length ? found : drafts.filter(named);
  if (!hits.length) { console.error(`Simulation not found: ${n}`); process.exit(1); }
  js.push(...hits);
}

let errors = 0, warnings = 0;
const report = (kind, where, m) => { console.log(`${kind} ${where}: ${m}`); if (kind === 'ERROR') errors++; else warnings++; };
if (js.length) await render();
else console.log(`No simulations in ${paths.sims}${drafts.length ? `; name a draft to render it (${drafts.map((f) => basename(f, '.js')).join(', ')})` : ''}`);

if (js.length) console.log(`\nrender-sims: ${js.length} sims, ${errors} errors, ${warnings} warnings.`);
process.exit(errors ? 1 : 0);

async function render() {
  const langs = opts.lang ? [opts.lang] : languages(paths);
  const font = readFileSync(paths.font).toString('base64');
  if (!tokens.colorsDark) report('WARN ', 'visual-tokens.json', 'no colorsDark: the dark column uses the light colours');
  const PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    @font-face { font-family: 'Inter Variable'; font-weight: 100 900; src: url(data:font/woff2;base64,${font}) format('woff2'); }
    :root { --vl-font: 'Inter Variable', ${uiFallback}; }
    body { margin: 0; font: 13px system-ui, sans-serif; background: #888; }
    #sheet { display: inline-flex; flex-direction: column; gap: 4px; padding: 4px; }
    .row { display: flex; gap: 4px; }
    .cell { padding: 8px 12px 12px; }
    .cell p { max-width: 720px; margin: 6px 0 0; }
    .light { background: ${lightBackground}; color: #444; }
    .dark { background: ${darkBackground}; color: #bbb; }
  </style></head><body><div id="sheet"></div></body></html>`;

  const loaded = {};
  for (const file of js) {
    try { loaded[file] = loadSims([file]); } catch (e) { report('ERROR', basename(file), e.message); }
  }
  mkdirSync(OUT, { recursive: true });
  const browser = await launch();
  const page = await (await browser.newContext({ deviceScaleFactor: opts.scale, reducedMotion: 'reduce' })).newPage();
  let where = '';
  page.on('pageerror', (e) => report('ERROR', where, e.message));
  const said = new Set(); // one line for messages that differ only in numbers
  page.on('console', (m) => {
    const key = `${where} ${alike(m.text())}`;
    if (m.type() !== 'error' || said.has(key)) return;
    said.add(key);
    report('ERROR', where, m.text());
  });

  for (const [file, { SIMS, Sim, ids }] of Object.entries(loaded)) {
    if (!ids[file].length) report('ERROR', basename(file), 'defines no SIMS entry');
    for (const id of ids[file]) {
      const sim = SIMS[id];
      where = id;
      const issues = simIssues({ id, sim, Sim, file, langs, colors: tokens.colors });
      issues.forEach((m) => report('ERROR', id, m));
      if (issues.length) continue;
      const list = cases(sim);
      if (opts.params) list.push({ name: opts.params, values: JSON.parse(opts.params) });
      const source = readFileSync(file, 'utf8');
      const tex = katex(PROJECT, source);
      for (const lang of langs) {
        where = `${id} (${lang})`;
        await page.setContent(PAGE);
        if (tex.js) { await page.addStyleTag({ content: tex.css }); await page.addScriptTag({ content: tex.js }); }
        await page.addScriptTag({ content: STYLE_JS });
        for (const path of CORE_FILES) await page.addScriptTag({ path });
        await page.addScriptTag({ content: source });
        const found = await page.evaluate(drawAndCheck, { id, lang, list, light: tokens.colors, dark: tokens.colorsDark ?? tokens.colors });
        for (const { kind, text } of found) report(kind, where, text);
        const out = join(OUT, `${id}${lang === 'en' ? '' : `.${lang}`}.png`);
        await page.locator('#sheet').screenshot({ path: out });
        console.log(`${out}  (${list.length} cases)`);
      }
      const html = join(OUT, `${id}.html`);
      writeFileSync(html, preview({ id, source, tokens, langs, font, tex }));
      console.log(`${html}  (try it by hand)`);
      if (opts.open) open(html);
    }
  }
  await browser.close();
}

/* global document, SIMS, Sim, getComputedStyle */
// Runs in the page: draws every case and looks for mistakes in the drawing.
async function drawAndCheck({ id, lang, list, light, dark }) {
  const sheet = document.getElementById('sheet');
  const sim = SIMS[id];
  const cells = [];
  for (const c of list) {
    const row = document.createElement('div');
    row.className = 'row';
    sheet.append(row);
    const views = [['light', sim.size, light], ['dark', sim.size, dark], ...(sim.narrow ? [['light narrow', sim.narrow, light]] : [])];
    for (const [view, [w], colors] of views) {
      const cell = document.createElement('div');
      cell.className = `cell ${view}`;
      cell.innerHTML = '<div></div><div></div><p></p>';
      cell.firstChild.textContent = `${view}, ${c.name}`;
      cell.children[1].style.width = `${w}px`;
      row.append(cell);
      const { readout, description } = Sim.mount(cell.children[1], id, { lang, colors, values: c.values }).state();
      cell.lastChild.textContent = view === 'light narrow' ? '' : `${readout.map((r) => `${r.label}: ${r.value}`).join('  |  ')}  |  ${description}`;
      cells.push({ at: `${view}, ${c.name}`, box: cell.querySelector('.vl-sim'), palette: new Set(Object.values(colors).map((h) => h.toLowerCase())) });
    }
  }
  await document.fonts.ready;

  const found = new Map(); // text without the case -> first case, so one mistake gives one line
  const add = (kind, text, at) => { if (!found.has(text)) found.set(text, { kind, text: `${text} (${at})` }); };
  for (const { at, box, palette } of cells) {
    const frame = box.getBoundingClientRect();
    const visible = (e) => { for (let n = e; n && n !== box; n = n.parentElement) if (Number(getComputedStyle(n).opacity) === 0) return false; return true; };
    for (const e of box.querySelectorAll('svg, svg *')) {
      for (const { name, value } of e.attributes) {
        if (/NaN|undefined|Infinity/.test(value) && name !== 'aria-label') add('ERROR', `<${e.tagName}> has ${name}="${value.slice(0, 40)}"`, at);
        if ((name === 'fill' || name === 'stroke') && !['none', 'currentcolor', 'transparent'].includes(value.toLowerCase()) && !palette.has(value.toLowerCase())) add('WARN ', `${name} "${value}" is not a token colour`, at);
      }
    }
    const texts = [...box.querySelectorAll('svg text, .eq')].filter((e) => e.textContent.trim() && visible(e)).map((e) => {
      const r = e.getBoundingClientRect(), inset = r.height * 0.2;
      return { s: e.textContent.trim().slice(0, 40), size: parseFloat(getComputedStyle(e).fontSize), l: r.left, r: r.right, t: r.top + inset, b: r.bottom - inset };
    });
    texts.forEach((a, i) => {
      if (a.size < 13) add('ERROR', `text "${a.s}" is ${a.size} px, at least 13`, at);
      if (a.l < frame.left - 1 || a.r > frame.right + 1 || a.t < frame.top || a.b > frame.bottom) add('ERROR', `text "${a.s}" runs out of the frame`, at);
      for (const b of texts.slice(i + 1)) if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) add('WARN ', `texts "${a.s}" and "${b.s}" overlap`, at);
    });
  }
  return [...found.values()];
}
