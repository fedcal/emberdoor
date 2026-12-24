import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { emptyConfig } from '../../src/core/config.mjs';
import { resolveInside } from '../../src/computer/files.mjs';
import { createProjectStore } from '../../src/computer/project-store.mjs';
import { createSettings } from '../../src/computer/settings.mjs';

async function folder(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'foundry-desktop-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const config = () => ({ ...emptyConfig(), tenant: { name: 'Acme', id: 'acme' } });

test('a configuration is saved outside the project, for this person only, and read back', async (t) => {
  const dir = await folder(t);
  const store = createProjectStore(path.join(dir, 'projects'));
  assert.equal((await store.load('/some/project')).state, 'new');
  assert.deepEqual(await store.save('/some/project', config()), { errors: [] });
  assert.deepEqual(await store.load('/some/project'), { state: 'saved', config: config() });
  assert.equal((await store.load('/another')).state, 'new');
  const [file, ...rest] = await readdir(path.join(dir, 'projects'));
  assert.deepEqual(rest, []);
  if (process.platform !== 'win32') assert.equal((await stat(path.join(dir, 'projects', file))).mode & 0o777, 0o600);
});

test('an invalid configuration is not written', async (t) => {
  const dir = await folder(t);
  const store = createProjectStore(dir);
  assert.ok((await store.save('/p', emptyConfig())).errors.length > 0);
  assert.deepEqual(await readdir(dir), []);
});

test('a damaged file is reported and kept when a new one is saved', async (t) => {
  const dir = await folder(t);
  const store = createProjectStore(dir);
  await store.save('/p', config());
  const [file] = await readdir(dir);
  await writeFile(path.join(dir, file), '{"config": ');
  assert.equal((await store.load('/p')).state, 'unreadable');
  await store.save('/p', config());
  assert.equal((await store.load('/p')).state, 'saved');
  await writeFile(path.join(dir, file), 'damaged again');
  await store.load('/p');
  await store.save('/p', config());
  const kept = (await readdir(dir)).filter((name) => name !== file);
  assert.equal(kept.length, 2, 'each damaged file is kept');
  for (const name of kept) assert.ok(name.startsWith(file) && name.endsWith('.unreadable'), name);
});

test('a path is accepted inside the directory only, links followed', async (t) => {
  const dir = await folder(t);
  await mkdir(path.join(dir, 'in'));
  await writeFile(path.join(dir, 'in', 'a'), '');
  await writeFile(path.join(dir, 'b'), '');
  assert.ok(await resolveInside(path.join(dir, 'in'), path.join(dir, 'in', 'a')));
  assert.equal(await resolveInside(path.join(dir, 'in'), path.join(dir, 'in', '..', 'b')), null);
  assert.equal(await resolveInside(path.join(dir, 'in'), path.join(dir, 'in', 'missing')), null);
  if (process.platform === 'win32') return;
  await symlink(path.join(dir, 'b'), path.join(dir, 'in', 'link'));
  assert.equal(await resolveInside(path.join(dir, 'in'), path.join(dir, 'in', 'link')), null);
});

test('settings follow the system language, accept known values only, and survive a restart', async (t) => {
  const file = path.join(await folder(t), 'settings.json');
  assert.equal(createSettings(file, 'it-IT').get().language, 'it');
  assert.equal(createSettings(file, 'fr-FR').get().language, 'en');
  const settings = createSettings(file, 'en-GB');
  assert.deepEqual(await settings.change({ language: 'it', theme: 'neon', admin: true }), { language: 'it', theme: 'system' });
  assert.deepEqual(await createSettings(file, 'en-GB').load(), { language: 'it', theme: 'system' });
});
