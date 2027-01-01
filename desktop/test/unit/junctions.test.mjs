/**
 * A junction, the link that Windows lets anyone make, does not take the app out of the project folder. On the other
 * systems the same cases run with a symbolic link. Also run by the Store package trial on a Windows of GitHub.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDelivery } from '../../src/computer/delivery-file.mjs';
import { createDeliveryWriter } from '../../src/computer/delivery-writer.mjs';
import { isWithin, resolveInside } from '../../src/computer/files.mjs';
import { createDocumentFiles } from '../../src/computer/tasks/document-files.mjs';
import { createProjectFileWriter } from '../../src/computer/tasks/project-file-writer.mjs';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';

const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'junctions-')));
after(() => rm(root, { recursive: true, force: true }));
const SECRET = '{ "secret": true }\n';
const NAME = path.basename(DELIVERY_FILE);

let count = 0;
/** A project and, beside it, a folder that is not part of it and holds files with the names the app reads. */
async function places() {
  const at = path.join(root, `case-${count += 1}`);
  const [project, outside] = [path.join(at, 'project'), path.join(at, 'outside')];
  await mkdir(project, { recursive: true });
  await mkdir(outside);
  for (const name of [NAME, 'tracker.json', 'a.md']) await writeFile(path.join(outside, name), SECRET);
  return { project, outside };
}
const junction = (target, link) => symlink(target, link, 'junction');
const untouched = async (outside) => {
  assert.deepEqual((await readdir(outside)).toSorted(), ['a.md', NAME, 'tracker.json'].toSorted(), 'nothing was added or removed outside');
  for (const name of await readdir(outside)) assert.equal(await readFile(path.join(outside, name), 'utf8'), SECRET, name);
};

test('the link that this test makes is one: it leads to the folder outside', async () => {
  const { project, outside } = await places();
  await junction(outside, path.join(project, 'docs'));
  assert.equal(await readFile(path.join(project, 'docs', 'a.md'), 'utf8'), SECRET);
});

test('what is behind a junction is not inside the project', async () => {
  const { project, outside } = await places();
  await junction(outside, path.join(project, 'docs'));
  assert.equal(await resolveInside(project, path.join(project, 'docs', 'a.md')), null);
  assert.equal(await isWithin(project, path.join(project, 'docs', 'a.md')), false);
});

test('a document behind a junction is not read', async () => {
  const { project, outside } = await places();
  await junction(outside, path.join(project, 'docs'));
  const files = createDocumentFiles({ describe: async () => ({}) });
  assert.deepEqual(await files.read(project, 'docs/a.md'), { state: 'link' });
});

test('a state folder that is a junction: the delivery file is neither shown nor written', async () => {
  const { project, outside } = await places();
  await junction(outside, path.join(project, PRODUCT.folder));
  const found = await createDelivery().read(project);
  assert.doesNotMatch(JSON.stringify(found), /secret/);
  assert.equal(await createDelivery().text(project), null);
  const writer = createDeliveryWriter();
  const read = await writer.read(project);
  assert.deepEqual([read.text, read.problem], [null, 'link']);
  for (const before of [null, SECRET]) assert.equal(await writer.write(project, { folder: PRODUCT.folder, before, next: '{}' }), 'changed');
  await untouched(outside);
});

test('a state folder that becomes a junction between the reading and the writing: nothing is written outside', async () => {
  const { project, outside } = await places();
  const folder = path.join(project, PRODUCT.folder);
  await mkdir(folder);
  await writeFile(path.join(folder, NAME), SECRET);
  const writer = createDeliveryWriter({ beforeReplacing: async () => { await rm(folder, { recursive: true }); await junction(outside, folder); } });
  assert.equal(await writer.write(project, { folder: PRODUCT.folder, before: SECRET, next: '{}' }), 'changed');
  await untouched(outside);
});

test('a file of the tasks behind a junction is neither read nor written', async () => {
  const { project, outside } = await places();
  await junction(outside, path.join(project, PRODUCT.folder));
  const writer = createProjectFileWriter({ askToConfirm: async () => true });
  const read = await writer.read(project, 'tracker.json');
  assert.deepEqual([read.text, read.problem], [null, 'link']);
  assert.deepEqual(await writer.propose(project, 'tracker.json', { before: SECRET, next: '{}' }), { outcome: 'unreadable', problem: 'link' });
  await untouched(outside);
});
