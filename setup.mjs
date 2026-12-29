#!/usr/bin/env node
// One command to get a fresh checkout ready for every lab (video, slide, figure, sim). Safe to run again: it only does what is missing.
//   brisingo setup                 (npm run setup-labs)  install everything that is missing
//   brisingo setup --check         only report, change nothing (exit code 1 when something required is missing)
//   brisingo setup --no-models     skip the 350 MB voice models
//
// What it covers:
//   1. Node 20+ and the project's npm packages (node_modules, with playwright-core and katex)
//   2. Python 3.10-3.13, the shared venv <work>/.venv and the package's requirements.txt
//   3. The Kokoro voice models in <work>/video/models (gitignored, downloaded from the kokoro-onnx release)
//   4. Microsoft Edge or Chrome (playwright drives the installed browser; nothing is downloaded)

import { spawnSync } from 'child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'fs';
import { join, relative, resolve } from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { venvDir, venvPython } from './env.mjs';
import { PROJECT, TOOL, WORK } from './config.mjs';

const SITE = PROJECT;
const show = (p) => relative(PROJECT, p).split('\\').join('/');
const check = process.argv.includes('--check');
const skipModels = process.argv.includes('--no-models');
const IS_WIN = process.platform === 'win32';

const MODEL_BASE = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/';
const MODELS = [
  { file: 'kokoro-v1.0.onnx', bytes: 325532387 },
  { file: 'voices-v1.0.bin', bytes: 28214398 },
];
const MODEL_DIR = join(WORK, 'video', 'models');

let failed = 0;
const ok = (m) => console.log(`  ok       ${m}`);
const warn = (m) => console.log(`  warning  ${m}`);
const bad = (m) => { failed++; console.log(`  MISSING  ${m}`); };
const step = (m) => console.log(`\n${m}`);
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', shell: IS_WIN && cmd === 'npm', ...opts });

// ---------------------------------------------------------------- 1. node and npm packages
step('1. Node and npm packages');
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor >= 20) ok(`Node ${process.versions.node}`);
else bad(`Node ${process.versions.node}: need 20 or newer (https://nodejs.org)`);
const needed = ['playwright-core', 'katex'].filter((p) => !existsSync(join(SITE, 'node_modules', p, 'package.json')));
if (!needed.length) ok('node_modules (playwright-core, katex)');
else if (check) bad(`node_modules: ${needed.join(', ')} missing; run npm install in ${SITE}`);
else {
  console.log('  running npm install ...');
  const r = run('npm', ['install'], { cwd: SITE, stdio: 'inherit' });
  if (r.status === 0) ok('npm install'); else bad('npm install failed');
}

// ---------------------------------------------------------------- 2. python and venv
step(`2. Python and the labs venv (${show(venvDir)})`);
const pyVersion = (cmd, pre = []) => {
  const r = run(cmd, [...pre, '-c', 'import sys;print(sys.version_info[0], sys.version_info[1])']);
  if (r.status !== 0 || !r.stdout) return null;
  const [maj, min] = r.stdout.trim().split(' ').map(Number);
  return maj === 3 && min >= 10 && min <= 13 ? `${maj}.${min}` : null;
};
let venv = venvPython();
if (venv) ok(`venv at ${venv} (Python ${pyVersion(venv) ?? 'outside 3.10-3.13, recreate it'})`);
else if (check) bad(`${show(venvDir)}: run npx brisingo setup`);
else {
  const candidates = IS_WIN
    ? [['py', ['-3.13']], ['py', ['-3.12']], ['py', ['-3.11']], ['py', ['-3.10']], ['python', []]]
    : [['python3.13', []], ['python3.12', []], ['python3.11', []], ['python3.10', []], ['python3', []], ['python', []]];
  const found = candidates.find(([c, pre]) => pyVersion(c, pre));
  if (!found) bad('no Python 3.10 to 3.13 found (kokoro-onnx does not support 3.14 yet): install one from https://www.python.org');
  else {
    console.log(`  creating ${show(venvDir)} with Python ${pyVersion(...found)} ...`);
    const r = run(found[0], [...found[1], '-m', 'venv', venvDir], { stdio: 'inherit' });
    venv = venvPython();
    if (r.status === 0 && venv) ok('venv created'); else bad('could not create the venv');
  }
}
if (venv) {
  const req = join(TOOL, 'requirements.txt');
  // Exact pins from requirements.txt compared with what is installed.
  const verify = [
    'import re, sys, importlib.metadata as m',
    'bad = []',
    'for line in open(sys.argv[1], encoding="utf-8"):',
    '    mt = re.match(r"([A-Za-z0-9_.-]+)==(\\S+)", line.strip())',
    '    if not mt: continue',
    '    try: v = m.version(mt[1])',
    '    except m.PackageNotFoundError: v = None',
    '    if v != mt[2]: bad.append(mt[1] + "==" + mt[2] + " (installed: " + str(v) + ")")',
    'print("\\n".join(bad))',
  ].join('\n');
  const missing = () => run(venv, ['-c', verify, req]).stdout.trim();
  let m = missing();
  if (m && !check) {
    console.log('  installing the labs requirements.txt ...');
    run(venv, ['-m', 'pip', 'install', '--disable-pip-version-check', '-r', req], { stdio: 'inherit' });
    m = missing();
  }
  if (m) bad(`Python packages differ from the labs requirements.txt:\n             ${m.split('\n').join('\n             ')}`);
  else ok('Python packages match the labs requirements.txt');
  const ff = run(venv, ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']);
  if (ff.status === 0 && existsSync(ff.stdout.trim())) ok('ffmpeg (bundled with imageio-ffmpeg)');
  else bad('ffmpeg: imageio-ffmpeg did not install; install ffmpeg yourself and set FFMPEG=path');
}

// ---------------------------------------------------------------- 3. voice models
step(`3. Kokoro voice models (${show(MODEL_DIR)}, not in git)`);
if (skipModels) warn('skipped (--no-models); the video lab needs them');
else {
  for (const { file, bytes } of MODELS) {
    const path = join(MODEL_DIR, file);
    const have = existsSync(path) ? statSync(path).size : -1;
    if (have === bytes) { ok(`${file} (${(bytes / 1e6).toFixed(0)} MB)`); continue; }
    if (check) { bad(`${file}: run npx brisingo setup (downloads ${(bytes / 1e6).toFixed(0)} MB from ${MODEL_BASE}${file})`); continue; }
    mkdirSync(MODEL_DIR, { recursive: true });
    console.log(`  downloading ${file} (${(bytes / 1e6).toFixed(0)} MB) ...`);
    const part = path + '.part';
    try {
      const res = await fetch(MODEL_BASE + file);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await pipeline(Readable.fromWeb(res.body), createWriteStream(part));
      if (statSync(part).size !== bytes) throw new Error(`size ${statSync(part).size}, expected ${bytes}`);
      renameSync(part, path);
      ok(file);
    } catch (e) {
      rmSync(part, { force: true });
      bad(`${file}: download failed (${e.message}). Download it by hand from ${MODEL_BASE}${file} into ${show(MODEL_DIR)}/`);
    }
  }
}

// ---------------------------------------------------------------- 4. browser
step('4. Browser (Edge or Chrome, used by playwright)');
const browsers = IS_WIN
  ? ['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].flatMap((e) => [
      join(process.env[e] ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(process.env[e] ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ])
  : process.platform === 'darwin'
    ? ['/Applications/Microsoft Edge.app', '/Applications/Google Chrome.app']
    : ['/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'];
const browser = browsers.find((p) => p && existsSync(p));
if (browser) ok(browser);
else bad('install Microsoft Edge or Google Chrome (or set PW_CHANNEL to a channel playwright knows)');

console.log(failed ? `\n${failed} item(s) missing.${check ? ' Run npx brisingo setup to fix what can be fixed.' : ''}` : '\nEverything is in place.');
process.exit(failed ? 1 : 0);
