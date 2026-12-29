// A wrong name, or the wrong folder, gives one clear line instead of a stack trace.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { TOOL, project } from './project.mjs';

let trial;
before(() => { trial = project(); });
after(() => trial?.remove());

for (const [args, says] of [
  [['video', 'nope'], /No nope\/narration\.json in .*Start one: npx brisingo template use video nope/],
  [['slides', 'nope'], /No nope\/deck\.mjs in /],
  [['render-figures', 'nope'], /Figure not found: nope/],
  [['render-scenes', 'nope'], /Scene not found: nope/],
  [['render-sims', 'nope'], /Simulation not found: nope/],
  [['check-figures', 'nope.svg'], /File not found: nope\.svg/],
]) test(`${args.join(' ')}: one line that says what is wrong`, () => {
  const { status, out } = trial.run(...args);
  assert.equal(status, 1);
  assert.match(out, says);
  assert.doesNotMatch(out, /\n\s+at |node:/);
});

test('outside a project: one line that says how to start', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brisingo-empty-'));
  const env = { ...process.env, LABS_CONFIG: join(dir, 'labs.config.json') };
  const r = spawnSync(process.execPath, [join(TOOL, 'bin', 'brisingo.mjs'), 'slides', 'x'], { cwd: dir, env, encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /^labs\.config\.json not found: run npx brisingo init/);
  assert.equal(r.stderr.trim().split('\n').length, 1);
});
