// The line at the foot of every built page. Fixtures; the built site itself is read by `postbuild`.
// Run: node --test site/test/footer.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { hasLine } from '../scripts/check-footer.mjs';

const site = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(site, 'scripts', 'check-footer.mjs');
const page = (words, lang) => `<main></main><footer class="x"><p>${words} <a href="https://federicocalo.dev/${lang}/" rel="noopener">federicocalo.dev</a></p></footer>`;

function run(files) {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'footer-'));
  for (const [name, html] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dist, name)), { recursive: true });
    fs.writeFileSync(path.join(dist, name), html);
  }
  const r = spawnSync(process.execPath, [script, dist], { encoding: 'utf8' });
  fs.rmSync(dist, { recursive: true, force: true });
  return { code: r.status, out: r.stdout + r.stderr };
}

const GOOD = { 'en/index.html': page('Created by', 'en'), 'it/index.html': page('Creato da', 'it'), 'index.html': 'x' };

test('both languages with the line: exit 0', () => assert.equal(run(GOOD).code, 0));

test('a page without the line, or with another link, is named: exit 1', () => {
  const r = run({ ...GOOD, 'en/a/index.html': '<footer></footer>', 'it/b/index.html': page('Creato da', 'en') });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /en\/a\/index\.html/);
  assert.match(r.out, /it\/b\/index\.html/);
});

test('the line outside the footer is not at the foot of the page', () => {
  assert.equal(hasLine('<p>Created by <a href="https://federicocalo.dev/en/">federicocalo.dev</a></p><footer></footer>', 'en'), false);
});

test('a redirect stub is not a page; no pages in one language is exit 2', () => {
  assert.equal(run({ ...GOOD, 'en/old/index.html': '<meta http-equiv="refresh" content="0">' }).code, 0);
  assert.equal(run({ 'en/index.html': page('Created by', 'en') }).code, 2);
  assert.equal(run({}).code, 2);
});

test('the check runs after every build, and the footer of the site holds the line', () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(site, 'package.json'), 'utf8'));
  assert.match(scripts.postbuild, /check-footer\.mjs/);
  const footer = fs.readFileSync(path.join(site, 'src/components/Footer.astro'), 'utf8');
  assert.match(footer, /built: 'Created by '/);
  assert.match(footer, /built: 'Creato da '/);
  assert.match(footer, /href=\{`https:\/\/federicocalo\.dev\/\$\{lang\}\/`\}/);
});

test('the Italian line is masculine, as the rest of the site is: "Creata da" is for the application', () => {
  assert.equal(run({ ...GOOD, 'it/index.html': page('Creata da', 'it') }).code, 1);
});
