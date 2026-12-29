#!/usr/bin/env node
/**
 * Figure lab: site-figures.mjs
 *
 * Writes every figure (paths.figures) for the site, twice: <name>.light.svg and <name>.dark.svg.
 * The font is inside the file, because an SVG in an <img> cannot use the fonts of the page. The dark
 * file has the colours of colorsDark. Never edit the output: change the figure and run this again.
 *
 * Run:    brisingo site-figures [--check]
 * Output: paths.siteFigures (default: <paths.figures>-site)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'fs';
import { dirname, join, relative } from 'path';
import { PROJECT, paths } from '../config.mjs';
import { darkSvg, fontFace, fontFamily } from '../look.mjs';

const OUT = paths.siteFigures ?? `${paths.figures}-site`;
if (!relative(paths.figures, OUT).startsWith('..')) { console.error('site-figures: paths.siteFigures must be outside paths.figures.'); process.exit(1); }
const check = process.argv.includes('--check');
const walk = (dir) => (existsSync(dir) ? readdirSync(dir) : []).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : f.endsWith('.svg') ? [join(dir, f)] : []));
const face = `<style>${fontFace(fontFamily)}</style>`;

const next = new Map();
for (const file of walk(paths.figures)) {
  const svg = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const out = join(OUT, relative(paths.figures, file)).slice(0, -4);
  // The font goes in only when there is text to write with it.
  const full = /<text\b/.test(svg) ? svg.replace(/<svg\b[^>]*>/, (tag) => `${tag}${face}`) : svg;
  next.set(`${out}.light.svg`, full);
  next.set(`${out}.dark.svg`, darkSvg(full));
}
let changed = 0;
for (const [file, text] of next) {
  if (existsSync(file) && readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === text) continue;
  changed++;
  if (check) { console.log(`outdated  ${relative(PROJECT, file)}`); continue; }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
// Files of figures that are gone. Only names this command writes.
for (const file of walk(OUT)) {
  if (next.has(file) || !/\.(light|dark)\.svg$/.test(file)) continue;
  changed++;
  if (check) console.log(`left over ${relative(PROJECT, file)}`);
  else rmSync(file);
}
console.log(`site-figures: ${next.size / 2} figures, ${changed} files ${check ? 'to update' : 'written or removed'}, in ${relative(PROJECT, OUT) || '.'}`);
process.exit(check && changed ? 1 : 0);
