// The parts of a sim that need no browser: input, transitions, the contract and the sample's physics.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { cases, simIssues } from '../sim/contract.mjs';
import { loadSims } from '../sim/load.mjs';
import { TOOL } from './project.mjs';

const sample = join(TOOL, 'sim', 'templates', 'sim.js');
const { SIMS, Sim, Kit } = loadSims([sample]);
const sim = SIMS.__NAME__;
const tokens = JSON.parse(readFileSync(join(TOOL, 'assets', 'visual-tokens.json'), 'utf8'));
const plain = (v) => JSON.parse(JSON.stringify(v)); // objects from the sim's own context have other prototypes
const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);

test('input is clamped, and nonsense becomes the default', () => {
  const damping = (v) => Sim.values(sim, { damping: v }).damping;
  assert.equal(damping(9), 2);
  assert.equal(damping(-1), 0);
  assert.equal(damping('0.5'), 0.5);
  assert.equal(damping(0.123), 0.123, 'finer than the slider step is allowed');
  for (const bad of [undefined, null, '', 'x', NaN, true]) assert.equal(damping(bad), 0.2);
  assert.equal(Sim.values(sim, { start: 'fly' }).start, 'release');
  assert.deepEqual(plain(Sim.values(sim)), { damping: 0.2, start: 'release' });
});

test('a transition moves numbers, and switches names and lists of another length', () => {
  const a = { n: 0, name: 'a', list: [0, 10], other: [1], deep: { v: 2 } };
  const b = { n: 4, name: 'b', list: [2, 20], other: [1, 2], deep: { v: 4 }, extra: 7 };
  assert.deepEqual(plain(Sim.between(a, b, 0.5)), { n: 2, name: 'b', list: [1, 15], other: [1, 2], deep: { v: 3 }, extra: 7 });
  assert.equal(Sim.between(a, b, 1), b);
});

test('a change of phase does not slide', () => {
  const a = { phase: 'whole', n: 0 }, b = { phase: 'broken', n: 4 };
  assert.equal(Sim.between(a, b, 0.01), b);
});

test('numbers on screen have a real minus sign, and no minus zero', () => {
  assert.equal(Kit.num(-0.5, 1), '\u22120.5');
  assert.equal(Kit.num(-0.01, 1), '0.0');
  assert.equal(Kit.num(3), '3');
});

test('a slider writes its value with the unit, or as the sim says', () => {
  const [damping] = sim.params;
  assert.equal(Sim.format({ ...damping, step: 0.05, unit: 'fm' }, 0.4), '0.40 fm');
  assert.equal(Sim.format({ ...damping, format: (v, tr) => tr({ en: 'half', nl: 'de helft' }) }, 0.5, Sim.tr('nl')), 'de helft');
});

test('the sample obeys its equation of motion', () => {
  // x'' = -2 z w x' - w^2 x, integrated step by step (RK4) from the sample's own start.
  const w = 2 * Math.PI, steps = 20;
  for (const start of ['release', 'push']) for (const damping of [0, 0.2, 0.7, 1, 1.5, 2]) {
    const { t, x } = Sim.compute(sim, { damping, start });
    const f = ([p, v]) => [v, -2 * damping * w * v - w * w * p];
    const go = (s, d, k) => [s[0] + d * k[0], s[1] + d * k[1]];
    let s = start === 'release' ? [1, 0] : [0, w];
    near(x[0], s[0], 1e-12);
    for (let i = 1; i < t.length; i++) {
      const h = (t[i] - t[i - 1]) / steps;
      for (let n = 0; n < steps; n++) {
        const a = f(s), b = f(go(s, h / 2, a)), c = f(go(s, h / 2, b)), d = f(go(s, h, c));
        s = s.map((q, m) => q + (h / 6) * (a[m] + 2 * b[m] + 2 * c[m] + d[m]));
      }
      near(x[i], s[0], 1e-6);
    }
  }
});

test('the sample is continuous through critical damping', () => {
  const x = (damping) => Sim.compute(sim, { damping }).x;
  const [below, at, above] = [0.99999, 1, 1.00001].map(x);
  at.forEach((v, i) => { near(below[i], v, 1e-4); near(above[i], v, 1e-4); });
});

test('the sample never settles without damping, for both starts', () => {
  for (const start of ['release', 'push']) assert.equal(Sim.compute(sim, { damping: 0, start }).settled, undefined);
});

test('cases: the default, both ends of a slider, every option', () => {
  assert.deepEqual(cases(sim).map((c) => c.name), ['default', 'damping = 0', 'damping = 2', 'start = push']);
  assert.deepEqual(cases({ params: [{ id: 'a', type: 'range', min: 0, max: 4, step: 1, default: 0, unit: 'm' }] }).map((c) => c.name), ['default', 'a = 2 m', 'a = 4 m']);
});

const issues = (change) => simIssues({ id: '__NAME__', sim: { ...sim, ...change }, Sim, langs: ['en', 'nl'], colors: tokens.colors });
const says = (change, pattern) => assert.match(issues(change).join('\n'), pattern);

test('the sample keeps the contract', () => assert.deepEqual(issues({}), []));

test('the contract finds mistakes', () => {
  const [damping, start] = sim.params;
  says({ draw: undefined }, /draw\(\) is missing/);
  says({ params: [{ ...damping, format: () => undefined }] }, /format gives no text/);
  says({ size: [720] }, /size must be/);
  says({ params: [{ ...damping, label: { en: 'Damping' } }] }, /no "nl" text/);
  says({ params: [{ ...damping, default: 3 }] }, /a default between them/);
  says({ params: [{ ...damping, default: 0.21 }] }, /cannot stand on its default/);
  says({ params: [{ ...start, default: 'fly' }] }, /not one of the options/);
  says({ compute: () => ({ n: NaN }) }, /result\.n is NaN/);
  says({ compute: () => ({ n: null }) }, /leave the key out/);
  says({ compute: () => ({ c: '#ff0000' }) }, /is a colour/);
  says({ compute: () => ({ n: Math.random() }) }, /another result the second time/);
  says({ compute: (p) => { p.damping = 1; return {}; } }, /read only|read-only|Cannot assign/);
  says({ readout: () => [{ label: 'a', value: 'b', color: 'pink' }] }, /not a token name/);
  says({ describe: () => '' }, /describe is empty/);
});

test('the dark colours have the names of the light ones and stand out on the dark page', () => {
  assert.deepEqual(Object.keys(tokens.colorsDark), Object.keys(tokens.colors));
  const light = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  // paper is text on a filled shape, so it has to stand out on the colours instead of on the page.
  const { paper, ...drawn } = tokens.colorsDark;
  assert.equal(paper, tokens.page.darkBackground);
  for (const [name, hex] of Object.entries(drawn)) assert.ok((light(hex) + 0.05) / (light(tokens.page.darkBackground) + 0.05) >= 4.5, name);
});
