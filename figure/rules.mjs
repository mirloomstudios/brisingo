// The rules of a figure that look at its text, at its translation and at the page that shows it. No browser needed.
import { elements, inside, words } from './svg.mjs';

const round = (n) => Number(n.toFixed(2));

// CSS rules for the font size, "selector -> px". Only the simple selectors a figure uses: tag, .class and #id.
function sizeRules(list) {
  const css = list.filter((e) => e.tag === 'style').map((e) => e.text).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) => {
    const px = body.match(/font-size\s*:\s*([\d.]+)(px)?\s*(;|$)/)?.[1] ?? body.match(/(?:^|[;\s])font\s*:[^;]*?([\d.]+)px/)?.[1];
    return px ? selectors.split(',').map((s) => [s.trim(), Number(px)]) : [];
  });
}

function ownSize(e, rules) {
  const inline = e.attrs.style?.match(/font-size\s*:\s*([\d.]+)/)?.[1];
  if (inline) return Number(inline);
  const names = [e.tag, `#${e.attrs.id}`, ...(e.attrs.class ?? '').split(/\s+/).map((c) => `.${c}`)];
  const rule = rules.filter(([s]) => names.includes(s)).pop();
  if (rule) return rule[1];
  const size = parseFloat(e.attrs['font-size']);
  return Number.isFinite(size) ? size : null;
}

const scaleOf = (e) => {
  let scale = 1;
  for (let p = e; p; p = p.parent) for (const [, x, y] of (p.attrs.transform ?? '').matchAll(/scale\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/g)) scale *= Math.min(Math.abs(x), Math.abs(y ?? x));
  return scale;
};

// Text below the smallest size of the tokens. A raised or lowered tspan (an index or a power) may be smaller.
export function smallText(list, smallest) {
  if (!Number.isFinite(smallest)) return [];
  const rules = sizeRules(list), found = new Map();
  for (const e of list) {
    if ((e.tag !== 'text' && e.tag !== 'tspan') || !e.text.trim() || inside(e, 'defs')) continue;
    const own = ownSize(e, rules);
    if (e.tag === 'tspan' && (own === null || e.attrs.dy || e.attrs['baseline-shift'] || /baseline-shift/.test(e.attrs.style ?? ''))) continue;
    let size = own;
    for (let p = e.parent; size === null && p; p = p.parent) size = ownSize(p, rules);
    size = round((size ?? 16) * scaleOf(e));
    if (size < smallest) found.set(size, [...(found.get(size) ?? []), words(e.text)]);
  }
  return [...found].map(([size, texts]) => `text of ${size} px, at least ${smallest}: "${texts[0].slice(0, 40)}"${texts.length > 1 ? ` and ${texts.length - 1} more` : ''}`);
}

export const hasText = (list) => list.some((e) => e.tag === 'text' && e.text.trim());

// The drawing without its words: what a translation has to share with the figure it translates.
const TEXT = new Set(['title', 'desc', 'text', 'tspan', 'textPath', 'style']);
const SKIP = new Set(['id', 'aria-labelledby', 'aria-label', 'lang', 'xml:lang', 'xml:space']);
const shape = (e) => `<${e.tag}${Object.entries(e.attrs).filter(([k]) => !SKIP.has(k)).map(([k, v]) => ` ${k}="${words(v).replace(/#[\w-]+(?=\))/g, '#')}"`).sort().join('')}>`;
const drawing = (list) => list.filter((e) => !TEXT.has(e.tag) && e.tag !== 'svg').map(shape);
const css = (list) => words(list.filter((e) => e.tag === 'style').map((e) => e.text).join(' ').replace(/\/\*[\s\S]*?\*\//g, ''));
const labels = (list) => list.filter((e) => e.tag === 'text' && e.text.trim());
// Two shapes from the place where they part.
function apart(a, b) {
  let i = 0;
  while (a[i] === b[i]) i++;
  const from = Math.max(0, a.lastIndexOf(' ', i));
  const cut = (s) => `${from ? `${s.match(/^<\S+/)[0]} ...` : ''}${s.slice(from, from + 60)}${s.length > from + 60 ? '...' : ''}`;
  return `${cut(a)} here, ${cut(b)} there`;
}

// The numbers in the labels, also when a translation writes 0,5 for 0.5 or splits a label over two lines.
const numbers = (list) => labels(list).flatMap((e) => words(e.text).replace(/(\d),(?=\d)/g, '$1.').match(/\d+(\.\d+)?/g) ?? []).sort();
// The shape without its place and size.
const still = (s) => s.replace(/ (d|points|transform|[cr]?[xy][12]?|r|width|height)="[^"]*"/g, (m, name) => ` ${name}="${m.slice(name.length + 3, -1).replace(/-?[\d.]+(e-?\d+)?/gi, '0')}"`);

// What differs between a figure and its translation, apart from the words. A part that only moved is a warning:
// a longer word can need the room.
export function twinIssues(list, partner, partnerName) {
  const issues = [], warnings = [];
  const root = list.find((e) => e.tag === 'svg'), other = partner.find((e) => e.tag === 'svg');
  for (const name of ['width', 'height', 'viewBox', 'data-phone']) {
    if (root?.attrs[name] !== other?.attrs[name]) issues.push(`${name} differs from ${partnerName} (${root?.attrs[name] ?? 'none'} vs ${other?.attrs[name] ?? 'none'})`);
  }
  const a = drawing(list), b = drawing(partner);
  if (a.length !== b.length) {
    issues.push(`has ${a.length} shapes and groups, ${partnerName} has ${b.length}: a change was made in one of the two`);
  } else {
    const differ = a.flatMap((s, i) => (s === b[i] ? [] : [i]));
    const report = (to, at, what) => at.length && to.push(`${what} ${partnerName} in ${at.length} place${at.length > 1 ? 's' : ''}: ${apart(a[at[0]], b[at[0]])}`);
    report(issues, differ.filter((i) => still(a[i]) !== still(b[i])), 'the drawing differs from');
    report(warnings, differ.filter((i) => still(a[i]) === still(b[i])), 'parts have another place or size than in');
  }
  if (css(list) !== css(partner)) issues.push(`the <style> differs from ${partnerName}`);
  const [m, n] = [numbers(list), numbers(partner)];
  const only = (x, y) => { const rest = [...y]; return x.filter((v) => { const i = rest.indexOf(v); if (i >= 0) rest.splice(i, 1); return i < 0; }); };
  if (m.join() !== n.join()) warnings.push(`the numbers in the labels differ from ${partnerName}: ${only(m, n).join(', ') || 'none'} here, ${only(n, m).join(', ') || 'none'} there`);
  const desc = (l) => words(l.find((e) => e.tag === 'desc')?.text ?? '');
  if (desc(list) && desc(list) === desc(partner)) issues.push(`<desc> is not translated: it is the same as in ${partnerName}`);
  return { issues, warnings };
}

// The figures a page shows, with their line. Comments and code are left out, but keep their lines.
export function figuresIn(page, folder) {
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  const text = page.replace(/<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}|^( *)(```+|~~~+)[\s\S]*?^ *\2/gm, blank);
  const at = new RegExp(`(?:^|[/"'(\\s])${folder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/([\\w./-]+?)\\.svg`, 'gm');
  return [...text.matchAll(at)].map((m) => ({ name: m[1], line: text.slice(0, m.index + 1).split('\n').length }));
}

// figures: Map from the name of a figure (without .svg) to whether it has text. langs: all languages; the first file has no ending.
export function pageIssues(page, { lang, langs, figures, folder }) {
  const ends = langs.filter((l) => l !== 'en').map((l) => `_${l}`);
  const mine = lang === 'en' ? '' : `_${lang}`;
  const issues = [];
  for (const { name, line } of figuresIn(page, folder)) {
    const end = ends.find((s) => name.endsWith(s)) ?? '';
    const right = name.slice(0, name.length - end.length) + mine;
    if (!figures.has(name)) issues.push({ line, text: `shows ${name}.svg, which does not exist` });
    else if (end === mine) continue;
    else if (figures.has(right)) issues.push({ line, text: `shows ${name}.svg; the ${lang} version is ${right}.svg` });
    else if (figures.get(name)) issues.push({ line, text: `shows ${name}.svg, which has no ${lang} version (${right}.svg)` });
  }
  return issues;
}
