// Decks: mistakes in a deck.mjs, the sheets of the template, and a deck with every kind of slide in a real browser.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { project } from './project.mjs';

let browser, trial;
const deck = (name, body) => {
  mkdirSync(join(trial.dir, 'labs', 'slide', name), { recursive: true });
  writeFileSync(join(trial.dir, 'labs', 'slide', name, 'deck.mjs'), `export default ${body};`);
};
const html = (name) => join(trial.dir, 'labs', 'slide', 'out', name, `${name}.html`);

before(async () => {
  for (const channel of [process.env.PW_CHANNEL, 'msedge', 'chrome'].filter(Boolean)) {
    try { browser = await chromium.launch({ channel }); break; } catch { /* try the next browser */ }
  }
  assert.ok(browser, 'these tests need Microsoft Edge or Google Chrome');
  trial = project();
  assert.equal(trial.run('template', 'use', 'sim', 'my-sim').status, 0);
  writeFileSync(join(trial.dir, 'static', 'figures', 'dot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 200"><text x="20" y="40" font-family="Inter, sans-serif" font-size="18">a figure</text></svg>');
  deck('all', `{ title: 'All', files: ['static/sims/my-sim.js'], slides: [
    { title: 'A sim', sim: 'my-sim', values: { damping: 0 }, steps: [{ set: { start: 'push' } }, { play: 'damping', seconds: 1 }], caption: ['one', 'two', 'k_B is **bold** & <safe>'], notes: 'First.\\n\\nSecond.' },
    { title: 'A figure', figure: 'dot.svg', alt: 'A figure with a word' },
  ] }`);
});
after(async () => { await browser?.close(); trial?.remove(); });

test('the template makes a deck with clean sheets', () => {
  assert.equal(trial.run('template', 'use', 'deck', 'my-deck').status, 0);
  const { status, out } = trial.run('slides', 'my-deck', '--sheets');
  assert.equal(status, 0, out);
  assert.match(out, /3 slides[\s\S]*8 photos, 0 errors, 0 warnings/);
});

test('mistakes in a deck stop the build, with the slide and what is wrong', () => {
  deck('bad', `{ title: 'Bad', files: ['static/sims/my-sim.js'], slides: [
    { title: 'One', scen: 'x' },
    { title: 'Two', scene: 'nope' },
    { title: 'Three', sim: 'my-sim', steps: [{ set: { damping: 9 } }, { set: { start: 'fly' } }, { play: 'start' }, { go: 1 }] },
    { title: 'Four', sim: 'other' },
    { figure: 'none.svg' },
  ] }`);
  const { status, out } = trial.run('slides', 'bad');
  assert.equal(status, 1);
  for (const m of [/slide 1 "One": unknown field "scen"/, /slide 2 "Two": no scene "nope"/, /damping cannot be 9/, /start cannot be "fly"/, /no slider "start" to play/, /a step is .*not \{"go":1\}/, /no sim "other"/, /no figure none\.svg/, /needs an alt text/]) assert.match(out, m);
  assert.match(trial.run('slides', 'absent').out, /No absent\/deck\.mjs/);
});

test('files left over from visual-labs 1 get a clear message', () => {
  const old = join(trial.dir, 'labs', 'slide', 'old'), sim = join(trial.dir, 'static', 'sims', 'old.py');
  mkdirSync(old, { recursive: true });
  writeFileSync(join(old, 'deck.py'), 'SLIDES = []\n');
  writeFileSync(sim, 'def run(params): return {}\n');
  const deck = trial.run('slides', 'old'), check = trial.run('check-figures'), sheets = trial.run('render-sims', 'old');
  rmSync(sim);
  assert.equal(deck.status, 1);
  assert.match(deck.out, /old is a deck\.py.*CHANGELOG\.md/);
  assert.match(check.out, /old\.py: Python sims stopped in visual-labs 2\.0/);
  assert.equal(sheets.status, 1);
  assert.match(sheets.out, /not found: old/);
});

test('Next and Previous walk through a sim, offline, and the controls work', async () => {
  assert.equal(trial.run('slides', 'all').status, 0);
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, offline: true })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => r.url().startsWith('http') && errors.push(r.url()));
  await page.goto(pathToFileURL(html('all')).href);
  await page.waitForFunction(() => window.Reveal?.isReady());
  const state = () => page.evaluate(() => {
    const s = Reveal.getCurrentSlide();
    return [Number(s.querySelector('input').value), s.querySelector('.cop-choice .on').textContent.split(' ')[0], s.querySelector('.cop-caption.on').textContent];
  });
  const playing = () => page.locator('.cop-play.on').count();
  const ended = () => page.waitForFunction(() => !document.querySelector('.cop-play.on'));

  assert.deepEqual(await state(), [0, 'Pulled', 'one']);
  await page.keyboard.press('PageDown');
  assert.deepEqual(await state(), [0, 'Pushed', 'two']);
  await page.keyboard.press('PageDown');
  assert.equal(await playing(), 1);
  await ended();
  const end = [2, 'Pushed', 'kB is bold & <safe>'];
  assert.deepEqual(await state(), end);
  assert.equal(await page.locator('.cop-caption.on sub').textContent(), 'B');

  // By hand: the button starts again from the start value and pauses; a slider keeps no focus.
  await page.click('.cop-play');
  // The page itself presses pause: a click from here can come after the end on a slow computer, and start it again.
  await page.waitForFunction(() => {
    const v = Number(document.querySelector('input').value);
    if (!(v > 0.2 && v < 1.8)) return false;
    document.querySelector('.cop-play').click();
    return true;
  });
  assert.equal(await playing(), 0);
  const [paused] = await state();
  assert.ok(paused > 0 && paused < 2);
  await page.locator('input').fill('1');
  await page.locator('input').dispatchEvent('change');
  assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'INPUT');

  await page.keyboard.press('PageDown');
  assert.equal(await page.evaluate(() => Reveal.getIndices().h), 1);
  assert.ok(await page.evaluate(() => document.querySelector('.cop-figure').shadowRoot.querySelector('text').getBoundingClientRect().width > 50), 'the figure shows');
  await page.keyboard.press('PageUp');
  assert.deepEqual(await state(), end, 'back on the slide every step is done, without playing');
  assert.equal(await playing(), 0);
  await page.keyboard.press('PageUp');
  assert.deepEqual(await state(), [0, 'Pushed', 'two']);
  await page.keyboard.press('PageUp');
  assert.deepEqual(await state(), [0, 'Pulled', 'one']);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the sheets show a play halfway, and find mistakes', () => {
  const file = trial.sim('my-sim'), source = readFileSync(file, 'utf8');
  writeFileSync(file, source.replace('const [w, h] = S.size;', `const [w, h] = S.size;
      S.text(60, 60, 'tiny', { size: 9 });
      S.text(w, 200, 'over the edge', { size: 14 });
      for (let i = 0; i < 40; i++) S.add('circle', { cx: i, cy: NaN, r: 3 });`));
  const { status, out } = trial.run('slides', 'all', '--sheets');
  writeFileSync(file, source);
  assert.equal(status, 1);
  assert.match(out, /5 photos/, 'four steps, one of them also halfway');
  assert.match(out, /WARN.*"tiny" is .* px, at least 16/);
  assert.match(out, /ERROR.*"over the edge" runs out of the frame/);
  assert.ok(out.match(/NaN/g).length <= 3, 'the same mistake forty times is not forty lines');
});
