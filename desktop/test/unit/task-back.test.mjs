/** Going back, pausing, cancelling and opening again (screen E-29): what can be done at each step, and what is sent. Everything is invented. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { changeFor, draftFor, isHalf, leftAfter, referenceTo, waysOf, whyNotReason } from '../../src/core/tasks/back.mjs';
import { LONGEST_TITLE } from '../../src/core/tasks/create.mjs';
import { isGithubChange } from '../../src/core/tasks/github-write-paths.mjs';
import { trackerOf } from '../../src/core/tasks/jira-task.mjs';
import { mapsOf, wordsFor } from '../../src/core/tasks/state-map.mjs';
import { stepOf } from '../../src/core/tasks/step-of.mjs';
import { HALTS, LINE, STATES as RECORD, STEPS } from '../../src/core/tasks/steps.mjs';
import { commands } from '../../src/parts/taskBack/computer.mjs';
import { BEFORE_MERGE, STATES as FRAMEWORK } from '../../../plugins/emberdoor-delivery/lib/states.mjs';
import { createHistory, HISTORY } from '../../src/services/tasks/history.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const ME = { provider: 'github', accountId: '7' };
const sha = (letter) => `sha256:${letter.repeat(64)}`;
const STATES = { 'to-do': 'Todo', 'in-development': 'In Progress', done: 'Done', stopped: 'Blocked', cancelled: 'Dropped' };
const mapsWith = (stepStates) => mapsOf({ found: { state: 'read', text: JSON.stringify({ stepStates }) }, delivery: null });
const maps = mapsWith(STATES);
const taskOf = ({ key = '1', state = 'In Progress', projectItem = 'PVTI_a', provider = 'github' } = {}) => ({
  id: `${provider}:example/orders#${key}`, key,
  source: { provider, place: 'example/orders', sourceId: key, projectItem, url: null },
  fields: { title: { read: 'Export the bookings' }, text: { read: 'By hand today' }, state: { read: state }, assignees: { read: ['7'] } }, comments: [], unread: [], readAt: '2026-12-25T08:00:00Z',
});
const analysis = { version: 2, document: sha('a'), blocking: 0, missing: [] };
const YES = { valid: true, approval: { subject: { kind: 'analysis', id: '1', version: 2, document: sha('a'), task: sha('b') }, answer: 'yes', by: ME } };
const factsOf = ({ task = taskOf(), delivery = null, ...more } = {}) => ({
  task, mapped: wordsFor(maps, task.fields.state.read), analysis: null, approvals: [], taskNow: sha('b'), me: ME, run: null, unread: [], ...more,
  delivery: delivery && { state: delivery, since: '2026-12-25T08:00:00Z' }, deliveryRead: delivery && { answer: 'known', confirmed: true, change: 'none', released: false },
});
const waysAt = (facts) => waysOf(facts, stepOf(facts));
const whyNot = (found) => Object.fromEntries(found.cannot.map(({ way, why }) => [way, why]));

/** [what can be done, what cannot and why], for each step. One is not left out: a step without a row fails. */
const BEFORE = [['pause', 'cancel'], { analysis: 'no-approval', previous: 'not-merged', revert: 'not-merged' }];
const AFTER = [['revert'], { pause: 'merged', cancel: 'merged', previous: 'no-page' }];
const BY_STEP = {
  'to-do': BEFORE, 'in-analysis': BEFORE, 'analysis-ready': BEFORE, 'in-development': BEFORE, 'ready-to-merge': BEFORE,
  merged: AFTER, 'to-try': AFTER, 'ready-for-production': AFTER, 'going-out': AFTER,
  done: [['reopen', 'revert'], AFTER[1]],
  stopped: [['resume', 'cancel'], { previous: 'not-merged', revert: 'not-merged' }],
  cancelled: [['restart'], {}],
};

describe('what can be done at each step', () => {
  const placed = (step, at = step) => ({ step, at, why: ['task.why.planned', {}] });
  test('every step has its row, and every way is there or has its reason', () => {
    assert.deepEqual(Object.keys(BY_STEP).sort(), [...STEPS].sort());
    for (const step of STEPS) {
      const found = waysOf(factsOf({ delivery: 'in_development' }), placed(step, HALTS.includes(step) ? null : step));
      assert.deepEqual([found.can, whyNot(found)], BY_STEP[step], step);
    }
  });
  test('after the merge nothing pretends to undo it, whatever the platform or a stopped release says', () => {
    for (const step of LINE.slice(LINE.indexOf('merged'))) assert.ok(!waysOf(factsOf(), placed(step)).can.some((way) => ['pause', 'cancel', 'resume', 'analysis'].includes(way)), step);
    const failed = waysAt(factsOf({ delivery: 'rollback_failed' }));
    assert.deepEqual([failed.can, whyNot(failed)], AFTER);
  });
  test('a merge that the record knows of counts, wherever the card was left', () => {
    const merged = [...FRAMEWORK.task.filter((state) => ![...BEFORE_MERGE, 'blocked', 'cancelled'].includes(state)), ...FRAMEWORK.release];
    assert.ok(['merged', 'cut', 'in_acceptance', 'delivered', 'live', 'rejected'].every((state) => merged.includes(state)));
    for (const delivery of merged) {
      for (const state of Object.values(STATES)) {
        const found = waysAt(factsOf({ delivery, task: taskOf({ state }) }));
        assert.deepEqual([found.can, whyNot(found)], [RECORD[delivery].step === 'done' ? ['reopen', 'revert'] : ['revert'], AFTER[1]], `${delivery}, on ${state}`);
      }
    }
    for (const delivery of BEFORE_MERGE.filter((state) => !['blocked', 'cancelled'].includes(state))) assert.deepEqual(waysAt(factsOf({ delivery })).can, ['pause', 'cancel'], delivery);
  });
  test('without a record nobody says that it is not merged, and it is not cancelled', () => {
    for (const state of ['Todo', 'In Progress', 'Blocked', 'Dropped']) {
      const found = waysAt(factsOf({ task: taskOf({ state }) }));
      assert.ok(!found.can.includes('cancel') && !Object.values(whyNot(found)).includes('not-merged'), state);
    }
    const going = waysAt(factsOf());
    assert.deepEqual([going.can, whyNot(going)], [['pause'], { analysis: 'no-approval', previous: 'merge-not-known', revert: 'merge-not-known', cancel: 'merge-not-known' }]);
    const stopped = waysAt(factsOf({ task: taskOf({ state: 'Blocked' }) }));
    assert.deepEqual([stopped.can, whyNot(stopped).cancel], [['resume'], 'merge-not-known']);
  });
  test('back to the analysis is there while a yes stands, and goes away with it', () => {
    assert.deepEqual(waysAt(factsOf({ analysis, approvals: [YES], delivery: 'in_development' })).can, ['pause', 'analysis', 'cancel']);
    assert.equal(whyNot(waysAt(factsOf({ analysis, approvals: [{ ...YES, valid: false }] }))).analysis, 'no-approval');
  });
  test('when nobody knows where the task is, or a fact was not read, nothing is offered', () => {
    for (const unread of ['approvals', 'mapped', 'analysis', 'run']) assert.deepEqual([waysAt(factsOf({ unread: [unread] })).can, waysAt(factsOf({ unread: [unread] })).unsure], [[], 'not-read'], unread);
    assert.deepEqual(waysAt(factsOf({ task: taskOf({ state: 'Odd' }) })), { can: [], cannot: [], unsure: 'not-known' });
  });
  test('while agents work on it, while a withdrawal waits, and when the record itself says that it stopped', () => {
    assert.equal(whyNot(waysAt(factsOf({ run: { phase: 'code', waiting: 0 } }))).pause, 'running');
    assert.equal(waysAt(factsOf({ approvals: [{ ...YES, written: false }] })).unsure, 'withdrawal');
    assert.deepEqual([waysAt(factsOf({ delivery: 'blocked' })).can, whyNot(waysAt(factsOf({ delivery: 'cancelled' }))).restart], [[], 'by-record']);
  });
});

describe('what is written on the platform', () => {
  /** The real step after the change: what is offered has to be what the app reads again. */
  const after = (way, given, more = {}) => {
    const { change } = changeFor(way, given);
    return stepOf(factsOf({ ...more, task: taskOf({ state: change.with.to }) })).step;
  };
  const task = taskOf();
  test('each change has the closed form of the one path, and is read again as the step it was for', () => {
    for (const [way, given, step] of [['pause', { task, maps }, 'stopped'], ['cancel', { task, maps }, 'cancelled'], ['resume', { task: taskOf({ state: 'Blocked' }), maps, from: 'In Progress' }, 'in-development'], ['restart', { task: taskOf({ state: 'Dropped' }), maps }, 'to-do']]) {
      assert.ok(isGithubChange(changeFor(way, given).change), way);
      assert.equal(after(way, given), step);
    }
  });
  test('a paused task goes on where it was, also when the work says so', () => {
    assert.equal(changeFor('resume', { task: taskOf({ state: 'Blocked' }), maps, from: 'In Progress' }).to, 'In Progress');
    assert.equal(changeFor('resume', { task: taskOf({ state: 'Blocked' }), maps, at: 'in-development' }).to, 'In Progress');
  });
  test('where it was is never guessed', () => {
    assert.equal(changeFor('resume', { task: taskOf({ state: 'Blocked' }), maps, at: null }).state, 'not-recorded');
    assert.equal(changeFor('resume', { task: taskOf({ state: 'Blocked' }), maps, at: 'to-try' }).state, 'not-recorded');
  });
  test('a state that stands for something else too would not be read as a pause, so it is not written', () => {
    const shared = mapsWith({ ...STATES, stopped: 'In Progress', cancelled: 'Done' });
    assert.equal(changeFor('pause', { task: taskOf({ state: 'Todo' }), maps: shared }).state, 'shared');
    assert.equal(changeFor('cancel', { task, maps: shared }).state, 'shared');
  });
  test('without a state, a map, a board or a platform that is written, it says which', () => {
    const stateOf = (given) => changeFor('pause', { task, maps, ...given }).state;
    assert.equal(stateOf({ maps: mapsWith({ 'to-do': 'Todo' }) }), 'no-map');
    assert.equal(stateOf({ maps: { state: 'unreadable' } }), 'map-unread');
    assert.equal(stateOf({ task: taskOf({ projectItem: null, state: 'open' }) }), 'no-board');
    assert.equal(stateOf({ task: taskOf({ projectItem: '17' }) }), 'old-card');
    assert.equal(stateOf({ task: taskOf({ provider: 'local' }) }), 'local');
  });
  test('a card without a column had none before', () => {
    assert.equal(changeFor('pause', { task: taskOf({ state: 'open' }), maps }).change.with.from, null);
  });
});

describe('the reason, what is left, and the new task', () => {
  test('a reason is needed, is seen whole, and is not a key', () => {
    assert.deepEqual(['', '  \n', 'a\u200bb', 'x'.repeat(1001), `ghp_${'a1B2'.repeat(8)}`, 'We wait\nfor the customer'].map(whyNotReason), ['missing', 'missing', 'hidden', 'long', 'token', null]);
    assert.equal(whyNotReason(7), 'missing');
  });
  test('only the comment is left when the state arrived, also when nobody noted it', () => {
    const line = { what: 'way-back', way: 'pause', why: 'w', to: 'Blocked', left: ['state', 'comment'] };
    assert.deepEqual([isHalf(line, 'In Progress'), isHalf(line, 'Blocked'), isHalf({ ...line, left: ['comment'] }, 'Blocked'), isHalf({ ...line, left: [] }, 'Blocked'), isHalf(undefined, 'Blocked')], [false, true, true, false, false]);
    // Went on somewhere else in the meantime: the reason of an old pause is not written any more.
    assert.equal(isHalf({ ...line, left: ['comment'] }, 'In Progress'), false);
  });
  test('a comment that may have arrived is never sent again', () => {
    assert.deepEqual([leftAfter(['state', 'comment'], 'state', 'done'), leftAfter(['comment'], 'comment', 'unknown'), leftAfter(['state', 'comment'], 'state', 'unknown'), leftAfter(['comment'], 'comment', 'refused')], [['comment'], [], ['state', 'comment'], ['comment']]);
  });
  test('the sign that GitHub makes a link of is only for a task of GitHub', () => {
    assert.deepEqual([taskOf(), taskOf({ provider: 'jira', key: 'PRE-70' }), taskOf({ provider: 'local', key: 'LOCAL-t1' })].map(referenceTo), ['#1', 'PRE-70', 'LOCAL-t1']);
  });
  test('the new task says which one it follows, and the old one is not touched', () => {
    const old = taskOf();
    const frozen = structuredClone(old);
    const words = { title: 'Export the bookings', follows: 'Follows #1.' };
    assert.deepEqual(draftFor(words, ' It fails in March '), { title: 'Export the bookings', text: 'Follows #1.\n\nIt fails in March', first: '', second: '' });
    assert.deepEqual(old, frozen);
    assert.equal([...draftFor({ ...words, title: 'x'.repeat(400) }, 'w').title].length, LONGEST_TITLE);
  });
});

/** The computer's side of the panel, with the facts worked out from the record as the app does. */
function app({ task = taskOf(), results = {}, prepared = {}, facts = {}, stepStates = STATES, disk = false, file = null, history = null, during = () => {} } = {}) {
  const records = new Map([[task.id, structuredClone(task)]]);
  const log = { sent: [], told: [], prepared: [] };
  const here = { folder: '/work/orders' };
  const lines = [];
  const own = mapsWith(stepStates);
  const given = {
    project: { seen: () => '/work/orders', folder: () => here.folder }, tell: (name) => log.told.push(name), delivery: { text: async () => file },
    tasks: {
      writes: {
        prepare: async (change) => {
          if (prepared[change.kind]) return prepared[change.kind];
          log.prepared.push(change);
          return { state: 'ready', preview: { id: change.kind, account: 'octocat', calls: [change.kind === 'state' ? { what: 'state', before: change.with.from, after: change.with.to } : { what: 'comment', before: null, after: change.with.text }] } };
        },
        open: async () => ({ state: 'ok', writes: [] }),
        // The question of the system is open while `during` goes on.
        send: async (id, { stillAllowed = () => true } = {}) => {
          await during(id);
          if (!await stillAllowed()) return { calls: [{ outcome: 'not-sent', reason: 'changed', detail: 'changed-since' }], writeId: `w-${id}`, outcome: 'refused' };
          log.sent.push(id); return { calls: [], writeId: `w-${id}`, outcome: 'done', ...results[id] };
        },
      },
      history: history ?? {
        read: async () => ({ state: 'found', entries: structuredClone(lines) }),
        add: async (id, line) => { const at = lines.findIndex((one) => one.id === line.id); if (at < 0) lines.push(line); else lines[at] = line; },
      },
      facts: { read: async (id) => { const now = records.get(id); return now ? { ...factsOf({ task: now, ...facts }), mapped: trackerOf(file) === now.source.provider ? wordsFor(own, now.fields.state.read) : null } : null; } },
      store: {
        read: async (id) => records.get(id) ?? null,
        save: async (some) => { if (disk) throw new Error('ENOSPC'); some.forEach((one) => records.set(one.id, one)); return { repaired: [], refused: [] }; },
      },
    },
  };
  const all = commands(given, { mainBranchFile: { read: async () => ({ state: 'read', text: JSON.stringify({ stepStates }) }) } });
  const run = (name, input = {}) => all[`taskBack.${name}`]({ id: task.id, ...input });
  return { run, log, lines, here, now: () => records.get(task.id).fields.state.read, move: (state) => records.set(task.id, taskOf({ state })) };
}
const REASON = { way: 'pause', reason: 'We wait for the customer' };

describe('the panel, on the computer', () => {
  test('reading sends and prepares nothing, and says from which state to which', async () => {
    const host = app({ facts: { delivery: 'in_development' } });
    const view = await host.run('read');
    assert.deepEqual(view.can.map(({ way, from, to }) => [way, from, to]), [['pause', 'In Progress', 'Blocked'], ['cancel', 'In Progress', 'Dropped']]);
    assert.deepEqual([host.log.prepared, host.log.sent, host.lines], [[], [], []]);
  });
  test('without a reason nothing is prepared', async () => {
    const host = app();
    assert.deepEqual([await host.run('prepare', { way: 'pause', reason: ' ' }), host.log.prepared], [{ state: 'reason', problem: 'missing' }, []]);
  });
  test('a pause sends the state and then the reason, and going on puts back the state it had', async () => {
    const host = app();
    const shown = await host.run('prepare', REASON);
    assert.deepEqual([shown.rows.map(({ what }) => what), shown.account], [['state', 'comment'], 'octocat']);
    assert.deepEqual([(await host.run('send')).outcome, host.log.sent, host.now()], ['done', ['state', 'comment'], 'Blocked']);
    const paused = await host.run('read');
    assert.deepEqual([paused.step, paused.can[0].way, paused.can[0].to, paused.half], ['stopped', 'resume', 'In Progress', null]);
    await host.run('prepare', { way: 'resume' });
    assert.deepEqual([(await host.run('send')).outcome, host.now(), host.log.sent], ['done', 'In Progress', ['state', 'comment', 'state']]);
    assert.ok(host.log.told.includes('tasks'));
  });
  test('nothing is sent when another copy of the same repository was opened while the system asked', async () => {
    const host = app({ facts: { delivery: 'in_development' }, during: () => { host.here.folder = '/work/orders-too'; } });
    for (const input of [REASON, { ...REASON, way: 'cancel' }]) {
      host.here.folder = '/work/orders';
      await host.run('prepare', input);
      const { outcome, reason, detail } = await host.run('send');
      assert.deepEqual([outcome, reason, detail, host.log.sent, host.now()], ['refused', 'changed', 'changed-since', [], 'In Progress'], input.way);
    }
  });
  test('half done: only the part that is missing is done again, also after a restart', async () => {
    const results = { comment: { outcome: 'refused', calls: [{ what: 'comment', outcome: 'refused', reason: 'no-right' }] } };
    const host = app({ results });
    await host.run('prepare', REASON);
    const answer = await host.run('send');
    assert.deepEqual([answer.outcome, answer.done, answer.left, answer.reason], ['refused', ['state'], ['comment'], 'no-right']);
    assert.deepEqual((await host.run('read')).half, { way: 'pause', why: REASON.reason });
    delete results.comment;
    await host.run('prepare', { way: 'rest' });
    assert.deepEqual([(await host.run('send')).outcome, host.log.sent], ['done', ['state', 'comment', 'comment']]);
    assert.equal((await host.run('read')).half, null);
  });
  test('what is missing can also be left as it is, and the reason stays in the history', async () => {
    const host = app({ results: { comment: { outcome: 'cancelled' } } });
    await host.run('prepare', REASON);
    await host.run('send');
    await host.run('leave');
    assert.deepEqual([(await host.run('read')).half, host.lines[0].why], [null, REASON.reason]);
  });
  test('a no to the first question sends nothing and leaves nothing half done', async () => {
    const host = app({ results: { state: { outcome: 'cancelled' } } });
    await host.run('prepare', REASON);
    assert.deepEqual([(await host.run('send')).outcome, host.log.sent, (await host.run('read')).half, host.now()], ['cancelled', ['state'], null, 'In Progress']);
  });
  test('a going on that did not happen, or that nobody knows of, does not forget where the task was', async () => {
    for (const outcome of ['cancelled', 'refused', 'unknown']) {
      const results = {};
      const host = app({ results });
      await host.run('prepare', REASON);
      await host.run('send');
      results.state = { outcome };
      await host.run('prepare', { way: 'resume' });
      await host.run('send');
      assert.equal((await host.run('read')).can.find(({ way }) => way === 'resume')?.to, 'In Progress', outcome);
    }
  });
  test('a pause that was refused is not half done when somebody else stops the task later', async () => {
    const host = app({ results: { state: { outcome: 'refused' } } });
    await host.run('prepare', REASON);
    await host.run('send');
    host.move('Blocked');
    const view = await host.run('read');
    assert.deepEqual([view.half, view.cannot.find(({ way }) => way === 'resume')], [null, { way: 'resume', why: 'not-recorded' }]);
  });
  test('the reason is shown whole before it goes', async () => {
    const reason = `${'word '.repeat(150)}\nend`;
    const shown = await app().run('prepare', { way: 'pause', reason });
    assert.equal(shown.rows[1].after, reason);
  });
  test('a comment nobody knows the end of is not offered again', async () => {
    const host = app({ results: { comment: { outcome: 'unknown' } } });
    await host.run('prepare', REASON);
    assert.deepEqual([(await host.run('send')).outcome, (await host.run('read')).half], ['unknown', null]);
  });
  test('what was shown is sent once, for its own task, and not when the task moved', async () => {
    const host = app();
    await host.run('prepare', REASON);
    assert.equal((await host.run('send', { id: 'github:example/orders#2' })).outcome, 'stale');
    host.move('Done');
    assert.equal((await host.run('send')).outcome, 'stale');
    assert.deepEqual([(await host.run('send')).outcome, host.log.sent], ['stale', []]);
  });
  test('what became impossible between the page and the press is not sent, and nothing is noted', async () => {
    const changes = { 'the agents began': { run: { phase: 'code', waiting: 0 } }, 'it was merged': { delivery: 'merged' }, 'nobody knows any more': { delivery: null }, 'a fact cannot be read': { unread: ['delivery'] }, 'a withdrawal waits': { approvals: [{ ...YES, written: false }] } };
    for (const [name, change] of Object.entries(changes)) {
      const facts = { delivery: 'in_development' };
      const host = app({ facts });
      await host.run('prepare', { way: 'cancel', reason: 'Nobody needs it' });
      Object.assign(facts, change);
      assert.deepEqual([await host.run('send'), host.log.sent, host.lines], [{ outcome: 'stale' }, [], []], name);
    }
  });
  test('what became true while the question of the system was open stops it too, before anything leaves', async () => {
    const facts = { delivery: 'in_development' };
    const host = app({ facts, during: () => { facts.delivery = 'merged'; } });
    await host.run('prepare', { way: 'cancel', reason: 'Nobody needs it' });
    const { outcome, reason, detail } = await host.run('send');
    assert.deepEqual([outcome, reason, detail, host.log.sent, host.now()], ['refused', 'changed', 'changed-since', [], 'In Progress']);
  });
  test('a state that is matched to something else by now is not written', async () => {
    const stepStates = { ...STATES };
    const host = app({ stepStates });
    await host.run('prepare', REASON);
    stepStates.stopped = 'Waiting';
    assert.deepEqual([(await host.run('send')).outcome, host.log.sent], ['stale', []]);
  });
  test('a comment that was left behind is not written when it was given up in the meantime', async () => {
    const host = app({ results: { comment: { outcome: 'cancelled' } } });
    await host.run('prepare', REASON);
    await host.run('send');
    await host.run('prepare', { way: 'rest' });
    await host.run('leave');
    assert.deepEqual([(await host.run('send')).outcome, host.log.sent], ['stale', ['state', 'comment']]);
  });
  test('a way that is not there now is refused, whatever the window asks', async () => {
    await assert.rejects(app({ task: taskOf({ state: 'Done' }) }).run('prepare', REASON), /unexpected/);
    await assert.rejects(app().run('prepare', { way: 'rest' }), /unexpected/);
  });
  test('a write that cannot be prepared is said, and nothing is sent', async () => {
    const host = app({ prepared: { state: { state: 'no', reason: 'changed', detail: 'changed-by-another' } } });
    assert.deepEqual(await host.run('prepare', REASON), { state: 'refused', reason: 'changed', detail: 'changed-by-another' });
  });
  test('a way without a state of its own is not offered, and says why', async () => {
    const view = await app({ facts: { delivery: 'in_development' }, stepStates: { ...STATES, stopped: 'In Progress' } }).run('read');
    assert.deepEqual([view.can.map(({ way }) => way), view.cannot.find(({ way }) => way === 'pause')], [['cancel'], { way: 'pause', why: 'shared' }]);
  });
  test('the states of a project on Jira say nothing of a task of GitHub, even when they have the same names', async () => {
    const file = JSON.stringify({ tracker: { provider: 'jira', site: 'https://example.atlassian.net', project: 'PRE' } });
    const view = await app({ file }).run('read');
    assert.deepEqual([view.unsure, view.can, view.cannot], ['not-known', [], []]);
    // The analysis says how far it is, so there are ways, and none that writes a state of the other platform.
    const placed = await app({ file, facts: { analysis, delivery: 'in_development' } }).run('read');
    assert.deepEqual([placed.unsure, placed.can, placed.cannot.filter(({ why }) => why === 'no-map').map(({ way }) => way)], [null, [], ['pause', 'cancel']]);
  });
  test('a history that was lost is read, and where the task was is then not recorded', async () => {
    const { store, plant } = createMemoryStore();
    const history = createHistory({ dataStore: store });
    const host = app({ history });
    await host.run('prepare', REASON);
    await host.run('send');
    assert.deepEqual((await host.run('read')).can[0], { way: 'resume', from: 'Blocked', to: 'In Progress' });
    await plant(HISTORY, taskOf().id, '{');
    assert.equal((await history.read(taskOf().id)).state, 'damaged');
    const view = await host.run('read');
    assert.deepEqual([view.half, view.cannot.find(({ way }) => way === 'resume')], [null, { way: 'resume', why: 'not-recorded' }]);
    // What is added after it is read again, beside the place of what was lost.
    host.move('In Progress');
    await host.run('prepare', REASON);
    await host.run('send');
    assert.deepEqual([(await history.read(taskOf().id)).state, (await host.run('read')).can[0]], ['damaged', { way: 'resume', from: 'Blocked', to: 'In Progress' }]);
  });
  test('when the platform has that state already nothing is sent, the reason neither, and it is said', async () => {
    const host = app({ prepared: { state: { state: 'no', reason: 'already-so', writeId: 'w-1' } } });
    assert.deepEqual(await host.run('prepare', REASON), { state: 'refused', reason: 'already-so', detail: null });
    assert.deepEqual([(await host.run('send')).outcome, host.log.sent, host.lines], ['stale', [], []]);
  });
  test('a full disk after the first write is said, and the second is not sent', async () => {
    const host = app({ disk: true });
    await host.run('prepare', REASON);
    await assert.rejects(host.run('send'), /back-not-kept/);
    assert.deepEqual(host.log.sent, ['state']);
  });
  test('a cancelled task is opened again only when no yes stands, and a task that the app does not have', async () => {
    const view = await app({ facts: { analysis, approvals: [YES] }, task: taskOf({ state: 'Dropped' }) }).run('read');
    assert.deepEqual([view.version, view.can, view.cannot], [2, [], [{ way: 'restart', why: 'stands' }]]);
    assert.deepEqual((await app({ task: taskOf({ state: 'Dropped' }) }).run('read')).can, [{ way: 'restart', from: 'Dropped', to: 'Todo' }]);
    assert.deepEqual(await app().run('read', { id: 'github:example/orders#9' }), { state: 'gone' });
  });
});
