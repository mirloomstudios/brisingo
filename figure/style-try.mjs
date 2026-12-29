#!/usr/bin/env node
/**
 * Figure lab: style-try.mjs
 *
 * One picture to judge a style by: a figure and a plot (light and dark), three slides and a simulation, made from
 * the package's templates. Give names to see styles side by side. Nothing in the project changes.
 *
 * Run:    brisingo style try                    the look of this project
 *         brisingo style try harbour plum .     ready-made styles, folders with a visual-tokens.json; . is this project
 * Output: <work>/figure/out/style-try.png
 */
import { spawn } from 'child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { basename, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { launch } from '../browser.mjs';
import { BRAND, TOOL, WORK, paths } from '../config.mjs';
import { styleFont, styleFolder } from '../style.mjs';

const OUT = join(WORK, 'figure', 'out');
const BIN = fileURLToPath(new URL('../bin/brisingo.mjs', import.meta.url));
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));

const run = (config, ...args) => new Promise((ok, no) => {
  const p = spawn(process.execPath, [BIN, ...args], { env: { ...process.env, LABS_CONFIG: config } });
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', (code) => (code ? no(new Error(`${args.join(' ')}\n${out.trim()}`)) : ok()));
});

// A small project of its own in the output folder, with the tokens and the font of the style.
async function draw(name, i) {
  const own = name === '.';
  const folder = own ? null : styleFolder(name);
  if (!own && !folder) throw new Error(`No style "${name}": not a ready-made one, and not a folder with a visual-tokens.json.`);
  const dir = join(OUT, 'style-try', String(i));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const config = join(dir, 'labs.config.json');
  const font = own ? paths.font : styleFont(folder);
  writeFileSync(config, JSON.stringify({
    configVersion: 1,
    brand: BRAND || 'Brisingo',
    video: { voice: 'kokoro:bm_george' },
    paths: {
      work: 'work', tokens: own ? paths.tokens : join(folder, 'visual-tokens.json'), ...(font ? { font } : {}),
      figures: 'figures', scenes: 'scenes', videoScenesOut: 'scenes/video', sims: 'sims', videos: 'video', decks: 'deck', figureDrafts: 'drafts', lessons: {},
    },
  }));
  const title = own ? 'your-style' : basename(resolve(folder));
  for (const [template, to] of [['static-figure', 'figure'], ['axes', 'plot'], ['sim', 'sim'], ['deck', title]]) await run(config, 'template', 'use', template, to);
  await Promise.all([run(config, 'render-figures', 'figure', 'plot'), run(config, 'render-sims', 'sim'), run(config, 'slides', title, '--sheets')]);
  const png = (...p) => `data:image/png;base64,${readFileSync(join(dir, 'work', ...p)).toString('base64')}`;
  const slide = (n) => `<img src="${png('slide', 'out', title, `0${n}.png`)}">`;
  const heading = own ? JSON.parse(readFileSync(paths.tokens, 'utf8')).style?.name ?? 'Your style' : title;
  return `<section><h1>${heading.replace(/[&<]/g, (c) => `&#${c.charCodeAt(0)};`)}</h1><img src="${png('figure', 'out', 'figure.png')}"><div class="two">${slide(0)}${slide(3)}</div>`
    + `<div class="two">${slide(7)}<img src="${png('figure', 'out', 'plot.png')}"></div><div class="sim"><img src="${png('sim', 'out', 'sim.png')}"></div></section>`;
}

try {
  const list = names.length ? names : ['.'];
  const parts = [];
  // Three at a time: every style starts a few browsers.
  for (let i = 0; i < list.length; i += 3) parts.push(...await Promise.all(list.slice(i, i + 3).map((n, k) => draw(n, i + k))));
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1000 * list.length + 16, height: 800 } });
  await page.setContent(`<style>body{margin:0;padding:8px;display:flex;gap:16px;background:#777;font-family:system-ui}section{width:984px;flex:none}h1{margin:0 0 8px;font-size:20px;color:#fff}
    img{width:100%;display:block}section>*{margin-bottom:8px}.two{display:flex;gap:8px;align-items:flex-start}.two>*{flex:1;min-width:0}.sim{height:226px;overflow:hidden}</style>${parts.join('')}`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  const file = join(OUT, 'style-try.png');
  await page.screenshot({ path: file, fullPage: true });
  await browser.close();
  console.log(`wrote ${file}`);
} catch (e) {
  console.error(`style try: ${e.message}`);
  process.exitCode = 1;
}
if (existsSync(join(OUT, 'style-try')) && !process.exitCode) rmSync(join(OUT, 'style-try'), { recursive: true, force: true });
