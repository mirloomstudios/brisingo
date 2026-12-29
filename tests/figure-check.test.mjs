// The rules of check-figures for text, translations and pages, and what render-figures measures in the drawing.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { figuresIn, smallText, twinIssues } from '../figure/rules.mjs';
import { elements } from '../figure/svg.mjs';
import { project } from './project.mjs';

const small = (body) => smallText(elements(`<svg>${body}</svg>`), 12);
const twin = (nl, en) => twinIssues(elements(nl), elements(en), 'a.svg');

test('the reader keeps the tree, the entities and the comments apart', () => {
  const list = elements('<?xml version="1.0"?><svg a=\'1 > 0\'><!-- <text>no</text> --><g><path d="M0 0"/><text x="1">a &amp; b<tspan>&#178;</tspan></text></g><line/></svg>');
  assert.deepEqual(list.map((e) => e.tag), ['svg', 'g', 'path', 'text', 'tspan', 'line']);
  assert.equal(list[3].text, 'a & b²');
  assert.equal(list[0].attrs.a, '1 > 0');
  assert.equal(list[5].parent, list[0]);
});

test('small text is found wherever its size comes from', () => {
  assert.match(small('<text font-size="11">tiny</text><text font-size="11">more</text>')[0], /11 px, at least 12: "tiny" and 1 more/);
  assert.equal(small('<g font-size="10"><text>in a group</text></g>').length, 1);
  assert.equal(small('<style>.s { font-size: 9px; }</style><text class="s" font-size="14">by a class</text>').length, 1);
  assert.equal(small('<text style="font-size:8px" font-size="14">by a style</text>').length, 1);
  assert.equal(small('<g transform="scale(0.5)"><text font-size="14">scaled</text></g>').length, 1);
  assert.equal(small('<text font-size="14">a<tspan font-size="9">b</tspan></text>').length, 1);
  assert.deepEqual(small('<text font-size="12">E<tspan font-size="9" dy="4">1</tspan></text><text>no size is 16</text>'), []);
});

test('a translation may change words, not the drawing', () => {
  const svg = (words, { r = 5, desc = words, phone = '0 0 1 1', extra = '' } = {}) => `<svg width="9" data-phone="${phone}"><title id="${words}">t</title><desc>${desc}</desc><circle id="${words}" r="${r}"/>${extra}<text>${words}</text></svg>`;
  const en = svg('one 0.5');
  assert.deepEqual(twin(svg('een 0,5'), en), { issues: [], warnings: [] }, 'a comma in a number is fine');
  assert.match(twin(svg('een 0,5', { extra: '<line/>' }), en).issues[0], /has 2 shapes and groups, a\.svg has 1/);
  assert.match(twin(svg('een 0,5', { extra: '<line stroke="#111111"/>' }), svg('one 0.5', { extra: '<line stroke="#222222"/>' })).issues[0], /drawing differs from a\.svg in 1 place: .*#111111.* here, .*#222222.* there/);
  const moved = twin(svg('een 0,5', { r: 6 }), en);
  assert.deepEqual(moved.issues, []);
  assert.match(moved.warnings[0], /another place or size/);
  assert.match(twin(svg('een 0,7'), en).warnings[0], /numbers .*: 0\.7 here, 0\.5 there/);
  assert.match(twin(svg('een 0,5', { phone: '0 0 2 2' }), en).issues[0], /data-phone differs/);
  assert.match(twin(svg('een 0,5', { desc: 'one 0.5' }), en).issues[0], /<desc> is not translated/);
});

test('the figures of a page are found with their line, not in comments or code', () => {
  const page = '# T\n<!-- /figures/no.svg -->\n<img src="/figures/a.svg"/>\n```\n/figures/no.svg\n```\n![x](../figures/sub/b_nl.svg)\n/myfigures/no.svg';
  assert.deepEqual(figuresIn(page, 'figures'), [{ name: 'a', line: 3 }, { name: 'sub/b_nl', line: 7 }]);
});

let trial;
before(() => { trial = project(); });
after(() => trial?.remove());
const at = (...p) => join(trial.dir, ...p);

test('each page shows the figures in its own language', () => {
  assert.equal(trial.run('template', 'use', 'static-figure', 'pair').status, 0);
  const en = readFileSync(at('labs', 'figure', 'drafts', 'pair.svg'), 'utf8');
  const figures = at('static', 'figures');
  mkdirSync(figures, { recursive: true });
  writeFileSync(join(figures, 'pair.svg'), en);
  writeFileSync(join(figures, 'pair_nl.svg'), en.replace(/(<desc[^>]*>)[^<]*/, '$1In het Nederlands'));
  writeFileSync(join(figures, 'alone.svg'), en);
  const page = (l, name) => writeFileSync(at('lessons', l, 'one.md'), `Text\n<img src="/figures/${name}.svg" />\n`);
  page('en', 'pair');
  page('nl', 'pair_nl');
  const good = trial.run('check-figures');
  assert.equal(good.status, 0, good.out);
  assert.match(good.out, /and 2 pages, 0 errors, 0 warnings/);
  for (const [l, name, says] of [
    ['nl', 'pair', /lessons\/nl\/one\.md:2: shows pair\.svg; the nl version is pair_nl\.svg/],
    ['nl', 'alone', /shows alone\.svg, which has no nl version/],
    ['nl', 'gone', /shows gone\.svg, which does not exist/],
    ['en', 'pair_nl', /lessons\/en\/one\.md:2: shows pair_nl\.svg; the en version is pair\.svg/],
  ]) {
    page(l, name);
    const { status, out } = trial.run('check-figures');
    assert.equal(status, 1, out);
    assert.match(out, says);
    page(l, l === 'en' ? 'pair' : 'pair_nl');
  }
});

test('render-figures finds text that is cut off, on other text or on a line', () => {
  const figure = (name, body) => {
    const file = at('labs', 'figure', 'drafts', `${name}.svg`);
    writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100" viewBox="0 0 300 100" font-family="Inter, sans-serif" font-size="16">${body}</svg>`);
    const r = trial.run('render-figures', name);
    rmSync(file);
    return r;
  };
  const cut = figure('cut', '<text x="280" y="50">too long</text>');
  assert.equal(cut.status, 1, cut.out);
  assert.match(cut.out, /ERROR cut: text "too long" runs out of the figure/);
  const bad = figure('bad', `<text x="10" y="20">under</text><text x="20" y="20">over</text>
    <path d="M10 46 C40 40 60 50 90 46" stroke="black" fill="none"/><text x="20" y="50">curve</text>
    <text x="100" y="50" transform="rotate(-90 100 50)">side</text><line x1="96" y1="0" x2="96" y2="100" stroke="black"/>`);
  assert.equal(bad.status, 0, bad.out);
  assert.match(bad.out, /texts "under" and "over" overlap/);
  assert.match(bad.out, /text "curve" is on a line \(<path>/);
  assert.match(bad.out, /text "side" is on a line \(<line>/);
  assert.match(bad.out, /1 figures, 0 errors, 3 warnings/);
  // Close by, faint, hidden behind a box, invisible, or around the text: nothing to say.
  const good = figure('good', `<text x="10" y="20">above</text><line x1="10" y1="26" x2="90" y2="26" stroke="black"/>
    <line x1="10" y1="45" x2="90" y2="45" stroke="black" stroke-opacity="0.2"/><text x="20" y="50">faint</text>
    <line x1="100" y1="45" x2="190" y2="45" stroke="black"/><rect x="110" y="30" width="70" height="30" fill="white"/><text x="120" y="50">boxed</text>
    <circle cx="240" cy="50" r="30" fill="none" stroke="black"/><text x="240" y="55" text-anchor="middle">in</text><text x="240" y="55" opacity="0">hidden</text>`);
  assert.match(good.out, /1 figures, 0 errors, 0 warnings/, good.out);
});

test('the starter figures have no text on a line', () => {
  for (const [t, name] of [['static-figure', 's'], ['states-and-arrows', 't'], ['axes', 'u'], ['panels', 'v'], ['figure-animated', 'w-animated']]) assert.equal(trial.run('template', 'use', t, name).status, 0);
  const { status, out } = trial.run('render-figures', 's', 't', 'u', 'v', 'w-animated');
  assert.equal(status, 0, out);
  assert.match(out, /5 figures, 0 errors, 0 warnings/);
});
