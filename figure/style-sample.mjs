#!/usr/bin/env node
/**
 * Figure lab: style-sample.mjs
 *
 * Draws the project's tokens (palette, text sizes, opacities, strokes and a small diagram) as one SVG and
 * renders it light and dark with render-svg.mjs, so a new or changed look can be judged in one picture.
 *
 * Run:    brisingo style [--scale 1.5]
 * Output: <work>/figure/out/style-sample.svg and style-sample.png
 */
import { spawnSync } from 'child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join, relative } from 'path';
import { fileURLToPath } from 'url';
import { BRAND, PROJECT, WORK, paths } from '../config.mjs';

const t = JSON.parse(readFileSync(paths.tokens, 'utf8'));
const C = t.colors ?? {};
const OP = t.opacity ?? {};
const SIZE = t.font?.size ?? {};
const SW = t.stroke ?? {};
const ARROW = t.arrow ?? { length: 8, halfWidth: 4 };
const DASH = t.dash ?? {};
const ink = t.ink ?? C.ink ?? '#3a3a3a';
const accent = C.accent ?? ink;
const big = (v, d) => (Array.isArray(v) ? Math.max(...v) : v ?? d);
const small = (v, d) => (Array.isArray(v) ? Math.min(...v) : v ?? d);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const light = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 215; };
const attrs = (o) => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');

const W = 760;
const out = [];
const el = (tag, o, body) => out.push(body === undefined ? `<${tag}${attrs(o)}/>` : `<${tag}${attrs(o)}>${body}</${tag}>`);
const text = (x, y, s, size, o = {}) => el('text', { x, y, 'font-size': size, ...o }, esc(s));
const secondary = { 'fill-opacity': OP.secondaryText ?? 0.6 };
const heading = (y, s) => text(24, y, s, big(SIZE.panelTitle, 14), { 'font-weight': 600 });

function arrow(x1, y1, x2, y2, color) {
  const L = ARROW.length, H = ARROW.halfWidth;
  const a = Math.atan2(y2 - y1, x2 - x1), ca = Math.cos(a), sa = Math.sin(a);
  const bx = x2 - L * ca, by = y2 - L * sa;
  el('line', { x1, y1, x2: bx, y2: by, stroke: color, 'stroke-width': SW.main ?? 2 });
  el('polygon', { points: `${x2},${y2} ${bx - H * sa},${by + H * ca} ${bx + H * sa},${by - H * ca}`, fill: color });
}

// Title
text(24, 36, `Style sample: ${BRAND || 'project'}`, big(SIZE.title, 18), { 'font-weight': 700 });
text(24, 58, `${relative(PROJECT, paths.tokens).replace(/\\/g, '/')}, font ${t.font?.family ?? '(none)'}`, big(SIZE.secondary, 11), secondary);

// Palette: a solid swatch, a tinted shape and a line per colour
let y = 92;
heading(y, 'Palette');
const names = Object.keys(C);
// A style that says what its colours mean gets a row per colour, so the meaning can be judged too.
if (t.meaning) {
  names.forEach((name, i) => {
    const c = C[name], mid = y + 32 + i * 32;
    el('rect', { x: 24, y: mid - 11, width: 34, height: 22, rx: 4, fill: c, ...(light(c) ? { stroke: ink, 'stroke-opacity': 0.25 } : {}) });
    if (C.paper && name !== 'paper') text(41, mid + 5, 'Aa', 14, { fill: C.paper, 'font-weight': 600, 'text-anchor': 'middle' });
    el('circle', { cx: 80, cy: mid, r: 10, fill: c, 'fill-opacity': OP.accentFill ?? 0.06, stroke: c, 'stroke-width': SW.main ?? 2 });
    el('line', { x1: 102, y1: mid, x2: 142, y2: mid, stroke: c, 'stroke-width': SW.main ?? 2 });
    text(158, mid + 5, name, big(SIZE.label, 14), { fill: light(c) ? ink : c, 'font-weight': 600 });
    text(222, mid + 5, c, small(SIZE.secondary, 10), secondary);
    text(300, mid + 5, t.meaning[name] ?? '', big(SIZE.label, 14));
  });
} else names.forEach((name, i) => {
  const x = 24 + (i % 5) * 144, top = y + 14 + Math.floor(i / 5) * 76;
  const c = C[name];
  el('rect', { x, y: top, width: 26, height: 26, rx: 4, fill: c });
  el('circle', { cx: x + 46, cy: top + 13, r: 12, fill: c, 'fill-opacity': OP.accentFill ?? 0.06, stroke: c, 'stroke-width': SW.main ?? 2 });
  el('line', { x1: x + 68, y1: top + 13, x2: x + 120, y2: top + 13, stroke: c, 'stroke-width': SW.main ?? 2 });
  text(x, top + 44, name, small(SIZE.label, 12), { fill: light(c) ? ink : c, 'font-weight': 600 });
  text(x, top + 59, c, small(SIZE.secondary, 10), secondary);
});
y += t.meaning ? 32 + names.length * 32 + 20 : 14 + Math.ceil(names.length / 5) * 76 + 20;

// Text sizes
heading(y, 'Text');
const sample = 'Aa Bb 0123 −4.5 m/s → label';
const rows = [['title', big(SIZE.title, 18), 700], ['panelTitle', big(SIZE.panelTitle, 14), 600], ['label', big(SIZE.label, 14), 400], ['secondary', big(SIZE.secondary, 11), 400]];
for (const [name, size, weight] of rows) {
  y += size + 12;
  text(24, y, `${name} ${size}`, small(SIZE.secondary, 10), secondary);
  text(150, y, sample, size, { 'font-weight': weight, ...(name === 'secondary' ? secondary : {}) });
}
// Letters that are easy to mix up, and accented ones: what a font has to get right.
y += 26;
text(24, y, 'letters', small(SIZE.secondary, 10), secondary);
text(150, y, 'I l 1   O 0   rn m   é ë ï ç ñ ü ø   − × ° ½', big(SIZE.title, 18), { 'xml:space': 'preserve' });
y += 32;

// In use: a box, two states, an arrow, a guide and a contrasting pair
heading(y, 'In use');
const top = y + 14, h = 170;
el('rect', { x: 24, y: top, width: W - 48, height: h, rx: t.shape?.corner ?? 10, fill: ink, 'fill-opacity': OP.boxFill ?? 0.04, stroke: ink, 'stroke-opacity': OP.boxStroke ?? 0.25, 'stroke-width': SW.thin ?? 1.5 });
text(44, top + 28, 'Panel title', big(SIZE.panelTitle, 14), { 'font-weight': 600 });
const cy = top + 92, r = t.stateRadius?.twoState ?? 32;
el('line', { x1: 44, y1: cy + r + 16, x2: 420, y2: cy + r + 16, stroke: ink, 'stroke-opacity': OP.guide ?? 0.25, 'stroke-width': SW.guide ?? 1, 'stroke-dasharray': DASH.guide ?? '4 4' });
for (const [x, label, c] of [[110, 'A', accent], [330, 'B', C.warm ?? accent]]) {
  el('circle', { cx: x, cy, r, fill: c, 'fill-opacity': OP.accentFill ?? 0.06, stroke: c, 'stroke-width': SW.main ?? 2 });
  text(x, cy + 6, label, big(SIZE.label, 14) + 2, { fill: c, 'font-weight': 600, 'text-anchor': 'middle' });
}
arrow(110 + r + 6, cy, 330 - r - 6, cy, accent);
text(220, cy - 12, 'process', small(SIZE.label, 12), { 'text-anchor': 'middle' });
text(220, cy + r + 34, 'secondary text, guide line', small(SIZE.secondary, 10), { 'text-anchor': 'middle', ...secondary });
if (C.cool && C.warm) {
  const steps = 7;
  for (let i = 0; i < steps; i++) {
    const c = i < steps / 2 ? C.cool : C.warm;
    el('circle', { cx: 470 + i * 34, cy, r: 11, fill: c, 'fill-opacity': 0.18, stroke: c, 'stroke-width': SW.main ?? 2, 'stroke-opacity': 0.4 + 0.6 * Math.abs(i - (steps - 1) / 2) / ((steps - 1) / 2) });
  }
  text(470, cy + 36, 'cool', small(SIZE.label, 12), { fill: C.cool, 'text-anchor': 'middle' });
  text(470 + (steps - 1) * 34, cy + 36, 'warm', small(SIZE.label, 12), { fill: C.warm, 'text-anchor': 'middle' });
}
y = top + h + 24;

// Strokes
heading(y, 'Strokes');
for (const [name, w] of Object.entries(SW)) {
  y += 22;
  text(24, y + 4, `${name} ${w}`, small(SIZE.secondary, 10), secondary);
  el('line', { x1: 150, y1: y, x2: 420, y2: y, stroke: ink, 'stroke-width': w });
}
y += 28;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y}" viewBox="0 0 ${W} ${y}" color="${ink}" role="img" aria-label="Style sample of the project tokens">
<g font-family="${esc(t.font?.family ?? 'sans-serif')}" fill="currentColor">
${out.join('\n')}
</g>
</svg>
`;
const dir = join(WORK, 'figure', 'out');
mkdirSync(dir, { recursive: true });
const file = join(dir, 'style-sample.svg');
writeFileSync(file, svg);
const LAB = fileURLToPath(new URL('.', import.meta.url));
const res = spawnSync(process.execPath, [join(LAB, 'render-svg.mjs'), file, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(res.status ?? 1);
