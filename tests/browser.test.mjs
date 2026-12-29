// The parts that draw: Sim.mount in a real page, and the commands in a new project.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright-core';
import { CORE_FILES } from '../sim/load.mjs';
import { project, TOOL } from './project.mjs';

const tokens = JSON.parse(readFileSync(join(TOOL, 'assets', 'visual-tokens.json'), 'utf8'));
// A plain sim to watch: a dot at x, and a phase that changes at 5.
const DOT = `SIMS.dot = {
  size: [400, 100], narrow: [200, 100],
  params: [{ id: 'x', type: 'range', min: 0, max: 10, step: 1, default: 0, label: 'x' }],
  compute: ({ x }) => ({ x, phase: x < 5 ? 'near' : 'far' }),
  readout: (r) => [{ label: 'x', value: String(r.x) }],
  describe: (r) => 'The dot is at ' + r.x,
  setup(S) { S.dot = S.add('circle', { r: 5, cy: 50, fill: S.C.accent }); S.dot.dataset.w = S.size[0]; },
  draw(S, r) { S.dot.setAttribute('cx', r.x); (window.drawn ??= []).push(r.x); },
};`;

let browser, trial;
before(async () => {
  for (const channel of [process.env.PW_CHANNEL, 'msedge', 'chrome'].filter(Boolean)) {
    try { browser = await chromium.launch({ channel }); break; } catch { /* try the next browser */ }
  }
  assert.ok(browser, 'these tests need Microsoft Edge or Google Chrome');
  trial = project();
});
after(async () => { await browser?.close(); trial?.remove(); });

async function dotPage(options = {}) {
  const page = await browser.newPage({ viewport: { width: 800, height: 400 }, ...options });
  await page.setContent('<div id="host" style="width:600px"></div>');
  for (const path of CORE_FILES) await page.addScriptTag({ path });
  await page.addScriptTag({ content: DOT });
  await page.evaluate((colors) => { window.sim = Sim.mount(document.getElementById('host'), 'dot', { colors }); }, tokens.colors);
  const cx = () => page.locator('circle').getAttribute('cx');
  return { page, cx };
}

test('set returns the new state at once and moves the drawing there', async () => {
  const { page, cx } = await dotPage();
  const state = await page.evaluate(() => { window.drawn = []; return sim.set({ x: '4' }); });
  assert.deepEqual(state, { values: { x: 4 }, result: { x: 4, phase: 'near' }, readout: [{ label: 'x', value: '4' }], description: 'The dot is at 4' });
  assert.equal(await page.locator('svg').getAttribute('aria-label'), 'The dot is at 4');
  await page.waitForFunction(() => document.querySelector('circle').getAttribute('cx') === '4');
  const drawn = await page.evaluate(() => window.drawn);
  assert.ok(drawn.some((v) => v > 0 && v < 4), 'there are steps in between');
  assert.deepEqual(drawn, [...drawn].sort((a, b) => a - b), 'and they go one way');
  assert.equal(await cx(), '4');
  await page.close();
});

test('a change of phase and reduced motion jump', async () => {
  const a = await dotPage();
  assert.equal(await a.page.evaluate(() => { sim.set({ x: 9 }); return document.querySelector('circle').getAttribute('cx'); }), '9');
  const b = await dotPage({ reducedMotion: 'reduce' });
  assert.equal(await b.page.evaluate(() => { sim.set({ x: 3 }); return document.querySelector('circle').getAttribute('cx'); }), '3');
  await a.page.close();
  await b.page.close();
});

test('a narrow frame gets the narrow drawing, and keeps the state', async () => {
  const { page, cx } = await dotPage();
  await page.evaluate(() => { sim.set({ x: 7 }); document.getElementById('host').style.width = '300px'; });
  await page.waitForFunction(() => document.querySelector('circle').dataset.w === '200');
  assert.equal(await cx(), '7');
  assert.equal(await page.locator('svg').getAttribute('viewBox'), '0 0 200 100');
  await page.evaluate(() => { document.getElementById('host').style.width = '600px'; });
  await page.waitForFunction(() => document.querySelector('circle').dataset.w === '400');
  await page.close();
});

test('colours change in place, and destroy leaves nothing behind', async () => {
  const { page } = await dotPage();
  await page.evaluate((colors) => { sim.set({ x: 6 }); sim.setColors(colors); }, tokens.colorsDark);
  assert.equal(await page.locator('circle').getAttribute('fill'), tokens.colorsDark.accent);
  assert.equal(await page.locator('circle').getAttribute('cx'), '6');
  assert.equal(await page.evaluate(() => { sim.set({ x: 1 }); sim.destroy(); return document.getElementById('host').childElementCount; }), 0);
  await page.close();
});

test('an unknown sim gives a clear error', async () => {
  const { page } = await dotPage();
  await assert.rejects(page.evaluate(() => Sim.mount(document.body, 'nope')), /No simulation "nope"/);
  await page.close();
});

test('a new sim starts as a draft that can be checked and rendered', () => {
  assert.equal(trial.run('template', 'use', 'sim', 'first-try').status, 0);
  assert.ok(existsSync(trial.draft('first-try')) && !existsSync(trial.sim('first-try')), 'nothing is published yet');
  assert.match(trial.run('render-sims').out, /No simulations .*name a draft .*first-try/);
  assert.equal(trial.run('check-figures', trial.draft('first-try')).status, 0);
  const sheets = trial.run('render-sims', 'first-try', '--lang', 'en');
  assert.equal(sheets.status, 0, sheets.out);
});

test('a new project gets the runner, and a sim from the template passes every check', () => {
  assert.ok(existsSync(join(trial.dir, 'static', 'visual-core', 'sim.js')));
  assert.equal(trial.publishedSample('my-sim').status, 0);
  assert.match(readFileSync(trial.sim('my-sim'), 'utf8'), /SIMS\['my-sim'\]/);
  const check = trial.run('check-figures');
  assert.equal(check.status, 0, check.out);
  const sheets = trial.run('render-sims');
  assert.equal(sheets.status, 0, sheets.out);
  assert.match(sheets.out, /1 sims, 0 errors, 0 warnings/);
  assert.notEqual(trial.run('template', 'use', 'sim', 'my-sim').status, 0, 'no draft under the name of a published sim');
  for (const f of ['my-sim.png', 'my-sim.nl.png', 'my-sim.html']) assert.ok(existsSync(join(trial.dir, 'labs', 'sim', 'out', f)), f);
});

test('the preview page works by hand', async () => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`file://${join(trial.dir, 'labs', 'sim', 'out', 'my-sim.html').replace(/\\/g, '/').replace(/^(?=\w:)/, '/')}`);
  await page.locator('input[type=range]').fill('2');
  assert.match(await page.locator('dl').innerText(), /Creeps back/);
  await page.click('#lang');
  assert.match(await page.locator('dl').innerText(), /Kruipt terug/, 'the language changes and the values stay');
  await page.locator('select').selectOption('push');
  await page.click('#theme');
  await page.click('#reset');
  assert.equal(await page.locator('input[type=range]').inputValue(), '0.2');
  assert.deepEqual(errors, []);
  await page.close();
});

test('the sheets find mistakes in a drawing', () => {
  const source = readFileSync(trial.sim('my-sim'), 'utf8').replace("SIMS['my-sim']", "SIMS['bad-sim']");
  writeFileSync(trial.sim('bad-sim'), source.replace('const [w, h] = S.size;', `const [w, h] = S.size;
      S.text(100, 100, 'tiny', { size: 9 });
      S.text(w, 200, 'over the edge', { size: 14 });
      S.text(200, 150, 'pink', { size: 14, fill: '#ff00ff' });
      S.text(200, 152, 'on top', { size: 14 });
      S.add('circle', { cx: NaN, r: 2 });`));
  const { status, out } = trial.run('render-sims', 'bad-sim', '--lang', 'en');
  assert.equal(status, 1);
  assert.match(out, /ERROR.*"tiny" is 9 px/);
  assert.match(out, /ERROR.*"over the edge" runs out of the frame/);
  assert.match(out, /ERROR.*cx="NaN"/);
  assert.match(out, /WARN.*"#ff00ff" is not a token colour/);
  assert.match(out, /WARN.*"pink" and "on top" overlap/);
  const check = trial.run('check-figures');
  assert.equal(check.status, 1, 'the source has a colour that is not a token');
});
