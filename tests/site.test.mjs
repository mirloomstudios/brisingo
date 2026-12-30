// The site has no build step, so nothing else would notice a broken link before it is online.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '../site');
const HOME = 'https://brisingo.mirloomstudios.com/';
const files = readdirSync(SITE, { recursive: true }).map(String).filter((f) => /\.(html|css)$/.test(f));

test('every link of the site leads to a file or a place on the page', () => {
  const wrong = [];
  for (const file of files) {
    const text = readFileSync(join(SITE, file), 'utf8');
    const links = [...text.matchAll(/url\(\s*["']?([^"')]+)/g)].map((m) => m[1]);
    if (file.endsWith('.html')) {
      links.push(...[...text.matchAll(/\s(?:href|src|content)="([^"]+)"/g)].map((m) => m[1]).filter((l) => /^(#|\/|\.|https?:)/.test(l)));
      links.push(...[...text.matchAll(/\ssrcset="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((p) => p.trim().split(/\s+/)[0])));
    }
    for (const link of links) {
      const url = new URL(link, HOME + file.replaceAll('\\', '/'));
      if (!url.href.startsWith(HOME)) continue;
      let target = join(SITE, decodeURIComponent(url.pathname));
      if (url.pathname.endsWith('/')) target = join(target, 'index.html');
      if (!existsSync(target) || !statSync(target).isFile()) wrong.push(`${file}: ${link}`);
      else if (url.hash && !readFileSync(target, 'utf8').includes(`id="${url.hash.slice(1)}"`)) wrong.push(`${file}: ${link}`);
    }
  }
  assert.ok(files.length > 3, 'the site is missing');
  assert.deepEqual(wrong, []);
});
