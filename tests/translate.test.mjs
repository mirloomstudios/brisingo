// One drawing, more languages: the words of a figure in a file of their own.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { isMade, translate, wordList, wordsFrom } from '../figure/words.mjs';
import { project } from './project.mjs';

const at = { name: 'a', lang: 'nl' };
const svg = (body) => `<svg width="9">\n  <title id="t">Title</title>\n  <desc id="d">What it shows</desc>\n  ${body}\n</svg>\n`;
const said = (text) => ({ title: 'Titel', desc: 'Wat het toont', text });

test('the words go into the same drawing', () => {
  const source = svg(`<!-- a note -->
  <text x="1" y="2">past &amp; future</text><text x="5">0.5</text><text x="6">0.7</text>
  <text x="3">mass</text><text x="4">mass</text><circle r="3"/><text x="7">a wave</text>
  <text x="8">E<tspan dy="4">kin</tspan></text>`);
  const { svg: out, issues } = translate(source, said({
    'past & future': { text: 'vroeger & < later', y: 9, 'text-anchor': 'end' },
    '0.5': '0,5', mass: 'massa', 'mass#2': 'M', 'a wave': null, 'E<tspan dy="4">kin</tspan>': 'E<tspan dy="4">bew</tspan>',
  }), at);
  assert.deepEqual(issues, []);
  assert.match(out, /<title id="t">Titel<\/title>/);
  assert.match(out, /<text x="1" y="9" text-anchor="end">vroeger &amp; &lt; later<\/text><text x="5">0,5<\/text><text x="6">0\.7<\/text>/);
  assert.match(out, /<text x="3">massa<\/text><text x="4">M<\/text><circle r="3"\/>\n/);
  assert.match(out, /E<tspan dy="4">bew<\/tspan>/);
  assert.doesNotMatch(out, /a note|a wave/);
  assert.ok(isMade(out) && !isMade(source));
  assert.equal(translate(source.replace(/\n/g, '\r\n'), said({ 'past & future': 'x', mass: 'x', 'a wave': 'x', 'E<tspan dy="4">kin</tspan>': 'x' }), at).svg.includes('\r'), false);
});

test('missing words and words without a label are named', () => {
  const source = svg('<text>oven</text><text>N</text><text>plate</text>');
  const { issues } = translate(source, { title: 'T', desc: '', text: { oven: 'oven', plate: '', plaet: 'plaat' } }, at);
  assert.deepEqual(issues, ['no nl words for desc, "plate"', 'the figure has no label "plaet"']);
  assert.deepEqual(wordList(source, { title: 'T', text: { oven: 'oven' } }), { title: 'T', desc: '', text: { oven: 'oven', plate: '' } });
});

test('the words of a hand-made translation come out, or the reason why not', () => {
  const nl = (body) => svg(body).replace('Title', 'Titel').replace('What it shows', 'Wat het toont');
  const source = svg('<circle r="3"/><text x="1">mass</text><text x="2">mass</text><text x="3">spin</text><text x="4" y="1">light is a</text><text x="4" y="2">wave</text>');
  const { said: words, issues } = wordsFrom(source, nl('<circle r="3"/><text x="1">massa</text><text x="9">massa</text><text x="3">spin</text><text x="4" y="1">lichtgolf</text>'), at);
  assert.deepEqual(issues, []);
  assert.deepEqual(words, said({ mass: 'massa', 'mass#2': { text: 'massa', x: 9 }, spin: 'spin', 'light is a': 'lichtgolf', wave: null }));
  assert.match(wordsFrom(svg('<circle r="3"/><text x="1">one</text>'), nl('<circle r="4"/><text x="1">een</text>'), at).issues[0], /another place or size/);
  assert.match(wordsFrom(svg('<text x="1">one</text>'), nl('<text x="1">een</text><text x="5">twee</text>'), at).issues[0], /"twee" is only in the translation/);
});

let trial;
before(() => { trial = project(); });
after(() => trial?.remove());

test('from a new figure to a checked translation', () => {
  const dir = join(trial.dir, 'static', 'figures');
  mkdirSync(dir, { recursive: true });
  assert.equal(trial.run('template', 'use', 'static-figure', 'fig').status, 0);
  const file = (f) => join(dir, f), read = (f) => readFileSync(file(f), 'utf8');
  writeFileSync(file('fig.svg'), readFileSync(join(trial.dir, 'labs', 'figure', 'drafts', 'fig.svg'), 'utf8'));

  assert.match(trial.run('translate-figures', 'fig').out, /has no fig\.nl\.json: run npx brisingo translate-figures --words fig/);
  const dry = trial.run('translate-figures', '--words', '--dry-run', 'fig');
  assert.match(dry.out, /would write/);
  assert.ok(!existsSync(file('fig.nl.json')));
  const start = trial.run('translate-figures', '--words', 'fig');
  assert.equal(start.status, 1);
  assert.match(start.out, /no nl words for title, desc/);
  assert.ok(!existsSync(file('fig_nl.svg')), 'nothing half translated');

  const list = JSON.parse(read('fig.nl.json'));
  const full = { title: 'Titel', desc: 'Omschrijving', text: Object.fromEntries(Object.keys(list.text).map((k) => [k, 'woord'])) };
  writeFileSync(file('fig.nl.json'), JSON.stringify(full));
  assert.match(trial.run('check-figures').out, /fig\.svg: fig_nl\.svg is out of date/);
  assert.equal(trial.run('translate-figures').status, 0);
  assert.match(read('fig_nl.svg'), />woord</);
  const good = trial.run('check-figures');
  assert.equal(good.status, 0, good.out);

  writeFileSync(file('fig.svg'), read('fig.svg').replace('</svg>', '<line x1="1" x2="2" y1="1" y2="1" stroke="currentColor"/></svg>'));
  assert.equal(trial.run('check-figures').status, 1);
  assert.match(trial.run('render-figures', 'fig').out, /WARN  fig: fig_nl\.svg is out of date/);
  assert.equal(trial.run('translate-figures', 'fig').status, 0);
  assert.equal(trial.run('check-figures').status, 0);

  // A drawing made by hand is not lost.
  const hand = read('fig_nl.svg').replace(/<!--.*?-->/, '').replace('x1="1" x2="2"', 'x1="1" x2="3"');
  writeFileSync(file('fig_nl.svg'), hand);
  assert.match(trial.run('translate-figures', 'fig').out, /was drawn by hand and differs/);
  assert.equal(read('fig_nl.svg'), hand);
  rmSync(file('fig.nl.json'));
  assert.match(trial.run('translate-figures', '--words', 'fig').out, /stays a drawing of its own/);
  assert.ok(!existsSync(file('fig.nl.json')));
  writeFileSync(file('gone.nl.json'), '{}');
  assert.match(trial.run('check-figures').out, /gone\.nl\.json: there is no figure for these words/);
});
