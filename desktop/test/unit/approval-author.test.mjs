/** When git does not say who the person is: nobody knows whether the analysis is their own work, and what arrived stays sent (slices T7 and T8). */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CommandError } from '../../src/core/command-error.mjs';
import { mayApprove, STATED } from '../../src/core/tasks/may-approve.mjs';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { commands } from '../../src/parts/analysis/computer.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { approvalsWorld, LUCA, MARTA } from '../tasks/approvals.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const MINE = 'marta@example.invalid';
const silent = () => { throw new CommandError('analysis-git-silent'); };
const nobody = () => null;
const [NOT_READ, NO_NAME] = [{ outcome: 'refused', reason: 'author-not-read' }, { outcome: 'refused', reason: 'no-author' }];

describe('who may', () => {
  const given = (more) => ({ rules: { state: 'read', wasRead: true, approvers: [MARTA], members: [LUCA] }, me: MARTA, email: null, work: [{ number: 1, by: 'x', email: MINE }], task: taskFrom(), ...more });
  test('an author who is not known is never taken for somebody else', () => {
    assert.deepEqual([mayApprove(given()).may, mayApprove(given()).reason], [false, 'no-author']);
    assert.equal(mayApprove(given({ whyNoEmail: 'author-not-read' })).reason, 'author-not-read');
    assert.equal(mayApprove(given({ work: [{ number: 1, by: 'x', email: '583231+luca@users.noreply.github.com' }] })).may, true, 'the number says who it was');
    assert.equal(mayApprove(given({ rules: { state: 'read', wasRead: true, approvers: [LUCA], members: [] } })).reason, 'not-on-the-list');
  });
});

describe('a yes', () => {
  test('is not given when nobody knows whether it would be to their own work, and the page says why', async () => {
    for (const [author, refused] of [[silent, NOT_READ], [nobody, NO_NAME]]) {
      const world = approvalsWorld({ writer: MINE, unread: { author } });
      assert.equal((await world.look()).stop, refused.reason);
      assert.deepEqual([await world.approve(), world.dialogs.length, world.here], [refused, 0, []]);
    }
  });

  test('is not given when git goes silent under the dialog', async () => {
    const world = approvalsWorld({ writer: 'luca@example.invalid' });
    world.onAsk = () => { world.author = silent; };
    assert.deepEqual([await world.approve(), world.here], [NOT_READ, []]);
    const numbered = approvalsWorld();
    numbered.onAsk = () => { numbered.author = silent; };
    assert.deepEqual([await numbered.approve(), numbered.here], [NOT_READ, []], 'and it is not written without an author either');
  });

  test('one that is there and says that it is not own work does not count while nobody can tell', async () => {
    for (const author of [silent, nobody]) {
      const world = approvalsWorld({ writer: MINE });
      world.add({});
      assert.equal((await world.of())[0].valid, false, 'it is their own work');
      world.author = author;
      await assert.rejects(world.of(), { message: 'approvals-not-read' });
      assert.equal((await world.look()).isRead, false);
    }
    const other = approvalsWorld({ writer: MINE, approvers: [MARTA, LUCA], unread: { author: silent } });
    // His app cannot place that address either, so he gave his word.
    other.add({ by: LUCA, reason: STATED });
    assert.equal((await other.of())[0].valid, true, 'the yes of somebody else does not depend on it');
  });

  test('that arrived stays sent, whoever git says that the person is, and also when this clone cannot note it', async () => {
    for (const change of [(w) => { w.author = silent; }, (w) => { w.author = nobody; }, (w) => { w.isNoted = false; }]) {
      const world = approvalsWorld();
      world.outcome = 'unknown';
      assert.deepEqual(await world.approve(), { outcome: 'unknown' });
      world.looked = 'done';
      change(world);
      assert.deepEqual([await world.finish(), world.here, world.sent.length], [{ outcome: 'done' }, [], world.isNoted ? 1 : 0]);
    }
    const world = approvalsWorld({ unread: { isNoted: false } });
    assert.deepEqual([await world.approve(), world.here], [{ outcome: 'done' }, []]);
  });
});

test('a withdrawal that was agreed to waits, and says why', async () => {
  for (const [author, { reason }] of [[silent, NOT_READ], [nobody, NO_NAME]]) {
    const world = approvalsWorld();
    await world.approve();
    world.author = author;
    assert.deepEqual(await world.withdraw(), { outcome: 'waits', reason });
    assert.equal((await world.look()).waits.reason, 'I read it wrong');
    world.author = () => ({ name: 'Marta Riva', email: MINE });
    assert.deepEqual(await world.finish(), { outcome: 'done' });
  }
});

describe('a version', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));

  test('that arrived is noted in this clone also when nobody knows the name of the person', async () => {
    const s = await repository({ signed: false });
    made.push(s);
    const commit = await s.commit('analysis/70', { 'docs/tasks/70/analysis.md': whole() });
    const branch = createAnalysisBranch(s.given);
    assert.equal((await branch.read(s.folder, '70')).unsent.length, 1);
    assert.equal(await branch.author(s.folder), null);
    const task = taskFrom();
    const tasks = { store: { read: async () => task }, drafts: {}, facts: { give() {} }, writes: { send: async () => ({ outcome: 'done', calls: [{ after: commit }] }) } };
    const all = commands({ project: { ...s.given.project, seen: () => s.folder }, tasks, tell() {}, askToConfirm: async () => true }, { branch });
    assert.equal((await all['analysis.send']({ id: task.id, preview: 'p' })).outcome, 'done');
    assert.deepEqual((await branch.read(s.folder, '70')).unsent, []);
  });
});
