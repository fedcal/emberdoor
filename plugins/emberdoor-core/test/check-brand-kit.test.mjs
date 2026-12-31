// scripts/check-brand-kit.mjs: the exit codes, on a small kit.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'check-brand-kit.mjs');
const ROW = { path: 'kit/', author: 'A. Person', source: 'drawn for this kit', licence: 'CC-BY-4.0', uses: ['press'], madeWithModel: 'not stated' };

function check(rows, manifest = { files: [{ path: 'logo/mark.svg' }, { path: 'press/sheet.html' }] }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'));
  fs.mkdirSync(path.join(root, 'brand', 'kit'), { recursive: true });
  if (manifest) fs.writeFileSync(path.join(root, 'brand', 'kit', 'manifest.json'), JSON.stringify(manifest));
  if (rows) fs.writeFileSync(path.join(root, 'brand', 'asset-rights.json'), JSON.stringify({ rows }));
  return spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8' });
}

test('a complete row for every picture is 0, and text files need none', () => {
  const r = check([ROW]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^1 files, 0 problems/m);
});

test('no row, a row with a gap, or a licence that does not allow the use is 1', () => {
  for (const [rows, said] of [
    [null, /logo\/mark\.svg: no row/],
    [[{ ...ROW, author: '' }], /no author/],
    [[{ ...ROW, madeWithModel: 'maybe' }], /madeWithModel/],
    [[{ ...ROW, uses: ['social'] }], /does not allow the use/],
  ]) {
    const r = check(rows);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, said);
  }
});

test('a kit that cannot be read is 2', () => {
  assert.equal(check([ROW], null).status, 2);
  assert.equal(check([ROW], { files: [] }).status, 2);
});
