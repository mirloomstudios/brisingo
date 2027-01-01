// Video lab: builds an explainer video from narration.json + scenes.js, in the shared visual language.
//
// Usage (from the project folder; `npm run video -- <name> [flags]` is the same):
//   brisingo video atoms-energy-temperature            full render -> <work>/video/out/<name>/<name>.mp4
//   brisingo video atoms-energy-temperature --sheets   stills plus one contact sheet per scene (out/<name>/sheets), the cheap way to review
//   brisingo video atoms-energy-temperature --stills   one PNG per narration line, for review
//   brisingo video atoms-energy-temperature --draft    12 fps, fast encode
//   --captions                                            also draw the captions into the final video (by default they are a switchable subtitle track)
//   --voice <voice>                                       override the voice: kokoro:bm_george (offline), en-GB-RyanNeural (edge-tts), or a SAPI name; output goes to out/<name>--<voice>
//   --fps N                                               frame rate (default 30)
//
// The voice, rate and Kokoro language come from "video" in labs.config.json (brisingo voices), then narration.json.
// Needs the labs venv (kokoro-onnx, imageio-ffmpeg, pillow, edge-tts), installed by `brisingo setup`, the Kokoro models in <work>/video/models
// (downloaded here the first time), and Microsoft Edge or Chrome (playwright-core drives it). Windows SAPI voices and internet edge-tts voices are drafts only.
// ffmpeg comes from the python package imageio-ffmpeg, or set FFMPEG=path.
// Pipeline: narration -> TTS per line (cached) -> timeline from measured audio lengths -> audio track
//           -> a local static server -> headless browser renders window.renderAt(T) frame by frame -> ffmpeg.

import { createServer } from 'http';
import { createHash } from 'crypto';
import { spawn, spawnSync } from 'child_process';
import { createRequire } from 'module';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join, resolve, normalize, extname, sep } from 'path';
import { fileURLToPath } from 'url';
import { labsPython } from '../env.mjs';
import { PROJECT, WORK, BRAND, TAGLINE, config, paths } from '../config.mjs';
import { downloadModels, modelDir as modelsIn } from '../models.mjs';
import { stop } from '../stop.mjs';

const PY = labsPython();
const LAB = resolve(fileURLToPath(new URL('.', import.meta.url)));
const require = createRequire(join(PROJECT, 'package.json'));
const { chromium } = require('playwright-core');

// ---------------------------------------------------------------- arguments
const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith('--'));
if (!name) { console.error('Usage: brisingo video <name> [--stills] [--draft] [--fps N]'); process.exit(1); }
const flag = (f) => args.includes(f);
const sheets = flag('--sheets'), stills = flag('--stills') || sheets, draft = flag('--draft');
// Captions are drawn into drafts and review stills; the final video carries them only as a subtitle track.
const burnCaptions = flag('--captions') || stills || draft;
const fpsArg = args.indexOf('--fps');
const FPS = fpsArg >= 0 ? Number(args[fpsArg + 1]) : draft ? 12 : 30;
const SR = 44100;

const dir = join(paths.videos, name);
if (!existsSync(join(dir, 'narration.json'))) stop(`No ${name}/narration.json in ${paths.videos}. Start one: npx brisingo template use video ${name}`);
const voiceArg = args.indexOf('--voice');
const { lang: kokoroLang = 'en-gb', ...voiceDefaults } = config.video ?? {};
const narration = { ...voiceDefaults, ...JSON.parse(readFileSync(join(dir, 'narration.json'), 'utf8')) };
if (voiceArg >= 0) narration.voice = args[voiceArg + 1];
const outDir = join(WORK, 'video', 'out', voiceArg >= 0 ? `${name}--${narration.voice.replace(/[^A-Za-z0-9_-]/g, '-')}` : name);
const cacheDir = join(WORK, 'video', 'cache');
const modelDir = modelsIn(WORK);
mkdirSync(outDir, { recursive: true });
mkdirSync(cacheDir, { recursive: true });

// ---------------------------------------------------------------- ffmpeg
function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  const r = spawnSync(PY, ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8' });
  const p = (r.stdout || '').trim();
  if (!p || !existsSync(p)) stop('ffmpeg not found. Run npx brisingo setup, or set FFMPEG.');
  return p;
}
const FFMPEG = findFfmpeg();

// ---------------------------------------------------------------- narration -> wav (cached)
const lines = narration.scenes.flatMap((s) => s.lines.map((l) => l.say));
// Engine from the voice string: "kokoro:bm_george" = offline Kokoro (Apache-2.0), "*Neural" = edge-tts (online, unofficial), otherwise Windows SAPI.
const kokoro = narration.voice.startsWith('kokoro:');
const neural = !kokoro && /Neural$/.test(narration.voice);
const wavOf = (say) => join(cacheDir, createHash('sha1').update(`${narration.voice}|${narration.rate}|${say}${kokoro && kokoroLang !== 'en-gb' ? '|' + kokoroLang : ''}`).digest('hex').slice(0, 16) + (neural ? '.mp3' : '.wav'));
const todo = [...new Set(lines)].filter((say) => !existsSync(wavOf(say)));
if (todo.length && kokoro) {
  console.log(`TTS: ${todo.length} line(s) with ${narration.voice} (offline)`);
  const jobs = join(cacheDir, 'tts-jobs.json');
  writeFileSync(jobs, JSON.stringify(todo.map((say) => ({ text: say, out: wavOf(say) }))), 'utf8');
  const failed = await downloadModels(modelDir);
  if (failed.length) stop(`The voices for videos are missing.\n${failed.join('\n')}`);
  const r = spawnSync(PY, [join(LAB, 'tts-kokoro.py'), jobs, narration.voice.slice(7), String(narration.rate), modelDir, kokoroLang], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('kokoro failed: ' + r.stdout + r.stderr);
} else if (todo.length && neural) {
  console.log(`TTS: ${todo.length} line(s) with ${narration.voice} (edge-tts)`);
  const jobs = join(cacheDir, 'tts-jobs.json');
  writeFileSync(jobs, JSON.stringify(todo.map((say) => ({ text: say, out: wavOf(say) }))), 'utf8');
  const r = spawnSync(PY, [join(LAB, 'tts-edge.py'), jobs, narration.voice, String(narration.rate)], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('edge-tts failed: ' + r.stdout + r.stderr);
} else if (todo.length) {
  console.log(`TTS: ${todo.length} line(s) with ${narration.voice}`);
  const jobs = join(cacheDir, 'tts-jobs.json');
  writeFileSync(jobs, JSON.stringify(todo.map((say) => ({ text: say, out: wavOf(say) }))), 'utf8');
  const ps1 = join(cacheDir, 'tts.ps1');
  writeFileSync(ps1, [
    'param($Jobs, $Voice, $Rate)',
    'Add-Type -AssemblyName System.Speech',
    '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
    '$s.SelectVoice($Voice)',
    '$s.Rate = [int]$Rate',
    '$list = ConvertFrom-Json -InputObject (Get-Content -Raw -Encoding UTF8 $Jobs)',
    'foreach ($j in $list) { $s.SetOutputToWaveFile($j.out); $s.Speak($j.text); $s.SetOutputToNull() }',
    '$s.Dispose()',
  ].join('\r\n'), 'utf8');
  const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1, '-Jobs', jobs, '-Voice', narration.voice, '-Rate', String(narration.rate)], { encoding: 'utf8' });
  if (r.status !== 0 || r.stderr) throw new Error('TTS failed: ' + r.stderr);
}

function decode(file) {
  const r = spawnSync(FFMPEG, ['-v', 'error', '-i', file, '-f', 's16le', '-ac', '1', '-ar', String(SR), '-'], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error('ffmpeg decode failed: ' + r.stderr);
  const b = r.stdout;
  return new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length / 2));
}
const pcm = new Map();
for (const say of new Set(lines)) pcm.set(say, decode(wavOf(say)));

// ---------------------------------------------------------------- timeline
const GAP = 0.5, LEAD = 0.8, TAIL = 0.9;
let clock = 0;
const timeline = { fps: FPS, total: 0, scenes: [] };
for (const sc of narration.scenes) {
  let t = sc.lead ?? LEAD;
  const lns = sc.lines.map((l) => {
    const dur = pcm.get(l.say).length / SR;
    const o = { start: t, dur, say: l.say, show: l.show || l.say };
    t += dur + GAP;
    return o;
  });
  const dur = t - GAP + (sc.tail ?? TAIL);
  timeline.scenes.push({ id: sc.id, title: sc.title, start: clock, dur, lines: lns });
  clock += dur;
}
timeline.total = clock;
writeFileSync(join(outDir, 'timeline.json'), JSON.stringify(timeline, null, 2), 'utf8');
console.log(`Timeline: ${timeline.scenes.length} scenes, ${timeline.total.toFixed(1)} s`);

// ---------------------------------------------------------------- audio track + captions
const audio = new Int16Array(Math.ceil(timeline.total * SR) + SR);
for (const sc of timeline.scenes) {
  for (const l of sc.lines) {
    const a = pcm.get(l.say), off = Math.round((sc.start + l.start) * SR);
    for (let i = 0; i < a.length; i++) audio[off + i] = a[i];
  }
}
function wavFile(samples) {
  const h = Buffer.alloc(44), n = samples.length * 2;
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return Buffer.concat([h, Buffer.from(samples.buffer, samples.byteOffset, n)]);
}
const audioPath = join(outDir, 'audio.wav');
writeFileSync(audioPath, wavFile(audio));

const ts = (s) => { const ms = Math.round(s * 1000); const p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`; };
const vtt = ['WEBVTT', ''];
// Plain-text subtitles have no subscripts: k_B becomes kB.
timeline.scenes.forEach((sc) => sc.lines.forEach((l) => { vtt.push(`${ts(sc.start + l.start)} --> ${ts(sc.start + l.start + l.dur)}`, (l.show || l.say).replace(/k_B/g, 'kB'), ''); }));
const vttPath = join(outDir, `${name}.vtt`);
writeFileSync(vttPath, vtt.join('\n'), 'utf8');
// ISO 639-2 code for the subtitle track, from the Kokoro language (en-gb -> eng).
const ISO3 = { en: 'eng', nl: 'nld', de: 'deu', fr: 'fra', es: 'spa', it: 'ita', pt: 'por', ja: 'jpn', zh: 'zho', cmn: 'zho', hi: 'hin' };
const subLang = ISO3[kokoroLang.split('-')[0]] ?? 'und';

// ---------------------------------------------------------------- static server (localhost only)
// Fixed URLs for player.html, each mapped to a folder or file from labs.config.json.
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.png': 'image/png' };
const FILES = { '/font.woff2': paths.font, '/tokens.json': paths.tokens };
const DIRS = [
  ['/katex/', join(PROJECT, 'node_modules', 'katex', 'dist')],
  ['/core/', paths.visualCore],
  ['/player/', LAB],
  ['/video/', paths.videos],
];
function routeFile(p) {
  if (FILES[p]) return FILES[p];
  for (const [prefix, root] of DIRS) {
    if (!p.startsWith(prefix)) continue;
    const file = join(root, normalize(p.slice(prefix.length)));
    return file.startsWith(root + sep) ? file : null;
  }
  return null;
}
const server = createServer((req, res) => {
  const file = routeFile(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

// ---------------------------------------------------------------- browser
async function launch() {
  const channels = [process.env.PW_CHANNEL, 'msedge', 'chrome', undefined].filter((c, i, a) => a.indexOf(c) === i);
  for (const channel of channels) {
    try { return await chromium.launch(channel ? { channel } : {}); } catch { /* try next */ }
  }
  stop('No browser found. Install Microsoft Edge or Google Chrome, or set PW_CHANNEL.');
}
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => { console.error('PAGE ERROR', e.message); process.exitCode = 1; });
page.on('console', (m) => { if (m.type() === 'error') console.error('CONSOLE', m.text()); });
page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) console.error('HTTP', r.status(), r.url()); });
await page.goto(`${base}/player/player.html?video=${name}`);
await page.evaluate(([tl, brand, tagline, captions]) => window.init(tl, brand, tagline, { captions }), [timeline, BRAND, TAGLINE, burnCaptions]);
for (const s of await page.evaluate(() => window.smallText ?? [])) console.warn('small text', s);
const frame = async (T, opts = {}) => {
  await page.evaluate((x) => window.renderAt(x), T);
  return page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 720 }, ...opts });
};

try {
  if (stills) {
    const sdir = join(outDir, 'stills');
    rmSync(sdir, { recursive: true, force: true });
    mkdirSync(sdir, { recursive: true });
    for (const [si, sc] of timeline.scenes.entries()) {
      const times = sc.lines.map((l) => sc.start + l.start + Math.min(l.dur * 0.92, l.dur - 0.05));
      // One more still at the end only when the scene holds for a while after its last line; otherwise it repeats the last one.
      const last = sc.lines[sc.lines.length - 1];
      if (!last || sc.dur - (last.start + last.dur) > 2) times.push(sc.start + sc.dur - 0.45);
      for (const [k, T] of times.entries()) {
        const buf = await frame(Math.max(0, T), { type: 'png' });
        writeFileSync(join(sdir, `${String(si).padStart(2, '0')}-${sc.id}-${k}.png`), buf);
      }
    }
    console.log('Stills written to', sdir);
    if (sheets) {
      const r = spawnSync(PY, [join(LAB, 'contact-sheet.py'), outDir], { encoding: 'utf8' });
      console.log(r.stdout.trim() || r.stderr);
    }
  } else {
    writeFileSync(join(outDir, 'poster.png'), await frame(2.4, { type: 'png' }));
    const mp4 = join(outDir, `${name}.mp4`);
    const ff = spawn(FFMPEG, [
      '-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', audioPath, '-i', vttPath,
      '-map', '0:v', '-map', '1:a', '-map', '2:s',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', draft ? '30' : '17', '-preset', draft ? 'ultrafast' : 'medium',
      '-c:a', 'aac', '-b:a', '160k', '-c:s', 'mov_text', '-metadata:s:s:0', `language=${subLang}`,
      '-t', String(timeline.total), '-movflags', '+faststart', mp4,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((ok, bad) => { ff.on('close', (c) => (c === 0 ? ok() : bad(new Error('ffmpeg exited ' + c)))); });
    const N = Math.ceil(timeline.total * FPS);
    for (let i = 0; i < N; i++) {
      const buf = await frame(i / FPS, { type: 'jpeg', quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise((ok) => ff.stdin.once('drain', ok));
      if (i % 150 === 0) console.log(`frame ${i}/${N}`);
    }
    ff.stdin.end();
    await done;
    console.log('Wrote', mp4);
    console.log(`Subtitles: ${vttPath} (also in the mp4 as a switchable ${subLang} track${burnCaptions ? ', and drawn into the frames' : ''})`);
  }
} finally {
  await browser.close();
  server.close();
}
