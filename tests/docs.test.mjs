// Every link in the docs goes somewhere: here, and in the agent files of a project.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { dirname, join, relative } from 'path';
import { TOOL, project } from './project.mjs';

let projects;
before(() => { projects = [project(), project('--agent-files')]; });
after(() => projects?.forEach((p) => p.remove()));

const slug = (s) => s.toLowerCase().replace(/[`*]/g, '').replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/ /g, '-');
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (['node_modules', '.git', 'vendor', 'PLAN.md'].includes(e.name)) return [];
  return e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : [];
});

function broken(dir) {
  return files(dir).flatMap((file) => {
    const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '');
    return [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((link) => !/^(https?|mailto):/.test(link)).filter((link) => {
      const [path, heading] = link.split('#');
      const target = path ? join(dirname(file), path) : file;
      if (!existsSync(target)) return true;
      return heading && ![...readFileSync(target, 'utf8').matchAll(/^#+ (.*)$/gm)].some((h) => slug(h[1]) === heading);
    }).map((link) => `${relative(dir, file)} -> ${link}`);
  });
}

test('no broken links in the package', () => assert.deepEqual(broken(TOOL), []));

test('no broken links or empty places in the files of a project', () => {
  for (const p of projects) {
    assert.deepEqual(broken(p.dir), []);
    for (const f of files(p.dir)) assert.doesNotMatch(readFileSync(f, 'utf8'), /\{\{[\w.]+\}\}/, f);
  }
});
