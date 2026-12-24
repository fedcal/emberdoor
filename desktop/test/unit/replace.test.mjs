import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { createReplace } from '../../src/computer/replace.mjs';
import { createDownloads } from '../../src/computer/update/downloads.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { answer } from '../../src/main/commands.mjs';
import { TEXTS } from '../../src/locales/index.mjs';

const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-replace-'));
after(() => rm(root, { recursive: true, force: true }));

/** A file that another program holds for the first `times` attempts. */
function held({ times, code = 'EPERM', platform = 'win32' }) {
  const seen = { attempts: 0, waited: 0 };
  const replace = createReplace({
    platform, pause: async (ms) => { seen.waited += ms; },
    rename: async (from, to) => { seen.attempts += 1; if (seen.attempts <= times) throw Object.assign(new Error(code), { code }); await rename(from, to); },
  });
  return { seen, replace };
}
async function place(name) {
  const directory = path.join(root, name);
  await mkdir(directory);
  await writeFile(path.join(directory, 'new'), 'new');
  await writeFile(path.join(directory, 'old'), 'old');
  return [path.join(directory, 'new'), path.join(directory, 'old')];
}

test('on Windows a file that is held for a moment is replaced a moment later', async () => {
  for (const code of ['EPERM', 'EBUSY']) {
    const [from, to] = await place(`moment-${code}`);
    const { seen, replace } = held({ times: 3, code });
    await replace(from, to);
    assert.deepEqual([await readFile(to, 'utf8'), seen.attempts], ['new', 4]);
  }
});

test('one that stays held is said to be in use after two seconds at most, and both files are as they were', async () => {
  const [from, to] = await place('always');
  const { seen, replace } = held({ times: Infinity, code: 'EBUSY' });
  await assert.rejects(replace(from, to), (error) => error instanceof CommandError && error.message === 'in-use');
  assert.ok(seen.waited >= 1000 && seen.waited <= 2000 && seen.attempts <= 10, JSON.stringify(seen));
  assert.deepEqual([await readFile(from, 'utf8'), await readFile(to, 'utf8')], ['new', 'old']);
});

test('nothing else is tried again: another fault, or another system', async () => {
  const [from, to] = await place('others');
  for (const given of [{ code: 'ENOSPC' }, { platform: 'linux' }, { platform: 'darwin', code: 'EBUSY' }]) {
    const { seen, replace } = held({ times: Infinity, ...given });
    await assert.rejects(replace(from, to), { code: given.code ?? 'EPERM' });
    assert.deepEqual(seen, { attempts: 1, waited: 0 });
  }
});

test('the store keeps the saved document whole while its file is in use, and the person is told so', async () => {
  const directory = path.join(root, 'store');
  await createJsonStore(directory).write('things', undefined, { old: true });
  const store = createJsonStore(directory, { disk: { copyFile, rename: held({ times: Infinity }).replace } });
  assert.deepEqual(await answer(() => store.write('things', undefined, { old: false }, { keep: true }), {}, assert.fail), { ok: false, error: 'in-use' });
  assert.deepEqual([(await store.read('things')).content, await readdir(directory)], [{ old: true }, ['things.json']]);
  for (const texts of Object.values(TEXTS)) assert.ok(texts['error.in-use'] && texts['updates.failed.in-use']);
});

test('a downloaded package that is in use is not called read-only', async () => {
  const bytes = Buffer.from('a package');
  const file = { name: 'a.zip', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  const downloads = createDownloads({ directory: path.join(root, 'updates'), open: () => [bytes], replace: held({ times: Infinity }).replace });
  await assert.rejects(downloads.fetch('1.0.0', file), { reason: 'in-use' });
  assert.deepEqual(await readdir(path.join(root, 'updates')), []);
  for (const [platform, reason] of [['win32', 'in-use'], ['darwin', 'read-only']]) {
    const refusing = createDownloads({ directory: path.join(root, 'updates'), open: () => [bytes], platform, free: async () => { throw Object.assign(new Error('no'), { code: 'EPERM' }); } });
    await assert.rejects(refusing.fetch('1.0.0', file), { reason });
  }
});
