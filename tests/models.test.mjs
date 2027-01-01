// The voice models are downloaded when a video needs them, and setup leaves them out. Uses small files from a local server.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'http';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { downloadModels, missingModels } from '../models.mjs';
import { project } from './project.mjs';

test('downloads what is missing once, and leaves no half files behind', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'brisingo-models-'));
  const asked = [];
  const server = createServer((req, res) => {
    asked.push(req.url);
    if (req.url === '/gone') { res.statusCode = 404; res.end(); } else res.end('voice');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const source = (...files) => ({ base: `http://127.0.0.1:${server.address().port}/`, files: files.map(([file, bytes]) => ({ file, bytes })) });
  try {
    const good = source(['a', 5], ['b', 5]);
    assert.equal(missingModels(dir, good).length, 2);
    assert.deepEqual(await downloadModels(dir, good), []);
    assert.equal(readFileSync(join(dir, 'a'), 'utf8'), 'voice');
    assert.deepEqual(await downloadModels(dir, good), []);
    assert.deepEqual(asked, ['/a', '/b'], 'a second video downloads nothing');
    const failed = await downloadModels(dir, source(['gone', 5], ['short', 9]));
    assert.match(failed[0], /gone: download failed \(HTTP 404\)/);
    assert.match(failed[1], /short: download failed \(size 5, expected 9\)/);
    assert.deepEqual(readdirSync(dir).sort(), ['a', 'b']);
  } finally { server.closeAllConnections(); server.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('setup --check says the voices come later, not that they are missing', () => {
  const p = project();
  try {
    const { out } = p.run('setup', '--check');
    assert.match(out, /later +the first video downloads them \(354 MB\)/);
    assert.doesNotMatch(out, /MISSING .*(kokoro|voices)/);
    assert.ok(!existsSync(join(p.dir, 'labs', 'video', 'models')));
  } finally { p.remove(); }
});
