// A throwaway project in the temp folder, made with the package's own commands.
import { spawnSync } from 'child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

export const TOOL = dirname(dirname(fileURLToPath(import.meta.url)));

export function project(...options) {
  const dir = mkdtempSync(join(tmpdir(), 'brisingo-'));
  const env = { ...process.env };
  delete env.LABS_CONFIG;
  const run = (...args) => {
    const r = spawnSync(process.execPath, [join(TOOL, 'bin', 'brisingo.mjs'), ...args], { cwd: dir, env, encoding: 'utf8' });
    return { status: r.status, out: r.stdout + r.stderr };
  };
  writeFileSync(join(dir, 'package.json'), '{ "name": "trial", "private": true }');
  symlinkSync(join(TOOL, 'node_modules'), join(dir, 'node_modules'), 'junction');
  const made = run('init', '--brand', 'Trial', '--voice', 'bm_george', ...options);
  if (made.status !== 0) throw new Error(made.out);
  const file = join(dir, 'labs.config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.paths.lessons = { en: 'lessons/en', nl: 'lessons/nl' };
  writeFileSync(file, JSON.stringify(config));
  for (const l of ['en', 'nl']) mkdirSync(join(dir, 'lessons', l), { recursive: true });
  // The link goes first: on Windows rmSync can follow it and empty the node_modules of the package.
  const remove = () => {
    unlinkSync(join(dir, 'node_modules'));
    rmSync(dir, { recursive: true, force: true });
  };
  const sim = (name) => join(dir, 'static', 'sims', `${name}.js`);
  const draft = (name) => join(dir, 'labs', 'sim', 'drafts', `${name}.js`);
  // The sample sim, published: a new one starts as a draft.
  const publishedSample = (name) => {
    const made = run('template', 'use', 'sim', name);
    if (made.status === 0) renameSync(draft(name), sim(name));
    return made;
  };
  return { dir, run, sim, draft, publishedSample, remove };
}
