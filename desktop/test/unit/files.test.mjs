import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { resolveInside, samePlace } from '../../src/computer/files.mjs';

async function folder(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-desktop-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('a path is accepted inside the directory only, links followed', async (t) => {
  const dir = await folder(t);
  await mkdir(path.join(dir, 'in'));
  await writeFile(path.join(dir, 'in', 'a'), '');
  await writeFile(path.join(dir, 'b'), '');
  assert.ok(await resolveInside(path.join(dir, 'in'), path.join(dir, 'in', 'a')));
  assert.equal(await resolveInside(path.join(dir, 'in'), path.join(dir, 'in', '..', 'b')), null);
  assert.equal(await resolveInside(path.join(dir, 'in'), path.join(dir, 'in', 'missing')), null);
  if (process.platform === 'win32') { t.diagnostic('not measured on Windows: a link to a file needs a right there'); return; }
  await symlink(path.join(dir, 'b'), path.join(dir, 'in', 'link'));
  assert.equal(await resolveInside(path.join(dir, 'in'), path.join(dir, 'in', 'link')), null);
});


test('two paths are the same place when a link joins them', { skip: process.platform === 'win32' && 'not measured on Windows: a link needs a right there' }, async (t) => {
  const dir = await folder(t);
  await mkdir(path.join(dir, 'in'));
  await symlink(path.join(dir, 'in'), path.join(dir, 'link'));
  assert.deepEqual([await samePlace(path.join(dir, 'link'), path.join(dir, 'in')), await samePlace(dir, path.join(dir, 'in')), await samePlace('/gone/a', '/gone/a')], [true, false, true]);
});
