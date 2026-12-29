#!/usr/bin/env node
/**
 * Figure lab: translate.mjs
 *
 * Makes the other languages of a figure from one drawing: <name>.svg and the words in <name>.<lang>.json
 * give <name>_<lang>.svg. words.mjs explains the file with the words.
 *
 * Run:   brisingo translate-figures [name ...]          write <name>_<lang>.svg (every figure that has a list of words)
 *        brisingo translate-figures --words <name ...>  make or complete the list of words. Takes them from
 *                                                       <name>_<lang>.svg when that was drawn by hand
 *        --all      with --words: every figure in paths.figures
 *        --dry-run  say what would happen, write nothing
 *
 * Names are looked up in paths.figures, then paths.figureDrafts. A translation drawn by hand is never
 * replaced, unless its list of words gives the same picture. Exit code 1 when a figure is not right.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'fs';
import { basename, dirname, join, relative, resolve } from 'path';
import { PROJECT, paths } from '../config.mjs';
import { languages } from '../sim/contract.mjs';
import { stop } from '../stop.mjs';
import { isMade, plain, translate, wordList, wordsFrom } from './words.mjs';

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const names = argv.filter((a) => !a.startsWith('--'));
for (const f of flags) if (!['--words', '--all', '--dry-run'].includes(f)) stop(`Unknown option: ${f}`);
const LANGS = [...new Set(['nl', ...languages(paths)])].filter((l) => l !== 'en');
const rel = (f) => relative(PROJECT, f).split('\\').join('/');

const walk = (dir) => (existsSync(dir) ? readdirSync(dir) : []).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : f.endsWith('.svg') ? [join(dir, f)] : []));
const isTwin = (f) => LANGS.some((l) => f.endsWith(`_${l}.svg`));
function find(name) {
  const dirs = [paths.figures, paths.figureDrafts].filter(Boolean);
  const hit = [resolve(name), ...dirs.flatMap((d) => [join(d, name), join(d, `${name}.svg`)])].find((p) => existsSync(p) && statSync(p).isFile());
  if (!hit) stop(`Figure not found: ${name}`);
  if (isTwin(hit)) stop(`${basename(hit)} is a translation: name the figure it belongs to`);
  if (!hit.endsWith('.svg')) stop(`Not a figure: ${name}`);
  return hit;
}
const wordsMode = flags.has('--words');
if (wordsMode && !names.length && !flags.has('--all')) stop('Name the figures, or add --all.');
const external = join(paths.figures, 'external');
const files = names.length ? [...new Set(names.map(find))] : [paths.figures, paths.figureDrafts].slice(0, wordsMode ? 1 : 2).filter(Boolean).flatMap(walk).filter((f) => !isTwin(f) && !f.startsWith(external));

let made = 0;
let wrong = 0;
function write(file, text) {
  if (existsSync(file) && plain(readFileSync(file, 'utf8')) === text) return;
  if (!flags.has('--dry-run')) writeFileSync(file, text);
  console.log(`${flags.has('--dry-run') ? 'would write' : 'written'}  ${rel(file)}`);
  made++;
}
function report(file, issues) {
  for (const i of issues) console.log(`ERROR ${rel(file)}: ${i}`);
  if (issues.length) wrong++;
}
const json = (o) => `${JSON.stringify(o, null, 2)}\n`;

for (const file of files) for (const lang of LANGS) {
  const stem = file.slice(0, -4), name = basename(stem);
  const list = `${stem}.${lang}.json`, twin = join(dirname(file), `${name}_${lang}.svg`);
  const source = readFileSync(file, 'utf8');
  const old = existsSync(twin) ? readFileSync(twin, 'utf8') : null;
  let said = null;
  if (existsSync(list)) {
    try { said = JSON.parse(plain(readFileSync(list, 'utf8'))); } catch (e) { report(list, [`is not valid JSON: ${e.message}`]); continue; }
  }
  if (!said) {
    if (!wordsMode) { if (names.length) report(file, [`has no ${basename(list)}: run npx brisingo translate-figures --words ${name}`]); continue; }
    if (old !== null && !isMade(old)) {
      const taken = wordsFrom(source, old, { name, lang });
      if (taken.issues.length) { report(twin, [...taken.issues, 'so it stays a drawing of its own: make the two drawings the same first']); continue; }
      write(list, json(taken.said));
      write(twin, taken.svg);
      continue;
    }
    if (!/<text\b/.test(source)) continue;
  }
  if (wordsMode) {
    const full = wordList(source, said ?? {});
    write(list, json(full));
    said = full;
  }
  const { svg, issues } = translate(source, said, { name, lang });
  if (issues.length) { report(list, issues); continue; }
  // The words were taken over by hand: only when nothing of the drawing gets lost.
  if (old !== null && !isMade(old)) {
    const same = wordsFrom(source, old, { name, lang });
    if (same.issues.length || plain(same.svg) !== svg) { report(twin, [`was drawn by hand and differs from ${basename(list)}: remove one of the two`]); continue; }
  }
  write(twin, svg);
}
console.log(`\ntranslate-figures: ${files.length} figures, ${made} files ${flags.has('--dry-run') ? 'to write' : 'written'}, ${wrong} not right.`);
process.exit(wrong ? 1 : 0);
