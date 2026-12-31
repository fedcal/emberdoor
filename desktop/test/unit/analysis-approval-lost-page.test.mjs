/** The page of the answer to an analysis when a withdrawal is not merged yet, or the platform lost it: what a person reads and presses. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { whole } from '../tasks/analysis-text.mjs';
import { approvalsWorld, withTable } from '../tasks/approvals.mjs';
import { page } from '../tasks/approval-page.mjs';

describe('after a yes, when the platform and this computer do not have the same', () => {
  test('after the merge a withdrawal has to be merged too, and the page says so before it and until it is, in both languages', async () => {
    const SAID = {
      en: [/The main branch has a yes to this version already\. The withdrawal goes on the branch analysis\/70, which has to be merged too/, /The withdrawal is not on the main branch yet\. Merge the branch analysis\/70/],
      it: [/Sul ramo principale c’è già un sì a questa versione\. Il ritiro va sul ramo analysis\/70, e anche quel ramo va unito/, /Il ritiro non è ancora sul ramo principale\. Unisci il ramo analysis\/70/],
    };
    for (const [language, [before, until]] of Object.entries(SAID)) {
      const world = approvalsWorld();
      await world.approve();
      const s = await page(world, { language });
      const isSaid = () => [before, until].map((one) => one.test(s.words()));
      await s.press('withdraw-approval');
      assert.deepEqual(isSaid(), [false, false], 'before the merge there is nothing to say');
      world.onMain = ['1.json'];
      await s.read();
      assert.deepEqual(isSaid(), [true, false]);
      s.type('approval-reason', 'Wrong');
      world.outcome = 'cancelled';
      await s.press('send-withdrawal');
      assert.deepEqual(isSaid(), [false, false], 'as long as it is not sent there is nothing to merge');
      world.outcome = 'done';
      await s.press('write-withdrawal');
      assert.deepEqual(isSaid(), [false, true]);
      world.onMain = ['1.json', '2.json'];
      await s.read();
      assert.deepEqual(isSaid(), [false, false]);
    }
  });

  test('nothing is said about merging when the main branch has the yes and its withdrawal, and only a second yes is on the branch', async () => {
    const world = approvalsWorld();
    await world.approve();
    await world.withdraw();
    await world.approve();
    world.onMain = ['1.json', '2.json'];
    const s = await page(world);
    await s.press('withdraw-approval');
    assert.doesNotMatch(s.words(), /has to be merged too/);
    s.type('approval-reason', 'Wrong');
    await s.press('send-withdrawal');
    assert.match(s.words(), /It was taken back/);
    assert.doesNotMatch(s.words(), /not on the main branch yet/);
  });

  test('when the platform lost a withdrawal the page says so, does not name a branch to merge, and offers to write it again, in both languages', async () => {
    for (const [language, gone] of [['en', /An answer that may end a yes is missing or out of place on the platform/], ['it', /Sulla piattaforma manca, o è fuori posto, una risposta che può chiudere un sì/]]) {
      const world = approvalsWorld();
      await world.approve();
      await world.withdraw();
      // Those who ask within ten seconds share one answer.
      Object.assign(world, { onMain: ['1.json'], latest: 'gone', now: new Date(world.now.getTime() + 11_000) });
      const s = await page(world, { language });
      assert.match(s.words(), gone);
      assert.equal(s.byId('approval-to-merge'), undefined);
      assert.ok(s.byId('approve-analysis').props.disabled);
      await s.press('restore-answers');
      assert.doesNotMatch(s.words(), gone);
      assert.ok(s.byId('approval-to-merge'), 'the branch is there again, to be merged');
      await s.press('approve-analysis');
      assert.ok(s.byId('approval-given'));
    }
  });

  test('when the platform has no analysis any more the page says so, with nothing to press for it, in both languages', async () => {
    for (const [language, gone, how] of [['en', /The platform has no analysis of this task any more/, /git fetch --prune/], ['it', /La piattaforma non ha più nessuna analisi di questa attività/, /git fetch --prune/]]) {
      const world = approvalsWorld();
      await world.approve();
      Object.assign(world, { latest: 'analysis-gone', now: new Date(world.now.getTime() + 11_000) });
      const s = await page(world, { language });
      assert.match(s.words(), gone);
      assert.match(s.words(), how);
      assert.deepEqual([s.byId('restore-answers'), s.byId('approval-gone')], [undefined, undefined]);
    }
  });

  test('what this computer knows is there before the platform answers, and what it answers comes after', { timeout: 20_000 }, async () => {
    const world = approvalsWorld();
    await world.approve();
    await world.withdraw();
    let answer = null;
    world.now = new Date(world.now.getTime() + 11_000);
    world.latest = new Promise((done) => { answer = done; });
    const s = await page(world, { isAsking: true });
    assert.ok(s.byId('approval-lapsed'), 'nobody waits for the network to read this');
    assert.equal(s.byId('approval-gone'), undefined);
    s.session.askWithdrawal(false);
    answer('gone');
    await s.settled();
    assert.ok(s.byId('approval-gone'));
    world.latest = new Promise(() => {});
    world.now = new Date(world.now.getTime() + 11_000);
    await s.session.readApproval(world.task.id);
    assert.ok(s.byId('approval-gone'), 'it does not go away while it is asked again');
    assert.equal(world.asked > 0, true);
    world.there = [];
    await s.session.readApproval(world.task.id);
    assert.equal(s.byId('approval-lapsed'), undefined, 'and another reading does not wait for that question');
  });

  test('the yes to a later version, which the main branch does not have, is taken back without a word about merging', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.save(whole({ changes: withTable({}), risks: 'Newer.' }));
    await world.approve();
    world.onMain = ['1.json'];
    const s = await page(world);
    await s.press('withdraw-approval');
    assert.doesNotMatch(s.words(), /has to be merged too/);
    s.type('approval-reason', 'Wrong');
    await s.press('send-withdrawal');
    assert.match(s.words(), /It was taken back/);
    assert.doesNotMatch(s.words(), /not on the main branch yet/);
  });
});

test('without an answer of the platform what it said before stays, the page says so, and the version is not called approved, in both languages', async () => {
  const SAID = {
    en: ['The platform did not answer. This is what this computer knew.', 'A yes to version 1 is here', 'Version 1 is approved'],
    it: ['La piattaforma non ha risposto. Qui c’è quello che questo computer sapeva.', 'C’è un sì alla versione 1', 'La versione 1 è approvata'],
  };
  for (const [language, [silent, unsure, approved]] of Object.entries(SAID)) {
    const world = approvalsWorld();
    await world.approve();
    Object.assign(world, { latest: 'analysis-gone', now: new Date(world.now.getTime() + 11_000) });
    const s = await page(world, { language });
    Object.assign(world, { latest: 'not-fetched', now: new Date(world.now.getTime() + 11_000) });
    await s.read();
    assert.ok(s.byId('approval-analysis-gone'), 'a question that nobody answered takes nothing away');
    const isSaid = () => [silent, unsure, approved].map((one) => s.words().includes(one));
    assert.deepEqual(isSaid(), [true, true, false]);
    const step = await world.step();
    assert.deepEqual([step.step, step.why[0]], ['analysis-ready', 'task.why.answers-lost']);
    assert.equal((await world.facts()).approvalsLost, 'analysis-gone');
    Object.assign(world, { latest: 'ok', now: new Date(world.now.getTime() + 11_000) });
    await s.read();
    assert.deepEqual(isSaid(), [false, false, true]);
  }
});
