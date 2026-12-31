/** An answer to an analysis when the platform lost one, or the whole analysis: what is refused, what waits, and what is written there again. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { whole } from '../tasks/analysis-text.mjs';
import { approvalsWorld, withTable } from '../tasks/approvals.mjs';

describe('when the platform lost something', () => {
  test('what the page says is all of one moment, also when a new version comes while it is read', async () => {
    const world = approvalsWorld();
    await world.approve();
    let left = 1;
    // The branch moves after the page has read the document, and before it reads what the answers say of it.
    world.onRules = () => { if (left > 0) { left -= 1; world.save(whole({ changes: withTable({}), risks: 'Newer.' })); } };
    world.now = new Date(world.now.getTime() + 11_000);
    const { version, lapsed, change, stop } = await world.look();
    assert.deepEqual([left, version, lapsed, change.lines.length > 0, stop], [0, 2, 'analysis-changed', true, null]);
    let turns = 0;
    world.onRules = () => { turns += 1; world.save(whole({ changes: withTable({}), risks: `Again ${turns}.` })); };
    for (let i = 0; i < 2; i += 1) { world.now = new Date(world.now.getTime() + 11_000); await world.look(); }
    assert.ok(turns < 10, 'and it ends when it never stays as it is');
  });

  test('when the platform lost an answer nobody can say yes until it is written there again, after a dialog', async () => {
    const world = approvalsWorld();
    await world.approve();
    await world.withdraw();
    const look = await world.look();
    world.latest = 'gone';
    assert.deepEqual(await world.approve({ version: look.version, document: look.document, taskNow: look.taskNow }), { outcome: 'refused', reason: 'answers-gone' });
    world.agreed = false;
    assert.deepEqual([await world.restore(), world.latest], [{ outcome: 'cancelled' }, 'gone']);
    world.agreed = true;
    world.dialogs = [];
    assert.deepEqual([await world.restore(), world.latest, world.dialogs.length], [{ outcome: 'done' }, 'ok', 1]);
    assert.deepEqual([world.change.kind, world.change.target, world.change.with.expected, world.change.with.base], ['commit', 'analysis/70', null, world.again.main]);
    assert.equal((await world.step()).step, 'analysis-ready', 'the yes that was taken back does not count again');
    assert.equal((await world.approve()).outcome, 'done');
  });

  test('the dialog says how many go there and that no yes does, and what stops it is said', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.latest = 'gone';
    world.again = { ...world.again, tip: 'c'.repeat(40), isOther: true };
    world.dialogs = [];
    assert.equal((await world.restore()).outcome, 'done');
    assert.deepEqual(world.dialogs[0].lines, [['confirm.analysisApproval.restore.what', { branch: 'analysis/70', count: 1 }], ['confirm.analysisApproval.restore.other', {}], ['confirm.analysisApproval.restore.next', {}]]);
    assert.deepEqual([world.change.kind, world.change.with], ['commit', { commit: world.again.commit, expected: 'c'.repeat(40), base: null }], 'only after what the platform had when it was made');
    for (const [detail, answer] of [['ok', { outcome: 'done' }], ['not-fetched', { outcome: 'refused', reason: 'no-network' }], ['not-read', { outcome: 'refused', reason: 'approvals-not-read' }], ['analysis-gone', { outcome: 'refused', reason: 'analysis-gone' }]]) {
      world.again = { ok: false, reason: 'changed', detail };
      assert.deepEqual(await world.restore(), answer, detail);
    }
  });

  test('nothing is written again while nobody knows whether the last thing sent arrived', async () => {
    const world = approvalsWorld();
    world.outcome = 'unknown';
    assert.deepEqual(await world.approve(), { outcome: 'unknown' });
    world.latest = 'gone';
    assert.deepEqual([await world.restore(), world.agains], [{ outcome: 'refused', reason: 'look-first' }, 0]);
  });

  test('without an analysis on the platform nobody says yes, and a withdrawal waits', async () => {
    const world = approvalsWorld();
    const { version, document, taskNow } = await world.look();
    world.latest = 'analysis-gone';
    assert.deepEqual(await world.approve({ version, document, taskNow }), { outcome: 'refused', reason: 'analysis-gone' });
    world.latest = 'ok';
    await world.approve();
    world.latest = 'analysis-gone';
    assert.deepEqual([await world.withdraw(), await world.finish()], [{ outcome: 'waits', reason: 'analysis-gone' }, { outcome: 'waits', reason: 'analysis-gone' }]);
  });

  test('the page asks nobody at first, those who ask within ten seconds share one answer, also that nobody answered, and a press asks again', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.now = new Date(world.now.getTime() + 11_000);
    world.asked = 0;
    assert.deepEqual([(await world.look()).asks, world.asked], [true, 0]);
    world.latest = 'not-fetched';
    for (let i = 0; i < 4; i += 1) assert.deepEqual([(await world.look({ ask: true })).lost, world.asked], [null, 1]);
    assert.equal((await world.look({ ask: true })).asks, false);
    world.latest = 'gone';
    assert.deepEqual([await world.withdraw(), world.asked], [{ outcome: 'waits', reason: 'answers-gone' }, 2]);
    assert.deepEqual([(await world.look()).lost, world.asked], ['answers-gone', 2], 'what was heard last is known without a question');
    world.now = new Date(world.now.getTime() + 11_000);
    await world.look({ ask: true });
    assert.equal(world.asked, 3);
  });

  test('one that is taken back while the platform lost others waits, and says why', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.latest = 'gone';
    assert.deepEqual(await world.withdraw(), { outcome: 'waits', reason: 'answers-gone' });
    assert.deepEqual(await world.finish(), { outcome: 'waits', reason: 'answers-gone' });
    await world.restore();
    assert.deepEqual([await world.finish(), (await world.step()).step], [{ outcome: 'done' }, 'analysis-ready']);
  });
});
