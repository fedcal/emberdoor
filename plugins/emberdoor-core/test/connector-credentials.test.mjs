// ROADMAP M70: key material in a repository. Fixtures are made at test time and hold dummy text.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(CORE, 'scripts', 'check-connector-credentials.mjs');
const FIELD = ['private', 'key'].join('_');
const DUMMY = 'dummy-value-that-must-not-be-printed';

const roots = [];
after(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));
function tmp(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-keys-'));
  roots.push(root);
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}
const run = (dir) => spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });

test('0 on a clean fixture', () => {
  const r = run(tmp({ 'package.json': '{"name":"x"}', 'tsconfig.json': '// comment\n{}', '.git/AuthKey.p8': DUMMY }));
  assert.equal(r.status, 0, r.stdout);
});
test('1 on a .p8 file', () => {
  const r = run(tmp({ 'ios/AuthKey_ABC.P8': DUMMY }));
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /ios\/AuthKey_ABC\.P8/);
});
test('1 on a JSON file with the field, at any depth, and no value is printed', () => {
  for (const text of [JSON.stringify({ a: [{ [FIELD]: DUMMY }] }), `{ // not JSON\n "${FIELD}": "${DUMMY}" }`, `{"private\\u005fkey":"${DUMMY}"}`]) {
    const r = run(tmp({ 'config/sa.json': text }));
    assert.equal(r.status, 1, text);
    assert.match(r.stdout, /config\/sa\.json/);
    assert.doesNotMatch(r.stdout + r.stderr, new RegExp(DUMMY));
  }
});
test('2 when the path cannot be read, or a JSON file is too large to read', () => {
  assert.equal(run(path.join(tmp(), 'none')).status, 2);
  assert.equal(run(tmp({ 'big.json': ' '.repeat(6 * 1024 * 1024) })).status, 2);
});
test('the emberdoor command runs the same check, and the skill calls it', () => {
  const dir = tmp({ 'k.p8': DUMMY });
  const r = spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'connectors', 'credentials', dir], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const skill = fs.readFileSync(path.join(CORE, '..', 'emberdoor-dev', 'skills', 'secret-hygiene', 'SKILL.md'), 'utf8');
  assert.match(skill, /emberdoor connectors credentials/);
});

test('2 on a link given as the argument: it is not followed, and that is said', (t) => {
  const dir = tmp({ 'real.json': '{}' });
  const given = path.join(dir, 'given.json');
  try { fs.symlinkSync(path.join(dir, 'real.json'), given); } catch { return t.skip('no links here'); }
  const r = run(given);
  assert.equal(r.status, 2, r.stdout);
});
