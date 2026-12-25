/** The record of a task (interface 1.1), and the closed lists of a platform and of one write on it (interface 2). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CALL_OUTCOMES, CHANGE_KINDS, notRead, partial, REASONS, readOk, WRITE_OUTCOMES } from '../../src/core/tasks/platform.mjs';
import { idOf, isInConflict, isTaskKey, isToSend, LOCAL_KINDS, problemsOf, shownOf, textToHash } from '../../src/core/tasks/task.mjs';

const DOC = readFileSync(new URL('../../../docs/requirements/app-tasks-interfaces.md', import.meta.url), 'utf8');
const block = (label) => JSON.parse(new RegExp(`\`\`\`json ${label}\\n([\\s\\S]*?)\\n\`\`\``).exec(DOC)[1]);
const EXAMPLE = block('example-record=task');
const LOCAL = {
  id: 'local:#LOCAL-t7kq4m', key: 'LOCAL-t7kq4m', source: { provider: 'local', place: '', sourceId: 'LOCAL-t7kq4m', projectItem: null, url: null },
  fields: { title: { read: 'Export' }, text: { read: '' }, state: { read: null }, assignees: { read: [] } }, comments: [], unread: [], readAt: null,
};
const withSource = (more) => ({ ...EXAMPLE, source: { ...EXAMPLE.source, ...more } });
const withField = (name, field) => ({ ...EXAMPLE, fields: { ...EXAMPLE.fields, [name]: field } });

test('the example of the interface is a task, and so is one that is only on this computer', () => {
  assert.deepEqual(problemsOf(EXAMPLE), []);
  assert.deepEqual(problemsOf(LOCAL), []);
  assert.equal(idOf(EXAMPLE.source), EXAMPLE.id);
  assert.equal(idOf(LOCAL.source), LOCAL.id);
});

test('what is not a task is refused, with the name of what is wrong', () => {
  const wrong = [
    [null, 'task'], [[], 'task'], [{ ...EXAMPLE, more: 1 }, 'more'], [{ ...EXAMPLE, id: 'jira:other#PRE-70' }, 'id'], [{ ...EXAMPLE, key: '../up' }, 'key'],
    [withSource({ provider: 'gitlab' }), 'source.provider'], [withSource({ url: 'http://example.atlassian.net/browse/PRE-70' }), 'source.url'], [withSource({ url: 'javascript:alert(1)' }), 'source.url'],
    [withSource({ url: 'https://who:key@example.atlassian.net/' }), 'source.url'], [withSource({ url: null }), 'source.url'], [withSource({ more: 1 }), 'source.more'],
    [withField('title', undefined), 'fields.title'], [withField('title', { read: 1 }), 'fields.title'], [withField('title', { read: 'a', theirs: 'b' }), 'fields.title'],
    [withField('assignees', { read: 'me' }), 'fields.assignees'], [withField('assignees', { read: [1] }), 'fields.assignees'], [withField('unheard', { read: 'a' }), 'fields.unheard'],
    [withField('title', { read: 'a', mine: 'b' }), 'fields.title'], [withField('text', { read: 'è'.repeat(128 * 1024 + 1) }), 'fields.text'],
    [{ ...EXAMPLE, comments: Array(501).fill(EXAMPLE.comments[0]) }, 'comments'], [{ ...EXAMPLE, comments: [{ ...EXAMPLE.comments[0], at: 'yesterday' }] }, 'comments'],
    [{ ...EXAMPLE, unread: [''] }, 'unread'], [{ ...EXAMPLE, readAt: null }, 'readAt'], [{ ...EXAMPLE, readAt: '2026-12-25T08:00:00+01:00' }, 'readAt'],
    [{ ...LOCAL, key: 'LOCAL-1' }, 'key'], [{ ...LOCAL, readAt: '2026-12-25T08:00:00Z' }, 'readAt'], [{ ...LOCAL, source: { ...LOCAL.source, url: 'https://example.com/' } }, 'source.url'],
  ];
  for (const [value, name] of wrong) assert.deepEqual(problemsOf(value), [name], JSON.stringify(value)?.slice(0, 160));
  assert.deepEqual(problemsOf(withField('text', { read: 'è'.repeat(128 * 1024) })), [], '256 KiB, counted in bytes');
});

test('a task may say its kind, in the word of the platform; one that is only here has a word that the app translates', () => {
  assert.deepEqual(EXAMPLE.fields.kind, { read: 'Story' });
  assert.deepEqual(problemsOf(withField('kind', { read: null })), []);
  assert.deepEqual(problemsOf(withField('kind', { read: 7 })), ['fields.kind']);
  const local = (kind) => ({ ...LOCAL, fields: { ...LOCAL.fields, kind: { read: kind } } });
  assert.deepEqual(LOCAL_KINDS, ['story', 'task', 'bug']);
  for (const kind of [...LOCAL_KINDS, null]) assert.deepEqual(problemsOf(local(kind)), [], String(kind));
  for (const kind of ['Story', 'epic', '']) assert.deepEqual(problemsOf(local(kind)), ['fields.kind'], kind);
  assert.equal(textToHash(withField('kind', { read: 'Bug' })), textToHash(EXAMPLE), 'an approval is not about the kind');
});

test('names are only for the accounts that the record has, among who has the task and who wrote', () => {
  const ID = EXAMPLE.comments[0].author;
  assert.deepEqual(EXAMPLE.names, { [ID]: 'Maria Bianchi' });
  const { names, ...without } = EXAMPLE;
  assert.deepEqual(problemsOf(without), [], 'no name is a record too');
  assert.deepEqual(problemsOf({ ...EXAMPLE, names: {} }), []);
  for (const wrong of [{ 'somebody-else': 'Maria' }, { ...names, 'somebody-else': 'Maria' }, { [ID]: '' }, { [ID]: 7 }, { [ID]: null }, { [ID]: 'x'.repeat(256 * 1024 + 1) }, null, [], 'Maria', undefined]) assert.deepEqual(problemsOf({ ...EXAMPLE, names: wrong }), ['names'], JSON.stringify(wrong)?.slice(0, 80));
  const only = (more) => problemsOf({ ...EXAMPLE, comments: [], names: { 9919: 'Luca Verdi' }, ...more });
  assert.deepEqual(only({ fields: { ...EXAMPLE.fields, assignees: { read: [], base: [], mine: ['9919'] } } }), [], 'whom I chose, and is not sent yet');
  assert.deepEqual(only({ fields: { ...EXAMPLE.fields, assignees: { read: null } } }), ['names'], 'nobody read who has it');
  assert.deepEqual(problemsOf({ ...EXAMPLE, comments: null, names: { a: 'b' } }), ['comments'], 'what it is compared with comes first');
});

test('a key is a folder and a branch: nothing that git, Windows or a path would read in another way', () => {
  for (const good of ['PRE-70', '70', 'LOCAL-t7kq4m', 'a.b', 'CONSOLE-1', 'x'.repeat(63)]) assert.equal(isTaskKey(good), true, good);
  for (const bad of ['', '.', '..', 'a..b', 'a.', 'a.lock', 'a.LOCK', 'HEAD', 'head', 'con', 'NUL.txt', 'com1', 'LPT9.a', '-a', 'a/b', 'a\\b', 'a b', 'a\n', 'è', 'x'.repeat(64), 7, null]) assert.equal(isTaskKey(bad), false, String(bad));
});

test('a field is in conflict only when the platform changed under my value', () => {
  assert.equal(isInConflict(EXAMPLE.fields.state), true);
  assert.equal(isToSend(EXAMPLE.fields.state), false);
  const table = [[{ read: 'a' }, false, false, 'a'], [{ read: 'a', base: 'a', mine: 'b' }, false, true, 'b'], [{ read: 'c', base: 'a', mine: 'b' }, true, false, 'b'], [{ read: 'b', base: 'a', mine: 'b' }, false, false, 'b'],
    [{ read: ['x'], base: ['x'], mine: [] }, false, true, []], [{ read: ['x', 'y'], base: ['x'], mine: [] }, true, false, []], [{ read: null, base: null, mine: 'b' }, false, true, 'b'], [{ read: 'a', base: 'a', mine: null }, false, true, null]];
  for (const [field, conflict, send, shown] of table) assert.deepEqual([isInConflict(field), isToSend(field), shownOf(field)], [conflict, send, shown], JSON.stringify(field));
});

test('what an approval is about is the title, the text and the conditions as they were read, and nothing else', () => {
  assert.equal(textToHash(EXAMPLE), '["Export the bookings of a month","The front desk copies them by hand.",["The file has one line for each booking"]]');
  assert.equal(textToHash(LOCAL), '["Export","",[]]', 'a platform without conditions');
  assert.equal(textToHash(withField('title', { read: 'Export the bookings of a month', base: 'x', mine: 'y' })), textToHash(EXAMPLE), 'my own value is not on the platform yet');
  assert.notEqual(textToHash(withField('conditions', { read: null })), textToHash(withField('conditions', { read: [] })), 'not read is not empty');
});

test('the names of a platform and of a write are those of the interface', () => {
  const reasons = /type Reason = ([^;]+);/.exec(DOC)[1].match(/'([a-z-]+)'/g).map((name) => name.slice(1, -1));
  assert.deepEqual(REASONS, reasons);
  assert.deepEqual(CHANGE_KINDS, block('schema=change').properties.kind.enum);
  const result = block('schema=write-result').properties;
  assert.deepEqual(WRITE_OUTCOMES, result.outcome.enum);
  assert.deepEqual(CALL_OUTCOMES, result.calls.items.properties.outcome.enum);
});

test('an empty list is an answer, and "could not read" has a reason of the list', () => {
  const at = '2026-12-25T08:00:00Z';
  assert.deepEqual(readOk([], at), { state: 'ok', value: [], at });
  assert.deepEqual(partial([1], at, 'stopped'), { state: 'partial', value: [1], at, reason: 'stopped' });
  assert.deepEqual(notRead('no-network'), { state: 'not-read', reason: 'no-network' });
  assert.throws(() => notRead('because'), /because/);
  assert.throws(() => partial([], at, undefined), /undefined/);
});
