/** What the pages may say of what a platform answered: never more than it said. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readDelivery } from '../../src/core/delivery-file.mjs';
import { countsOf, decisionsIn, environmentIn, heldIn, isOutdated, readingOf, stepOf, whatOf } from '../../src/core/remote-view.mjs';
import { CHANGED, deliveryText } from '../named-there.mjs';

const ANSWER = JSON.parse(await readFile(new URL('../remote.fixture.json', import.meta.url), 'utf8'));
const [item] = ANSWER.waiting.items;
const waiting = (part) => ({ ...ANSWER, waiting: { ...ANSWER.waiting, items: [], ...part } });
const held = (part) => waiting({ items: [{ ...item, ...part }] });
/** Production, with nothing held there. */
const production = (part) => ({ ...waiting({}), environments: ANSWER.environments.map((one) => (one.id === 'produzione' ? { ...one, ...part } : one)) });
const last = ANSWER.environments[2].last;
const shown = (remote) => { const { state, say } = stepOf(remote, 'produzione'); return [state, say]; };

test('a reading counts only while the file says what was read', () => {
  const delivery = readDelivery(deliveryText());
  const counts = (file, remote = ANSWER) => { const state = { delivery: file, remote }; return [readingOf(state) === remote, isOutdated(state)]; };
  assert.deepEqual(counts(delivery), [true, false]);
  for (const [name, text] of Object.entries(CHANGED)) assert.deepEqual(counts(readDelivery(text)), [false, true], name);
  assert.deepEqual(counts(null), [false, true], 'the file is not known');
  const { environments } = delivery;
  for (const [name, list] of [['one more', [...environments, { ...environments[0], id: 'demo', remoteName: 'demo' }]], ['one less', environments.slice(1)], ['another id', environments.map((one, i) => (i ? one : { ...one, id: 'demo' }))], ['no good name', environments.map((one, i) => (i ? one : { ...one, remoteName: null }))]]) assert.deepEqual(counts({ ...delivery, environments: list }), [false, true], name);
  assert.deepEqual(counts({ ...delivery, environments: environments.toReversed() }), [true, false], 'another order is no other thing');
  assert.deepEqual([readingOf({ delivery, remote: null }), isOutdated({ delivery, remote: null })], [null, false], 'nothing was read');
});

test('what was read under a name counts for that name in any case, and for the name that the file has when the repository moved', () => {
  const counts = (change, remote) => readingOf({ delivery: readDelivery(deliveryText(change)), remote }) === remote;
  assert.ok(counts({ forge: { repository: 'Acme/Room-Booking' }, names: { produzione: 'Production' } }, ANSWER));
  const moved = { ...ANSWER, repository: 'acme/new-name', asked: 'acme/room-booking' };
  assert.ok(counts({}, moved));
  assert.ok(!counts({ forge: { repository: 'acme/new-name' } }, moved), 'corrected: it is read again under the new name');
});

test('why nothing was read counts for the repository that was tried', () => {
  const failed = (part) => ({ ...ANSWER, release: null, waiting: null, environments: [], ...part });
  const counts = (forge, remote) => readingOf({ delivery: readDelivery(deliveryText({ forge })), remote }) === remote;
  assert.ok(counts({}, failed({ state: 'no-access' })));
  assert.ok(!counts({ repository: 'acme/another' }, failed({ state: 'no-access' })));
  assert.ok(counts({ repository: undefined }, failed({ state: 'no-repository', repository: null })));
  assert.ok(!counts({}, failed({ state: 'no-repository', repository: null })), 'it was written since');
  assert.ok(!counts({}, failed({ state: 'no-file', platform: null, repository: null })), 'it is there again');
});

test('nothing waits only when all of it was read and nobody is waited for', () => {
  assert.equal(decisionsIn(waiting({ state: 'none' })), 'nothing');
  assert.equal(decisionsIn(waiting({ state: 'read' })), 'nothing');
  assert.equal(decisionsIn(waiting({ state: 'read', more: true })), 'unknown');
  for (const state of ['no-access', 'unreadable', 'unfinished']) assert.equal(decisionsIn(waiting({ state })), 'unknown', state);
  for (const remote of [undefined, null, { ...ANSWER, state: 'offline', release: null, waiting: null, environments: [] }]) assert.equal(decisionsIn(remote), 'unknown');
});

test('a decision is of this person only when the platform says so, and a timer waits for nobody', () => {
  assert.equal(decisionsIn(ANSWER), 'yours');
  for (const mine of [false, null]) assert.equal(decisionsIn(held({ mine })), 'held', String(mine));
  for (const reason of ['timer', 'other']) {
    assert.equal(decisionsIn(held({ reason, mine: true })), 'nothing', reason);
    assert.deepEqual([heldIn(held({ reason })).mine.length, heldIn(held({ reason })).others.length], [0, 1], 'and it is shown all the same');
  }
});

test('a step says what the platform said: what waits, a later attempt, the last that succeeded', () => {
  assert.deepEqual(shown(ANSWER), ['wait', 'yours']);
  assert.deepEqual(shown(held({ mine: null })), ['run', 'held']);
  assert.deepEqual(shown(held({ reason: 'timer' })), ['done', 'deployed']);
  for (const [state, wanted] of [['failure', ['stop', 'failed']], ['error', ['stop', 'failed']], ['in_progress', ['run', 'trying']], ['unknown', ['done', 'deployed']], ['a-new-word', ['done', 'deployed']]]) assert.deepEqual(shown(production({ later: { ...last, state } })), wanted, state);
  assert.deepEqual(shown(production({ last: { ...last, inactive: true } })), ['blind', 'replaced']);
});

test('no deployment is said only when there is none under that name; the rest was not read', () => {
  assert.deepEqual(stepOf(ANSWER, 'collaudo'), { state: 'todo', say: 'none', of: null });
  const empty = { last: null, later: null, checks: null };
  assert.deepEqual(shown(production({ ...empty, state: 'read', more: true })), ['blind', 'unknown'], 'more than the app reads, or an order that is not certain');
  assert.deepEqual(shown(production({ ...empty, state: 'read' })), ['blind', 'unknown'], 'there are some, and none succeeded');
  assert.deepEqual(shown(production({ ...empty, state: 'read', later: { ...last, state: 'failure' } })), ['stop', 'failed']);
  for (const state of ['no-access', 'unreadable', 'unfinished']) assert.deepEqual(shown(production({ ...empty, state })), ['blind', 'unread'], state);
  assert.deepEqual(stepOf(ANSWER, 'another'), { state: 'blind', say: 'unread', of: null });
  assert.equal(environmentIn({ ...ANSWER, state: 'limit' }, 'produzione'), null, 'and nothing of an answer that was not given');
});

test('one release that waits for two environments is on the step of both', () => {
  const both = held({ environments: ['collaudo', 'produzione'] });
  assert.deepEqual(['sviluppo', 'collaudo', 'produzione'].map((id) => stepOf(both, id).say), ['failed', 'yours', 'yours']);
});

test('without a version the commit is named, short, and only the results that there are are counted', () => {
  assert.deepEqual([whatOf(last), whatOf({ version: null, commit: 'c'.repeat(40) })], [{ version: 'v1.4.0' }, { commit: 'ccccccc' }]);
  assert.deepEqual(countsOf(ANSWER.environments[0].checks), [['passed', 1], ['failed', 1], ['skipped', 1]]);
});
