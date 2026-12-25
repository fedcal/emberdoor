/** A person says which of the things that look the same is the one that was sent (interface 2.2). Nothing is sent by it, and the app never chooses. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, endsOf, MAKE, THREE } from '../tasks/writes-app.mjs';
import { createStandInWriter } from '../tasks/writer.mjs';

const LOCAL = 'local:#LOCAL-t22222';
const OTHER = 'local:#LOCAL-t33333';
const mayBe = (...candidates) => ({ outcome: 'unknown', reason: 'no-network', detail: 'may-be-ours', candidates });

/** One new task whose answer never came, and `seen` is what a look finds. */
async function lost(seen = mayBe('81', '82'), more = {}) {
  const found = { now: seen };
  const stand = createStandInWriter({ steps: THREE, goes: { issue: 'lost' } });
  const writer = { ...stand, look: async () => found.now };
  const s = app({ writer, ...more });
  const { writeId } = await s.press(MAKE, { task: LOCAL });
  s.said.dialogs.length = 0;
  const sentBefore = stand.sent.length;
  return { ...s, writeId, found, sentNothing: () => assert.equal(stand.sent.length, sentBefore) };
}
const text = (dialog) => JSON.stringify(dialog);

test('the one that a person points at is the task: said by the person, never as proven, and nothing is sent', async () => {
  const s = await lost();
  const { answer, result } = await s.writes.itIsThis(s.writeId, '81');
  assert.deepEqual([answer, endsOf(result)], ['said', ['partly', 'done', 'not-sent', 'not-sent']]);
  const [issue] = result.calls;
  assert.deepEqual([issue.made, issue.saidBy, Object.hasOwn(issue, 'readBack')], ['81', 'person', false]);
  assert.match(text(s.said.dialogs[0]), /it-is-this[\s\S]*81/);
  const { entries } = await s.history.read(LOCAL);
  assert.equal(entries.at(-1).write.calls[0].saidBy, 'person');
  s.sentNothing();
  const again = await s.again().writes.resume(s.writeId);
  assert.deepEqual([again.state, again.preview.calls.map(({ what }) => what)], ['ready', ['project', 'status']], 'what is left is shown again, without the task');
});

test('a no changes nothing, and the app does not choose, also when there is only one', async () => {
  const s = await lost(mayBe('81'));
  assert.equal((await s.writes.look(s.writeId)).outcome, 'unknown');
  s.said.answer = false;
  assert.equal((await s.writes.itIsThis(s.writeId, '81')).answer, 'cancelled');
  assert.equal((await s.writes.open()).writes[0].outcome, 'unknown');
});

test('only one that the platform shows at this moment can be the one', async () => {
  const s = await lost();
  await s.writes.look(s.writeId);
  s.found.now = mayBe('82');
  for (const number of ['81', '99', 'x', '', null, undefined, { made: '82' }]) assert.equal((await s.writes.itIsThis(s.writeId, number)).answer, 'gone', String(number));
  s.found.now = null;
  assert.equal((await s.writes.itIsThis(s.writeId, '82')).answer, 'gone', 'what cannot be read now is not believed from before');
  assert.equal(s.said.dialogs.length, 0);
  assert.equal((await s.writes.itIsThis('nobody', '82')).answer, 'not-there');
});

test('one that belongs to another task is refused, wherever it is told, and also when that cannot be read', async () => {
  const claim = { what: 'write', id: 'other', write: { writeId: 'other', outcome: 'done', kind: 'create', place: MAKE.place, target: null, calls: [{ what: 'issue', before: null, after: 'Export', outcome: 'done', made: '81' }] } };
  const cases = [
    ['taken', [LOCAL, OTHER], (s) => s.history.add(OTHER, claim)],
    ['taken', [LOCAL], (s) => s.history.add(`github:${MAKE.place}#81`, claim)],
    ['taken', [LOCAL], (s) => s.history.add(`github:${MAKE.place}#81`, { what: 'moved', id: 'm', from: { id: OTHER, key: 'LOCAL-t33333' } })],
    ['said', [LOCAL, OTHER], (s) => s.history.add(`github:${MAKE.place}#81`, { what: 'imported', id: 'i' })],
    ['taken-not-known', new Error('disk'), () => {}],
  ];
  for (const [expected, local, before] of cases) {
    const s = await lost(mayBe('81'), { local });
    await before(s);
    assert.equal((await s.writes.itIsThis(s.writeId, '81')).answer, expected);
    assert.equal(s.said.dialogs.length, expected === 'said' ? 1 : 0, 'nobody is asked about one that cannot be it');
  }
});

test('one that was given to another write while the question was there is refused', async () => {
  const s = await lost(mayBe('81'), { local: [LOCAL, OTHER] });
  s.said.during = () => s.history.add(OTHER, { what: 'write', id: 'other', write: { kind: 'create', place: MAKE.place, target: null, calls: [{ what: 'issue', before: null, after: 'Export', outcome: 'done', made: '81' }] } });
  assert.equal((await s.writes.itIsThis(s.writeId, '81')).answer, 'taken');
  assert.equal((await s.writes.open()).writes[0].outcome, 'unknown');
});

test('two answers at once are one, and a write that a look has ended is not asked about', async () => {
  const s = await lost(mayBe('81', '82'));
  const both = await Promise.all([s.writes.itIsThis(s.writeId, '81'), s.writes.itIsThis(s.writeId, '82')]);
  assert.deepEqual(both.map(({ answer }) => answer), ['said', 'ended']);
  const found = await lost({ outcome: 'done', readBack: 'Export', made: '81' });
  assert.equal((await found.writes.itIsThis(found.writeId, '81')).answer, 'ended');
  assert.equal(found.said.dialogs.length, 0);
});

test('while the program that sent it is there nobody can say, and a full disk leaves it as it was', async () => {
  const stand = createStandInWriter({ steps: THREE, goes: { issue: 'waits' } });
  const before = app({ writer: stand });
  const pressed = before.press(MAKE, { task: LOCAL });
  while (stand.sent.length === 0) await new Promise((go) => { setTimeout(go, 1); });
  stand.alive.add(4711);
  const later = before.again({ writer: { ...stand, look: async () => mayBe('81') } });
  const [{ writeId }] = (await later.writes.open()).writes;
  assert.equal((await later.writes.itIsThis(writeId, '81')).answer, 'still-running');
  assert.equal(later.said.dialogs.length, 0);
  stand.alive.clear();
  stand.answerNow();
  await pressed;
  const s = await lost(mayBe('81'));
  const { write } = s.memory.store;
  s.said.during = () => { s.memory.store.write = async () => { throw new Error('disk'); }; };
  assert.equal((await s.writes.itIsThis(s.writeId, '81')).answer, 'not-kept');
  s.memory.store.write = write;
  assert.equal((await s.again().writes.open()).writes[0].outcome, 'unknown');
});
