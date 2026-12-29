// The review of a deck: a photo of every clicker step (PageDown, as a presenter remote sends), a photo halfway every
// step that plays, contact sheets of six, and a list of mistakes in the drawings.
import { mkdirSync, readFileSync, readdirSync, rmSync } from 'fs';
import { basename, join } from 'path';
import { pathToFileURL } from 'url';
import { alike, launch } from '../browser.mjs';

const VIEW = { width: 1280, height: 720 };
const MOST = 150; // steps, against a deck that never ends
const PER_SHEET = 6;

// Returns the number of errors.
export async function sheets(html, out) {
  const sheetDir = join(out, 'sheets');
  mkdirSync(sheetDir, { recursive: true });
  for (const dir of [out, sheetDir]) for (const f of readdirSync(dir)) if (/^\d+(-half)?\.png$/.test(f)) rmSync(join(dir, f));
  const url = pathToFileURL(html).href;
  const browser = await launch();
  const found = new Map(); // messages that differ only in numbers count as one; the first is shown, with its step
  const add = (message, step) => {
    const key = alike(message), seen = found.get(key);
    if (!seen) found.set(key, { message, step, all: new Set([message]) });
    else seen.all.add(message);
  };

  const page = await browser.newPage({ viewport: VIEW, reducedMotion: 'reduce' });
  let step = '00';
  page.on('pageerror', (e) => add(`ERROR page error: ${e.message}`, step));
  page.on('console', (m) => m.type() === 'error' && add(`ERROR ${m.text()}`, step));
  page.on('request', (r) => /^https?:/.test(r.url()) && add(`ERROR the deck asks for ${r.url()}: it must work without internet`, step));
  await ready(page);
  await page.evaluate(() => Reveal.configure({ transition: 'none', backgroundTransition: 'none' }));
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });

  const shots = [];
  const shoot = async (name) => {
    step = name;
    await page.evaluate(() => { DECK.settle(); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))); });
    (await page.evaluate(inspect)).forEach((m) => add(m, name));
    const file = join(out, `${name}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
  };
  const place = () => page.evaluate(() => { const i = Reveal.getIndices(); return `${i.h}:${i.f ?? -1}`; });
  let last;
  for (let n = 0; n < MOST; n++) {
    const at = await place();
    if (at === last) break;
    last = at;
    const name = String(n).padStart(2, '0');
    if (await page.evaluate(() => DECK.half())) {
      await shoot(`${name}-half`);
      await page.evaluate(() => DECK.whole());
    }
    await shoot(name);
    await page.keyboard.press('PageDown');
  }

  // Other windows: the slide fills them (16:9) and nothing scrolls.
  for (const [width, height] of [[1536, 864], [1366, 768]]) {
    const p = await browser.newPage({ viewport: { width, height } });
    await ready(p);
    const r = await p.evaluate(() => {
      const { width, height } = document.querySelector('.reveal .slides > section.present').getBoundingClientRect(), e = document.scrollingElement;
      return { width, height, scrolls: e.scrollWidth > innerWidth || e.scrollHeight > innerHeight };
    });
    const most = 0.005 * width; // reveal.js rounds its scale to two decimals
    if (Math.abs(r.width - width) > most || Math.abs(r.height - height) > most) add(`WARN  the slide is ${r.width.toFixed(0)} x ${r.height.toFixed(0)}`, `in a window of ${width} x ${height}`);
    if (r.scrolls) add('WARN  the page scrolls', `in a window of ${width} x ${height}`);
    await p.close();
  }

  const wall = await browser.newPage({ viewport: { width: 1920, height: 400 } });
  for (let k = 0; k < shots.length; k += PER_SHEET) {
    const cells = shots.slice(k, k + PER_SHEET).map((f) => `<figure><img src="data:image/png;base64,${readFileSync(f).toString('base64')}"><figcaption>${basename(f, '.png')}</figcaption></figure>`);
    await wall.setContent(`<body style="margin:0;background:#ccc;display:grid;grid-template-columns:1fr 1fr;gap:4px"><style>figure{margin:0;position:relative}img{width:958px;display:block}
      figcaption{position:absolute;right:8px;top:4px;font:14px sans-serif;color:#999}</style>${cells.join('')}</body>`, { waitUntil: 'load' });
    const file = join(sheetDir, `${String(k / PER_SHEET).padStart(2, '0')}.png`);
    await wall.screenshot({ path: file, fullPage: true });
    console.log(file);
  }
  await browser.close();

  const lines = [...found.values()].map(({ message, step: at, all }) => `${message} (${at}${all.size > 1 ? `, and ${all.size - 1} more like it` : ''})`).sort();
  lines.forEach((l) => console.log(l));
  const errors = lines.filter((l) => l.startsWith('ERROR')).length;
  console.log(`\nslides: ${shots.length} photos, ${errors} errors, ${lines.length - errors} warnings.`);
  return errors;

  async function ready(p) {
    await p.goto(url);
    await p.waitForFunction(() => window.Reveal?.isReady());
    await p.evaluate(() => document.fonts.ready);
  }
}

/* global document, window, Reveal, DECK, getComputedStyle, innerWidth, innerHeight, requestAnimationFrame */
// Runs in the page: mistakes in the slide as it is now.
function inspect() {
  const slide = Reveal.getCurrentSlide(), out = [];
  const visible = (e) => { for (let n = e; n && n !== slide; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.02) return false; return true; };
  const palette = new Set(Object.values(DECK.colors).map((c) => c.toLowerCase()));
  for (const e of slide.querySelectorAll('.cop-scene svg *, .cop-sim svg *')) {
    for (const { name, value } of e.attributes) {
      if (/NaN|undefined|Infinity/.test(value)) out.push(`ERROR <${e.tagName}> has ${name}="${value.slice(0, 40)}"`);
      if ((name === 'fill' || name === 'stroke') && e.closest('.cop-sim') && value.startsWith('#') && !palette.has(value.toLowerCase())) out.push(`WARN  ${name} "${value}" is not a token colour`);
    }
  }
  const texts = [...slide.querySelectorAll('svg text, .eq, h2, .cop-caption, .cop-readouts span, .cop-controls button, .cop-slider, .cop-foot')]
    .filter((e) => e.textContent.trim() && e.getClientRects().length && visible(e))
    .map((e) => {
      const r = e.getBoundingClientRect(), m = e.getScreenCTM?.(), scale = m ? Math.hypot(m.a, m.b) : r.width / e.offsetWidth;
      const drawn = Boolean(e.closest('.cop-scene, .cop-stage'));
      const inset = drawn ? r.height * 0.2 : 0;
      // The frame of a sim cuts off what lies outside it.
      const f = e.closest('.vl-sim')?.getBoundingClientRect() ?? { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      const cut = r.left < f.left - 1 || r.right > f.right + 1 || r.top + inset < f.top - 1 || r.bottom - inset > f.bottom + 1;
      return { cut, s: e.textContent.trim().slice(0, 40), size: parseFloat(getComputedStyle(e).fontSize) * scale, drawn, l: r.left, r: r.right, t: r.top + inset, b: r.bottom - inset };
    });
  const readout = slide.querySelector('.cop-readouts');
  if (readout?.scrollWidth > readout?.clientWidth) out.push('WARN  the readout is wider than the drawing');
  texts.forEach((a, i) => {
    if (a.drawn && a.size < 15.9) out.push(`WARN  text "${a.s}" is ${a.size.toFixed(1)} px, at least 16`);
    if (a.cut) out.push(`ERROR text "${a.s}" runs out of the frame`);
    for (const b of texts.slice(i + 1)) if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) out.push(`WARN  "${a.s}" and "${b.s}" overlap`);
  });
  return out;
}
