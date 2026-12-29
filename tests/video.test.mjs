// The video player in a real browser, with a timeline made by hand: no voice models needed.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright-core';
import { TOOL } from './project.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
// Both scenes keep things of their own on S, under the names the player's timeline also uses.
const SCENES = `const own = (S) => { S.text(200, 300, 'drawn', { size: 30 }); S.lines = [1, 2]; S.title = 3; S.start = 99; S.dur = 0; S.id = 'title'; };
SCENES.one = { setup: own, update() {} };
SCENES.two = { setup: own, update() {} };`;
const timeline = { fps: 12, total: 8, scenes: [
  { id: 'one', title: 'First', start: 0, dur: 4, lines: [{ start: 0.5, dur: 3, say: 'one line' }] },
  { id: 'two', title: 'Second', start: 4, dur: 4, lines: [{ start: 0.5, dur: 1, say: 'k_B is <safe>' }, { start: 2, dur: 1.5, say: 'spoken', show: 'shown' }] },
] };

let browser, server, page;
const problems = [];
before(async () => {
  for (const channel of [process.env.PW_CHANNEL, 'msedge', 'chrome'].filter(Boolean)) {
    try { browser = await chromium.launch({ channel }); break; } catch { /* try the next browser */ }
  }
  assert.ok(browser, 'these tests need Microsoft Edge or Google Chrome');
  const folders = { '/player/': 'video', '/core/': 'visual-core', '/katex/': 'node_modules/katex/dist' };
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    const send = (type, body) => { res.writeHead(200, { 'Content-Type': type }); res.end(body); };
    if (path === '/video/trial/scenes.js') return send('text/javascript', SCENES);
    const prefix = Object.keys(folders).find((p) => path.startsWith(p));
    const file = path === '/tokens.json' ? join(TOOL, 'styles', 'plum', 'visual-tokens.json')
      : path === '/font.woff2' ? join(TOOL, 'assets', 'fonts', 'inter-latin-wght-normal.woff2')
        : prefix && join(TOOL, folders[prefix], path.slice(prefix.length));
    if (file && existsSync(file)) return send(TYPES[extname(file)] ?? 'application/octet-stream', readFileSync(file));
    res.writeHead(404); res.end();
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/player/player.html?video=trial`);
});
after(async () => { await browser?.close(); server?.close(); });

const at = (T) => page.evaluate((x) => {
  window.renderAt(x);
  const cap = document.getElementById('cap');
  const words = [...document.querySelectorAll('#svg text')].map((e) => e.textContent);
  return { caption: Number(cap.style.opacity) > 0 ? cap.textContent : '', words };
}, T);

test('captions and titles follow the timeline, whatever a scene keeps on S', async () => {
  await page.evaluate((tl) => window.init(tl, 'Trial'), timeline);
  const first = await at(2), second = await at(5), third = await at(6.8);
  assert.equal(first.caption, 'one line');
  assert.ok(first.words.includes('First'));
  assert.equal(second.caption, 'kB is <safe>');
  assert.ok(second.words.includes('Second'));
  assert.equal(third.caption, 'shown');
  assert.deepEqual(problems, []);
});

test('without captions the frame stays free of them', async () => {
  await page.reload();
  await page.evaluate((tl) => window.init(tl, 'Trial', '', { captions: false }), timeline);
  assert.equal((await at(2)).caption, '');
  assert.deepEqual(problems, []);
});
