// A starter figure passes the figure check before anybody changes it, in the default look and in every ready-made style.
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { project } from './project.mjs';

let trial;
before(() => { trial = project(); });
after(() => trial?.remove());

for (const style of ['', 'harbour', 'plum', 'sand']) test(`starter figures are right from the start: ${style || 'default look'}`, () => {
  if (style) assert.equal(trial.run('style', 'use', style, '--force').status, 0);
  const names = [...trial.run('template', 'list').out.matchAll(/^ {2}figure +(\S+)/gm)].map((m) => m[1]);
  assert.ok(names.length >= 5, 'the list of templates has the starter figures');
  // An animated figure needs a name that ends in -animated.
  for (const name of names) assert.equal(trial.run('template', 'use', name, name === 'figure-animated' ? 'my-animated' : `my-${name}`, '--force').status, 0);
  const drafts = join(trial.dir, 'labs', 'figure', 'drafts');
  const { status, out } = trial.run('check-figures', ...readdirSync(drafts).map((f) => join(drafts, f)));
  assert.equal(status, 0, out);
});

test('a starter gets its name and no text below the smallest size of the project', () => {
  const file = join(trial.dir, JSON.parse(readFileSync(join(trial.dir, 'labs.config.json'), 'utf8')).paths.tokens);
  const tokens = JSON.parse(readFileSync(file, 'utf8'));
  tokens.font.size = { title: [16, 18], panelTitle: 15, label: [14, 16], secondary: [14, 15] };
  writeFileSync(file, JSON.stringify(tokens));
  const drafts = join(trial.dir, 'labs', 'figure', 'drafts');
  for (const name of ['static-figure', 'figure-animated', 'states-and-arrows', 'axes', 'panels']) {
    const to = name === 'figure-animated' ? 'big-animated' : `big-${name}`;
    assert.equal(trial.run('template', 'use', name, to).status, 0);
    const svg = readFileSync(join(drafts, `${to}.svg`), 'utf8');
    assert.doesNotMatch(svg, /TEMPLATE|__NAME__/);
    for (const [, size] of svg.matchAll(/font-size="([\d.]+)"/g)) assert.ok(Number(size) >= 14, `${name} has text of ${size} px`);
  }
  assert.match(readFileSync(join(drafts, 'big-static-figure.svg'), 'utf8'), /aria-labelledby="big-static-figure-title big-static-figure-desc"/);
  const { status, out } = trial.run('check-figures', ...readdirSync(drafts).filter((f) => f.startsWith('big-')).map((f) => join(drafts, f)));
  assert.equal(status, 0, out);
});

test('an ejected template still takes the new name', () => {
  for (const [template, to, find] of [['static-figure', 'own', /own-title/], ['sim', 'own-sim', /SIMS\['own-sim'\]/]]) {
    assert.equal(trial.run('template', 'eject', template, '--force').status, 0);
    assert.equal(trial.run('template', 'use', template, to).status, 0);
    const made = template === 'sim' ? trial.draft(to) : join(trial.dir, 'labs', 'figure', 'drafts', `${to}.svg`);
    assert.match(readFileSync(made, 'utf8'), find);
  }
});

test('render-figures takes the Dutch figure along and drops old pictures', () => {
  const figures = join(trial.dir, 'static', 'figures'), out = join(trial.dir, 'labs', 'figure', 'out');
  for (const f of ['pair.svg', 'pair_nl.svg']) copyFileSync(join(trial.dir, 'labs', 'figure', 'drafts', 'own.svg'), join(figures, f));
  const first = trial.run('render-figures', 'pair');
  assert.equal(first.status, 0, first.out);
  assert.ok(existsSync(join(out, 'pair.png')) && existsSync(join(out, 'pair_nl.png')), first.out);
  writeFileSync(join(out, 'pair.reduced.png'), 'old');
  const second = trial.run('render-figures', 'pair', 'pair_nl');
  assert.equal(second.status, 0, second.out);
  assert.equal(second.out.match(/\.png$/gm).length, 2, 'each file once');
  assert.ok(!existsSync(join(out, 'pair.reduced.png')));
});
