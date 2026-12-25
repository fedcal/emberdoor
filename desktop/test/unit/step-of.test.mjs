/**
 * The step of a task (interface 1.3): one row for each state of the framework, and one for each pair of facts that
 * disagree. The names of the states are written here once more on purpose: the table of the app is checked against them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { stepOf } from '../../src/core/tasks/step-of.mjs';
import { ACTIONS, HALTS, LINE, PHASES, STATES, STATIONS, STEPS } from '../../src/core/tasks/steps.mjs';

const DOC = readFileSync(new URL('../../../docs/requirements/app-tasks-interfaces.md', import.meta.url), 'utf8');
/** The delivery engine of this repository, once it is merged. */
const ENGINE = new URL('../../../plugins/emberdoor-delivery/lib/states.mjs', import.meta.url);
/** `lib/states.mjs` of the delivery branch at 5d139178, and the two states that slice K1 adds. */
const FRAMEWORK = {
  task: ['planned', 'assigned', 'in_development', 'in_verification', 'dev_queued', 'in_functional_test', 'mergeable', 'merged', 'in_release', 'delivered', 'replaced', 'blocked', 'cancelled'],
  release: ['cut', 'in_acceptance', 'accepted', 'awaiting_approval', 'approval_expired', 'deploying', 'verifying', 'live', 'rolling_back', 'rolled_back', 'rollback_failed', 'rejected', 'superseded'],
  added: ['in_analysis', 'analysis_ready'],
};

const ME = { provider: 'github', accountId: '583231' };
const sha = (letter) => `sha256:${letter.repeat(64)}`;
const taskOf = ({ assignees = ['583231'], state = 'In Progress', provider = 'github' } = {}) => ({
  id: `${provider}:example/orders#70`, key: '70', source: { provider, place: 'example/orders', sourceId: '70', projectItem: null, url: null },
  fields: { title: { read: 'Export' }, text: { read: 'By hand today' }, state: { read: state }, assignees: { read: assignees } }, comments: [], unread: [], readAt: null,
});
const analysis = { version: 2, document: sha('a'), blocking: 0, missing: [] };
const answered = (answer, more = {}) => ({ schema: 'approval.v1', subject: { kind: 'analysis', id: '70', version: 2, document: sha('a'), task: sha('b'), ...more }, answer, by: ME, ownWork: false, at: '2026-12-25T09:30:00Z', enforcement: 'stated' });
const facts = ({ delivery = null, mapped = null, run = null, ...more } = {}) => ({
  task: taskOf(), analysis: null, approvals: [], taskNow: sha('b'), me: ME, ...more,
  mapped: typeof mapped === 'string' ? [mapped] : mapped,
  delivery: delivery && { state: delivery, since: '2026-12-25T08:00:00Z' },
  run: run && { phase: run, waiting: 0 },
});
const APPROVED = { analysis, approvals: [answered('yes')] };
const short = ({ step, waitsFor, action }) => [step, waitsFor, action];

/** Every state of the framework, as the table of the interface says: [step, whose turn, main button]. */
const BY_STATE = {
  planned: ['to-do', 'me', 'analysis'], in_analysis: ['in-analysis', 'me', 'analysis'], analysis_ready: ['analysis-ready', 'me', 'analysisApproval'],
  assigned: ['in-development', 'me', 'result'], in_development: ['in-development', 'me', 'result'], in_verification: ['in-development', 'platform', 'result'],
  dev_queued: ['in-development', 'platform', 'result'], in_functional_test: ['in-development', 'platform', 'result'], rejected: ['in-development', 'me', 'result'],
  mergeable: ['ready-to-merge', 'me', 'taskMerge'], merged: ['merged', 'me', 'taskPublish'], in_release: ['merged', 'not-known', null],
  cut: ['merged', 'me', 'taskPublish'], superseded: ['merged', 'me', 'taskPublish'], rolled_back: ['merged', 'me', 'taskPublish'],
  in_acceptance: ['to-try', 'me', 'trial'], accepted: ['ready-for-production', 'me', 'production'], awaiting_approval: ['ready-for-production', 'me', 'production'],
  approval_expired: ['ready-for-production', 'me', 'production'], deploying: ['going-out', 'platform', null], verifying: ['going-out', 'platform', null],
  rolling_back: ['going-out', 'platform', null], delivered: ['done', 'nobody', null], replaced: ['done', 'nobody', null], live: ['done', 'nobody', null],
  blocked: ['stopped', 'me', 'taskBack'], rollback_failed: ['stopped', 'me', 'production'], cancelled: ['cancelled', 'nobody', null],
};
const wordsOf = (kinds) => Object.values(kinds).flat().sort();

test('no state of the framework is without a step, and the app invents none', () => {
  assert.deepEqual(Object.keys(STATES).sort(), wordsOf(FRAMEWORK));
  assert.deepEqual(Object.keys(BY_STATE).sort(), wordsOf(FRAMEWORK));
  for (const [state, expected] of Object.entries(BY_STATE)) {
    assert.deepEqual(short(stepOf(facts({ delivery: state }))), expected, `the record says ${state}`);
    assert.deepEqual(short(stepOf(facts({ mapped: state }))), expected, `the platform says ${state}`);
    assert.deepEqual(short(stepOf(facts({ delivery: state, mapped: state }))), expected, `both say ${state}`);
  }
  assert.deepEqual([...new Set(Object.values(BY_STATE).map(([step]) => step))].sort(), [...STEPS].sort(), 'and every step has a state');
});

test('the states of the delivery engine in this repository are the ones above', { skip: !existsSync(ENGINE) && 'the delivery engine is not merged yet' }, async () => {
  const { STATES: engine } = await import(ENGINE.href);
  const known = new Set(wordsOf(FRAMEWORK));
  assert.deepEqual([...engine.task, ...engine.release].filter((state) => !known.has(state)), []);
});

test('the table of the interface says the same steps, and its example is what comes out', () => {
  const section = DOC.slice(DOC.indexOf('### 1.3'), DOC.indexOf('### 1.4'));
  const rows = [...section.matchAll(/^\| `([a-z-]+)` \| ([^|]+) \|/gm)].map(([, step, states]) => [step, [...states.matchAll(/`([a-z_]+)`/g)].map(([, state]) => state)]);
  assert.deepEqual(rows.map(([step]) => step), STEPS);
  for (const [step, states] of rows) for (const state of states) assert.equal(STATES[state].step, step, state);
  assert.deepEqual(rows.flatMap(([, states]) => states).concat('in_release').sort(), wordsOf(FRAMEWORK));
  const example = JSON.parse(/```json example-result=stepOf\n([\s\S]*?)\n```/.exec(section)[1]);
  assert.deepEqual(stepOf(facts({ ...APPROVED, mapped: 'in_development', delivery: 'in_development', taskNow: sha('c') })), example);
});

const GITHUB_OPEN = LINE.slice(0, -1).map((step) => Object.keys(STATES).find((state) => STATES[state].step === step));
/** [what disagrees, the facts, step, whose turn, main button, reason, lapsed] */
const DISAGREE = [
  ['platform behind the record', { mapped: 'in_development', delivery: 'merged' }, 'in-development', 'me', 'taskSync', 'differs', null],
  ['platform far behind the record', { mapped: 'mergeable', delivery: 'live' }, 'ready-to-merge', 'me', 'taskSync', 'differs', null],
  ['platform ahead of the record', { mapped: 'delivered', delivery: 'mergeable' }, 'ready-to-merge', 'me', 'taskMerge', 'differs', null],
  ['platform behind an approval', { ...APPROVED, mapped: 'analysis_ready' }, 'analysis-ready', 'me', 'taskSync', 'differs', null],
  ['platform behind a run', { mapped: 'planned', run: 'code' }, 'to-do', 'me', 'taskSync', 'differs', null],
  ['platform ahead of a run', { mapped: 'merged', run: 'code' }, 'in-development', 'engine', 'result', 'differs', null],
  ['platform ahead of an approval that is not there', { analysis, mapped: 'in_development' }, 'analysis-ready', 'me', 'analysisApproval', 'not-approved', null],
  ['platform ahead of an open question', { analysis: { ...analysis, blocking: 2 }, mapped: 'in_development' }, 'in-analysis', 'me', 'analysis', 'blocking', null],
  ['platform blocked, record before the merge', { mapped: 'blocked', delivery: 'in_development' }, 'stopped', 'me', 'taskBack', 'blocked', null],
  ['platform blocked, record after the merge', { mapped: 'blocked', delivery: 'in_acceptance' }, 'to-try', 'me', 'trial', 'differs', null],
  ['platform cancelled, record after the merge', { mapped: 'cancelled', delivery: 'live' }, 'done', 'nobody', null, 'differs', null],
  ['record blocked, platform going on', { mapped: 'in_development', delivery: 'blocked' }, 'stopped', 'me', 'taskSync', 'differs', null],
  ['record cancelled, platform going on', { mapped: 'in_development', delivery: 'cancelled' }, 'cancelled', 'me', 'taskSync', 'differs', null],
  ['record in development, analysis without a yes', { analysis, delivery: 'in_development' }, 'analysis-ready', 'me', 'analysisApproval', 'not-approved', null],
  ['record in development, analysis with a missing part', { analysis: { ...analysis, missing: ['risks'] }, delivery: 'in_development' }, 'in-analysis', 'me', 'analysis', 'incomplete', null],
  ['record in development, the answer is a no', { analysis, approvals: [answered('no')], delivery: 'in_development' }, 'in-analysis', 'me', 'analysis', 'refused', null],
  ['the analysis changed after the yes', { analysis: { ...analysis, version: 3, document: sha('d') }, approvals: [answered('yes')], delivery: 'in_development' }, 'analysis-ready', 'me', 'analysisApproval', 'lapsed', 'analysis-changed'],
  ['the text of the task changed after the yes', { ...APPROVED, taskNow: sha('c'), delivery: 'mergeable' }, 'analysis-ready', 'me', 'analysisApproval', 'lapsed', 'task-changed'],
  ['the yes was withdrawn', { analysis, approvals: [answered('yes'), answered('withdrawn')], delivery: 'in_development' }, 'analysis-ready', 'me', 'analysisApproval', 'lapsed', 'withdrawn'],
  ['a yes that names no document', { analysis, approvals: [answered('yes', { document: undefined })], delivery: 'in_development' }, 'analysis-ready', 'me', 'analysisApproval', 'lapsed', 'analysis-changed'],
  ['the approval lapsed after the merge', { ...APPROVED, taskNow: sha('c'), delivery: 'merged' }, 'merged', 'me', 'taskPublish', 'merged', 'task-changed'],
  ['a run of the analysis, record in development', { delivery: 'in_development', run: 'analysis' }, 'in-analysis', 'engine', 'analysis', 'agents', null],
  ['a run of changes, record merged', { delivery: 'merged', run: 'changes' }, 'in-development', 'engine', 'result', 'agents', null],
  ['a run of the code, the approval lapsed', { ...APPROVED, taskNow: sha('c'), run: 'code' }, 'analysis-ready', 'me', 'analysisApproval', 'lapsed', 'task-changed'],
  ['record not yet told of the approval', { ...APPROVED, delivery: 'analysis_ready' }, 'in-development', 'me', 'result', 'to-develop', null],
  ['record not yet told of the analysis', { analysis, delivery: 'planned' }, 'analysis-ready', 'me', 'analysisApproval', 'to-approve', null],
];

for (const [what, given, step, waitsFor, action, why, lapsed] of DISAGREE) {
  test(`facts that disagree: ${what}`, () => {
    const found = stepOf(facts(given));
    assert.deepEqual([...short(found), found.why[0], found.lapsed], [step, waitsFor, action, `task.why.${why}`, lapsed]);
  });
}

test('a state of the platform that stands for several steps agrees with each of them', () => {
  const progress = ['in_analysis', 'assigned', 'in_development', 'in_verification'];
  assert.deepEqual(short(stepOf(facts({ mapped: progress, delivery: 'in_development' }))), ['in-development', 'me', 'result']);
  assert.deepEqual(short(stepOf(facts({ ...APPROVED, mapped: progress }))), ['in-development', 'me', 'result']);
  assert.deepEqual(short(stepOf(facts({ mapped: progress }))), ['in-analysis', 'me', 'analysis'], 'alone, the earliest');
  for (const delivery of ['mergeable', 'merged', 'in_acceptance', 'deploying']) assert.equal(stepOf(facts({ mapped: GITHUB_OPEN, delivery })).step, STATES[delivery].step, `an open issue, ${delivery}`);
  assert.equal(stepOf(facts({ mapped: ['analysis_ready', 'mergeable'], delivery: 'merged' })).step, 'ready-to-merge', 'the last one that is not after the work');
});

test('what nobody can know is said to be not known, with the word of the platform beside it', () => {
  const unknown = (given) => { const { step, waitsFor, action, why } = stepOf(facts(given)); return [step, waitsFor, action, ...why]; };
  assert.deepEqual(unknown({ mapped: null }), ['to-do', 'not-known', null, 'task.why.unmapped', { state: 'In Progress' }]);
  assert.deepEqual(unknown({ mapped: [] }), ['to-do', 'not-known', null, 'task.why.unmapped', { state: 'In Progress' }]);
  assert.deepEqual(unknown({ mapped: null, task: taskOf({ state: null }) }), ['to-do', 'not-known', null, 'task.why.unread', {}]);
  assert.deepEqual(unknown({ mapped: 'in_the_moon' }), ['to-do', 'not-known', null, 'task.why.unknown', { state: 'In Progress' }]);
  assert.deepEqual(unknown({ mapped: 'mergeable', delivery: 'in_the_moon' }), ['ready-to-merge', 'not-known', null, 'task.why.unknown', { state: 'in_the_moon' }]);
  assert.deepEqual(unknown({ delivery: 'merged', run: 'in_the_moon' }), ['merged', 'not-known', null, 'task.why.unknown', { state: 'in_the_moon' }]);
  for (const state of ['constructor', '__proto__', 'toString']) assert.equal(stepOf(facts({ delivery: state })).waitsFor, 'not-known', state);
  assert.deepEqual(short(stepOf(facts({ mapped: null, delivery: 'mergeable' }))), ['ready-to-merge', 'me', 'taskMerge'], 'the work is known, whatever the platform calls it');
});

test('approvals that could not be read approve nothing, and are not a no either', () => {
  assert.deepEqual([...short(stepOf(facts({ analysis, approvals: null }))), stepOf(facts({ analysis, approvals: null })).why[0]], ['analysis-ready', 'not-known', null, 'task.why.approvals-unread']);
  assert.deepEqual(short(stepOf(facts({ analysis, approvals: null, delivery: 'in_development' }))), ['in-development', 'me', 'result']);
  assert.deepEqual(short(stepOf(facts({ analysis, approvals: [answered('yes', { kind: 'trial' }), answered('yes', { id: '71' })] }))), ['analysis-ready', 'me', 'analysisApproval'], 'of a trial, and of another task');
});

test('whose turn it is: nobody has it, I have it, somebody else has it, and I am not signed in', () => {
  const turn = (state, more) => short(stepOf(facts({ delivery: state, ...more })));
  const others = { task: taskOf({ assignees: ['9919'] }) };
  assert.deepEqual(turn('planned', { task: taskOf({ assignees: [] }) }), ['to-do', 'me', 'taskTake']);
  assert.deepEqual(turn('planned', others), ['to-do', 'someone-else', null]);
  assert.deepEqual(turn('planned', { task: taskOf({ assignees: null }) }), ['to-do', 'not-known', null]);
  assert.deepEqual(turn('planned', { me: null }), ['to-do', 'not-known', null]);
  assert.deepEqual(turn('planned', { me: { provider: 'jira', accountId: '583231' } }), ['to-do', 'not-known', null], 'two platforms are never compared');
  assert.deepEqual(turn('in_development', others), ['in-development', 'someone-else', 'result'], 'the result can be read by whoever');
  assert.deepEqual(turn('in_acceptance', others), ['to-try', 'me', 'trial'], 'who may answer is said by the panel');
  assert.deepEqual(turn('blocked', others), ['stopped', 'someone-else', null]);
  const local = { mapped: null, me: null, task: taskOf({ provider: 'local', assignees: [], state: null }) };
  assert.deepEqual(short(stepOf(facts(local))), ['to-do', 'me', 'taskTake'], 'a task of this computer has no platform to map');
});

test('a run that has a question waits for me, on its own panel; otherwise the engine works', () => {
  for (const [phase, { step, panel }] of Object.entries(PHASES)) {
    assert.deepEqual(short(stepOf(facts({ run: phase }))).slice(0, 2), [step, 'engine'], phase);
    const asked = stepOf({ ...facts(), run: { phase, waiting: 2 } });
    assert.deepEqual([...short(asked), asked.why], [step, 'me', panel, ['task.why.question', { count: 2 }]], phase);
  }
  const section = DOC.slice(DOC.indexOf('```json schema=phase-order'));
  assert.deepEqual(Object.keys(PHASES), JSON.parse(/"phase": \{ "enum": (\[[^\]]+\])/.exec(section)[1]), 'the phases of interface 3');
});

test('a stopped task says where it stood, when a fact says so', () => {
  assert.deepEqual([stepOf(facts({ mapped: 'blocked', delivery: 'in_development' })).at, stepOf(facts({ analysis, delivery: 'blocked' })).at, stepOf(facts({ delivery: 'blocked' })).at], ['in-development', 'analysis-ready', null]);
  assert.equal(stepOf(facts({ delivery: 'rollback_failed' })).at, 'going-out');
});

test('one action or none, a reason always, and nothing thrown: for every pair of states with every kind of analysis and run', () => {
  const words = [null, ...Object.keys(STATES), 'in_the_moon'];
  const kinds = [{}, APPROVED, { ...APPROVED, taskNow: sha('c') }, { analysis }, { analysis, approvals: null }, { analysis: { ...analysis, blocking: 1 } }];
  let seen = 0;
  for (const mapped of words) for (const delivery of words) for (const kind of kinds) for (const run of [null, 'analysis', 'code']) for (const me of [ME, null]) {
    const given = facts({ mapped, delivery, run, ...kind, me });
    const before = JSON.stringify(given);
    const { step, at, waitsFor, action, why } = stepOf(given);
    const what = JSON.stringify({ mapped, delivery, run, me: Boolean(me) });
    assert.ok(STEPS.includes(step) && (at === null || LINE.includes(at)), what);
    assert.ok(HALTS.includes(step) || at === step, what);
    assert.ok(['me', 'someone-else', 'platform', 'engine', 'nobody', 'not-known'].includes(waitsFor), what);
    assert.ok(action === null || ACTIONS.includes(action), what);
    assert.ok(!(waitsFor === 'nobody' && action), what);
    assert.match(why[0], /^task\.why\.[a-z-]+$/, what);
    assert.equal(JSON.stringify(given), before, 'the facts are not changed');
    seen += 1;
  }
  assert.equal(seen, words.length ** 2 * kinds.length * 6);
});

test('the strip has each step once, in order', () => {
  assert.deepEqual(STATIONS.flatMap(({ steps }) => steps), LINE);
  assert.deepEqual([...LINE, ...HALTS], STEPS);
});
