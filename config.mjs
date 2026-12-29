// The project's labs.config.json: found from LABS_CONFIG, else upward from the working directory, else upward from the package.
// Every path in it is relative to the folder that holds the config (PROJECT).
import { existsSync, readFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { stop } from './stop.mjs';

export const TOOL = resolve(fileURLToPath(new URL('.', import.meta.url)));
export const VERSION = JSON.parse(readFileSync(join(TOOL, 'package.json'), 'utf8')).version;

export function findConfig() {
  const findUp = (start) => {
    for (let d = resolve(start); ; d = dirname(d)) {
      if (existsSync(join(d, 'labs.config.json'))) return join(d, 'labs.config.json');
      if (dirname(d) === d) return null;
    }
  };
  return process.env.LABS_CONFIG ? resolve(process.env.LABS_CONFIG) : findUp(process.cwd()) ?? findUp(TOOL);
}

const file = findConfig();
if (!file || !existsSync(file)) stop('labs.config.json not found: run npx brisingo init, set LABS_CONFIG or run from the project folder.');

export const CONFIG_FILE = file;
export const PROJECT = dirname(file);
export const config = JSON.parse(readFileSync(file, 'utf8'));

const abs = (v) => (typeof v === 'string' ? resolve(PROJECT, v) : Object.fromEntries(Object.entries(v).map(([k, p]) => [k, abs(p)])));
export const paths = Object.fromEntries(Object.entries(config.paths).map(([k, v]) => [k, abs(v)]));
paths.font ??= join(TOOL, 'assets', 'fonts', 'inter-latin-wght-normal.woff2');
paths.visualCore ??= join(TOOL, 'visual-core');
paths.lessons ??= {};
// Venv, downloads, caches and output (never committed).
export const WORK = paths.work;
// The project's own templates (committed): figure/, video/ and deck/ folders; they win over the package's.
paths.templates ??= join(WORK, 'templates');
// Sims being made: not served until they move to paths.sims.
paths.simDrafts ??= join(WORK, 'sim', 'drafts');
export const BRAND = config.brand ?? '';
export const TAGLINE = config.tagline ?? '';
