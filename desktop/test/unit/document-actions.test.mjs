/** What the page of the documents asks for, and where the keyboard goes after it (slice T6), with a kit that answers from a list. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import part, { placeOf, TOP } from '../../src/parts/documents/part.mjs';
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
