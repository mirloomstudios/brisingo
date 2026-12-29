// One drawing, more languages. <name>.svg is the figure; <name>.<lang>.json holds its words in another language;
// <name>_<lang>.svg is made from the two:
//
//   { "title": "...", "desc": "...",
//     "text": { "oven": "oven",
//               "future": { "text": "toekomst", "y": 72 },     attributes that this language needs otherwise
//               "wave": null,                                  not shown in this language
//               "mass#2": "massa" } }                          only the second "mass"
//
// A label with tspans is written with its tags, on both sides. Labels without a word (x, 0.5, N) need no entry.
import { existsSync, readFileSync } from 'fs';
import { basename } from 'path';
import { elements, words } from './svg.mjs';
import { twinIssues } from './rules.mjs';

const MARK = 'Made by Brisingo from';
export const isMade = (svg) => svg.includes(`<!-- ${MARK} `);
export const plain = (s) => s.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

const escape = (s) => s.replace(/&(?!(#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos);)/gi, '&amp;').replace(/</g, '&lt;');
const markup = (s) => (/<tspan\b/.test(s) ? s : escape(s));
const inTag = (s) => escape(s).replace(/"/g, '&quot;');

const root = (list, tag) => list.find((e) => e.tag === tag && e.parent?.tag === 'svg');
// The labels of a figure in order. key: what the author reads. nth: 1 for the first label with that key.
function labels(svg, list) {
  const seen = new Map();
  return list.filter((e) => e.tag === 'text' && e.text.trim()).map((e) => {
    const inner = svg.slice(e.inner, e.close);
    const key = /<\w/.test(inner) ? words(inner.replace(/<!--[\s\S]*?-->/g, '')) : words(e.text);
    seen.set(key, (seen.get(key) ?? 0) + 1);
    return { e, key, nth: seen.get(key) };
  });
}
const needsWords = ({ e }) => /\p{L}{2}/u.test(e.text);
const entryOf = (text, { key, nth }) => (Object.hasOwn(text, `${key}#${nth}`) ? `${key}#${nth}` : Object.hasOwn(text, key) ? key : undefined);

// The figure in the other language, and what is wrong with the words.
export function translate(source, said, { name, lang }) {
  const svg = plain(source), list = elements(svg), issues = [];
  const text = said?.text ?? {};
  if (typeof text !== 'object' || Array.isArray(text)) return { svg: '', issues: ['"text" has to be an object: { "label": "translation" }'] };
  const used = new Set(), missing = [], edits = [];
  for (const tag of ['title', 'desc']) {
    const e = root(list, tag);
    if (!e) continue;
    if (typeof said[tag] !== 'string' || !said[tag].trim()) missing.push(tag);
    else edits.push([e.inner, e.close, escape(said[tag])]);
  }
  for (const label of labels(svg, list)) {
    const entry = entryOf(text, label);
    const value = entry === undefined ? undefined : text[entry];
    if (entry !== undefined) used.add(entry);
    if (value === null) { edits.push([label.e.start, svg.indexOf('>', label.e.close) + 1, '']); continue; }
    const { text: to = label.key, ...attrs } = typeof value === 'object' ? value : { text: value };
    if (value === undefined ? needsWords(label) : typeof to !== 'string' || !to.trim()) { missing.push(`"${label.key}"`); continue; }
    if (value === undefined) continue;
    edits.push([label.e.inner, label.e.close, markup(to)]);
    let tag = svg.slice(label.e.start, label.e.inner);
    for (const [k, v] of Object.entries(attrs)) {
      const at = new RegExp(`(\\s${k}\\s*=\\s*)("[^"]*"|'[^']*')`);
      tag = at.test(tag) ? tag.replace(at, (m, before) => `${before}"${inTag(String(v))}"`) : tag.replace(/>$/, () => ` ${k}="${inTag(String(v))}">`);
    }
    if (Object.keys(attrs).length) edits.push([label.e.start, label.e.inner, tag]);
  }
  const unique = [...new Set(missing)];
  if (unique.length) issues.push(`no ${lang} words for ${unique.slice(0, 5).join(', ')}${unique.length > 5 ? ` and ${unique.length - 5} more` : ''}`);
  const loose = Object.keys(text).filter((k) => !used.has(k) && !(Object.hasOwn(text, k) && labels(svg, list).some((l) => l.key === k)));
  if (loose.length) issues.push(`the figure has no label ${loose.map((k) => `"${k}"`).join(', ')}`);

  let out = svg;
  for (const [from, to, by] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, from) + by + out.slice(to);
  // The comments explain the source; here they would only be in the wrong language.
  out = out.replace(/<!--[\s\S]*?-->/g, '').replace(/^[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').trimEnd();
  out = out.replace(/<svg\b[^>]*>/, (tag) => `${tag}\n  <!-- ${MARK} ${name}.svg and ${name}.${lang}.json: change those, then run npx brisingo translate-figures -->`);
  return { svg: `${out}\n`, issues };
}

// What is wrong between a figure, its list of words and the file made from them. file: the figure, or its translation.
export function listIssues(file, lang) {
  const isTwin = file.endsWith(`_${lang}.svg`);
  const stem = isTwin ? file.slice(0, -`_${lang}.svg`.length) : file.slice(0, -4), name = basename(stem);
  const list = `${stem}.${lang}.json`, twin = `${stem}_${lang}.svg`;
  if (isTwin) return isMade(readFileSync(file, 'utf8')) && !existsSync(list) ? [`was made from ${name}.${lang}.json, which is gone`] : [];
  if (!existsSync(list)) return [];
  let said;
  try { said = JSON.parse(plain(readFileSync(list, 'utf8'))); } catch (e) { return [`${basename(list)} is not valid JSON: ${e.message}`]; }
  const { svg, issues } = translate(readFileSync(file, 'utf8'), said, { name, lang });
  if (issues.length) return issues.map((i) => `${basename(list)}: ${i}`);
  return existsSync(twin) && plain(readFileSync(twin, 'utf8')) === svg ? [] : [`${basename(twin)} is out of date: run npx brisingo translate-figures ${name}`];
}

// A new or completed list of words. Everything that is still to be written is "".
export function wordList(source, said = {}) {
  const svg = plain(source), list = elements(svg);
  const text = { ...said.text };
  for (const label of labels(svg, list)) if (needsWords(label) && entryOf(text, label) === undefined) text[label.key] = '';
  return { ...said, title: said.title ?? '', desc: said.desc ?? '', text };
}

// The words of a translation that was drawn as a file of its own. issues: what a list of words cannot say.
export function wordsFrom(source, translated, { name, lang }) {
  const svg = plain(source), other = plain(translated);
  const a = labels(svg, elements(svg)), listB = elements(other), b = labels(other, listB);
  const attrs = (e) => Object.fromEntries(Object.entries(e.attrs).filter(([k]) => k !== 'id'));
  // Pair the labels in order; one that is left out has no partner.
  const place = ({ e }) => `${e.attrs.x},${e.attrs.y}`;
  const cost = (i, j) => (a[i].key === b[j].key || place(a[i]) === place(b[j]) ? 0 : 1);
  const best = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length; i >= 0; i--) for (let j = b.length; j >= 0; j--) {
    if (i === a.length || j === b.length) best[i][j] = (a.length - i + b.length - j) * 1.5;
    else best[i][j] = Math.min(cost(i, j) + best[i + 1][j + 1], 1.5 + best[i + 1][j], 1.5 + best[i][j + 1]);
  }
  const issues = [], pairs = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && best[i][j] === cost(i, j) + best[i + 1][j + 1]) pairs.push([a[i++], b[j++]]);
    else if (i < a.length && best[i][j] === 1.5 + best[i + 1][j]) pairs.push([a[i++], null]);
    else issues.push(`the label "${b[j++].key}" is only in the translation`);
  }
  const values = new Map();
  for (const [from, to] of pairs) {
    let value = null;
    if (to) {
      const was = attrs(from.e), now = attrs(to.e);
      const changed = Object.entries(now).filter(([k, v]) => was[k] !== v).map(([k, v]) => [k, Number.isFinite(Number(v)) && v.trim() ? Number(v) : v]);
      const gone = Object.keys(was).filter((k) => !(k in now));
      if (gone.length) issues.push(`the label "${from.key}" has no ${gone.join(', ')} in the translation`);
      value = changed.length ? { text: to.key, ...Object.fromEntries(changed) } : to.key;
    }
    values.set(from.key, [...(values.get(from.key) ?? []), { value, label: from }]);
  }
  const text = {};
  for (const [key, all] of values) {
    // The most common translation counts for every label with this text; the others get a number.
    const count = (v) => all.filter((x) => JSON.stringify(x.value) === JSON.stringify(v)).length;
    const usual = all.reduce((m, x) => (count(x.value) > count(m) ? x.value : m), all[0].value);
    if (usual !== key || needsWords(all[0].label)) text[key] = usual;
    for (const { value, label } of all) if (JSON.stringify(value) !== JSON.stringify(usual)) text[`${key}#${label.nth}`] = value;
  }
  const said = { title: words(root(listB, 'title')?.text ?? ''), desc: words(root(listB, 'desc')?.text ?? ''), text };
  // The proof: the two together have to give the same drawing with the same words.
  const made = translate(source, said, { name, lang });
  const twin = twinIssues(listB, elements(made.svg), `${name}.svg`);
  issues.push(...made.issues, ...twin.issues.filter((i) => !i.startsWith('<desc>')), ...twin.warnings);
  const say = (s) => labels(s, elements(s)).map(({ e, key }) => JSON.stringify([key, Object.entries(attrs(e)).sort()]));
  const [x, y] = [say(made.svg), say(other)];
  if (!issues.length && x.join() !== y.join()) issues.push(`the labels do not come out the same: ${x.find((v, i) => v !== y[i]) ?? y.at(-1)}`);
  return { said, svg: made.svg, issues };
}
