// Up to 2.0 the package was called visual-labs. A project from that time must move to Brisingo with one `update`.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { project } from './project.mjs';

let trial;
const at = (...p) => join(trial.dir, ...p);
const read = (...p) => readFileSync(at(...p), 'utf8');
const instructions = (name) => ['.github', 'instructions', `${name}.instructions.md`];
const HEADER = /<!-- Managed by .*-->\n/;

// Rewrites a file the way 2.0 wrote it: the old name, and a header with the hash of the rest.
function age(name) {
  const old = read(...instructions(name)).replace(/npx brisingo/g, 'npx visual-labs').replace(/Brisingo/g, 'visual-labs');
  const hash = createHash('sha256').update(old.replace(HEADER, '')).digest('hex').slice(0, 12);
  writeFileSync(at(...instructions(name)), old.replace(HEADER, `<!-- Managed by visual-labs 2.0.0 from agent/${name}.instructions.md (sha256:${hash}). Change the package and run npx visual-labs update; local edits are kept unless --force. -->\n`));
}

before(() => { trial = project('--agent-files'); });
after(() => trial?.remove());

test('update moves a project from visual-labs to Brisingo', () => {
  const fresh = { block: read('AGENTS.md'), sims: read(...instructions('sim-lab')) };
  writeFileSync(at('AGENTS.md'), `# Mine\n\n${fresh.block.replace(/brisingo|Brisingo/g, 'visual-labs')}\nAlso mine.\n`);
  age('sim-lab');
  age('slide-lab');
  writeFileSync(at(...instructions('slide-lab')), `${read(...instructions('slide-lab'))}\nA local edit.\n`);

  const r = trial.run('update');
  assert.equal(read('AGENTS.md'), `# Mine\n\n${fresh.block}\nAlso mine.\n`, 'one block, and the text around it is kept');
  assert.equal(read(...instructions('sim-lab')), fresh.sims);
  assert.match(read(...instructions('slide-lab')), /A local edit/);
  assert.match(r.out, /edited .*slide-lab/);
});

test('a visual core that Git checked out with Windows line endings is not outdated', () => {
  const kit = ['static', 'visual-core', 'kit.js'];
  const lf = read(...kit).replace(/\r\n/g, '\n');
  writeFileSync(at(...kit), lf.replace(/\n/g, '\r\n'));
  const same = trial.run('sync-assets', '--check');
  assert.equal(same.status, 0, same.out);
  assert.match(same.out, /ok .*kit\.js/);
  writeFileSync(at(...kit), `${lf}// changed\n`);
  const changed = trial.run('sync-assets', '--check');
  assert.equal(changed.status, 1);
  assert.match(changed.out, /outdated .*kit\.js/);
  assert.equal(trial.run('sync-assets').status, 0);
});
