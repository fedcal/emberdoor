/** A project keeps the folder it was made with: its file is read and written there, and never in a second one. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDelivery } from '../../src/computer/delivery-file.mjs';
import { createDeliveryWriter } from '../../src/computer/delivery-writer.mjs';
import { placeOf } from '../../src/computer/state-folder.mjs';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';

const [NEW, OLD] = [PRODUCT.folder, FORMER.folder];
const FIXTURE = await readFile(new URL('../delivery.fixture.json', import.meta.url), 'utf8');
const root = await mkdtemp(path.join(os.tmpdir(), 'state-folder-'));
after(() => rm(root, { recursive: true, force: true }));

/** A project with these files, each given as `[folder, name, text]`; without a name only the folder is there. */
async function project(...files) {
  const folder = await mkdtemp(path.join(root, 'project-'));
  for (const [inside, name, text = '{}'] of files) {
    await mkdir(path.join(folder, inside), { recursive: true });
    if (name) await writeFile(path.join(folder, inside, name), text);
  }
  return folder;
}
const CONFIG = 'config.json';
const textIn = (folder, inside) => readFile(path.join(folder, inside, DELIVERY_NAME), 'utf8').catch(() => null);

/** The commands of the window on this project, already open; the person says yes to every question. */
async function windowOn(folder, { onAsk = async () => {} } = {}) {
  const asked = [];
  const askToWrite = async (what) => { asked.push(what); await onAsk(); return true; };
  const commands = await createCommands(PARTS, testHost({ cycle: { read() {} }, approvals: {}, delivery: createDelivery(), writer: createDeliveryWriter(), askToWrite, chooseFolder: async () => folder }));
  await commands['project.choose']();
  return { asked, ask: (name, more = {}) => answer(commands[name], { project: folder, ...more }, () => {}) };
}
const changed = async (page, id = 'cards') => {
  const { data: form } = await page.ask('config.open');
  return page.ask('config.review', { draft: { ...form.draft, tenant: id } });
};

test('the folder is chosen by the rule of the command line', async () => {
  const cases = [
    [[], NEW], [[[OLD]], OLD], [[[NEW]], NEW], [[[OLD], [NEW]], OLD],
    [[[OLD, CONFIG], [NEW]], OLD], [[[OLD], [NEW, CONFIG]], NEW], [[[OLD, CONFIG], [NEW, CONFIG]], NEW],
  ];
  for (const [files, wanted] of cases) assert.equal((await placeOf(await project(...files))).folder, wanted, JSON.stringify(files));
});

test('every answer names the folder that counts, and the other one when it has a file too', async () => {
  const cases = [
    [[], 'absent', NEW, null], [[[OLD, DELIVERY_NAME, FIXTURE]], 'found', OLD, null], [[[NEW, DELIVERY_NAME, FIXTURE]], 'found', NEW, null],
    [[[OLD, DELIVERY_NAME, FIXTURE], [NEW, DELIVERY_NAME, FIXTURE]], 'found', OLD, NEW],
    [[[OLD, DELIVERY_NAME, FIXTURE], [NEW, CONFIG]], 'absent', NEW, OLD], [[[OLD, DELIVERY_NAME, '{'], [NEW]], 'unreadable', OLD, null],
  ];
  for (const [files, state, folder, other] of cases) {
    const page = await windowOn(await project(...files));
    for (const name of ['delivery.read', 'config.open']) {
      const { data } = await page.ask(name);
      assert.deepEqual([data.state, data.folder, data.other], [state, folder, other], `${name} ${JSON.stringify(files.map((one) => one.slice(0, 2)))}`);
    }
  }
});

test('a project that is not there any more still has the name of a folder to show', async () => {
  const { state, folder, other } = await createDelivery().read(path.join(root, 'nowhere'));
  assert.deepEqual([state, folder, other], ['gone', NEW, null]);
});

test('a project with the earlier folder is written there, the question names that file, and no second folder is made', async () => {
  const folder = await project([OLD, DELIVERY_NAME, FIXTURE]);
  const page = await windowOn(folder);
  const { data: { review } } = await changed(page);
  const { data } = await page.ask('config.write', { id: review.id });
  assert.deepEqual([data.outcome, data.form.folder, data.delivery.folder], ['written', OLD, OLD]);
  assert.equal(page.asked[0].file, path.join(folder, OLD, DELIVERY_NAME));
  assert.deepEqual([JSON.parse(await textIn(folder, OLD)).tenant, await readdir(folder)], ['cards', [OLD]]);
});

test('with both, only the one that counts is written', async () => {
  const folder = await project([OLD, DELIVERY_NAME, FIXTURE], [NEW, DELIVERY_NAME, FIXTURE], [NEW, CONFIG]);
  const page = await windowOn(folder);
  const { data: { review } } = await changed(page);
  assert.equal((await page.ask('config.write', { id: review.id })).data.outcome, 'written');
  assert.deepEqual([JSON.parse(await textIn(folder, NEW)).tenant, await textIn(folder, OLD)], ['cards', FIXTURE]);
});

test('when another folder counts by the time of the writing, nothing is written in either, though the text is the same', async () => {
  const both = [[OLD, DELIVERY_NAME, FIXTURE], [NEW, DELIVERY_NAME, FIXTURE]];
  const configure = (folder) => writeFile(path.join(folder, NEW, CONFIG), '{}');
  const untouched = async (folder, when) => { for (const one of [OLD, NEW]) assert.equal(await textIn(folder, one), FIXTURE, when); };

  const early = await project(...both);
  const page = await windowOn(early);
  const { data: form } = await page.ask('config.open');
  await configure(early);
  assert.deepEqual((await page.ask('config.review', { draft: { ...form.draft, tenant: 'cards' } })).data, { outcome: 'changed' });
  await untouched(early, 'before the difference');

  const late = await project(...both);
  const asking = await windowOn(late, { onAsk: () => configure(late) });
  const { data: { review } } = await changed(asking);
  assert.deepEqual((await asking.ask('config.write', { id: review.id })).data, { outcome: 'changed' });
  await untouched(late, 'while the question was there');

  const last = await project(...both);
  const writer = createDeliveryWriter({ beforeReplacing: () => configure(last) });
  assert.equal(await writer.write(last, { folder: OLD, before: FIXTURE, next: 'new' }), 'changed');
  await untouched(last, 'just before the replacement');
  assert.deepEqual(await readdir(path.join(last, OLD)), [DELIVERY_NAME], 'nothing is left beside it');
});

test('the writer goes only where the project keeps its state', async () => {
  const folder = await project([OLD, DELIVERY_NAME, FIXTURE]);
  for (const wrong of [NEW, undefined, '..', `${OLD}/..`]) assert.equal(await createDeliveryWriter().write(folder, { folder: wrong, before: FIXTURE, next: 'new' }), 'changed', String(wrong));
  assert.deepEqual([await textIn(folder, OLD), await readdir(folder)], [FIXTURE, [OLD]]);
});
