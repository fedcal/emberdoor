/** The one place that writes in a project: this file only, whole or not at all, and never over something it did not read. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmod, link, lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDeliveryWriter } from '../../src/computer/delivery-writer.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';

/** Every project here has the present folder, or none; the other one is in state-folder.test.mjs. */
const PLACE = { folder: PRODUCT.folder, other: null };

const root = await mkdtemp(path.join(os.tmpdir(), 'delivery-writer-'));
after(() => rm(root, { recursive: true, force: true }));
const writer = createDeliveryWriter();
const windows = process.platform === 'win32';
const noModes = windows || process.getuid?.() === 0 ? 'this system or this person has no such modes' : false;

let count = 0;
/** A new project, with `text` in its file when one is given. */
async function project(text) {
  const folder = path.join(root, `project-${count += 1}`);
  await mkdir(folder);
  const file = path.join(folder, DELIVERY_FILE);
  if (text !== undefined) { await mkdir(path.dirname(file)); await writeFile(file, text); }
  return { folder, file, inside: () => readdir(path.dirname(file)) };
}
const linkOrSkip = async (t, ...given) => { try { await symlink(...given); return true; } catch (error) { if (error.code !== 'EPERM') throw error; t.skip('this system makes no links without a right'); return false; } };

test('it reads the exact text, and says when there is none', async () => {
  for (const text of ['{}', '\uFEFF{ "a": "è" }\r\n', '']) assert.deepEqual(await writer.read((await project(text)).folder), { text, problem: null, ...PLACE });
  assert.deepEqual(await writer.read((await project()).folder), { text: null, problem: null, ...PLACE });
});

test('a text that is not UTF-8, too long or not a file is not read', async () => {
  assert.deepEqual(await writer.read((await project(Buffer.from([0x7b, 0xff, 0x7d]))).folder), { text: null, problem: 'text', ...PLACE });
  assert.deepEqual(await writer.read((await project('x'.repeat(256 * 1024 + 1))).folder), { text: null, problem: 'size', ...PLACE });
  const { folder, file } = await project();
  await mkdir(file, { recursive: true });
  assert.deepEqual(await writer.read(folder), { text: null, problem: 'link', ...PLACE });
});

test('it writes the whole file, leaves nothing beside it, and keeps who may read it', async () => {
  const { folder, file, inside } = await project('old');
  if (!windows) await chmod(file, 0o640);
  assert.equal(await writer.write(folder, { folder: PRODUCT.folder, before: 'old', next: 'new' }), 'written');
  assert.deepEqual([await readFile(file, 'utf8'), await inside()], ['new', [path.basename(file)]]);
  if (!windows) assert.equal((await stat(file)).mode & 0o777, 0o640);
});

test('a new file gets its folder, and the modes of any new file: it is shared, not private', async () => {
  const { folder, file } = await project();
  assert.equal(await writer.write(folder, { folder: PRODUCT.folder, before: null, next: 'new' }), 'written');
  assert.equal(await readFile(file, 'utf8'), 'new');
  const other = path.join(folder, 'other');
  await writeFile(other, '');
  assert.equal((await stat(file)).mode, (await stat(other)).mode);
});

test('a file that changed, appeared or went away since it was read is left as it is', async () => {
  const changed = await project('theirs');
  assert.equal(await writer.write(changed.folder, { folder: PRODUCT.folder, before: 'old', next: 'new' }), 'changed');
  assert.deepEqual([await readFile(changed.file, 'utf8'), await changed.inside()], ['theirs', [path.basename(changed.file)]]);
  const appeared = await project('theirs');
  assert.equal(await writer.write(appeared.folder, { folder: PRODUCT.folder, before: null, next: 'new' }), 'changed');
  assert.equal(await readFile(appeared.file, 'utf8'), 'theirs');
  const gone = await project();
  assert.equal(await writer.write(gone.folder, { folder: PRODUCT.folder, before: 'old', next: 'new' }), 'changed');
  assert.deepEqual(await readdir(gone.folder), [], 'not even its folder was made');
});

test('a change that comes while it is writing is seen too', async () => {
  const { folder, file, inside } = await project('old');
  const slow = createDeliveryWriter({ beforeReplacing: () => writeFile(file, 'theirs') });
  assert.equal(await slow.write(folder, { folder: PRODUCT.folder, before: 'old', next: 'new' }), 'changed');
  assert.deepEqual([await readFile(file, 'utf8'), await inside()], ['theirs', [path.basename(file)]]);
});

test('when it cannot be written nothing changes, and nothing is left behind', async () => {
  const failing = createDeliveryWriter({ beforeReplacing: () => { throw Object.assign(new Error('no'), { code: 'ENOSPC' }); } });
  const old = await project('old');
  await assert.rejects(failing.write(old.folder, { folder: PRODUCT.folder, before: 'old', next: 'new' }), { code: 'ENOSPC' });
  assert.deepEqual([await readFile(old.file, 'utf8'), await old.inside()], ['old', [path.basename(old.file)]]);
  const none = await project();
  await assert.rejects(failing.write(none.folder, { folder: PRODUCT.folder, before: null, next: 'new' }), { code: 'ENOSPC' });
  assert.deepEqual(await readdir(none.folder), []);
});

/** A file that another program holds for the first `times` attempts, as on Windows. `meanwhile` happens while the app waits. */
const holding = (times, { code = 'EPERM', meanwhile = async () => {} } = {}) => {
  let attempts = 0;
  return createDeliveryWriter({ disk: { platform: 'win32', pause: meanwhile, rename: async (from, to) => { attempts += 1; if (attempts <= times) throw Object.assign(new Error(code), { code }); await rename(from, to); } } });
};

test('on Windows a file that is held for a moment is written a moment later; one that stays held is in use, and is whole', async () => {
  const request = { folder: PRODUCT.folder, before: 'old', next: 'new' };
  for (const code of ['EPERM', 'EBUSY']) {
    const { folder, file, inside } = await project('old');
    assert.equal(await holding(3, { code }).write(folder, request), 'written');
    assert.deepEqual([await readFile(file, 'utf8'), await inside()], ['new', [path.basename(file)]]);
  }
  const { folder, file, inside } = await project('old');
  await assert.rejects(holding(Infinity).write(folder, request), (error) => error instanceof CommandError && error.message === 'in-use');
  assert.deepEqual([await readFile(file, 'utf8'), await inside()], ['old', [path.basename(file)]]);
});

test('what somebody else writes while the app waits for the file is seen, and stays', async () => {
  const { folder, file, inside } = await project('old');
  const writer = holding(1, { meanwhile: () => writeFile(file, 'theirs') });
  assert.equal(await writer.write(folder, { folder: PRODUCT.folder, before: 'old', next: 'new' }), 'changed');
  assert.deepEqual([await readFile(file, 'utf8'), await inside()], ['theirs', [path.basename(file)]]);
});

test('a file that its owner closed to writing is not replaced', { skip: noModes }, async () => {
  const { folder, file } = await project('old');
  await chmod(file, 0o444);
  await assert.rejects(writer.write(folder, { folder: PRODUCT.folder, before: 'old', next: 'new' }), { code: 'EACCES' });
  assert.equal(await readFile(file, 'utf8'), 'old');
});

test('a link is neither read nor written, wherever it goes', async (t) => {
  const outside = await project('outside');
  const [byFile, byFolder] = [await project(), await project()];
  await mkdir(path.dirname(byFile.file));
  if (!await linkOrSkip(t, outside.file, byFile.file)) return;
  await symlink(path.dirname(outside.file), path.dirname(byFolder.file), 'dir');
  const dangling = await project();
  await mkdir(path.dirname(dangling.file));
  await symlink(path.join(root, 'nothing'), dangling.file);
  for (const { folder } of [byFile, byFolder, dangling]) {
    assert.deepEqual(await writer.read(folder), { text: null, problem: 'link', ...PLACE });
    for (const before of ['outside', null]) assert.equal(await writer.write(folder, { folder: PRODUCT.folder, before: before, next: 'new' }), 'changed');
  }
  assert.equal(await readFile(outside.file, 'utf8'), 'outside');
  assert.ok((await lstat(byFile.file)).isSymbolicLink());
  await assert.rejects(stat(path.join(root, 'nothing')), { code: 'ENOENT' });
});

test('a second name for the same file elsewhere keeps the old text', { skip: windows && 'not tried there' }, async () => {
  const { folder, file } = await project('old');
  const other = path.join(root, 'other-name');
  await link(file, other);
  assert.equal(await writer.write(folder, { folder: PRODUCT.folder, before: 'old', next: 'new' }), 'written');
  assert.deepEqual([await readFile(other, 'utf8'), await readFile(file, 'utf8')], ['old', 'new']);
});
