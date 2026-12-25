/** What a write without a clear answer holds: its task and its item on the platform, and nothing else (interface 2.2). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, endsOf, MAKE, MOVE, OTHER, PLACE as place, TASK, THREE } from '../tasks/writes-app.mjs';

const KINDS = ['state', 'comment', 'create', 'branch', 'commit', 'merge', 'delete-branch', 'start-deployment', 'answer-deployment', 'move-main'];
const [FIRST, SECOND] = [{ task: TASK }, { task: OTHER }];
const [MINE, YOURS] = [{ task: 'local:#LOCAL-t7kq4m' }, { task: 'local:#LOCAL-aaaaaa' }];
const branch = (target) => ({ kind: 'branch', place, target, with: { commit: 'a' } });
const merge = (target, base, source = `work/${target}`) => ({ kind: 'merge', place, target, with: { head: 'a', source, base, method: 'squash' } });
const deploy = (kind, environment, target) => ({ kind, place, target, with: { environment } });
const MAIN = { kind: 'move-main', place, target: 'main', with: { commit: 'a', expected: 'b' } };
const elsewhere = (change) => ({ ...change, place: 'example/site' });

/** After `unknown` ended without an answer: for each of the others, whether it is held. */
async function holds(unknown, others) {
  for (const [change, about, isHeld] of others) {
    const s = app({ kinds: KINDS, steps: THREE.slice(0, 1), values: {}, goes: { issue: ['lost', 'done'] } });
    s.writer.settled = false;
    const { writeId, outcome } = await s.press(...unknown);
    assert.equal(outcome, 'unknown');
    const { detail, writeId: which } = await s.writes.prepare(change, about);
    assert.deepEqual([detail, which], isHeld ? ['one-is-unknown', writeId] : [undefined, undefined], JSON.stringify([unknown, change, about]));
    if (!isHeld) assert.equal((await s.press(change, about)).outcome, 'done');
  }
}

test('an unknown write stops its task and its thing on the platform, and nothing else', async () => {
  await holds([MOVE], [
    [{ ...MOVE, target: OTHER }, undefined, false],
    [branch('work/70'), FIRST, true],
    [branch('work/70'), SECOND, false],
    [{ ...MOVE, place: 'Example/Orders', target: 'github:Example/Orders#70' }, undefined, true],
    [MOVE, MINE, true],
    [MAKE, undefined, false],
  ]);
  await holds([branch('work/70'), FIRST], [
    [branch('work/70'), SECOND, true],
    [branch('work/71'), SECOND, false],
    [elsewhere(branch('work/70')), SECOND, false],
    [MOVE, undefined, true],
  ]);
});

test('what several tasks share is held too: the branch that receives a merge, an environment, the main branch', async () => {
  await holds([merge('pull/118', 'develop'), FIRST], [
    [merge('pull/119', 'develop'), SECOND, true],
    [merge('pull/119', 'main'), SECOND, false],
    [elsewhere(merge('pull/119', 'develop')), SECOND, false],
    [branch('develop'), SECOND, true],
  ]);
  const remove = (target) => ({ kind: 'delete-branch', place, target, with: {} });
  await holds([merge('pull/118', 'develop', 'work/70')], [
    [remove('work/70'), undefined, true],
    [{ ...branch('work/70'), kind: 'commit' }, SECOND, true],
    [merge('pull/120', 'work/70'), undefined, true],
    [remove('work/71'), undefined, false],
  ]);
  await holds([remove('work/70')], [[merge('pull/118', 'develop', 'work/70'), SECOND, true], [merge('pull/118', 'develop', 'work/71'), SECOND, false]]);
  await holds([MAIN, FIRST], [[MAIN, SECOND, true], [merge('pull/119', 'main'), SECOND, true], [merge('pull/119', 'develop'), SECOND, false]]);
  await holds([deploy('start-deployment', 'trial', 'v1'), FIRST], [
    [deploy('start-deployment', 'Trial', 'v2'), SECOND, true],
    [deploy('answer-deployment', 'trial', '77'), SECOND, true],
    [deploy('answer-deployment', 'production', '77'), SECOND, false],
    [branch('trial'), SECOND, false],
  ]);
});

test('a change that does not say what it holds is refused', async () => {
  const s = app({ kinds: KINDS });
  for (const wrong of [merge('pull/118', undefined), merge('pull/118', 'develop', ''),deploy('start-deployment', '', 'v1'), deploy('answer-deployment', 7, '77'), { ...MAIN, target: null }, { ...MOVE, target: null }, { ...MAKE, target: TASK }]) {
    assert.equal((await s.writes.prepare(wrong)).detail, 'bad-change', JSON.stringify(wrong));
  }
});

test('a new task has no name yet: it holds every other one in its place, unless both are of a local task of their own and have another title', async () => {
  const titled = (title) => ({ ...MAKE, with: { ...MAKE.with, title } });
  await holds([MAKE], [[MAKE, undefined, true], [{ ...MAKE, with: { ...MAKE.with, title: 'Other' } }, MINE, true], [elsewhere(MAKE), undefined, false], [MOVE, undefined, false]]);
  await holds([MAKE, MINE], [[MAKE, MINE, true], [MAKE, undefined, true], [titled('Other'), FIRST, true], [MAKE, YOURS, true], [titled(' EXPORT '), YOURS, true], [elsewhere(MAKE), YOURS, false], [titled('Other'), YOURS, false]]);
});

test('a new task that is there with its number stops what is about that number, and no other new task', async () => {
  const s = app({ steps: THREE, values: {}, goes: { project: ['lost', 'done'] } });
  s.writer.settled = false;
  assert.deepEqual(endsOf(await s.press(MAKE)), ['partly', 'done', 'unknown', 'not-sent']);
  assert.equal((await s.writes.prepare(MOVE)).detail, 'one-is-unknown');
  assert.equal((await s.writes.prepare({ ...MOVE, target: OTHER })).detail, undefined);
  assert.equal((await s.writes.prepare(MAKE)).detail, undefined);
});

test('two writes that share a thing are never under way together, also for two tasks, and neither are two new tasks that look the same', async () => {
  for (const [first, second, isHeld] of [
    [[merge('pull/118', 'develop'), FIRST], [merge('pull/119', 'develop'), SECOND], true],
    [[MAKE], [MAKE], true],
    [[MAKE, MINE], [MAKE, YOURS], true],
    [[MAKE, MINE], [{ ...MAKE, with: { ...MAKE.with, title: 'Other' } }, YOURS], false],
  ]) {
    const s = app({ kinds: KINDS, goes: { state: 'waits' } });
    const [one, two] = [(await s.writes.prepare(...first)).preview, (await s.writes.prepare(...second)).preview];
    const [going, other] = [s.writes.send(one.id), s.writes.send(two.id)];
    if (isHeld) assert.equal((await other).calls[0].detail, 'one-at-a-time');
    const expected = isHeld ? 1 : 2;
    for (let turn = 0; turn < 1000 && s.writer.sent.length < expected; turn += 1) await new Promise(setImmediate);
    assert.equal(s.writer.sent.length, expected);
    s.writer.answerNow();
    assert.deepEqual([(await going).outcome, (await other).outcome], ['done', isHeld ? 'refused' : 'done']);
  }
});
