/** The link check of the docs workflow fails on a broken internal link (ROADMAP M95). */
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CHECK = path.join(REPO, 'site', 'scripts', 'check-links.mjs');
const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-links-'));
after(() => fs.rmSync(dist, { recursive: true, force: true }));

const check = (dir) => spawnSync(process.execPath, [CHECK, dir], { encoding: 'utf8', timeout: 10_000 });
function site(link) {
  fs.mkdirSync(path.join(dist, 'en'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), `<a href="${link}">x</a>`);
  fs.writeFileSync(path.join(dist, 'en', 'index.html'), '<h2 id="here">x</h2>');
  return check(dist);
}

test('a link to a page and to a heading that exist: exit 0', () => {
  const r = site('/en/#here');
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
test('a link to a missing page, and to a missing heading: exit 1, and the link is named', () => {
  for (const link of ['/en/gone/', '/en/#gone']) {
    const r = site(link);
    assert.equal(r.status, 1, link);
    assert.ok((r.stdout + r.stderr).includes('gone'), r.stdout + r.stderr);
  }
});
test('no built site is could-not-measure: exit 2', () => assert.equal(check(path.join(dist, 'none')).status, 2));
test('the docs workflow runs the check on every build', () => {
  assert.match(fs.readFileSync(path.join(REPO, '.github', 'workflows', 'docs.yml'), 'utf8'), /^\s+- run: npm run check:links$/m);
});
