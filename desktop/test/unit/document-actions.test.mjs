/** What the page of the documents asks for, and where the keyboard goes after it (slice T6), with a kit that answers from a list. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import part, { OLD, placeOf, TOP } from '../../src/parts/documents/part.mjs';
import words from '../../src/parts/documents/words.mjs';

const PROJECT = { path: '/work/orders' };
const PAGE = { state: 'read', reading: 7, id: 3, contents: [{ id: 'one' }, { id: 'più-uno' }] };

/** `answers` holds what each command says, in order. `log` is all that happened. */
function kitWith(state, answers = {}) {
  let now = { project: PROJECT, example: false, view: 'documents', documents: null, documentPage: null, ...state };
  const log = [];
  const kit = {
    get: () => now,
    change: (more) => { now = { ...now, ...more }; },
    say: (key, values) => { assert.ok(words.en[key] && words.it[key], key); log.push(['say', key, ...(values?.file ? [values.file] : [])]); },
    moveTo: (id) => { log.push(['to', id]); },
    goOn: () => {},
    settled: async () => {},
    act: async (command, input, use, working) => {
      assert.ok(words.en[working] && words.en[`log.${command}`], `${command} ${working}`);
      log.push([command, input]);
      await use(answers[command].shift());
    },
  };
  return { kit, log, actions: part.actions(kit), state: () => now };
}

test('the list is read once for a project, when its page is shown, and never for the example', async () => {
  const LIST = { state: 'read', listing: 1 };
  const { kit, log, state } = kitWith({}, { 'documents.load': [LIST] });
  await part.onShow(kit);
  await part.onShow(kit);
  assert.deepEqual([log, state().documents], [[['documents.load', { project: PROJECT.path }]], LIST]);
  for (const other of [{ project: null }, { example: true }, { view: 'settings' }]) {
    const { kit: idle, log: nothing } = kitWith(other);
    await part.onProject(idle);
    assert.deepEqual(nothing, []);
  }
});

const settle = () => new Promise((resolve) => { setImmediate(resolve); });
/** A kit whose looks are answered by hand, one at a time. */
function looking(documents) {
  const base = kitWith({ documents });
  const asked = [];
  const kit = { ...base.kit, request: (command, input) => new Promise((resolve) => { asked.push({ command, input, answer: async (reply) => { resolve(reply); await settle(); } }); }) };
  return { ...base, kit, asked };
}
const WAITING = { state: 'read', listing: 1, waiting: [{ id: 0 }, { id: 1 }] };

test('the documents are looked at a few at a time, without a word, while the page is shown', async () => {
  const { kit, asked, log, state } = looking(WAITING);
  await part.onShow(kit);
  assert.deepEqual(asked.map(({ command, input }) => [command, input]), [['documents.look', { project: PROJECT.path, listing: 1 }]]);
  await asked[0].answer({ ok: true, data: { state: 'read', waiting: [{ id: 1 }], fine: [{ id: 0 }] } });
  assert.deepEqual([state().documents.fine, state().documents.listing, asked.length], [[{ id: 0 }], 1, 2], 'and then the next ones');
  await part.onShow(kit);
  assert.equal(asked.length, 2, 'the page shown again starts no second row of looks');
  kit.change({ view: 'settings' });
  await asked[1].answer({ ok: true, data: { state: 'read', waiting: [{ id: 1 }], fine: [{ id: 0 }] } });
  assert.equal(asked.length, 2, 'nobody looks on while another page is shown');
  kit.change({ view: 'documents' });
  await part.onShow(kit);
  await asked[2].answer({ ok: true, data: { state: 'read', waiting: [], fine: [{ id: 0 }, { id: 1 }] } });
  assert.deepEqual([asked.length, state().documents.waiting, log], [3, [], []]);
});

test('an answer about an older list or another project is dropped, and one that failed stops the looks', async () => {
  const { kit, asked, state } = looking(WAITING);
  await part.onShow(kit);
  const newer = { ...WAITING, listing: 2 };
  kit.change({ documents: newer });
  await asked[0].answer({ ok: true, data: { state: 'read', waiting: [] } });
  assert.deepEqual([state().documents, asked[1].input.listing], [newer, 2]);
  await asked[1].answer({ ok: false, error: 'unexpected' });
  assert.deepEqual([state().documents.stopped, state().documents.waiting.length, asked.length], [true, 2, 2]);
  const other = looking(WAITING);
  await part.onShow(other.kit);
  other.kit.change({ project: { path: '/work/other' }, documents: null });
  await other.asked[0].answer({ ok: true, data: { state: 'read', waiting: [] } });
  assert.deepEqual([other.state().documents, other.asked.length], [null, 1]);
});

test('an old page opens at the words that say so, which would else be out of sight', async () => {
  const { actions, log } = kitWith({ documents: { state: 'read', listing: 1, old: [{ id: 3 }], waiting: [] } }, { 'documents.read': [PAGE, PAGE] });
  await actions.openDocument(3);
  assert.deepEqual(log.at(-1), ['to', OLD]);
  await actions.openDocumentPart(1);
  assert.deepEqual(log.at(-1), ['to', TOP], 'a part of it at its name: the words were read already');
});

test('a link to a title of an old page stops at the words that say so, and says where the title is', async () => {
  const old = { state: 'read', listing: 1, old: [{ id: 3 }], waiting: [] };
  const there = { ...PAGE, contents: [{ id: 'one', text: 'The first' }] };
  const { actions, log } = kitWith({ documents: old, documentPage: PAGE }, { 'documents.open': [{ outcome: 'document', id: 3, heading: 'one' }, { outcome: 'document', id: 3, heading: 'gone' }], 'documents.read': [there, there] });
  await actions.followDocumentLink({ n: 0, kind: 'project', address: 'x.md#one' });
  assert.deepEqual([log.at(-1), log.filter(([what]) => what === 'to')], [['say', 'documents.link.further'], [['to', OLD]]]);
  await actions.followDocumentLink({ n: 0, kind: 'project', address: 'x.md#gone' });
  assert.deepEqual([log.at(-1), log.at(-2)], [['say', 'documents.link.no-heading'], ['to', OLD]]);
});

test('an open page that proves to be old while the list fills in is said to be, once, and the focus stays', async () => {
  const { kit, asked, log } = looking(WAITING);
  kit.change({ documentPage: { ...PAGE, id: 1 } });
  await part.onShow(kit);
  await asked[0].answer({ ok: true, data: { state: 'read', waiting: [{ id: 1 }], old: [{ id: 0 }] } });
  assert.deepEqual(log, [], 'another page');
  await asked[1].answer({ ok: true, data: { state: 'read', waiting: [{ id: 2 }], old: [{ id: 0 }, { id: 1 }] } });
  assert.deepEqual(log, [['say', 'documents.old.found']]);
  await asked[2].answer({ ok: true, data: { state: 'read', waiting: [], old: [{ id: 0 }, { id: 1 }, { id: 2 }] } });
  assert.deepEqual(log, [['say', 'documents.old.found']]);
});

test('a page opens at its name, and one of an older list reads the list again and says so', async () => {
  const opened = kitWith({ documents: { listing: 4 } }, { 'documents.read': [PAGE] });
  await opened.actions.openDocument(3);
  assert.deepEqual(opened.log, [['documents.read', { project: PROJECT.path, listing: 4, id: 3, part: null }], ['to', TOP]]);
  await assert.rejects(opened.actions.openDocumentPart(2));
  assert.deepEqual(opened.log.at(-1), ['documents.read', { project: PROJECT.path, listing: 4, id: 3, part: 2 }]);

  const stale = kitWith({ documents: { listing: 4 } }, { 'documents.read': [{ state: 'stale' }], 'documents.load': [{ state: 'read', listing: 5 }] });
  await stale.actions.openDocument(3);
  assert.deepEqual(stale.log.slice(1), [['documents.load', { project: PROJECT.path }], ['say', 'documents.changed']]);
  assert.equal(stale.state().documentPage, null);
});

test('a link goes by its number: the address never leaves the window', async () => {
  const link = (more) => ({ n: 2, kind: 'web', address: 'https://example.com/', ...more });
  for (const outcome of ['opened', 'kept', 'missing', 'other', 'outside', 'link', 'refused', 'not-known', 'not-shown', 'stale']) {
    const { log, actions } = kitWith({ documentPage: PAGE }, { 'documents.open': [{ outcome, file: 'docs/a.md' }] });
    await actions.followDocumentLink(link());
    assert.deepEqual(log, [['documents.open', { project: PROJECT.path, reading: 7, link: 2 }], ['say', `documents.link.${outcome}`, 'docs/a.md']]);
  }
  const fresh = kitWith({ documentPage: PAGE }, { 'documents.open': [{ outcome: 'something-new' }] });
  await fresh.actions.followDocumentLink(link());
  assert.deepEqual(fresh.log.at(-1), ['say', 'documents.link.stale']);
  const led = kitWith({ documentPage: PAGE, documents: { listing: 4 } }, { 'documents.open': [{ outcome: 'document', id: 5, heading: 'one' }], 'documents.read': [{ ...PAGE, id: 5 }] });
  await led.actions.followDocumentLink(link({ kind: 'project' }));
  assert.deepEqual(led.log.slice(1), [['documents.read', { project: PROJECT.path, listing: 4, id: 5, part: null }], ['to', TOP], ['to', placeOf('one')]]);
});

test('a link to a title asks for nothing, and one that is not here says so', async () => {
  const { log, actions } = kitWith({ documentPage: PAGE });
  for (const address of ['#one', '#pi%C3%B9-uno', '#%', '#gone']) await actions.followDocumentLink({ n: 0, kind: 'heading', address });
  assert.deepEqual(log, [['to', 'doc-one'], ['to', 'doc-più-uno'], ['say', 'documents.link.no-heading'], ['say', 'documents.link.no-heading']]);
});

test('the way back leads to the group, and a file is shown by its number', async () => {
  const { log, actions, state } = kitWith({ documentPage: PAGE, documents: { listing: 4 } }, { 'documents.show': [{ outcome: 'shown' }, { outcome: 'stale' }] });
  await actions.showDocument(3);
  await actions.showDocument(3);
  assert.deepEqual(log, [['documents.show', { project: PROJECT.path, listing: 4, id: 3 }], ['say', 'documents.shown'], ['documents.show', { project: PROJECT.path, listing: 4, id: 3 }], ['say', 'documents.not-there']]);
  actions.closeDocument('documents-old');
  assert.deepEqual([state().documentPage, log.at(-1)], [null, ['to', 'documents-old']]);
});
