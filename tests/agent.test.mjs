// The instructions for agents: printed by guide, as copies in the project, and the plugin that points to them.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { TOOL, project } from './project.mjs';

let bare, full;
before(() => { bare = project(); full = project('--agent-files'); });
after(() => { bare?.remove(); full?.remove(); });

const json = (...p) => JSON.parse(readFileSync(join(...p), 'utf8'));
const copies = (p) => { const dir = join(p.dir, '.github', 'instructions'); return existsSync(dir) ? readdirSync(dir).sort() : []; };
const TOPICS = ['labs', 'video', 'slides', 'figure', 'sim', 'style', 'visual-core', 'visual-language'];
const PROJECT = ['labs.project.instructions.md', 'visual-language.project.instructions.md'];

test('a new project gets no copies, and doctor does not miss them', () => {
  assert.deepEqual(copies(bare), []);
  assert.ok(!existsSync(join(bare.dir, 'AGENTS.md')));
  for (const f of PROJECT) assert.ok(existsSync(join(bare.dir, 'labs', f)), f);
  const agent = bare.run('doctor').out.split('Agent files')[1];
  assert.doesNotMatch(agent, /^  (missing|outdated|edited)/m);
  assert.equal(bare.run('update').status, 0);
  assert.deepEqual(copies(bare), []);
});

test('guide prints every topic, filled in and without links to files that are not there', () => {
  const list = bare.run('guide').out;
  for (const t of TOPICS) {
    assert.match(list, new RegExp(`guide ${t} `));
    const r = bare.run('guide', t);
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.out, /\{\{|^---$|\]\([^)]*instructions\.md/m, t);
    assert.ok(r.out.length < 30000, `${t}: agents cut off longer output`);
    for (const [, f] of r.out.matchAll(/([\w./-]*[\w-]\.project\.instructions\.md)/g)) assert.ok(existsSync(join(bare.dir, f)), `${t}: ${f}`);
  }
  assert.match(bare.run('guide', 'labs').out, /# Visual language: Trial/, 'the rules of the project are part of labs');
  const unknown = bare.run('guide', 'music');
  assert.equal(unknown.status, 1);
  assert.match(unknown.out, /There is labs, video/);
});

test('a project from before 0.11 keeps its copies, until agent-files remove', () => {
  const file = join(full.dir, 'labs.config.json');
  const config = json(file);
  delete config.agent.files;
  writeFileSync(file, JSON.stringify(config));
  assert.equal(copies(full).length, 10);
  assert.equal(full.run('update', '--check').status, 0);

  writeFileSync(join(full.dir, 'AGENTS.md'), `# Mine\n\n${readFileSync(join(full.dir, 'AGENTS.md'), 'utf8')}\nAlso mine.\n`);
  const edited = join(full.dir, '.github', 'instructions', 'sim-lab.instructions.md');
  writeFileSync(edited, `${readFileSync(edited, 'utf8')}\nA local edit.\n`);
  const r = full.run('agent-files', 'remove');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(copies(full), ['labs.project.instructions.md', 'sim-lab.instructions.md', 'visual-language.project.instructions.md']);
  assert.equal(readFileSync(join(full.dir, 'AGENTS.md'), 'utf8'), '# Mine\n\nAlso mine.\n');
  full.run('update');
  assert.equal(copies(full).length, 3, 'update does not bring them back');
  assert.match(full.run('guide', 'labs').out, /\.github\/instructions\/labs\.project/);
  full.run('agent-files', 'remove', '--force');
  assert.deepEqual(copies(full), PROJECT);
});

test('agent-files add makes the copies and takes the project files along', () => {
  const p = project();
  try {
    assert.equal(p.run('agent-files', 'add').status, 0);
    assert.equal(copies(p).length, 10);
    assert.ok(!existsSync(join(p.dir, 'labs', PROJECT[0])));
    assert.equal(p.run('update', '--check').status, 0);
  } finally { p.remove(); }
});

test('the plugin fits the package', () => {
  assert.equal(json(TOOL, 'plugin', '.claude-plugin', 'plugin.json').version, json(TOOL, 'package.json').version);
  const [entry] = json(TOOL, '.claude-plugin', 'marketplace.json').plugins;
  assert.ok(existsSync(join(TOOL, entry.source, '.claude-plugin', 'plugin.json')));
  const skills = join(TOOL, 'plugin', 'skills');
  for (const s of readdirSync(skills)) {
    const text = readFileSync(join(skills, s, 'SKILL.md'), 'utf8');
    assert.match(text, new RegExp(`^---\nname: ${s}\ndescription: .+\n---\n`));
    for (const [, topic] of text.matchAll(/brisingo guide ([\w-]+)/g)) assert.ok(TOPICS.includes(topic), `${s}: ${topic}`);
  }
});
