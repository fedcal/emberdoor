/** One set of tests for every `DataStore`, and for what is built on it. A new store is one more line in STORES. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createLog } from '../../src/services/log.mjs';
import { createRecords, losesFrom, NewerFormat } from '../../src/services/records.mjs';
import { createSettings } from '../../src/services/settings.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-store-'));
after(() => rm(root, { recursive: true, force: true }));
let made = 0;

function createFiles() {
  made += 1;
  const directory = path.join(root, String(made));
  const fileOf = (collection, id) => (id === undefined ? path.join(directory, `${collection}.json`) : path.join(directory, collection, `${createHash('sha256').update(id).digest('hex').slice(0, 32)}.json`));
  return {
    directory, store: createJsonStore(directory),
    async plant(collection, id, text) { await mkdir(path.dirname(fileOf(collection, id)), { recursive: true }); await writeFile(fileOf(collection, id), text); },
    lose: (collection, id) => unlink(fileOf(collection, id)),
    raw: (collection, id) => readFile(fileOf(collection, id), 'utf8').catch(() => null),
    aside: async () => Promise.all((await readdir(directory, { recursive: true })).filter((name) => name.endsWith('.kept')).map((name) => readFile(path.join(directory, name), 'utf8'))),
  };
}

const STORES = { 'files': createFiles, 'memory': createMemoryStore };
/** Documents with an identifier, a second format and a form of their own: what a part of the app that keeps some would have. */
const GOOD = { title: 'Pay', list: [{ name: 'a' }] };
const written = (value) => JSON.stringify({ format: 2, id: '/p', value });
const createNotes = (store) => createRecords(store, {
  collection: 'notes', format: 2, migrations: { 1: ({ old }) => ({ value: { title: old.title, list: [] } }) },
  isWhole: (value) => !losesFrom(value, { title: '', list: value.list.map(() => ({ name: '' })) }),
});
const NEWER = JSON.stringify({ format: 99, id: '/work/pay', value: { anything: true } });

for (const [name, create] of Object.entries(STORES)) {
  describe(`the store in ${name}`, () => {
    test('reads back what it wrote, apart for each identifier, and shares nothing with the caller', async () => {
      const { store } = create();
      assert.deepEqual(await store.read('things', 'a'), { state: 'absent', content: null });
      const content = { id: 'a', list: [1] };
      await store.write('things', 'a', content);
      content.list.push(2);
      await store.write('things', '../b', { id: '../b' });
      await store.write('things', undefined, { id: null });
      assert.deepEqual((await store.read('things', 'a')).content, { id: 'a', list: [1] });
      assert.deepEqual((await store.list('things')).map((d) => d.id).sort(), ['../b', 'a']);
      assert.deepEqual([await store.list('nothing'), (await store.read('things')).content], [[], { id: null }]);
    });

    test('reads several at once as it reads each, also one that is damaged, gone or only beside its place', async () => {
      const { store, plant, lose } = create();
      for (const id of ['a', 'b', 'c']) await store.write('things', id, { id });
      await plant('things', 'b', '{"half": ');
      await store.write('things', 'c', { id: 'c', again: true }, { keep: true });
      await lose('things', 'c');
      const ids = ['a', 'b', 'c', 'd'];
      const all = await store.readAll('things', ids);
      assert.deepEqual([...all.keys()], ids);
      for (const id of ids) assert.deepEqual(all.get(id), await store.read('things', id), id);
      assert.deepEqual(ids.map((id) => all.get(id).state), ['found', 'damaged', 'found', 'absent']);
      assert.deepEqual((await store.readAll('nothing', ['a'])).get('a'), { state: 'absent', content: null });
    });

    test('several documents are saved with the same care as one, and those that could be written are named', async () => {
      const { store, plant, aside, raw } = create();
      const notes = createRecords(store, { collection: 'notes', format: 1 });
      await notes.save('mine', { title: 'Mine' });
      await notes.save('theirs', { title: 'Theirs' });
      for (const id of ['mine', 'theirs']) await plant('notes', id, JSON.stringify({ format: 1, id, value: { title: 'By another program' } }));
      await plant('notes', 'newer', JSON.stringify({ format: 9, id: 'newer', value: {} }));
      const { written: done, error } = await notes.saveAll(['mine', 'theirs', 'newer', 'fresh'].map((id) => ({ id, value: { title: 'Now' }, replaces: id === 'theirs' })));
      assert.deepEqual(done, ['mine', 'theirs', 'fresh']);
      assert.ok(error instanceof NewerFormat);
      assert.equal((await aside()).length, 1, 'only what nobody said may be replaced is kept');
      assert.deepEqual(JSON.parse(await raw('notes', 'newer')).format, 9);
      assert.deepEqual((await notes.load('fresh')).value, { title: 'Now' });
      assert.deepEqual(await notes.saveAll([{ id: 'fresh', value: { title: 'Later' } }]), { written: ['fresh'], error: null });
      assert.equal((await aside()).length, 1);
    });

    test('removes one document, and removing what is not there is no error', async () => {
      const { store } = create();
      await store.write('things', 'a', {});
      await store.remove('things', 'a');
      await store.remove('things', 'a');
      assert.equal((await store.read('things', 'a')).state, 'absent');
    });

    test('says what changed, until it is asked to stop', async () => {
      const { store } = create();
      const seen = [];
      const stop = store.subscribe((change) => seen.push(change));
      await store.write('things', 'a', {});
      await store.remove('things', 'a');
      stop();
      await store.write('things', 'b', {});
      assert.deepEqual(seen, [{ collection: 'things', id: 'a' }, { collection: 'things', id: 'a' }]);
    });

    test('a damaged document is reported, and kept aside when a new one is written', async () => {
      const { store, plant, aside } = create();
      await plant('things', 'a', '{"half": ');
      assert.equal((await store.read('things', 'a')).state, 'damaged');
      await store.write('things', 'a', { whole: true });
      await plant('things', 'a', 'damaged again');
      await store.write('things', 'a', { whole: true });
      assert.deepEqual([(await store.read('things', 'a')).content, (await aside()).length], [{ whole: true }, 2]);
    });

    test('many writes at once leave one whole document', async () => {
      const { store } = create();
      await Promise.all(Array.from({ length: 20 }, (_, i) => store.write('things', 'a', { i, text: 'x'.repeat(5000) })));
      assert.equal((await store.read('things', 'a')).content.text.length, 5000);
    });

    test('an old format is brought forward step by step, and nothing is written while reading', async () => {
      const { store, plant, raw } = create();
      const records = createRecords(store, { collection: 'things', format: 3, migrations: { 1: (d) => ({ value: [d.old] }), 2: (d) => ({ value: { list: d.value } }) } });
      await plant('things', 'a', '{"old":7}');
      assert.deepEqual(await records.load('a'), { state: 'found', value: { list: [7] }, migrated: true });
      assert.equal(await raw('things', 'a'), '{"old":7}');
      await plant('things', 'b', '{"format":2,"value":[1]}');
      assert.deepEqual((await records.load('b')).value, { list: [1] });
      const failing = createRecords(store, { collection: 'things', format: 2, migrations: { 1: () => { throw new Error('no'); } } });
      assert.deepEqual(await failing.load('a'), { state: 'damaged', value: null, migrated: false });
    });

    test('a document from a newer app is not read, and saving leaves it as it is', async () => {
      const { store, plant, raw } = create();
      await plant('notes', '/work/pay', NEWER);
      await plant('settings', undefined, NEWER);
      const notes = createNotes(store);
      assert.equal((await notes.load('/work/pay')).state, 'newer');
      await assert.rejects(notes.save('/work/pay', GOOD), NewerFormat);
      const settings = createSettings(store, 'it-IT');
      await settings.load();
      await assert.rejects(settings.change({ theme: 'dark' }), NewerFormat);
      assert.deepEqual([settings.get(), await raw('notes', '/work/pay'),await raw('settings', undefined)], [defaultPreferences('it'), NEWER, NEWER]);
    });

    test('a document is never lost: what this version cannot keep whole stays beside the new one', async () => {
      const olds = {
        'with things this version does not know': [written({ ...GOOD, region: 'eu' }), 'found'],
        'with one unknown field in a list': [written({ ...GOOD, list: [{ name: 'a', replicas: 3 }] }), 'found'],
        'whose old form cannot be read': ['{"old":null}', 'damaged'],
        'that is not whole': ['{"format":2,', 'damaged'],
        'of an older version': ['{"old":{"title":"Pay"}}', 'found'],
      };
      for (const [what, [text, state]] of Object.entries(olds)) {
        const { store, plant, aside } = create();
        const notes = createNotes(store);
        await plant('notes', '/p', text);
        assert.equal((await notes.load('/p')).state, state, what);
        assert.deepEqual(await aside(), [], 'reading changes nothing');
        assert.deepEqual(await notes.save('/p', GOOD), { kept: true }, what);
        assert.deepEqual((await aside()).map(String), [text], what);
        assert.deepEqual([await notes.save('/p', GOOD), (await aside()).length], [{ kept: false }, 1], 'one copy, not one for each save');
        assert.deepEqual(await notes.load('/p'), { state: 'found', value: GOOD, migrated: false });
      }
    });

    test('when only the one left beside is there, it is said and offered, and never shown as new and empty', async () => {
      const { store, plant, lose } = create();
      const older = { ...GOOD, region: 'eu' };
      await plant('notes', '/p', written(older));
      const notes = createNotes(store);
      await notes.save('/p', { ...GOOD, title: 'Later' });
      await lose('notes', '/p');
      assert.deepEqual(await notes.load('/p'), { state: 'found', value: older, migrated: false, aside: true });
      assert.deepEqual(await notes.save('/p', GOOD), { kept: false }, 'there is nothing in its place to keep');
      assert.deepEqual(await notes.load('/p'), { state: 'found', value: GOOD, migrated: false });
      await store.remove('notes', '/p');
      assert.equal((await notes.load('/p')).state, 'absent', 'what a person deletes is gone with what was beside it');
    });

    test('a file that another program changed is not replaced without a copy', async () => {
      const { store, plant, aside } = create();
      const notes = createNotes(store);
      await notes.save('/p', GOOD);
      await notes.load('/p');
      assert.deepEqual(await notes.save('/p', GOOD), { kept: false });
      await plant('notes', '/p', written({ ...GOOD, title: 'By hand' }));
      assert.deepEqual([await notes.save('/p', GOOD), await aside()], [{ kept: true }, [written({ ...GOOD, title: 'By hand' })]]);
      await plant('notes', '/p', written({ ...GOOD, title: 'Before this app was started' }));
      assert.equal((await createNotes(store).save('/p', GOOD)).kept, true, 'and when it was never read');
      await plant('settings', undefined, '{"format":2,"id":null,"value":{"language":"it","theme":"dark","font":"large"}}');
      const settings = createSettings(store, 'en-US');
      await settings.load();
      await settings.change({ theme: 'light' });
      assert.equal((await aside()).some((text) => text.includes('large')), true);
    });

    test('something that another program wrote beside the value is not lost either', async () => {
      const { store, plant, aside } = create();
      const beside = '{"format":2,"id":null,"by":"hand","value":{"title":"Pay","list":[]}}';
      await plant('notes', undefined, beside);
      const notes = createNotes(store);
      await notes.load();
      assert.deepEqual([await notes.save(undefined, GOOD), await aside()], [{ kept: true }, [beside]]);
      assert.deepEqual(await notes.save(undefined, GOOD), { kept: false });
    });

    test('language and theme of the first version are kept, and unknown ones are not used', async () => {
      const { store, plant } = create();
      await plant('settings', undefined, '{"language":"it","theme":"dark"}');
      const settings = createSettings(store, 'en-US');
      assert.deepEqual(await settings.load(), { ...defaultPreferences('it'), theme: 'dark' });
      assert.deepEqual(await settings.change({ language: 'xx', theme: 'light' }), { ...defaultPreferences('it'), theme: 'light' });
      assert.deepEqual(await createSettings(store, 'en-US').load(), { ...defaultPreferences('it'), theme: 'light' });
      await plant('settings', undefined, '{"format":2,"id":null,"value":{"language":"it","theme":"dark"}}');
      assert.deepEqual(await createSettings(store, 'en-US').load(), { ...defaultPreferences('it'), theme: 'dark' }, 'the second format had the same two');
    });

    test('the log keeps the last operations in order, and the person can delete it', async () => {
      const { store, raw } = create();
      const log = createLog(store, { now: () => 'now' });
      await Promise.all(Array.from({ length: 205 }, (_, i) => log.note({ operation: `o-${i}`, outcome: 'done', reason: null })));
      const entries = await log.read();
      assert.deepEqual([entries.length, entries[0].operation, entries.at(-1)], [200, 'o-5', { at: 'now', operation: 'o-204', outcome: 'done', reason: null }]);
      await log.clear();
      assert.deepEqual([await log.read(), await raw('log', undefined)], [[], null]);
    });
  });
}

test('files are readable by this person only, and their names say nothing', { skip: process.platform === 'win32' && 'not measured on Windows: it has no such modes' }, async () => {
  const { store, directory } = createFiles();
  await store.write('projects', '/work/secret-customer', {});
  const [name] = await readdir(path.join(directory, 'projects'));
  assert.match(name, /^[0-9a-f]{32}\.json$/);
  assert.equal((await stat(path.join(directory, 'projects', name))).mode & 0o777, 0o600);
});

test('when the disk is full, or refuses, the saved document stays where it was and nothing else is left', async () => {
  const full = async () => { throw Object.assign(new Error('no room'), { code: 'ENOSPC' }); };
  const real = { copyFile: async (from, to) => writeFile(to, await readFile(from)), rename };
  let renames = 0;
  const failing = {
    'the copy': { ...real, copyFile: async (from, to) => { await writeFile(to, 'half'); return full(); } },
    'the last step': { ...real, rename: full },
    'the last step, after a move': { copyFile: async () => { throw Object.assign(new Error('no'), { code: 'EACCES' }); }, rename: async (...names) => { renames += 1; return renames === 2 ? full() : rename(...names); } },
  };
  for (const [what, disk] of Object.entries(failing)) {
    const { directory, plant, raw } = createFiles();
    const store = createJsonStore(directory, { disk });
    await plant('things', 'a', '{"old":true}');
    await assert.rejects(store.write('things', 'a', { old: false }, { keep: true }), { code: 'ENOSPC' }, what);
    assert.deepEqual([await raw('things', 'a'), (await readdir(path.join(directory, 'things'))).length], ['{"old":true}', 1], what);
  }
});

test('a document that an editor of Windows saved again with its mark is still read', async () => {
  const { store, plant } = createFiles();
  await plant('things', 'a', '\uFEFF{"by":"hand"}');
  assert.deepEqual(await store.read('things', 'a'), { state: 'found', content: { by: 'hand' } });
});

test('a file that may be moved and not copied is moved beside, and the new one takes its place', async () => {
  const { directory, plant, raw, aside } = createFiles();
  const store = createJsonStore(directory, { disk: { copyFile: async () => { throw Object.assign(new Error('no'), { code: 'EACCES' }); }, rename } });
  await plant('things', 'a', '{"old":true}');
  await store.write('things', 'a', { old: false }, { keep: true });
  assert.deepEqual([JSON.parse(await raw('things', 'a')), await aside()], [{ old: false }, ['{"old":true}']]);
});
