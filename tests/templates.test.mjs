// A starter figure passes the figure check before anybody changes it, in the default look and in every ready-made style.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { project } from './project.mjs';

let trial;
before(() => { trial = project(); });
after(() => trial?.remove());

for (const style of ['', 'harbour', 'plum', 'sand']) test(`starter figures are right from the start: ${style || 'default look'}`, () => {
  if (style) assert.equal(trial.run('style', 'use', style, '--force').status, 0);
  const names = [...trial.run('template', 'list').out.matchAll(/^ {2}figure +(\S+)/gm)].map((m) => m[1]);
  assert.ok(names.length >= 5, 'the list of templates has the starter figures');
  // An animated figure needs a name that ends in -animated.
  for (const name of names) assert.equal(trial.run('template', 'use', name, name === 'figure-animated' ? 'my-animated' : `my-${name}`, '--force').status, 0);
  const drafts = join(trial.dir, 'labs', 'figure', 'drafts');
  const { status, out } = trial.run('check-figures', ...readdirSync(drafts).map((f) => join(drafts, f)));
  assert.equal(status, 0, out);
});
