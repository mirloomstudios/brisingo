#!/usr/bin/env node
/**
 * Figure lab: render-scenes.mjs
 *
 * Contact sheets for site scenes (paths.scenes, drawn by the visual core in paths.visualCore):
 * one row per sampled time over the scene's loop, light and dark side by side (dark with the
 * dark-mode filter from reading-theme.css), plus a last row with the reduced-motion still.
 * The review loop for <Scene> figures, like render-svg.mjs is for SVG figures.
 *
 * Run:   brisingo render-scenes [name-or-path ...] [--frames 8] [--scale 1] [--lang en] [--out dir]
 *        npm run render-scenes -- accelerator-linac --lang nl
 *
 * Without file arguments every file in paths.scenes and paths.videoScenesOut is rendered; a video name
 * (npm run render-scenes -- standard-model-introduction) renders its scenes, --scene <name> picks one.
 * Output: <work>/figure/out/scene-<id>[.<lang>].png
 * Needs Microsoft Edge or Google Chrome (playwright-core drives it); PW_CHANNEL picks one.
 */

import { readFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'fs';
import { spawnSync } from 'child_process';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { PROJECT, WORK, paths } from '../config.mjs';
import { stop } from '../stop.mjs';
import { alike } from '../browser.mjs';
import { STYLE_JS, colorsDark, darkBackground, darkFilter, fontFallback, lightBackground, tokens } from '../look.mjs';

const LAB = resolve(fileURLToPath(new URL('.', import.meta.url)));
const SCENES = paths.scenes;
const VIDEO_SCENES = paths.videoScenesOut;
const CORE = paths.visualCore;
const KATEX = join(PROJECT, 'node_modules', 'katex', 'dist');
const require = createRequire(join(PROJECT, 'package.json'));
const { chromium } = require('playwright-core');

const opts = { frames: 8, scale: 1, lang: 'en', out: join(WORK, 'figure', 'out') };
const names = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--frames') opts.frames = Math.max(1, parseInt(argv[++i], 10));
  else if (a === '--scale') opts.scale = parseFloat(argv[++i]);
  else if (a === '--lang') opts.lang = argv[++i];
  else if (a === '--out') opts.out = resolve(argv[++i]);
  else if (a === '--scene') opts.scene = argv[++i];
  else names.push(a);
}

function resolveScene(name) {
  const candidates = [resolve(name), join(SCENES, name), join(SCENES, `${name}.js`), join(VIDEO_SCENES, `${name}.js`)];
  const hit = candidates.find((p) => existsSync(p) && statSync(p).isFile());
  if (!hit) stop(`Scene not found: ${name}`);
  return hit;
}
// Scenes from the video lab are generated first (video-scenes.mjs).
const gen = spawnSync(process.execPath, [join(LAB, 'video-scenes.mjs')], { stdio: 'inherit' });
if (gen.status) process.exit(gen.status);
const listJs = (dir) => readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => join(dir, f));
const files = names.length ? names.map(resolveScene) : [...listJs(SCENES), ...listJs(VIDEO_SCENES)];

const b64 = (file) => readFileSync(file).toString('base64');
const katexCss = readFileSync(join(KATEX, 'katex.min.css'), 'utf8').replace(
  /src:url\(fonts\/([\w-]+\.woff2)\) format\("woff2"\)[^;}]*/g,
  (_, f) => `src:url(data:font/woff2;base64,${b64(join(KATEX, 'fonts', f))}) format("woff2")`,
);
const inter = b64(paths.font);

// Same stage CSS as src/components/Scene/styles.module.css.
const PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: 'Inter Variable'; font-weight: 100 900; src: url(data:font/woff2;base64,${inter}) format('woff2'); }
  ${katexCss}
  body { margin: 0; font: 13px system-ui, sans-serif; background: #888; }
  #sheet { display: inline-flex; flex-direction: column; gap: 4px; padding: 4px; }
  .row { display: flex; gap: 4px; }
  .cell { padding: 8px 12px 12px; }
  .light { background: ${lightBackground}; color: #555; }
  .dark { background: ${darkBackground}; color: #aaa; }
  .lbl { margin-bottom: 6px; }
  .stage { position: relative; font-family: 'Inter Variable', ${fontFallback}; }
  .stage { color: ${tokens.colors.ink}; }
  ${darkFilter ? `.dark .stage { filter: ${darkFilter}; }` : `.dark .stage { color: ${colorsDark.ink}; }`}
  .stage svg { position: absolute; inset: 0; overflow: visible; }
  .t { font-family: 'Inter Variable', ${fontFallback}; }
  .hl { position: absolute; inset: 0; pointer-events: none; }
  .eq { position: absolute; transform: translate(-50%, -50%); white-space: nowrap; }
</style></head><body><div id="sheet"></div></body></html>`;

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
const page = await (await browser.newContext({ deviceScaleFactor: opts.scale })).newPage();
const errors = [];
let drawing = '';
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(`${drawing}: ${m.text()}`));

let failed = false;
for (const file of files) {
  await page.setContent(PAGE);
  await page.addScriptTag({ path: join(KATEX, 'katex.min.js') });
  await page.addScriptTag({ content: STYLE_JS });
  await page.addScriptTag({ path: join(CORE, 'engine.js') });
  await page.addScriptTag({ path: join(CORE, 'kit.js') });
  const before = await page.evaluate(() => Object.keys(window.SCENES));
  await page.addScriptTag({ content: readFileSync(file, 'utf8') });
  const ids = await page.evaluate((b) => Object.keys(window.SCENES).filter((k) => !b.includes(k)), before);
  if (!ids.length) {
    console.error(`${file}: defines no SCENES entry`);
    failed = true;
    continue;
  }
  for (const id of ids.filter((k) => !opts.scene || k === opts.scene || k.endsWith(`-${opts.scene}`))) {
    drawing = id;
    const info = await page.evaluate(
      async ({ id, light, dark, lang, frames }) => {
        const impl = window.SCENES[id];
        const [w, h] = impl.size ?? [1280, 720];
        const [cx, cy, cw, ch] = impl.crop ?? [0, 0, w, h];
        const cues = impl.cues ?? [];
        const loop = impl.loop ?? 0;
        const times = loop ? Array.from({ length: frames }, (_, k) => (loop * k) / frames) : [impl.still ?? 0];
        const rows = [...times.map((t) => ({ t, lbl: `t = ${t.toFixed(2)} s` })), { t: impl.still ?? 0, lbl: `still (reduced motion), t = ${(impl.still ?? 0).toFixed(2)} s` }];
        const sheet = document.getElementById('sheet');
        sheet.replaceChildren();
        for (const r of rows) {
          const row = document.createElement('div');
          row.className = 'row';
          for (const mode of ['light', 'dark']) {
            const cell = document.createElement('div');
            cell.className = `cell ${mode}`;
            cell.innerHTML = `<div class="lbl">${mode}, ${r.lbl}</div>`;
            const clip = document.createElement('div');
            clip.style.cssText = `position:relative;overflow:hidden;width:${cw}px;height:${ch}px`;
            const stage = document.createElement('div');
            stage.className = 'stage';
            stage.style.cssText = `width:${w}px;height:${h}px;left:-${cx}px;top:-${cy}px`;
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
            svg.setAttribute('width', w);
            svg.setAttribute('height', h);
            const html = document.createElement('div');
            stage.append(svg, html);
            clip.append(stage);
            cell.append(clip);
            row.append(cell);
            const S = V.makeScene(svg, html, mode === 'dark' ? dark : light, { id, lang, live: true, size: [w, h], c: cues, dur: loop });
            impl.setup(S);
            impl.update(S, r.t, cues);
          }
          sheet.append(row);
        }
        await document.fonts.ready;
        return { w: cw, h: ch, loop, rows: rows.length };
      },
      { id, light: tokens.colors, dark: darkFilter ? tokens.colors : colorsDark, lang: opts.lang, frames: opts.frames },
    );
    const out = join(opts.out, `scene-${id}${opts.lang === 'en' ? '' : `.${opts.lang}`}.png`);
    await page.locator('#sheet').screenshot({ path: out });
    console.log(`${out}  (${info.w}x${info.h}, ${info.rows} rows${info.loop ? `, loop ${info.loop} s` : ''})`);
  }
}
await browser.close();
if (errors.length) {
  const groups = {}; // messages that differ only in numbers count as one
  for (const e of errors) (groups[alike(e)] ??= []).push(e);
  for (const list of Object.values(groups)) console.error(`${list[0]}${list.length > 1 ? ` (and ${list.length - 1} more like it)` : ''}`);
  failed = true;
}
process.exit(failed ? 1 : 0);
