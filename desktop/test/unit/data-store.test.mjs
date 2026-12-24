/** One set of tests for every `DataStore`, and for what is built on it. A new store is one more line in STORES. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { emptyConfig } from '../../src/core/config.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createLog } from '../../src/services/log.mjs';
import { createProjects } from '../../src/services/projects.mjs';
import { createRecords, NewerFormat } from '../../src/services/records.mjs';
import { createSettings } from '../../src/services/settings.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const root = await mkdtemp(path.join(os.tmpdir(), 'foundry-store-'));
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
const OLD_PROJECT = JSON.stringify({
  project: '/work/pay',
  config: {
    schema: 1, tenant: { name: 'Payments', id: 'payments' }, approvers: [{ name: 'Bianca Neri', contact: 'bianca@example.com' }],
    tools: {
      jira: { site: 'https://acme.example', project: 'PAY', credential: 'keychain:hunter2' }, slack: { channel: '#pay', credential: 'env:SLACK_TOKEN' },
      teams: { channel: '', credential: '' }, repository: { url: 'https://github.com/acme/pay', credential: 'op://Team/GitHub/token' },
    },
    environments: { development: { url: 'http://localhost:3000', credential: '' }, acceptance: { url: '', credential: '' }, production: { url: 'https://pay.example.com', credential: 'vault:kv/pay/deploy' } },
  },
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

    test('a configuration that is not valid is not written', async () => {
      const { store, raw } = create();
      assert.ok((await createProjects(store).save('/p', emptyConfig())).errors.length > 0);
      assert.equal(await raw('projects', '/p'), null);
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
      await plant('projects', '/work/pay', NEWER);
      await plant('settings', undefined, NEWER);
      const projects = createProjects(store);
      assert.equal((await projects.load('/work/pay')).state, 'newer');
      await assert.rejects(projects.save('/work/pay', { ...emptyConfig(), tenant: { name: 'Pay', id: 'pay' } }), NewerFormat);
      const settings = createSettings(store, 'it-IT');
      await settings.load();
      await assert.rejects(settings.change({ theme: 'dark' }), NewerFormat);
      assert.deepEqual([settings.get(), await raw('projects', '/work/pay'), await raw('settings', undefined)], [defaultPreferences('it'), NEWER, NEWER]);
    });

    test('a project saved by the first version is brought forward; what no longer fits is left empty and said', async () => {
      const { store, plant } = create();
      await plant('projects', '/work/pay', OLD_PROJECT);
      const projects = createProjects(store);
      const { state, config } = await projects.load('/work/pay');
      assert.equal(state, 'migrated');
      assert.deepEqual(config.tools.slack.credential, { store: 'env', name: 'SLACK_TOKEN' });
      assert.deepEqual(config.tools.repository.credential, { store: 'op', name: 'Team/GitHub/token' });
      assert.deepEqual(config.tools.jira.credential, { store: 'keychain', name: '' }, 'a single word may be a password');
      assert.deepEqual(config.environments.map((e) => [e.name, e.url, e.needsApproval]), [['development', 'http://localhost:3000', false], ['acceptance', '', false], ['production', 'https://pay.example.com', true]]);
      assert.deepEqual(config.environments[2].credential, { store: 'vault', name: 'kv/pay/deploy' });
      const corrected = { ...config, tools: { ...config.tools, jira: { ...config.tools.jira, credential: { store: 'keychain', name: 'jira-token' } } } };
      assert.deepEqual(await projects.save('/work/pay', corrected), { errors: [], kept: true });
      assert.deepEqual(await projects.load('/work/pay'), { state: 'saved', config: corrected });
    });

    test('a saved configuration is never lost: what this version cannot keep whole stays beside the new one', async () => {
      const good = { ...emptyConfig(), tenant: { name: 'Pay', id: 'pay' } };
      const written = (value, format = 2) => JSON.stringify({ format, id: '/p', value });
      const olds = {
        'no longer valid': [written({ ...good, tenant: { name: 'Pay', id: 'NOT A SLUG ANY MORE' } }), 'unreadable'],
        'with things this version does not know': [written({ ...good, region: 'eu', tools: { ...good.tools, gitea: { url: 'https://git.example' } } }), 'more'],
        'with one unknown field in a list': [written({ ...good, environments: [{ ...good.environments[0], replicas: 3 }] }), 'more'],
        'whose old form cannot be read': [JSON.stringify({ project: '/p' }), 'unreadable'],
        'of an older version': [OLD_PROJECT, 'migrated'],
        'of an older version that fits whole': [OLD_PROJECT.replace('keychain:hunter2', ''), 'migrated'],
      };
      for (const [what, [text, state]] of Object.entries(olds)) {
        const { store, plant, aside } = create();
        const projects = createProjects(store);
        await plant('projects', '/p', text);
        assert.equal((await projects.load('/p')).state, state, what);
        assert.deepEqual(await aside(), [], 'reading changes nothing');
        assert.deepEqual(await projects.save('/p', good), { errors: [], kept: true }, what);
        assert.deepEqual((await aside()).map(String), [text], what);
        assert.deepEqual([await projects.save('/p', good), (await aside()).length], [{ errors: [], kept: false }, 1], 'one copy, not one for each save');
        assert.equal((await projects.load('/p')).state, 'saved');
      }
    });

    test('when only the one left beside is there, it is said and offered, and never shown as new and empty', async () => {
      const { store, plant, lose } = create();
      const good = { ...emptyConfig(), tenant: { name: 'Pay', id: 'pay' } };
      await plant('projects', '/p', JSON.stringify({ format: 2, id: '/p', value: { ...good, region: 'eu' } }));
      const projects = createProjects(store);
      await projects.save('/p', { ...good, tenant: { name: 'Later', id: 'later' } });
      await lose('projects', '/p');
      assert.deepEqual(await projects.load('/p'), { state: 'aside', config: good });
      assert.deepEqual(await projects.save('/p', good), { errors: [], kept: false }, 'there is nothing in its place to keep');
      assert.equal((await projects.load('/p')).state, 'saved');
      await store.remove('projects', '/p');
      assert.equal((await projects.load('/p')).state, 'new', 'what a person deletes is gone with what was beside it');
    });

    test('a file that another program changed is not replaced without a copy', async () => {
      const { store, plant, aside } = create();
      const good = { ...emptyConfig(), tenant: { name: 'Pay', id: 'pay' } };
      const written = (name) => JSON.stringify({ format: 2, id: '/p', value: { ...good, tenant: { name, id: 'pay' } } });
      const projects = createProjects(store);
      await projects.save('/p', good);
      await projects.load('/p');
      assert.deepEqual(await projects.save('/p', good), { errors: [], kept: false });
      await plant('projects', '/p', written('By hand'));
      assert.deepEqual([await projects.save('/p', good), await aside()], [{ errors: [], kept: true }, [written('By hand')]]);
      await plant('projects', '/p', written('Before this app was started'));
      assert.equal((await createProjects(store).save('/p', good)).kept, true, 'and when it was never read');
      await plant('settings', undefined, '{"format":2,"id":null,"value":{"language":"it","theme":"dark","font":"large"}}');
      const settings = createSettings(store, 'en-US');
      await settings.load();
      await settings.change({ theme: 'light' });
      assert.equal((await aside()).some((text) => text.includes('large')), true);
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

test('files are readable by this person only, and their names say nothing', { skip: process.platform === 'win32' }, async () => {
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

test('a file that may be moved and not copied is moved beside, and the new one takes its place', async () => {
  const { directory, plant, raw, aside } = createFiles();
  const store = createJsonStore(directory, { disk: { copyFile: async () => { throw Object.assign(new Error('no'), { code: 'EACCES' }); }, rename } });
  await plant('things', 'a', '{"old":true}');
  await store.write('things', 'a', { old: false }, { keep: true });
  assert.deepEqual([JSON.parse(await raw('things', 'a')), await aside()], [{ old: false }, ['{"old":true}']]);
});
