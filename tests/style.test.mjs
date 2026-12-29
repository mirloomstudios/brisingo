// The ready-made styles, the style commands and the figures for dark pages.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { TITLES, checkStyle, contrast, distance } from '../style.mjs';
import { TOOL, project } from './project.mjs';

const read = (f) => readFileSync(f, 'utf8');
const NAMES = ['harbour', 'plum', 'sand'];
const tokens = (name) => JSON.parse(read(join(TOOL, 'styles', name, 'visual-tokens.json')));
let p;
before(() => { p = project(); });
after(() => p.remove());

test('the ready-made styles keep every rule, and the same colour names with the same meaning', () => {
  assert.deepEqual(readdirSync(join(TOOL, 'styles')).filter((f) => !f.includes('.')), NAMES);
  const first = tokens('harbour');
  for (const n of NAMES) {
    const t = tokens(n), { errors, warnings } = checkStyle(t);
    assert.deepEqual([...errors, ...warnings], [], n);
    assert.deepEqual(t.meaning, first.meaning, n);
    assert.equal(t.page.darkFilter, undefined, `${n} has real dark colours`);
  }
  assert.deepEqual(NAMES.map((n) => tokens(n).shape.title).sort(), [...TITLES].sort());
  assert.deepEqual(checkStyle(JSON.parse(read(join(TOOL, 'assets', 'visual-tokens.json')))).errors, []);
});

test('contrast and distance are measured right', () => {
  assert.equal(contrast('#000000', '#ffffff').toFixed(2), '21.00');
  assert.equal(contrast('#777777', '#ffffff').toFixed(2), '4.48');
  const red = '#b03030', green = '#4f6b1c';
  assert.ok(distance(red, green, 'people who see little green') < distance(red, green) / 2);
});

test('style check finds mistakes', () => {
  const bad = (change) => { const t = tokens('plum'); change(t); return checkStyle(t).errors.join('\n'); };
  assert.match(bad((t) => { t.colors.warm = '#f3d9c0'; }), /light warm #f3d9c0 has a contrast/);
  assert.match(bad((t) => { delete t.colorsDark.rose; }), /"rose" must be in colors and in colorsDark/);
  assert.match(bad((t) => { t.colors.cool = t.colors.accent; }), /accent and cool look alike/);
  assert.match(bad((t) => { t.ink = '#000000'; }), /must be the same/);
  assert.match(bad((t) => { t.shape = { corner: 90, line: 9, title: 'x' }; }), /corner[\s\S]*line[\s\S]*title/);
  assert.match(bad((t) => { t.page.lightBackground = 'white'; }), /lightBackground/);
  const warn = (change) => { const x = tokens('plum'); change(x); return checkStyle(x).warnings.join('\n'); };
  assert.match(warn((x) => { x.colorsDark.paper = x.colors.paper; }), /dark paper #fbf5fa is hard to read on a shape filled with .*accent \(1\.8\)/);
  assert.match(warn((x) => { x.opacity.secondaryText = 0.4; }), /light secondary text has a contrast of [\s\S]*dark secondary text/);
  assert.match(warn((x) => { x.font.size.secondary = [8, 12]; }), /below 12 px: secondary/);
  assert.match(warn((x) => { x.page.darkBackground = '#000000'; }), /darkBackground is pure black/);
  assert.match(warn((x) => { x.meaning.warm = 'x'.repeat(65); }), /too long for the sample \(64 letters\): warm/);
  const file = join(p.dir, 'bad.json');
  writeFileSync(file, JSON.stringify({ ...tokens('plum'), ink: '#000000' }));
  assert.equal(p.run('style', 'check', file).status, 1);
});

test('style use gives a project the look: tokens, font, site file and templates', () => {
  const file = join(p.dir, 'labs', 'visual-tokens.json');
  const start = JSON.parse(read(file));
  writeFileSync(file, JSON.stringify({ ...start, figure: { width: 640, except: [] } })); // a rule of the project, not of the look
  assert.equal(p.run('style', 'use', 'plum').status, 0);
  const now = JSON.parse(read(file));
  assert.equal(now.colors.accent, tokens('plum').colors.accent);
  assert.equal(now.figure.width, 640);
  assert.match(JSON.parse(read(join(p.dir, 'labs.config.json'))).paths.font, /^labs\/fonts\/Atkinson.*woff2$/);
  assert.ok(existsSync(join(p.dir, 'labs', 'fonts', 'OFL-Atkinson-Hyperlegible-Next.txt')));
  assert.match(read(join(p.dir, 'static', 'visual-core', 'style.js')), /window\.STYLE = \{"corner":18.*"soft":0\.75/);
  assert.equal(p.run('style', 'check').status, 0);
  assert.equal(p.run('sync-assets', '--check').status, 0);

  assert.equal(p.run('style', 'use', 'harbour').status, 0, 'an unchanged style can be replaced');
  assert.equal(JSON.parse(read(join(p.dir, 'labs.config.json'))).paths.font, undefined, 'back to the font of the package');
  assert.equal(p.run('style', 'use', 'plum').status, 0);
  writeFileSync(file, JSON.stringify({ ...now, figure: start.figure }));

  assert.equal(p.run('template', 'use', 'static-figure', 'fig').status, 0);
  const fig = read(join(p.dir, 'labs', 'figure', 'drafts', 'fig.svg'));
  assert.match(fig, /color="#34203a"/);
  assert.match(fig, /font-family="Atkinson Hyperlegible Next, sans-serif"/);
  assert.match(fig, /stroke-width="2.5"/);
  assert.doesNotMatch(fig, /#0d7377|Inter/);
  const check = p.run('check-figures', join(p.dir, 'labs', 'figure', 'drafts', 'fig.svg'));
  assert.equal(check.status, 0, check.out);
});

test('a look that was changed by hand is only replaced with --force', () => {
  const file = join(p.dir, 'labs', 'visual-tokens.json');
  const t = JSON.parse(read(file));
  t.colors.accent = '#7a1f6a';
  writeFileSync(file, JSON.stringify(t));
  const refused = p.run('style', 'use', 'sand');
  assert.equal(refused.status, 1);
  assert.match(refused.out, /was changed for this project/);
  assert.equal(JSON.parse(read(file)).colors.accent, '#7a1f6a');
  assert.equal(p.run('style', 'use', 'sand', '--force').status, 0);
  assert.equal(p.run('style', 'use', 'velvet').status, 1);
});

test('style use takes a folder, for a style of another project', () => {
  const mine = join(p.dir, 'mine');
  cpSync(join(TOOL, 'styles', 'plum'), mine, { recursive: true });
  const t = tokens('plum');
  t.colors.accent = '#8a2a7a';
  writeFileSync(join(mine, 'visual-tokens.json'), JSON.stringify(t));
  assert.equal(p.run('style', 'check', 'mine').status, 0);
  assert.equal(p.run('style', 'use', 'mine').status, 0);
  assert.equal(JSON.parse(read(join(p.dir, 'labs', 'visual-tokens.json'))).colors.accent, '#8a2a7a');
  assert.equal(p.run('style', 'use', 'sand', '--force').status, 0);
});

test('style try makes one picture and changes nothing in the project', () => {
  const out = join(p.dir, 'labs', 'figure', 'out');
  const list = () => readdirSync(p.dir, { recursive: true }).filter((f) => !/node_modules|[\\/]out/.test(f)).sort();
  const before = list();
  const r = p.run('style', 'try', '.', 'harbour');
  assert.equal(r.status, 0, r.out);
  const png = readFileSync(join(out, 'style-try.png'));
  assert.equal(png.readUInt32BE(16), 2016, 'two styles side by side');
  assert.ok(!existsSync(join(out, 'style-try')));
  assert.deepEqual(list(), before);
  const none = p.run('style', 'try', 'velvet');
  assert.equal(none.status, 1);
  assert.match(none.out, /No style "velvet"/);
});

test('site-figures writes a light and a dark file with the font, and cleans up', () => {
  const { colors, colorsDark } = tokens('sand');
  const figures = join(p.dir, 'static', 'figures'), out = `${figures}-site`;
  const svg = (text) => `<svg xmlns="http://www.w3.org/2000/svg" color="${colors.ink}">${text}<path stroke="${colors.accent}"/></svg>`;
  writeFileSync(join(figures, 'a.svg'), svg('<text fill="currentColor">hi</text>'));
  writeFileSync(join(figures, 'b.svg'), svg(''));
  assert.equal(p.run('site-figures', '--check').status, 1);
  assert.equal(p.run('site-figures').status, 0);
  assert.deepEqual(readdirSync(out).sort(), ['a.dark.svg', 'a.light.svg', 'b.dark.svg', 'b.light.svg']);
  const dark = read(join(out, 'a.dark.svg'));
  assert.ok(dark.includes(`color="${colorsDark.ink}"`) && dark.includes(`stroke="${colorsDark.accent}"`));
  assert.match(dark, /@font-face \{ font-family: 'STIX Two Text'/);
  assert.doesNotMatch(read(join(out, 'b.light.svg')), /@font-face/);
  assert.equal(p.run('site-figures', '--check').status, 0);
  rmSync(join(figures, 'b.svg'));
  writeFileSync(join(out, 'mine.svg'), svg(''));
  assert.equal(p.run('site-figures').status, 0);
  assert.deepEqual(readdirSync(out).sort(), ['a.dark.svg', 'a.light.svg', 'mine.svg'], 'a file of the user stays');
});
