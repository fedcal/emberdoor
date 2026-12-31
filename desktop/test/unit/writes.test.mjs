/** The one path for writing on a platform: seen before, sent once, read back, and never again by itself (interface 2.2, T32). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore } from '../memory-store.mjs';
import { ACCOUNT } from '../tasks/writer.mjs';
import { app, endsOf, MAKE, MOVE, OTHER, TASK, THREE } from '../tasks/writes-app.mjs';
import { OPEN_WRITES } from '../../src/services/tasks/open-writes.mjs';

const MINUTE = 60_000;
const linesIn = ({ title, lines, button }) => [title, ...lines, button];

test('a change is seen before, asked for with its account, sent once, read back, and kept in the history', async () => {
  const s = app();
  const { state, preview } = await s.writes.prepare(MOVE);
  assert.deepEqual([state, s.writer.sent, s.said.dialogs.length], ['ready', [], 0], 'to prepare sends nothing');
  assert.deepEqual([preview.account, preview.task, preview.done, preview.calls], ['octocat', TASK, 0, [{ what: 'state', before: 'Todo', after: 'Done' }]]);
  assert.deepEqual(preview.change, MOVE);
  const result = await s.writes.send(preview.id);
  assert.deepEqual(result, {
    writeId: preview.writeId, outcome: 'done', account: 'octocat', at: '2026-12-25T10:00:00Z', by: 'press',
    calls: [{ what: 'state', before: 'Todo', after: 'Done', readBack: 'Done', outcome: 'done' }],
  });
  assert.deepEqual(s.writer.sent, [['state', 'Done']]);
  assert.ok(linesIn(s.said.dialogs[0]).some(([, values]) => values?.account === 'octocat'), 'the account is in the dialog');
  const { entries: [entry, ...more] } = await s.history.read(TASK);
  assert.deepEqual([entry.what, entry.write, more], ['write', { ...result, kind: 'state', place: 'example/orders', target: TASK }, []]);
  assert.deepEqual(await s.writes.open(), { state: 'ok', writes: [] });
});

test('a no, and a dialog that cannot be shown, send nothing and leave nothing', async () => {
  const no = app({ answer: false });
  const result = await no.press();
  assert.deepEqual(endsOf(result), ['cancelled', 'not-sent']);
  assert.deepEqual([no.writer.sent, (await no.history.read(TASK)).entries, await no.writes.open()], [[], [], { state: 'ok', writes: [] }]);
  const broken = app({ answer: new Error('too-often') });
  const { preview } = await broken.writes.prepare(MOVE);
  await assert.rejects(broken.writes.send(preview.id), /too-often/);
  assert.deepEqual(broken.writer.asked, ['plan']);
  broken.said.answer = true;
  assert.equal((await broken.writes.send(preview.id)).outcome, 'done', 'and the same preview can be asked for again');
  await assert.rejects(broken.writes.send('nobody made this'), /unexpected/);
});

test('what was changed by somebody between the preview and the yes, or another account, sends nothing', async () => {
  const s = app();
  s.said.during = () => s.writer.set('state', 'In review');
  const result = await s.press();
  assert.deepEqual([...endsOf(result), result.calls[0].reason, s.writer.sent], ['refused', 'not-sent', 'changed', []]);
  const other = app();
  other.said.during = () => other.writer.signInAs({ accountId: '9919', name: 'maria' });
  const second = await other.press();
  assert.deepEqual([...endsOf(second), second.calls[0].detail, second.account, other.writer.sent], ['refused', 'not-sent', 'other-account', 'octocat', []]);
  const same = app();
  same.said.during = () => same.writer.signInAs({ ...ACCOUNT, name: 'renamed' });
  assert.equal((await same.press()).calls[0].detail, 'other-account', 'the name in the dialog is the one that writes');
  const gone = app();
  gone.said.during = () => { gone.writer.refuses = { reason: 'no-network' }; };
  const third = await gone.press();
  assert.deepEqual([...endsOf(third), third.calls[0].reason, gone.writer.sent], ['refused', 'not-sent', 'no-network', []]);
});

test('what is sent is what was shown, also when who asked changes the object afterwards', async () => {
  const s = app({ steps: [{ what: 'comment', after: 'One\n\u202Etwo ' }], values: {} });
  const change = { kind: 'comment', place: 'example/orders', target: TASK, with: { text: 'One\n\u202Etwo ' } };
  const { preview } = await s.writes.prepare(change);
  change.with.text = 'Three';
  assert.throws(() => { preview.calls[0].after = 'Four'; }, TypeError);
  assert.throws(() => { preview.change.with.text = 'Five'; }, TypeError);
  await s.writes.send(preview.id);
  assert.deepEqual(s.writer.sent, [['comment', 'One\n\u202Etwo ']]);
  assert.equal(s.writer.jobs.at(-1).change.with.text, 'One\n\u202Etwo ');
});

test('a second press on the same preview, during or after, sends nothing more and gets the same answer', async () => {
  const s = app({ goes: { state: 'waits' } });
  const { preview } = await s.writes.prepare(MOVE);
  const both = [s.writes.send(preview.id), s.writes.send(preview.id)];
  while (s.writer.sent.length === 0) await new Promise(setImmediate);
  s.writer.answerNow();
  const [one, two] = await Promise.all(both);
  assert.deepEqual(one, two);
  assert.deepEqual(await s.writes.send(preview.id), one);
  assert.deepEqual([s.writer.sent.length, s.said.dialogs.length], [1, 1]);
});

test('no answer is unknown, and then nothing is sent for that task until a look has found out', async () => {
  for (const how of ['arrives', 'lost', 'throws', 'odd']) {
    const s = app({ goes: { state: [how, 'done'] } });
    const waiting = (await s.writes.prepare(MOVE)).preview;
    const result = await s.press();
    assert.deepEqual(endsOf(result), ['unknown', 'unknown'], how);
    const { length } = s.writer.sent;
    assert.deepEqual(await s.writes.prepare({ ...MOVE, kind: 'comment', with: { text: 'a' } }), { state: 'no', reason: 'not-allowed', detail: 'one-is-unknown', writeId: result.writeId }, 'and says which one has to be looked at');
    assert.equal((await s.writes.resume(result.writeId)).detail, 'one-is-unknown');
    const late = await s.writes.send(waiting.id);
    assert.deepEqual([...endsOf(late), late.calls[0].detail], ['refused', 'not-sent', 'one-is-unknown'], 'a preview from before too');
    assert.equal(s.writer.sent.length, length);
    const found = await s.writes.look(result.writeId);
    assert.equal(s.writer.sent.length, length, 'a look only reads');
    assert.deepEqual(endsOf(found), s.writer.value('state') === 'Done' ? ['done', 'done'] : ['refused', 'not-sent'], how);
    assert.equal((await s.writes.prepare(MOVE)).detail, undefined, 'the way is free');
  }
});

test('what an adapter made did arrive: a look that says "not sent" of it is not believed', async () => {
  const s = app({ steps: [{ what: 'comment', after: 'a' }], values: {} });
  s.writer.write = async (_, started) => { started(4711); return { outcome: 'unknown', reason: 'changed', detail: 'other-account', made: '900' }; };
  const { writeId } = await s.press({ ...MOVE, kind: 'comment', with: { text: 'a' } });
  const { outcome, calls: [call] } = await s.writes.look(writeId);
  assert.deepEqual([outcome, call.outcome, call.made, call.detail], ['unknown', 'unknown', '900', 'not-seen']);
  assert.equal(s.writer.jobs.at(-1).call.made, '900', 'the adapter is told the number');
  assert.equal((await s.writes.open()).writes.length, 1);
});

test('a late answer is waited for, and "done" without the value read back is not done', async () => {
  const late = app({ goes: { state: 'waits' } });
  const pressed = late.press();
  while (late.writer.sent.length === 0) await new Promise(setImmediate);
  const [open] = (await late.writes.open()).writes;
  assert.deepEqual([open.outcome, open.calls[0].outcome], ['unknown', 'unknown'], 'until it is known it is unknown on the disk');
  assert.equal((await late.writes.look(open.writeId)).calls[0].detail, 'still-running');
  late.writer.answerNow();
  assert.equal((await pressed).outcome, 'done');
  const other = await app({ goes: { state: 'other' } }).press();
  assert.deepEqual([...endsOf(other), other.calls[0].readBack, other.calls[0].detail], ['unknown', 'unknown', 'something else', 'read-back-differs']);
});

test('one write at a time for each task, and two tasks at once', async () => {
  const s = app({ goes: { state: 'waits' } });
  const [one, same, other] = await Promise.all([MOVE, MOVE, { ...MOVE, target: OTHER }].map(async (change) => (await s.writes.prepare(change)).preview));
  const first = s.writes.send(one.id);
  const second = await s.writes.send(same.id);
  assert.deepEqual([...endsOf(second), second.calls[0].detail], ['refused', 'not-sent', 'one-at-a-time']);
  const third = s.writes.send(other.id);
  while (s.writer.sent.length < 2) await new Promise(setImmediate);
  s.writer.answerNow();
  assert.deepEqual([(await first).outcome, (await third).outcome], ['done', 'done']);
});

test('a refusal in the middle stops there, and only what is left is sent after another yes', async () => {
  for (const [how, middle] of [['refused', 'refused'], ['not-sent', 'not-sent']]) {
    const s = app({ steps: THREE, values: {}, goes: { project: [how, 'done'] } });
    const half = await s.press(MAKE, { task: 'local:#LOCAL-t7kq4m' });
    assert.deepEqual(endsOf(half), ['partly', 'done', middle, 'not-sent']);
    assert.equal(half.calls[0].made, '70');
    const later = s.again();
    const { preview } = await later.writes.resume(half.writeId);
    assert.deepEqual([preview.writeId, preview.done, preview.task, preview.calls.map(({ what }) => what)], [half.writeId, 1, 'local:#LOCAL-t7kq4m', ['project', 'status']]);
    const whole = await later.writes.send(preview.id);
    assert.deepEqual(endsOf(whole), ['done', 'done', 'done', 'done']);
    assert.deepEqual(s.writer.sent.map(([what]) => what), ['issue', 'project', 'status'], 'the first one is there once');
    assert.equal(s.writer.jobs.at(-1).done[0].made, '70', 'the later calls know what the first one made');
    assert.equal(later.said.dialogs.length, 1);
    assert.equal((await s.history.read('local:#LOCAL-t7kq4m')).entries.length, 1, 'one write is one line');
  }
});

test('an unknown in the middle: a look settles that call, and the rest needs another yes', async () => {
  for (const how of ['arrives', 'lost']) {
    const s = app({ steps: THREE, values: {}, goes: { project: [how, 'done'] } });
    const half = await s.press(MAKE);
    assert.deepEqual(endsOf(half), ['partly', 'done', 'unknown', 'not-sent']);
    const found = await s.writes.look(half.writeId);
    assert.deepEqual(endsOf(found), ['partly', 'done', how === 'arrives' ? 'done' : 'not-sent', 'not-sent']);
    const { preview } = await s.writes.resume(half.writeId);
    assert.equal((await s.writes.send(preview.id)).outcome, 'done');
    assert.deepEqual(s.writer.sent.map(([what]) => what), ['issue', 'project', 'status']);
  }
});

test('a double answer changes nothing: what is over stays over', async () => {
  const s = app();
  const { write } = s.writer;
  let again;
  s.writer.write = (job, started) => { again = () => started(4712); return write(job, (program) => { started(program); started(program); }); };
  assert.equal((await s.press()).outcome, 'done');
  again();
  assert.deepEqual([await s.writes.open(), s.writer.sent.length, (await s.history.read(TASK)).entries.length], [{ state: 'ok', writes: [] }, 1, 1]);
  assert.equal((await s.press({ ...MOVE, target: OTHER, with: { ...MOVE.with } })).detail, undefined, 'and stops nothing else');
});

test('a task that is not the id of one is refused before anything is sent, and never spoils the list', async () => {
  const s = app();
  for (const task of [42, '', {}, 'x'.repeat(301)]) assert.equal((await s.writes.prepare(MOVE, { task })).detail, 'bad-change', String(task));
  assert.deepEqual([s.writer.asked, await s.writes.open()], [[], { state: 'ok', writes: [] }]);
});

test('two previews of what is left send it once', async () => {
  const s = app({ steps: THREE, values: {}, goes: { project: ['refused', 'done'] } });
  const { writeId } = await s.press(MAKE);
  const [one, two] = [(await s.writes.resume(writeId)).preview, (await s.writes.resume(writeId)).preview];
  assert.equal((await s.writes.send(one.id)).outcome, 'done');
  const second = await s.writes.send(two.id);
  assert.deepEqual([second.outcome, second.calls[1].detail, s.writer.sent.length], ['partly', 'changed-since', 3]);
  assert.equal((await s.writes.resume(writeId)).detail, 'not-there');
});

test('after a restart an attempt without an answer is unknown, and its program is seen to end before anybody looks', async () => {
  const s = app({ goes: { state: ['waits', 'done'] } });
  s.press();
  while (s.writer.sent.length === 0) await new Promise(setImmediate);
  const later = s.again();
  const [open] = (await later.writes.open()).writes;
  assert.deepEqual([open.outcome, open.task, open.kind], ['unknown', TASK, 'state']);
  assert.equal((await later.press()).detail, 'one-is-unknown');
  s.writer.alive.add(4711);
  const asked = s.writer.asked.length;
  assert.equal((await later.writes.look(open.writeId)).calls[0].detail, 'still-running');
  assert.equal(await later.writes.letGo(open.writeId), 'still-running');
  assert.equal(s.writer.asked.length, asked);
  s.clock.at += 61 * MINUTE;
  assert.equal(await later.writes.letGo(open.writeId), 'still-running', 'the clock of the computer does not count');
  later.run.ms = 60 * MINUTE;
  assert.equal((await later.writes.look(open.writeId)).calls[0].detail, 'still-running', 'also after an hour the app does not conclude anything while it is there');
  assert.equal(await later.writes.letGo(open.writeId), 'let-go', 'but the number may be of another program by now, so a person can');
});

test('when its program has ended, an attempt from before the restart can be looked at', async () => {
  const s = app({ goes: { state: ['waits', 'done'] } });
  s.press();
  while (s.writer.sent.length === 0) await new Promise(setImmediate);
  const later = s.again();
  const [open] = (await later.writes.open()).writes;
  assert.equal((await later.writes.look(open.writeId)).outcome, 'done');
});

test('the attempt is on the disk before the adapter starts, a look is not one, and an answer that settles empties the list', async () => {
  const memory = createMemoryStore();
  const s = app({ memory, goes: { state: ['lost', 'lost', 'done'] } });
  s.writer.settled = false;
  const { writeId } = await s.press();
  const attempts = async () => JSON.parse(await memory.raw(OPEN_WRITES)).value.find((one) => one.writeId === writeId).attempts;
  assert.deepEqual(await attempts(), ['2026-12-25T10:00:00Z']);
  s.clock.at += MINUTE;
  await s.writes.look(writeId);
  assert.deepEqual(s.writer.jobs.at(-1).sentAt, { first: '2026-12-25T10:00:00Z', last: '2026-12-25T10:00:00Z' });
  assert.deepEqual(await attempts(), ['2026-12-25T10:00:00Z']);
  s.writer.settled = true;
  assert.deepEqual(endsOf(await s.writes.look(writeId)), ['refused', 'not-sent']);
  assert.deepEqual(await s.writes.open(), { state: 'ok', writes: [] });
  assert.equal(s.writer.jobs.filter((job) => 'sentAt' in job)[0].sentAt, null, 'the time of the attempt itself is not given to it');
});

test('when the attempt cannot be saved nothing is sent, and when the answer cannot be saved it stays unknown', async () => {
  const before = createMemoryStore();
  const full = { ...before.store, write: async () => { throw Object.assign(new Error('disk'), { code: 'ENOSPC' }); } };
  const s = app({ memory: { ...before, store: full } });
  const result = await s.press();
  assert.deepEqual([...endsOf(result), result.calls[0].detail, s.writer.sent], ['refused', 'not-sent', 'not-kept', []]);
  const after = createMemoryStore();
  let left = 2;
  const filling = { ...after.store, write: async (...given) => { if (given[0] === OPEN_WRITES && (left -= 1) < 0) throw new Error('disk'); return after.store.write(...given); } };
  const second = app({ memory: { ...after, store: filling } });
  const unknown = await second.press();
  assert.deepEqual([...endsOf(unknown), unknown.calls[0].detail, second.writer.sent.length], ['unknown', 'unknown', 'not-kept', 1]);
  assert.equal((await second.press()).detail, 'one-is-unknown');
});

test('a list that cannot be read stops every write, and only a person can put it aside', async () => {
  for (const [text, freed] of [['{', true], ['{"format":1,"id":null,"value":[{"writeId":7}]}', true], ['{"format":9,"id":null,"value":[]}', false]]) {
    const memory = createMemoryStore();
    await memory.plant(OPEN_WRITES, undefined, text);
    const s = app({ memory });
    assert.deepEqual(await s.press(), { state: 'no', reason: 'not-allowed', detail: 'list-not-read' });
    assert.deepEqual([await s.writes.open(), s.writer.sent, await memory.raw(OPEN_WRITES)], [{ state: 'not-read' }, [], text]);
    s.said.answer = false;
    assert.equal(await s.writes.letGo(null), 'cancelled');
    s.said.answer = true;
    if (freed) {
      assert.equal(await s.writes.letGo(null), 'let-go');
      assert.deepEqual([(await s.press()).outcome, await memory.aside()], ['done', [text]], 'the old one stays beside it');
    } else await assert.rejects(s.writes.letGo(null), 'one of a newer app is never replaced');
  }
  const fine = app();
  assert.equal(await fine.writes.letGo(null), 'not-there');
});

test('when no look can tell, the person looks and lets it go: only after a while, in a dialog, and the history says so', async () => {
  const s = app({ steps: THREE.slice(0, 1), values: {}, goes: { issue: 'lost' } });
  s.writer.settled = false;
  const { writeId } = await s.press(MAKE);
  assert.equal(await s.writes.letGo(writeId), 'too-early');
  s.clock.at += 5 * MINUTE + 1000;
  s.said.answer = false;
  assert.equal(await s.writes.letGo(writeId), 'cancelled');
  assert.equal((await s.writes.prepare(MAKE)).detail, 'one-is-unknown');
  s.said.answer = true;
  const sent = s.writer.sent.length;
  assert.equal(await s.writes.letGo(writeId), 'let-go');
  assert.equal(await s.writes.letGo(writeId), 'not-there');
  const { entries: [entry] } = await s.history.read(writeId);
  assert.deepEqual([entry.write.outcome, entry.letGo, s.writer.sent.length], ['unknown', '2026-12-25T10:05:01Z', sent]);
  assert.equal((await s.writes.prepare(MOVE)).state, 'ready');
});

test('only a kind and a place that somebody can write, never by a rule, and nothing for a task that is only here', async () => {
  const s = app({ kinds: ['state'] });
  const no = async (change) => { const { state, reason, detail } = await s.writes.prepare(change); return [state, reason, detail]; };
  assert.deepEqual(await no({ ...MOVE, because: 'take' }), ['no', 'not-allowed', 'no-rule']);
  assert.deepEqual(await no({ kind: 'merge', place: 'example/orders', target: 'pull/118', with: {}, because: 'merge' }), ['no', 'not-allowed', 'never-by-rule']);
  assert.deepEqual(await no({ ...MOVE, kind: 'comment', with: { text: 'a' } }), ['no', 'program-missing', undefined], 'its adapter is not there yet');
  assert.deepEqual(await no({ ...MOVE, place: 'example.atlassian.net/PRE', target: 'jira:example.atlassian.net/PRE#PRE-1' }), ['no', 'program-missing', undefined]);
  for (const wrong of [null, 7, {}, { ...MOVE, kind: 'approve' }, { ...MOVE, place: '' }, { ...MOVE, place: 'a/b/c' }, { ...MOVE, place: '../x' }, { ...MOVE, target: 7 }, { ...MOVE, target: 'github:other/place#70' }, { ...MOVE, with: null }, { ...MOVE, with: [] }, { ...MOVE, more: 1 }, { ...MOVE, because: 7 }]) {
    assert.deepEqual(await no(wrong), ['no', 'not-allowed', 'bad-change'], JSON.stringify(wrong));
  }
  s.writer.refuses = { reason: 'no-right', detail: 'archived' };
  assert.deepEqual(await no(MOVE), ['no', 'no-right', 'archived']);
  s.writer.refuses = { reason: 'a sentence of the platform', detail: 'gho_planted Token' };
  assert.deepEqual(await no(MOVE), ['no', 'unexpected-answer', undefined]);
  assert.deepEqual([s.writer.sent, s.said.dialogs], [[], []]);
});

test('what an adapter should not say reaches no answer, no record and no history', async () => {
  for (const how of ['odd', 'throws']) {
    const s = app({ goes: { state: how } });
    const result = await s.press();
    assert.deepEqual([result.calls[0].reason, result.calls[0].made], ['unexpected-answer', undefined]);
    const all = JSON.stringify([result, await s.writes.open(), await s.history.read(TASK), await s.memory.raw(OPEN_WRITES)]);
    assert.doesNotMatch(all, /planted|sentence/, how);
  }
});

test('when the app is closed the call that is going is waited for, and no other one starts', async () => {
  const s = app({ steps: THREE, values: {}, goes: { issue: 'waits' } });
  const pressed = s.press(MAKE);
  while (s.writer.sent.length === 0) await new Promise(setImmediate);
  let left = false;
  const leaving = s.leave().then(() => { left = true; });
  await new Promise(setImmediate);
  assert.equal(left, false);
  s.writer.answerNow();
  await leaving;
  const result = await pressed;
  assert.deepEqual([...endsOf(result), result.calls[1].reason], ['partly', 'done', 'not-sent', 'not-sent', 'stopped']);
  assert.deepEqual((await s.again().writes.open()).writes.map(({ outcome }) => outcome), ['partly']);
  assert.equal((await s.press()).calls[0].reason, 'stopped');
});

test('who asked for a write is asked once more after the yes, and anything but true sends nothing', async () => {
  const order = [];
  const s = app();
  s.said.during = () => order.push('yes');
  const { preview } = await s.writes.prepare(MOVE);
  assert.equal((await s.writes.send(preview.id, { stillAllowed: async () => { order.push('asked'); return true; } })).outcome, 'done');
  assert.deepEqual(order, ['yes', 'asked']);
  for (const stillAllowed of [async () => false, async () => null, async () => { throw new Error('not read'); }]) {
    const no = app();
    const { preview: shown } = await no.writes.prepare(MOVE);
    const result = await no.writes.send(shown.id, { stillAllowed });
    assert.deepEqual([...endsOf(result), result.calls[0].reason, result.calls[0].detail, no.writer.sent], ['refused', 'not-sent', 'changed', 'changed-since', []]);
  }
  const declined = app({ answer: false });
  const { preview: last } = await declined.writes.prepare(MOVE);
  await declined.writes.send(last.id, { stillAllowed: () => assert.fail('nobody said yes') });
});
