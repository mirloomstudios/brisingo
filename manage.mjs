#!/usr/bin/env node
// Brisingo project commands, called by bin/brisingo.mjs:
//   init [--brand B] [--voice V] [--style S] [--work DIR] [--agents-line | --agent-files] [--agent-root DIR]   labs.config.json and project files
//   guide [topic]                            print the agent instructions, filled in for this project
//   agent-files add | remove [--force]       keep copies of the instructions in the project, or take them out
//   doctor                                   check config, setup, assets and agent files (changes nothing)
//   voices [--set V] [--rate R] [--try V [--text T]]   list, choose or hear the Kokoro voices
//   template [list | use T NAME | eject T | add NAME PATH] [--force]   start from, change and add templates
//   style list | use <name> [--force] | check [file]   the ready-made styles, start from one, check the rules
//   sync-assets [--check]                    copy the visual core to paths.visualCore
//   update [--force] [--check]               refresh assets, and the copies of the instructions if the project keeps them
import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'fs';
import { basename, dirname, join, relative, resolve, sep } from 'path';
import { createInterface } from 'readline/promises';
import { fileURLToPath } from 'url';
import { downloadModels, modelDir } from './models.mjs';
import { checkStyle, shapeOf, styleFolder, styleFont, styleNames } from './style.mjs';

const TOOL = dirname(fileURLToPath(import.meta.url));
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
const VERSION = readJson(join(TOOL, 'package.json')).version;
const AGENT = join(TOOL, 'agent');
const MANAGED = ['labs', 'figure-lab', 'sim-lab', 'slide-lab', 'style', 'video-lab', 'visual-core', 'visual-language'];
// What `guide` calls them.
const TOPICS = {
  labs: ['labs', 'read this first: the loop, the commands, the shared rules and the rules of this project'],
  video: ['video-lab', 'narrated explainer videos'],
  slides: ['slide-lab', 'slide decks'],
  figure: ['figure-lab', 'figures, animated figures and site scenes'],
  sim: ['sim-lab', 'simulations with controls'],
  style: ['style', 'set up, make or change the look'],
  'visual-core': ['visual-core', 'the scene engine, for anyone who writes a scene'],
  'visual-language': ['visual-language', 'colour, text and checks (part of labs)'],
};
const topicOf = (name) => Object.keys(TOPICS).find((t) => TOPICS[t][0] === name);
const STARTERS = ['labs.project', 'visual-language.project'];
// Up to 2.0 the package was called visual-labs. Files it managed under that name are recognised and move to the new one.
const BEGIN = /<!-- (brisingo|visual-labs):begin/;
const HEADER = /^<!-- Managed by (?:Brisingo|visual-labs) .*?\(sha256:([0-9a-f]{12})\).*-->\n/m;

const [cmd, ...args] = process.argv.slice(2);
const has = (f) => args.includes(f);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const posix = (p) => p.split(sep).join('/');
const lf = (s) => s.replace(/\r\n/g, '\n');
const sha = (s) => createHash('sha256').update(lf(s)).digest('hex').slice(0, 12);
const shown = (p) => posix(relative(process.cwd(), p)) || '.';
const fail = (m) => { console.error(m); process.exit(1); };

// Write UTF-8 without BOM and keep the line endings of an existing file.
function writeText(file, text) {
  const crlf = existsSync(file) && readFileSync(file, 'utf8').includes('\r\n');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, crlf ? lf(text).replace(/\n/g, '\r\n') : lf(text));
}

// Kokoro voice ids start with a language letter (kokoro-onnx language codes).
const KOKORO_LANG = { a: 'en-us', b: 'en-gb', e: 'es', f: 'fr-fr', h: 'hi', i: 'it', j: 'ja', p: 'pt-br', z: 'cmn' };
const SUGGESTED = ['bm_george', 'bm_lewis', 'bf_emma', 'bf_isabella', 'am_michael', 'am_adam', 'af_heart', 'af_bella'];
const kokoroId = (v) => v.replace(/^kokoro:/, '');
const langOf = (v) => KOKORO_LANG[kokoroId(v)[0]] ?? 'en-us';
const normVoice = (v) => (/^[a-z]{2}_[a-z]+$/.test(v) ? `kokoro:${v}` : v);

// ---------------------------------------------------------------- context and rendering
async function context() {
  const c = await import('./config.mjs');
  const { PROJECT, WORK, config, paths } = c;
  const rel = (p) => posix(relative(PROJECT, p)) || '.';
  const agentRoot = resolve(PROJECT, config.agent?.root ?? '.');
  const instructions = config.agent?.instructions ?? '.github/instructions';
  const instrDir = resolve(agentRoot, instructions);
  const proj = posix(relative(agentRoot, PROJECT));
  const root = posix(relative(instrDir, agentRoot));
  // Projects from before 0.11 have no agent.files: they keep their copies if they have any.
  const agentsFile = join(agentRoot, 'AGENTS.md');
  const copies = config.agent?.files ?? (MANAGED.some((n) => existsSync(join(instrDir, `${n}.instructions.md`)))
    || (existsSync(agentsFile) && BEGIN.test(readFileSync(agentsFile, 'utf8'))));
  // The project's own rules stay where they are; new ones go next to the copies, or else in the work folder.
  const projectFile = (n) => {
    const inInstructions = join(instrDir, `${n}.instructions.md`);
    return copies || existsSync(inInstructions) ? inInstructions : join(WORK, `${n}.instructions.md`);
  };
  const vars = {
    project: proj ? `${proj}/` : './',
    root: root ? `${root}/` : '',
    tool: rel(TOOL),
    work: rel(WORK),
    brand: config.brand ?? '',
    version: VERSION,
    'video.voice': config.video?.voice ?? '',
    'video.rate': config.video?.rate ?? '',
    'agent.instructions': instructions,
  };
  for (const [k, v] of Object.entries(paths)) if (typeof v === 'string') vars[`paths.${k}`] = rel(v);
  // One row per colour for the project's own file; a style says what its colours mean.
  const tokens = existsSync(paths.tokens) ? readJson(paths.tokens) : {};
  vars.ink = tokens.ink ?? '#3a3a3a';
  vars.meanings = tokens.meaning
    ? Object.entries(tokens.meaning).map(([k, v]) => `| \`${k}\` | ${v} |`).join('\n')
    : '| `ink` | text and structure |\n| `accent` | TODO: the one thing to look at |\n| TODO | one row per token in the palette |';
  return { ...c, agentRoot, instrDir, agentsFile, copies, projectFile, tokens, vars };
}

function render(text, vars, name) {
  // In the package the project's own files are in agent/project; in a project all of them are in one folder.
  return lf(text).replace(/\]\((?:project|\.\.)\/([\w.-]+\.instructions\.md)/g, ']($1').replace(/\{\{([\w.]+)\}\}/g, (m, k) => {
    if (k in vars) return vars[k];
    console.warn(`  warning  ${name}: {{${k}}} has no value in labs.config.json`);
    return m;
  });
}

const withoutFrontmatter = (s) => s.replace(/^---\n[\s\S]*?\n---\n+/, '');

// The same text for a project without copies: a link to an instruction file becomes the guide command that prints it.
const INSTRUCTION = /\[[^\]]*\]\((?:[\w./-]*\/)?([\w.-]+)\.instructions\.md(?:#[\w-]+)?\)|`?(?:[\w./-]*\/)?([\w.-]+)\.instructions\.md`?/g;
function asGuide(text, ctx) {
  return text.replace(INSTRUCTION, (m, linked, named) => {
    const name = linked ?? named;
    if (STARTERS.includes(name)) return `\`${posix(relative(ctx.agentRoot, ctx.projectFile(name)))}\``;
    return topicOf(name) ? `\`npx brisingo guide ${topicOf(name)}\`` : m;
  });
}

// The header goes right after the frontmatter; its hash covers the rest of the file.
function withHeader(name, body) {
  const fm = body.match(/^---\n[\s\S]*?\n---\n/);
  const at = fm ? fm[0].length : 0;
  const header = `<!-- Managed by Brisingo ${VERSION} from agent/${name} (sha256:${sha(body)}). Change the package and run npx brisingo update; local edits are kept unless --force. -->\n`;
  return body.slice(0, at) + header + body.slice(at);
}

// ---------------------------------------------------------------- plans: what each file should become
function agentPlan(ctx) {
  if (!ctx.copies) return [];
  const items = MANAGED.map((n) => {
    const name = `${n}.instructions.md`;
    const file = join(ctx.instrDir, name);
    const next = withHeader(name, render(readFileSync(join(AGENT, name), 'utf8'), ctx.vars, name));
    if (!existsSync(file)) return { file, next, state: 'create' };
    const cur = lf(readFileSync(file, 'utf8'));
    if (cur === next) return { file, next, state: 'same' };
    const h = cur.match(HEADER);
    return { file, next, state: h && sha(cur.replace(HEADER, '')) === h[1] ? 'update' : 'edited' };
  });
  const file = ctx.agentsFile;
  const block = render(readFileSync(join(AGENT, 'AGENTS.block.md'), 'utf8'), ctx.vars, 'AGENTS.block.md').trimEnd();
  if (!existsSync(file)) return [...items, { file, next: `${block}\n`, state: 'create' }];
  const cur = lf(readFileSync(file, 'utf8'));
  const begin = cur.match(BEGIN);
  const a = begin?.index ?? -1;
  const end = `<!-- ${begin?.[1]}:end -->`;
  const b = cur.indexOf(end);
  const next = a >= 0 && b > a ? cur.slice(0, a) + block + cur.slice(b + end.length) : `${cur.trimEnd()}\n\n${block}\n`;
  return [...items, { file, next, state: next === cur ? 'same' : 'update' }];
}

function assetPlan(ctx) {
  const src = join(TOOL, 'visual-core');
  const dst = ctx.paths.visualCore;
  if (resolve(src) === resolve(dst)) return [];
  const items = readdirSync(src).map((f) => {
    const from = join(src, f);
    const file = join(dst, f);
    if (!existsSync(file)) return { file, from, state: 'create' };
    // Git on Windows may check the copy out with other line endings: that is not a difference.
    const same = lf(readFileSync(from, 'utf8')) === lf(readFileSync(file, 'utf8'));
    return { file, from, state: same ? 'same' : 'update' };
  });
  // The corners, lines and title card of the style, for the site: load style.js before the other two.
  const shape = shapeOf(ctx.tokens);
  if (!ctx.tokens.shape) return items;
  const file = join(dst, 'style.js');
  const next = `// Written by brisingo sync-assets from shape in the tokens. Load it before engine.js.\nwindow.STYLE = ${JSON.stringify(shape)};\n`;
  return [...items, { file, next, state: !existsSync(file) ? 'create' : lf(readFileSync(file, 'utf8')) === next ? 'same' : 'update' }];
}

// Returns how many files differ from the package (edited files that were kept count too).
function apply(items, { check = false, force = false } = {}) {
  let differ = 0;
  for (const it of items) {
    if (it.state === 'same') { console.log(`  ok       ${shown(it.file)}`); continue; }
    differ++;
    if (it.state === 'edited' && !force) { console.log(`  edited   ${shown(it.file)}: has local edits, kept (--force overwrites)`); continue; }
    if (check) { console.log(`  ${it.state === 'create' ? 'missing ' : 'outdated'} ${shown(it.file)}`); continue; }
    if (it.from) { mkdirSync(dirname(it.file), { recursive: true }); copyFileSync(it.from, it.file); }
    else writeText(it.file, it.next);
    console.log(`  ${{ create: 'created ', update: 'updated ', edited: 'replaced' }[it.state]} ${shown(it.file)}`);
  }
  return differ;
}

function starters(ctx) {
  for (const n of STARTERS) {
    const name = `${n}.instructions.md`;
    const file = ctx.projectFile(n);
    if (existsSync(file)) { console.log(`  ok       ${shown(file)} (project file, never overwritten)`); continue; }
    const text = render(readFileSync(join(AGENT, 'project', name), 'utf8'), ctx.vars, name);
    writeText(file, ctx.copies ? text : asGuide(withoutFrontmatter(text), ctx));
    console.log(`  created  ${shown(file)} (project file: fill in the TODOs)`);
  }
}

// ---------------------------------------------------------------- guide and copies
async function guide() {
  const ctx = await context();
  const asked = args.find((a) => !a.startsWith('--'));
  const topic = TOPICS[asked] ? asked : { slide: 'slides', scene: 'visual-core' }[asked] ?? topicOf(asked);
  if (asked && !topic) fail(`No guide "${asked}". There is ${Object.keys(TOPICS).join(', ')}.`);
  const managed = (n) => asGuide(withoutFrontmatter(render(readFileSync(join(AGENT, `${n}.instructions.md`), 'utf8'), ctx.vars, n)), ctx);
  const look = ctx.projectFile('visual-language.project');
  const todo = !existsSync(look) || readFileSync(look, 'utf8').includes('TODO');
  const out = [`Brisingo ${VERSION}. Run commands from ${posix(ctx.PROJECT)}. Paths below start at ${posix(ctx.agentRoot)}.`];
  if (todo && topic !== 'style') out.push('The look of this project is not set up yet: follow `npx brisingo guide style` before any other visual work.');
  if (!topic) {
    out.push(`Instructions for an agent, or for you:\n\n${Object.entries(TOPICS).map(([t, [, about]]) => `  npx brisingo guide ${t.padEnd(16)} ${about}`).join('\n')}`);
  } else {
    if (!['labs', 'visual-language'].includes(topic)) out.push('Read `npx brisingo guide labs` too, once per session: it has the shared rules and the rules of this project.');
    out.push(managed(TOPICS[topic][0]));
    if (topic === 'labs') {
      out.push(managed('visual-language'));
      for (const n of STARTERS) {
        const file = ctx.projectFile(n);
        out.push(existsSync(file) ? asGuide(withoutFrontmatter(lf(readFileSync(file, 'utf8'))), ctx) : `${shown(file)} is missing: npx brisingo init creates it.`);
      }
    }
  }
  console.log(out.map((s) => s.trim()).join('\n\n'));
}

function keepCopies(ctx, files) {
  const cfg = readJson(ctx.CONFIG_FILE);
  cfg.agent = { ...cfg.agent, files };
  writeText(ctx.CONFIG_FILE, `${JSON.stringify(cfg, null, 2)}\n`);
}

async function agentFiles() {
  const [sub] = args.filter((a) => !a.startsWith('--'));
  if (!['add', 'remove'].includes(sub)) fail('Usage: agent-files add | remove [--force]');
  let ctx = await context();
  if (sub === 'add') {
    // The copies link to the project's own rules in the same folder.
    for (const n of STARTERS) {
      const from = join(ctx.WORK, `${n}.instructions.md`);
      const to = join(ctx.instrDir, `${n}.instructions.md`);
      if (!existsSync(from) || existsSync(to)) continue;
      mkdirSync(ctx.instrDir, { recursive: true });
      renameSync(from, to);
      console.log(`  moved    ${shown(from)} to ${shown(to)}`);
    }
    keepCopies(ctx, true);
    // Read the config again in a new process: the modules keep the old one.
    process.exit(spawnSync(process.execPath, [join(TOOL, 'manage.mjs'), 'update', ...(has('--force') ? ['--force'] : [])], { stdio: 'inherit' }).status ?? 1);
  }
  ctx = { ...ctx, copies: true }; // plan for the files that an earlier run kept, too
  let kept = 0;
  for (const it of agentPlan(ctx).filter((i) => i.file !== ctx.agentsFile)) {
    if (it.state === 'create') continue;
    if (it.state === 'edited' && !has('--force')) { kept++; console.log(`  edited   ${shown(it.file)}: has local edits, kept (--force removes it)`); continue; }
    rmSync(it.file);
    console.log(`  removed  ${shown(it.file)}`);
  }
  if (existsSync(ctx.agentsFile)) {
    const cur = lf(readFileSync(ctx.agentsFile, 'utf8'));
    const begin = cur.match(BEGIN);
    const end = begin && `<!-- ${begin[1]}:end -->`;
    const b = begin ? cur.indexOf(end) : -1;
    if (begin && b > begin.index) {
      const rest = [cur.slice(0, begin.index).trimEnd(), cur.slice(b + end.length).trim()].filter(Boolean).join('\n\n');
      if (rest) writeText(ctx.agentsFile, `${rest}\n`); else rmSync(ctx.agentsFile);
      console.log(`  ${rest ? 'updated  ' : 'removed  '}${shown(ctx.agentsFile)}${rest ? ' (without the Brisingo block)' : ''}`);
    }
  }
  keepCopies(ctx, false);
  for (const n of STARTERS) if (existsSync(ctx.projectFile(n))) console.log(`  ok       ${shown(ctx.projectFile(n))} (project file, stays)`);
  if (kept) console.log('\nMove your edits to the project files, then run this again with --force.');
  console.log('\nThe instructions now come from npx brisingo guide: npx brisingo init --agents-line tells your agent so in AGENTS.md. Links to the removed files in your own documents need a change.');
}

// ---------------------------------------------------------------- voices
async function voiceList(ctx) {
  const bin = join(modelDir(ctx.WORK), 'voices-v1.0.bin');
  if (!existsSync(bin)) return null;
  const { labsPython } = await import('./env.mjs');
  const r = spawnSync(labsPython(), ['-c', 'import sys, numpy as np; print("\\n".join(sorted(np.load(sys.argv[1]).files)))', bin], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split(/\r?\n/).filter(Boolean) : null;
}

async function voices() {
  const ctx = await context();
  let list = await voiceList(ctx);
  const current = ctx.config.video?.voice ?? '';

  const tryVoice = opt('--try');
  if (tryVoice) {
    const id = kokoroId(normVoice(tryVoice));
    if (!normVoice(tryVoice).startsWith('kokoro:')) fail('--try works with Kokoro voices (for example bm_george).');
    const { venvPython } = await import('./env.mjs');
    if (!venvPython()) fail('Hearing a voice needs Python packages. Run npx brisingo setup first.');
    const failed = await downloadModels(modelDir(ctx.WORK));
    if (failed.length) fail(failed.join('\n'));
    list = await voiceList(ctx);
    if (!list) fail('The voices could not be read. Run npx brisingo setup.');
    if (!list.includes(id)) fail(`Unknown voice ${id}. Run npx brisingo voices for the list.`);
    const { labsPython } = await import('./env.mjs');
    const out = join(ctx.WORK, 'video', 'out', 'voices');
    mkdirSync(out, { recursive: true });
    const wav = join(out, `${id}.wav`);
    const jobs = join(out, 'jobs.json');
    const text = opt('--text') ?? 'Welcome. In this short video we look at how it works, step by step, and why it matters.';
    writeFileSync(jobs, JSON.stringify([{ text, out: wav }]));
    const rate = opt('--rate') ?? ctx.config.video?.rate ?? '+0%';
    const r = spawnSync(labsPython(), [join(TOOL, 'video', 'tts-kokoro.py'), jobs, id, rate, modelDir(ctx.WORK), langOf(id)], { stdio: 'inherit' });
    if (r.status !== 0) process.exit(1);
    console.log(`Listen: ${wav}`);
    return;
  }

  let voice = opt('--set');
  const rate = opt('--rate');
  if (voice || rate) {
    const cfg = JSON.parse(readFileSync(ctx.CONFIG_FILE, 'utf8'));
    cfg.video ??= {};
    if (voice) {
      voice = normVoice(voice);
      if (voice.startsWith('kokoro:')) {
        if (list && !list.includes(kokoroId(voice))) fail(`Unknown voice ${kokoroId(voice)}. Run npx brisingo voices for the list.`);
        cfg.video.lang = langOf(voice);
      } else console.warn('  warning  only Kokoro voices are offline and free to publish; others are for drafts.');
      cfg.video.voice = voice;
    }
    if (rate) {
      if (!/^[+-]?\d+%$/.test(rate)) fail('Rate is a percentage such as -5% or +10%.');
      cfg.video.rate = rate;
    }
    writeText(ctx.CONFIG_FILE, `${JSON.stringify(cfg, null, 2)}\n`);
    console.log(`Voice ${cfg.video.voice ?? '(none)'}, rate ${cfg.video.rate ?? '+0%'} saved in ${shown(ctx.CONFIG_FILE)}.`);
    // The instruction files name the voice: refresh them (local edits are kept).
    spawnSync(process.execPath, [join(TOOL, 'manage.mjs'), 'update'], { stdio: 'inherit' });
    return;
  }

  console.log(`Current voice: ${current || '(none)'}, rate ${ctx.config.video?.rate ?? '+0%'}`);
  if (!list) {
    console.log(`The voices are not downloaded yet: the first video or --try does that. Good English voices: ${SUGGESTED.join(', ')}.`);
    return;
  }
  const byLang = {};
  for (const v of list) (byLang[KOKORO_LANG[v[0]] ?? '?'] ??= []).push(v);
  for (const [lang, vs] of Object.entries(byLang)) {
    console.log(`\n${lang}`);
    console.log(`  ${vs.map((v) => (`kokoro:${v}` === current ? `*${v}` : v)).join('  ')}`);
  }
  console.log('\nThe second letter is f (female) or m (male). Hear one: npx brisingo voices --try <id>. Choose: --set <id> [--rate -5%].');
}

// ---------------------------------------------------------------- init
// One line in AGENTS.md is enough for an agent to find the rest. It is the project's file: only with a yes or --agents-line.
async function agentsLine(ctx) {
  const cur = existsSync(ctx.agentsFile) ? lf(readFileSync(ctx.agentsFile, 'utf8')) : '';
  if (cur.includes('npx brisingo guide')) { console.log(`  ok       ${shown(ctx.agentsFile)} names npx brisingo guide`); return; }
  const folder = ctx.vars.project === './' ? '' : ` in \`${ctx.vars.project}\``;
  const line = `For videos, slides, figures and simulations, run \`npx brisingo guide\`${folder} first.`;
  let yes = has('--agents-line');
  if (!yes && process.stdin.isTTY && !opt('--brand')) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    console.log(`Your coding agent finds Brisingo with this line in ${shown(ctx.agentsFile)}:\n  ${line}`);
    yes = !/^n/i.test((await rl.question('Add it? [Y/n]: ')).trim());
    rl.close();
  }
  if (!yes) { console.log(`  todo     add this line to ${shown(ctx.agentsFile)}, so your agent finds Brisingo (or run init --agents-line):\n           ${line}`); return; }
  writeText(ctx.agentsFile, cur.trim() ? `${cur.trimEnd()}\n\n${line}\n` : `${line}\n`);
  console.log(`  ${cur ? 'updated ' : 'created '} ${shown(ctx.agentsFile)} (one line)`);
}

async function init() {
  const cwd = process.cwd();
  const cfgFile = join(cwd, 'labs.config.json');
  if (existsSync(cfgFile)) console.log('labs.config.json exists: adding what is missing and refreshing the managed files.');
  else {
    const pkg = existsSync(join(cwd, 'package.json')) ? JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) : {};
    const defBrand = pkg.name ?? basename(cwd);
    let brand = opt('--brand');
    let voice = opt('--voice');
    if (process.stdin.isTTY && (!brand || !voice)) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      if (!brand) brand = (await rl.question(`Brand, shown in video and deck footers [${defBrand}]: `)).trim();
      if (!voice) {
        console.log(`Kokoro voices (offline, free to publish): ${SUGGESTED.join(', ')}`);
        console.log('  first letter b = British, a = American; second letter f = female, m = male. Hear them later with npx brisingo voices --try <id>.');
        console.log('  Samples of every English voice: https://github.com/mirloomstudios/brisingo/tree/main/voices');
        voice = (await rl.question('Voice [bm_george]: ')).trim();
      }
      rl.close();
    }
    brand ||= defBrand;
    voice = normVoice(voice || 'bm_george');
    const work = posix(opt('--work') ?? 'labs');
    const w = (p) => `${work}/${p}`;
    const cfg = {
      $schema: `./${posix(relative(cwd, join(TOOL, 'schema', 'labs.config.schema.json')))}`,
      configVersion: 1,
      brand,
      ...(opt('--tagline') ? { tagline: opt('--tagline') } : {}),
      video: { voice, rate: '+0%', ...(voice.startsWith('kokoro:') ? { lang: langOf(voice) } : {}) },
      agent: { root: posix(opt('--agent-root') ?? '.'), files: has('--agent-files') },
      paths: {
        work,
        tokens: w('visual-tokens.json'),
        visualCore: 'static/visual-core',
        figures: 'static/figures',
        scenes: 'static/scenes',
        videoScenesOut: 'static/scenes/video',
        sims: 'static/sims',
        videos: w('video'),
        decks: w('slide'),
        figureDrafts: w('figure/drafts'),
        figureBaseline: w('figure/baseline.json'),
        videoScenes: w('figure/video-scenes.json'),
        lessons: {},
      },
    };
    writeText(cfgFile, `${JSON.stringify(cfg, null, 2)}\n`);
    console.log(`  created  labs.config.json (brand ${brand}, voice ${voice})`);
  }

  if (opt('--style')) findStyle(opt('--style'));
  let ctx = await context();
  const { paths, WORK } = ctx;
  const seed = [
    [paths.tokens, () => readFileSync(join(TOOL, 'assets', 'visual-tokens.json'), 'utf8')],
    [paths.figureBaseline, () => `${JSON.stringify({ exempt: [], knownDrift: [] }, null, 2)}\n`],
    [paths.videoScenes, () => '{}\n'],
    [join(WORK, '.gitignore'), () => ['.venv/', '*/out/', 'video/cache/', 'video/models/', ''].join('\n')],
  ];
  for (const [file, make] of seed) {
    if (!file || existsSync(file)) continue;
    writeText(file, make());
    console.log(`  created  ${shown(file)}`);
  }
  if (opt('--style')) useStyle(ctx, opt('--style'), has('--force'));
  for (const dir of [paths.videos, paths.decks, paths.figureDrafts, paths.figures, paths.scenes, paths.sims]) mkdirSync(dir, { recursive: true });
  ctx = await context(); // the tokens exist now

  console.log('\nProject files');
  starters(ctx);
  if (ctx.copies) { console.log('\nAgent files'); apply(agentPlan(ctx)); }
  const assets = assetPlan(ctx);
  if (assets.length) { console.log('\nAssets'); apply(assets); }

  if (!ctx.copies) { console.log('\nAgent'); await agentsLine(ctx); }

  console.log(`
Your turn:
  1. npx brisingo setup             (venv and Python packages for videos; checks Node and the browser)
  2. Check the paths in labs.config.json (figures, scenes, sims, lessons) and gitignore ${posix(relative(cwd, paths.videoScenesOut))}/.
  3. Ask your agent to "set up the Brisingo look": it asks a few questions, edits ${posix(relative(cwd, paths.tokens))},
     checks the result with npx brisingo style and fills in the TODOs in the two *.project.instructions.md files.
  4. Optional: npm scripts such as "video": "brisingo video".`);
}

// ---------------------------------------------------------------- styles
// style.mjs finds them: by name in styles/, or a folder of your own.
const findStyle = (name) => styleFolder(name) ?? fail(`No style "${name}". There is ${styleNames().join(', ')}, or give a folder with a visual-tokens.json.`);
const styleTokens = (name) => readJson(join(findStyle(name), 'visual-tokens.json'));
const look = ({ motion, figure, ...rest }) => JSON.stringify(rest);

function useStyle(ctx, name, force) {
  const folder = findStyle(name);
  const { paths, WORK, CONFIG_FILE } = ctx;
  const next = styleTokens(name);
  const cfg = readJson(CONFIG_FILE);
  const fonts = join(WORK, 'fonts');
  if (existsSync(paths.tokens)) {
    const cur = readJson(paths.tokens);
    const starts = [readJson(join(TOOL, 'assets', 'visual-tokens.json')), ...styleNames().map(styleTokens)].map(look);
    const ownFont = cfg.paths.font && dirname(paths.font) !== fonts;
    if (!force && (!starts.includes(look(cur)) || ownFont)) fail(`${shown(paths.tokens)}${ownFont ? ' and paths.font were' : ' was'} changed for this project. --force replaces the look; the figure and motion rules stay.`);
    // The rules for figures and motion belong to the project, not to the look.
    for (const k of ['motion', 'figure']) if (k in cur) next[k] = cur[k]; else delete next[k];
  }
  const files = readdirSync(folder).filter((f) => /\.(woff2|txt)$/.test(f)); // the font and its licence
  for (const f of files) { mkdirSync(fonts, { recursive: true }); copyFileSync(join(folder, f), join(fonts, f)); }
  const font = styleFont(folder) && basename(styleFont(folder));
  if (font) cfg.paths.font = posix(relative(ctx.PROJECT, join(fonts, font)));
  else delete cfg.paths.font;
  writeText(CONFIG_FILE, `${JSON.stringify(cfg, null, 2)}\n`);
  writeText(paths.tokens, tidy(next));
  console.log(`  style    ${name}: ${shown(paths.tokens)}${font ? ` and ${shown(join(fonts, font))}` : ''}`);
}
// JSON with short lists on one line.
const tidy = (o) => `${JSON.stringify(o, null, 2).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (m, a) => `[${a.replace(/\s*\n\s*/g, ' ')}]`)}\n`;

async function style() {
  const [sub, a] = args.filter((x) => !x.startsWith('--'));
  if (sub === 'list') {
    for (const n of styleNames()) console.log(`  ${n.padEnd(9)} ${styleTokens(n).style.about}`);
    console.log(`\nnpx brisingo style try ${styleNames().join(' ')}   see them side by side\nnpx brisingo style use <name>                start this project from one of them; then change it as you like`);
    return;
  }
  if (sub === 'use') {
    if (!a) fail('Usage: style use <name or folder>. npx brisingo style list shows them.');
    const ctx = await context();
    const before = ctx.tokens.colors ?? {};
    useStyle(ctx, a, has('--force'));
    apply(assetPlan(await context()));
    const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.svg') ? [join(dir, e.name)] : []));
    const now = new Set(Object.values(styleTokens(a).colors));
    const gone = Object.values(before).filter((hex) => !now.has(hex));
    const old = [ctx.paths.figures, ctx.paths.figureDrafts].flatMap(walk).filter((f) => { const s = readFileSync(f, 'utf8').toLowerCase(); return gone.some((hex) => s.includes(hex.toLowerCase())); });
    if (old.length) console.log(`\n${old.length} figure(s) still have the old colours: npx brisingo check-figures names them.`);
    console.log(`\nNext: npx brisingo style shows it. The colour table in ${shown(ctx.projectFile('visual-language.project'))} must say what each colour means (meaning in the tokens).`);
    return;
  }
  if (sub === 'check') {
    const file = a ? (styleFolder(a) ? join(styleFolder(a), 'visual-tokens.json') : resolve(a)) : (await context()).paths.tokens;
    if (!existsSync(file)) fail(`${shown(file)} not found.`);
    const t = readJson(file);
    const { errors, warnings, rows } = checkStyle(t);
    if (!a) {
      const { paths } = await context();
      if (!existsSync(paths.font)) errors.push(`paths.font: ${shown(paths.font)} not found`);
    }
    console.log(`${t.style?.name ?? 'Style'}: contrast with the page (text needs 4.5, lines need 3)`);
    for (const name of new Set(rows.map((r) => r.name))) {
      const cell = (mode) => { const r = rows.find((x) => x.mode === mode && x.name === name); return r ? `${mode} ${r.hex} ${r.contrast.toFixed(1).padStart(4)}` : ''; };
      console.log(`  ${name.padEnd(9)} ${cell('light')}   ${cell('dark')}`);
    }
    errors.forEach((m) => console.log(`ERROR ${m}`));
    warnings.forEach((m) => console.log(`WARN  ${m}`));
    console.log(`\nstyle check: ${errors.length} errors, ${warnings.length} warnings`);
    process.exit(errors.length ? 1 : 0);
  }
  fail('Usage: style list | use <name> | check [file]');
}

// ---------------------------------------------------------------- templates
// Package templates (figure/templates, figure/fragments, sim/templates, video/templates, slide/templates) and the project's own
// (<paths.templates>/figure/<name>.svg, sim/<name>.js, video/<name>/, deck/<name>/). The project's win on a name clash.
const BUILTIN = {
  'static-figure': ['figure', join(TOOL, 'figure', 'templates', 'static-figure.svg')],
  'figure-animated': ['figure', join(TOOL, 'figure', 'templates', 'figure-animated.svg')],
  'states-and-arrows': ['figure', join(TOOL, 'figure', 'fragments', 'states-and-arrows.svg')],
  axes: ['figure', join(TOOL, 'figure', 'fragments', 'axes.svg')],
  panels: ['figure', join(TOOL, 'figure', 'fragments', 'panels.svg')],
  sim: ['sim', join(TOOL, 'sim', 'templates', 'sim.js')],
  video: ['video', join(TOOL, 'video', 'templates')],
  deck: ['deck', join(TOOL, 'slide', 'templates')],
};
const FILE_EXT = { figure: '.svg', sim: '.js' }; // kinds that are one file; the others are folders
const SKIP = new Set(['__pycache__', 'out', 'node_modules']);
const TEXT = /\.(svg|json|m?js|py|md|css|html)$/;

function templateList(ctx) {
  const all = new Map(Object.entries(BUILTIN).map(([name, [kind, src]]) => [name, { name, kind, src, project: false }]));
  for (const kind of ['figure', 'sim', 'video', 'deck']) {
    const dir = join(ctx.paths.templates, kind);
    if (!existsSync(dir)) continue;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const ext = FILE_EXT[kind];
      if (ext ? !(e.isFile() && e.name.endsWith(ext)) : !e.isDirectory()) continue;
      const name = ext ? basename(e.name, ext) : e.name;
      all.set(name, { name, kind, src: join(dir, e.name), project: true });
    }
  }
  return all;
}

// The package's templates have the look of assets/visual-tokens.json; a copy gets the look of the project,
// and no text below the project's smallest size.
function restyler(tokens) {
  const start = readJson(join(TOOL, 'assets', 'visual-tokens.json'));
  const hex = new Map(Object.entries(start.colors).map(([name, from]) => [from.toLowerCase(), tokens.colors?.[name] ?? from]));
  const width = new Map(['main', 'thin', 'guide'].map((k) => [String(start.stroke[k]), tokens.stroke?.[k] ?? start.stroke[k]]));
  const smallest = Math.min(...Object.values(tokens.font?.size ?? {}).flat().filter(Number.isFinite));
  return (s, file) => {
    s = s.replace(/#[0-9a-f]{6}\b/gi, (h) => hex.get(h.toLowerCase()) ?? h);
    if (!file.endsWith('.svg')) return s;
    if (Number.isFinite(smallest)) s = s.replace(/font-size="([\d.]+)"/g, (m, size) => (Number(size) < smallest ? `font-size="${smallest}"` : m));
    return s.replaceAll(`font-family="${start.font.family}"`, `font-family="${(tokens.font?.family ?? start.font.family).replace(/"/g, "'")}"`)
      .replace(/stroke-width="([\d.]+)"/g, (m, w) => (width.has(w) ? `stroke-width="${width.get(w)}"` : m))
      .replaceAll(` opacity="${start.opacity.secondaryText}"`, ` opacity="${tokens.opacity?.secondaryText ?? start.opacity.secondaryText}"`);
  };
}

function copyTemplate(src, dest, ctx, name, raw = false) {
  const restyle = raw ? undefined : restyler(ctx.tokens);
  // Without a name the placeholders stay: an ejected template is still a template.
  name &&= basename(name);
  const title = name?.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const one = (from, to) => {
    mkdirSync(dirname(to), { recursive: true });
    if (raw || !TEXT.test(from)) { copyFileSync(from, to); return; }
    let s = readFileSync(from, 'utf8');
    if (name) s = s.replace(/__TITLE__/g, title).replace(/__NAME__/g, name);
    writeText(to, restyle(s, from));
  };
  const walk = (from, to) => {
    if (!statSync(from).isDirectory()) return one(from, to);
    for (const e of readdirSync(from)) if (!SKIP.has(e)) walk(join(from, e), join(to, e));
  };
  walk(src, dest);
}

function template() {
  const [sub, a, b] = args.filter((x) => !x.startsWith('--'));
  return context().then((ctx) => {
    const all = templateList(ctx);
    const find = (n) => all.get(n) ?? fail(`No template "${n}". npx brisingo template list shows them.`);
    const force = has('--force');
    const guard = (p) => { if (existsSync(p) && !force) fail(`${shown(p)} exists (--force replaces it).`); };
    const projectDir = (kind, name) => join(ctx.paths.templates, kind, name + (FILE_EXT[kind] ?? ''));
    if (!sub || sub === 'list') {
      console.log(`Templates (project templates in ${shown(ctx.paths.templates)} win over the package's)\n`);
      for (const t of all.values()) console.log(`  ${t.kind.padEnd(7)} ${t.name.padEnd(20)} ${t.project ? 'project' : 'package'}`);
      console.log('\nnpx brisingo template use <template> <new-name>   start a figure draft, a sim, a video or a deck from it');
      console.log('npx brisingo template eject <template>           copy a package template into the project to change it');
      console.log('npx brisingo template add <name> <path>          add a finished figure (.svg), sim (.js), video or deck folder as a project template');
      return;
    }
    if (sub === 'use') {
      if (!a || !b) fail('Usage: template use <template> <new-name>');
      const t = find(a);
      const dest = { figure: join(ctx.paths.figureDrafts, `${b}.svg`), sim: join(ctx.paths.simDrafts, `${b}.js`), video: join(ctx.paths.videos, b), deck: join(ctx.paths.decks, b) }[t.kind];
      guard(dest);
      if (t.kind === 'sim') guard(join(ctx.paths.sims, `${b}.js`));
      copyTemplate(t.src, dest, ctx, b);
      const next = { figure: `npx brisingo render-figures ${b}`, sim: `npx brisingo render-sims ${basename(b)} --open. Move it to ${shown(ctx.paths.sims)} to publish it`, video: `npx brisingo video ${b} --sheets`, deck: `npx brisingo slides ${b} --sheets` }[t.kind];
      console.log(`  created  ${shown(dest)} (from ${t.project ? 'project' : 'package'} template ${t.name})\nNext: edit it, then ${next}`);
    } else if (sub === 'eject') {
      if (!a) fail('Usage: template eject <template>');
      const t = find(a);
      if (t.project) fail(`${t.name} is already a project template: ${shown(t.src)}`);
      const dest = projectDir(t.kind, t.name);
      guard(dest);
      copyTemplate(t.src, dest, ctx);
      console.log(`  created  ${shown(dest)}: edit it here; "template use ${t.name}" and render-figures now take this copy.`);
    } else if (sub === 'add') {
      if (!a || !b) fail('Usage: template add <name> <path-to-svg-or-folder>');
      const src = resolve(b);
      if (!existsSync(src)) fail(`${b} not found.`);
      const dir = statSync(src).isDirectory();
      const kind = !dir ? (src.endsWith('.svg') ? 'figure' : src.endsWith('.js') ? 'sim' : fail('A template is an .svg figure, a .js sim, or a video or deck folder.'))
        : existsSync(join(src, 'narration.json')) ? 'video' : existsSync(join(src, 'deck.mjs')) ? 'deck' : fail('The folder holds no narration.json (video) or deck.mjs (deck).');
      const dest = projectDir(kind, a);
      guard(dest);
      copyTemplate(src, dest, ctx, a, true);
      console.log(`  created  ${shown(dest)} (${kind} template ${a})\nUse it: npx brisingo template use ${a} <new-name>. Name it in ${shown(ctx.projectFile('labs.project'))} if it is the default for ${kind}s.`);
    } else fail(`Unknown template command: ${sub}. Use list, use, eject or add.`);
  });
}

// ---------------------------------------------------------------- doctor
async function doctor() {
  const ctx = await context();
  let problems = 0;
  console.log(`Brisingo ${VERSION}, config ${shown(ctx.CONFIG_FILE)}`);

  console.log('\nConfig paths');
  const generated = new Set(['work', 'videoScenesOut', 'templates', 'simDrafts']);
  for (const [k, v] of Object.entries(ctx.paths)) {
    for (const [key, p] of typeof v === 'string' ? [[k, v]] : Object.entries(v).map(([l, q]) => [`${k}.${l}`, q])) {
      if (existsSync(p)) console.log(`  ok       ${key}: ${shown(p)}`);
      else if (generated.has(key)) console.log(`  later    ${key}: ${shown(p)} (created when needed)`);
      else { problems++; console.log(`  MISSING  ${key}: ${shown(p)}`); }
    }
  }

  console.log('\nVoice');
  const voice = ctx.config.video?.voice;
  if (!voice) console.log('  warning  no video.voice: choose one with npx brisingo voices');
  else if (voice.startsWith('kokoro:')) {
    const list = await voiceList(ctx);
    if (!list) console.log(`  ok       ${voice} (models not downloaded, cannot verify)`);
    else if (list.includes(kokoroId(voice))) console.log(`  ok       ${voice}`);
    else { problems++; console.log(`  MISSING  ${voice} is not a Kokoro voice`); }
  } else console.log(`  warning  ${voice} is not a Kokoro voice: drafts only`);

  console.log('\nLook');
  const lang = ctx.projectFile('visual-language.project');
  const starterTokens = existsSync(ctx.paths.tokens) && lf(readFileSync(ctx.paths.tokens, 'utf8')).replace(/visual-labs/g, 'Brisingo').replace(/npx Brisingo/g, 'npx brisingo') === lf(readFileSync(join(TOOL, 'assets', 'visual-tokens.json'), 'utf8'));
  if (existsSync(lang) && readFileSync(lang, 'utf8').includes('TODO')) console.log(`  todo     ${shown(lang)} has TODOs: ask your agent to "set up the Brisingo look" (npx brisingo guide style)`);
  else if (starterTokens) console.log(`  todo     ${shown(ctx.paths.tokens)} is the starter palette: ask your agent to "set up the Brisingo look"`);
  else console.log('  ok       project tokens and visual language (npx brisingo style shows them)');

  console.log('\nSetup');
  if (spawnSync(process.execPath, [join(TOOL, 'setup.mjs'), '--check'], { stdio: 'inherit' }).status !== 0) problems++;

  console.log('\nAssets');
  const assets = assetPlan(ctx);
  if (!assets.length) console.log('  ok       the site uses the package copy of the visual core');
  problems += apply(assets, { check: true });
  console.log('\nAgent files');
  for (const n of STARTERS) {
    const file = ctx.projectFile(n);
    if (existsSync(file)) console.log(`  ok       ${shown(file)}`);
    else { problems++; console.log(`  missing  ${shown(file)} (npx brisingo init creates it)`); }
  }
  if (!ctx.copies) console.log('  ok       no copies of the instructions: npx brisingo guide prints them');
  problems += apply(agentPlan(ctx), { check: true });

  console.log(problems ? `\n${problems} problem(s). npx brisingo update refreshes managed files; setup installs what is missing.` : '\nAll good.');
  process.exit(problems ? 1 : 0);
}

// ---------------------------------------------------------------- dispatch
if (cmd === 'init') await init();
else if (cmd === 'guide') await guide();
else if (cmd === 'agent-files') await agentFiles();
else if (cmd === 'doctor') await doctor();
else if (cmd === 'voices') await voices();
else if (cmd === 'template') await template();
else if (cmd === 'style') await style();
else if (cmd === 'sync-assets') {
  const n = apply(assetPlan(await context()), { check: has('--check') });
  process.exit(has('--check') && n ? 1 : 0);
} else if (cmd === 'update') {
  const ctx = await context();
  const check = has('--check');
  const force = has('--force');
  console.log('Assets');
  let n = apply(assetPlan(ctx), { check, force });
  console.log(ctx.copies ? 'Agent files' : 'Agent files: no copies in this project, npx brisingo guide prints them');
  n += apply(agentPlan(ctx), { check, force });
  process.exit(check && n ? 1 : 0);
} else fail(`Unknown command: ${cmd}`);
