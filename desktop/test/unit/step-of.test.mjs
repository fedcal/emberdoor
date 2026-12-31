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
/** One answer as the service `approvals` gives it: the file, and whether who wrote it may answer. */
const answered = (answer, more = {}, valid = true) => ({ valid, approval: { schema: 'approval.v1', subject: { kind: 'analysis', id: '70', version: 2, document: sha('a'), task: sha('b'), ...more }, answer, by: ME, ownWork: false, at: '2026-12-25T09:30:00Z', enforcement: 'stated' } });
const facts = ({ delivery = null, mapped = null, run = null, ...more } = {}) => ({
  task: taskOf(), analysis: null, approvals: [], taskNow: sha('b'), me: ME, unread: [], ...more,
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
/** What the button of a state needs besides the platform's word: the framework's own record, or the analysis. */
const NEEDS_RECORD = ['taskMerge', 'taskPublish', 'trial', 'production'];
const wordsOf = (kinds) => Object.values(kinds).flat().sort();

test('no state of the framework is without a step, and the app invents none', () => {
  assert.deepEqual(Object.keys(STATES).sort(), wordsOf(FRAMEWORK));
  assert.deepEqual(Object.keys(BY_STATE).sort(), wordsOf(FRAMEWORK));
  for (const [state, expected] of Object.entries(BY_STATE)) {
    const known = state === 'analysis_ready' ? { analysis } : {};
    assert.deepEqual(short(stepOf(facts({ ...known, delivery: state }))), expected, `the record says ${state}`);
    assert.deepEqual(short(stepOf(facts({ ...known, delivery: state, mapped: state }))), expected, `both say ${state}`);
    const [step, , action] = expected;
    assert.deepEqual(short(stepOf(facts({ ...known, mapped: state }))), NEEDS_RECORD.includes(action) ? [step, 'not-known', null] : expected, `the platform alone says ${state}`);
  }
  assert.deepEqual([...new Set(Object.values(BY_STATE).map(([step]) => step))].sort(), [...STEPS].sort(), 'and every step has a state');
});

/** [what is missing, the facts, step, what the page names]. Each has no action. */
const WITHHELD = [
  ['production on the word of the platform alone', { mapped: 'accepted' }, 'ready-for-production', ['delivery']],
  ['a trial on the word of the platform alone', { mapped: 'in_acceptance' }, 'to-try', ['delivery']],
  ['the same, and the record could not be read', { mapped: 'accepted', unread: ['delivery'] }, 'ready-for-production', ['delivery']],
  ['a merge on the word of the platform alone', { mapped: 'mergeable' }, 'ready-to-merge', ['delivery']],
  ['a publication on the word of the platform alone', { mapped: 'merged' }, 'merged', ['delivery']],
  ['a rollback that failed, on the word of the platform alone', { mapped: 'rollback_failed' }, 'stopped', ['delivery']],
  ['an approval without the analysis', { delivery: 'analysis_ready' }, 'analysis-ready', ['analysis']],
  ['an approval, the analysis was not read', { mapped: 'analysis_ready', unread: ['analysis'] }, 'analysis-ready', ['analysis']],
  ['an approval of an analysis without its digest', { analysis: { ...analysis, document: undefined }, delivery: 'analysis_ready' }, 'analysis-ready', ['analysis']],
  ['an approval of an analysis whose open points are not known', { analysis: { ...analysis, blocking: null }, delivery: 'analysis_ready' }, 'analysis-ready', ['analysis']],
  ['an approval of an analysis whose missing parts are not known', { analysis: { version: 2, document: sha('a'), blocking: 0 }, delivery: 'analysis_ready' }, 'analysis-ready', ['analysis']],
  ['an approval, the approvals were not read', { analysis, approvals: null, unread: ['approvals'] }, 'analysis-ready', ['approvals']],
  ['an approval, the text of the task was not read', { analysis, task: { ...taskOf(), fields: { ...taskOf().fields, text: { read: null } } } }, 'analysis-ready', ['text']],
  ['an approval, the conditions were not read', { analysis, task: { ...taskOf(), fields: { ...taskOf().fields, conditions: { read: null } } } }, 'analysis-ready', ['text']],
  ['a merge, the analysis was not read', { delivery: 'mergeable', unread: ['analysis'] }, 'ready-to-merge', ['analysis']],
  ['a merge, a no is there and its analysis is not', { delivery: 'mergeable', approvals: [answered('no')] }, 'ready-to-merge', ['analysis']],
  ['a merge, nobody could read the approvals, the platform or the run', { ...APPROVED, delivery: 'mergeable', approvals: null, unread: ['approvals', 'mapped', 'run'] }, 'ready-to-merge', ['approvals', 'mapped', 'run']],
  ['a publication, the run was not read', { delivery: 'merged', unread: ['run'] }, 'merged', ['run']],
  // An answer that could not be read may be a withdrawal that waits to be written (F6 review, 1).
  ['a publication, the approvals were not read', { delivery: 'merged', approvals: null, unread: ['approvals'] }, 'merged', ['approvals']],
  ['a trial, the approvals were not read', { delivery: 'in_acceptance', approvals: null, unread: ['approvals'] }, 'to-try', ['approvals']],
  ['production, the approvals were not read', { delivery: 'accepted', approvals: null, unread: ['approvals'] }, 'ready-for-production', ['approvals']],
  ['a rollback that failed, the approvals were not read', { delivery: 'rollback_failed', approvals: null, unread: ['approvals'] }, 'stopped', ['approvals']],
  ['starting again after a stop, the approvals were not read', { delivery: 'blocked', approvals: null, unread: ['approvals'] }, 'stopped', ['approvals']],
  ['the first analysis, and nobody could read whether there is one', { mapped: 'planned', unread: ['analysis', 'delivery'] }, 'to-do', ['analysis']],
  ['an approval, the record and the run were not read', { analysis, unread: ['delivery', 'run'] }, 'analysis-ready', ['run']],
  ['bringing two sides together, and one was not read whole', { mapped: 'in_development', delivery: 'merged', unread: ['analysis', 'run'] }, 'in-development', ['analysis', 'run']],
  ['bringing two sides together without the record', { mapped: 'planned', run: 'code', unread: ['delivery', 'approvals'] }, 'to-do', ['approvals', 'delivery']],
  ['a draft that was not read', { mapped: 'in_analysis', unread: ['analysis'] }, 'in-analysis', ['analysis']],
  ['nobody is signed in', { delivery: 'planned', me: null }, 'to-do', ['me']],
  ['nobody could read who has it', { delivery: 'planned', task: taskOf({ assignees: null }) }, 'to-do', ['assignees']],
];
for (const [what, given, step, missing] of WITHHELD) {
  test(`no action on a fact that is absent or was not read: ${what}`, () => {
    const found = stepOf(facts(given));
    assert.deepEqual([...short(found), found.missing], [step, 'not-known', null, missing]);
  });
}

/** Decision of the maintainer, 31 December 2026: before the merge the work goes on, and the page says what was not read. */
const GOES_ON = [
  ['taking a task', { mapped: 'planned', task: taskOf({ assignees: [] }) }, ['to-do', 'me', 'taskTake']],
  ['the first analysis', { mapped: 'planned' }, ['to-do', 'me', 'analysis']],
  ['an analysis that goes on', { mapped: 'in_analysis' }, ['in-analysis', 'me', 'analysis']],
  ['an approval', { analysis, mapped: 'analysis_ready' }, ['analysis-ready', 'me', 'analysisApproval']],
  ['a task that waits, which goes back to work', { mapped: 'blocked' }, ['stopped', 'me', 'taskBack']],
];
for (const [what, given, expected] of GOES_ON) {
  test(`before the merge the work goes on when the delivery record was not read: ${what}`, () => {
    const found = stepOf(facts({ ...given, unread: ['delivery'] }));
    assert.deepEqual([...short(found), found.missing], [...expected, []]);
  });
}

test('from the merge on, a record that the platform did not confirm offers nothing, and the reason says so', () => {
  const given = (delivery, confirmed) => facts({ delivery, deliveryRead: { answer: 'known', confirmed } });
  for (const [state, [step, , action]] of Object.entries(BY_STATE).filter(([, [, , one]]) => NEEDS_RECORD.includes(one))) {
    const held = stepOf(given(state, false));
    assert.deepEqual([...short(held), held.missing, held.why], [step, 'not-known', null, ['delivery'], ['task.why.record-only', {}]], state);
    for (const fine of [true, null]) assert.equal(stepOf(given(state, fine)).action, action, `${state}: ${fine === null ? 'nobody asked yet, and the panel asks' : 'confirmed'}`);
  }
  assert.equal(stepOf(given('in_development', false)).action, 'result', 'before the merge nothing is held back');
});

test('a step that only the platform says is said to be its word, and what was read is not named as missing', () => {
  assert.deepEqual(stepOf(facts({ mapped: 'accepted' })).why, ['task.why.platform-only', { state: 'In Progress' }]);
  assert.deepEqual(stepOf(facts({ mapped: 'accepted', delivery: 'accepted' })).missing, []);
  assert.deepEqual(short(stepOf(facts({ delivery: 'in_development', approvals: null, unread: ['approvals'] }))), ['in-development', 'me', 'result'], 'what only opens something to read stays');
  assert.deepEqual(stepOf(facts({ mapped: 'deploying' })).missing, [], 'nothing is held back where there was no action');
});

const byAnother = ({ valid, approval }) => ({ valid, approval: { ...approval, by: { provider: 'github', accountId: '9919' } } });
const NOT_VALID = answered('yes', {}, false);
/** [what, the facts, step, main button, reason, how many are said to be not valid] */
const JUDGED = [
  ['a yes that is not valid does not approve', { analysis, approvals: [NOT_VALID] }, 'analysis-ready', 'analysisApproval', 'to-approve', 1],
  ['nor does it let a development go on', { analysis, approvals: [NOT_VALID], delivery: 'in_development' }, 'analysis-ready', 'analysisApproval', 'not-approved', 1],
  ['a yes that nobody judged', { analysis, approvals: [answered('yes', {}, null), answered('yes', {}, 'yes'), answered('yes').approval] }, 'analysis-ready', 'analysisApproval', 'to-approve', 3],
  ['a file that says of itself that it is valid', { analysis, approvals: [{ approval: { ...answered('yes').approval, valid: true } }] }, 'analysis-ready', 'analysisApproval', 'to-approve', 1],
  ['a valid yes, then one that is not', { analysis, approvals: [answered('yes'), NOT_VALID] }, 'in-development', 'result', 'to-develop', 1],
  ['a valid no, then a yes that is not valid', { analysis, approvals: [answered('no'), NOT_VALID] }, 'in-analysis', 'analysis', 'refused', 1],
  ['a valid yes, then a no of somebody who may not answer', { analysis, approvals: [answered('yes'), answered('no', {}, false)] }, 'in-development', 'result', 'to-develop', 1],
  ['a valid yes, taken back by somebody who may not', { analysis, approvals: [answered('yes'), byAnother(answered('withdrawn', {}, false))] }, 'in-development', 'result', 'to-develop', 1],
  ['a valid yes, and an own withdrawal of another version', { analysis, approvals: [answered('yes'), answered('withdrawn', { version: 1 }, false)] }, 'in-development', 'result', 'to-develop', 1],
  ['a yes that is not valid, about another version', { analysis, approvals: [answered('yes', { version: 1 }, false)] }, 'analysis-ready', 'analysisApproval', 'to-approve', 1],
  ['a yes that is not valid, about another task', { analysis, approvals: [answered('yes', { id: '71' }, false)] }, 'analysis-ready', 'analysisApproval', 'to-approve', 0],
];
for (const [what, given, step, action, why, notValid] of JUDGED) {
  test(`only a valid yes moves the step: ${what}`, () => {
    const found = stepOf(facts(given));
    assert.deepEqual([found.step, found.action, found.why[0], found.notValid, found.lapsed], [step, action, `task.why.${why}`, notValid, null]);
  });
}

test('a file that is not an approval counts as not valid, is shown, and breaks nothing', () => {
  const { approval } = answered('yes');
  const broken = [null, undefined, 'yes', 7, [], {}, { answer: 'yes' }, { ...approval, subject: null }, { ...approval, subject: 'analysis' }, { ...approval, subject: {} }, { ...approval, subject: { kind: 'analysis' } }, { ...approval, answer: 'perhaps' }, { ...approval, by: null }];
  for (const one of broken) for (const valid of [false, true]) {
    const found = stepOf(facts({ analysis, approvals: [{ valid, approval: one }] }));
    assert.deepEqual([...short(found), found.notValid], ['analysis-ready', 'me', 'analysisApproval', 1], `${valid} ${JSON.stringify(one)}`);
    assert.deepEqual(short(stepOf(facts({ analysis, approvals: [answered('yes'), { valid, approval: one }] }))), ['in-development', 'me', 'result'], 'the good one beside it still counts');
  }
  for (const one of [null, 'yes', {}]) assert.equal(stepOf(facts({ analysis, approvals: [one] })).notValid, 1);
});

test('who said yes can always take it back, also when they could not say yes now', () => {
  const own = stepOf(facts({ analysis, approvals: [answered('yes'), answered('withdrawn', {}, false)], delivery: 'in_development' }));
  assert.deepEqual([own.step, own.lapsed, own.notValid], ['analysis-ready', 'withdrawn', 0]);
  assert.equal(stepOf(facts({ analysis, approvals: [answered('withdrawn', {}, false)] })).notValid, 1, 'there is nothing to take back');
  assert.equal(stepOf(facts({ analysis, approvals: [answered('yes', {}, false), answered('withdrawn', {}, false)] })).lapsed, null, 'nor of a yes that did not count');
});

test('a valid yes for another version, document or text does not approve either', () => {
  for (const other of [{ version: 1 }, { document: sha('e') }, { task: sha('e') }]) assert.equal(stepOf(facts({ analysis, approvals: [answered('yes', other)] })).step, 'analysis-ready', JSON.stringify(other));
});

/** What the service `approvals` gives for a withdrawal that is only on this computer so far: always the last one. */
const WAITING = { ...answered('withdrawn'), written: false };
test('a withdrawal that is not written yet leaves no action but to write it, in every step', () => {
  const words = [null, ...Object.keys(STATES), 'in_the_moon'];
  const kinds = [{}, APPROVED, { analysis: { ...analysis, version: 3 }, approvals: [answered('yes')] }, { analysis: { ...analysis, blocking: 1 } }, { analysis: { ...analysis, missing: ['risks'] } }, { unread: ['analysis', 'delivery', 'mapped', 'run', 'me'] }];
  const steps = new Set();
  for (const mapped of words) for (const delivery of words) for (const kind of kinds) for (const run of [null, 'analysis', 'code']) for (const waiting of [0, 2]) for (const me of [ME, null]) {
    const given = facts({ mapped, delivery, ...kind, me, approvals: [...kind.approvals ?? [], WAITING] });
    const { step, at, waitsFor, action, missing, lapsed } = stepOf({ ...given, run: run && { phase: run, waiting } });
    const what = JSON.stringify({ mapped, delivery, kind, run, waiting, me: Boolean(me) });
    steps.add(step);
    assert.equal(lapsed, 'withdrawn', what);
    if (at !== null && LINE.indexOf(at) >= LINE.indexOf('merged')) {
      assert.deepEqual([action, missing.includes('withdrawal')], [null, true], what);
      assert.ok(!['me', 'nobody'].includes(waitsFor), `${waitsFor}: ${what}`);
    } else assert.deepEqual([action, missing, waitsFor], ['analysisApproval', [], 'me'], what);
  }
  assert.deepEqual([...steps].sort(), [...STEPS].sort());
});

test('it holds whatever is said of who wrote it, and once it is written it is a withdrawal as any other', () => {
  const at = (last, more = {}) => stepOf(facts({ analysis, approvals: [answered('yes'), last], delivery: 'in_development', ...more }));
  assert.deepEqual(short(at(WAITING)), ['analysis-ready', 'me', 'analysisApproval']);
  for (const last of [{ ...WAITING, valid: false }, { ...byAnother(WAITING), valid: false, written: false }, { approval: null, valid: false, written: false }]) assert.deepEqual([at(last).action, at(last).lapsed], ['analysisApproval', 'withdrawn'], JSON.stringify(last));
  assert.equal(at({ ...byAnother(WAITING), valid: false, written: false }).notValid, 0, 'it is an answer, and not a file that does not count');
  assert.deepEqual([at(WAITING).notValid, at({ ...WAITING, valid: false }).notValid], [0, 0]);
  assert.deepEqual(short(at(WAITING, { delivery: 'merged' })), ['merged', 'not-known', null]);
  const written = at(answered('withdrawn'), { delivery: 'merged' });
  assert.deepEqual([written.action, written.missing, written.lapsed], ['taskPublish', [], 'withdrawn'], 'nothing pretends to undo a merge');
  assert.deepEqual(short(at({ ...answered('withdrawn'), written: true }, { delivery: 'merged' })), ['merged', 'me', 'taskPublish']);
});

test('an answer dated ahead, as it comes judged: a yes does not count, a no and a withdrawal still stop', () => {
  const ahead = (answer, valid) => { const one = answered(answer, {}, valid); return { ...one, approval: { ...one.approval, at: '2099-01-01T00:00:00Z' } }; };
  const found = (...approvals) => { const { step, lapsed, notValid } = stepOf(facts({ analysis, approvals })); return [step, lapsed, notValid]; };
  assert.deepEqual(found(ahead('yes', false)), ['analysis-ready', null, 1]);
  assert.deepEqual(found(answered('yes'), ahead('no', true)), ['in-analysis', null, 0]);
  assert.deepEqual(found(answered('yes'), ahead('withdrawn', true)), ['analysis-ready', 'withdrawn', 0]);
  assert.deepEqual(found(ahead('yes', false), ahead('withdrawn', true)), ['analysis-ready', 'withdrawn', 1], 'also of a yes that waits for its time');
  assert.deepEqual(found(ahead('no', true), answered('yes')), ['in-development', null, 0], 'the order is that of the files, never that of the clocks');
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
  ['platform says a rollback failed, record at the beginning', { mapped: 'rollback_failed', delivery: 'planned' }, 'to-do', 'me', 'analysis', 'differs', null],
  ['platform says a rollback failed, record in development', { mapped: 'rollback_failed', delivery: 'in_development' }, 'in-development', 'me', 'result', 'differs', null],
  ['platform says a rollback failed, analysis without a yes', { analysis, mapped: 'rollback_failed' }, 'analysis-ready', 'me', 'analysisApproval', 'not-approved', null],
  ['platform says a rollback failed, record going out', { mapped: 'rollback_failed', delivery: 'deploying' }, 'going-out', 'platform', null, 'differs', null],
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
  const kinds = [{}, APPROVED, { analysis, approvals: [NOT_VALID] }, { unread: ['analysis', 'approvals', 'delivery', 'mapped', 'run', 'me'] }, { ...APPROVED, taskNow: sha('c') }, { analysis }, { analysis, approvals: null }, { analysis: { ...analysis, blocking: 1 } }];
  let seen = 0;
  for (const mapped of words) for (const delivery of words) for (const kind of kinds) for (const run of [null, 'analysis', 'code']) for (const me of [ME, null]) {
    const given = facts({ mapped, delivery, run, ...kind, me });
    const before = JSON.stringify(given);
    const { step, at, waitsFor, action, why, missing } = stepOf(given);
    const what = JSON.stringify({ mapped, delivery, run, me: Boolean(me) });
    assert.ok(STEPS.includes(step) && (at === null || LINE.includes(at)), what);
    assert.ok(HALTS.includes(step) || at === step, what);
    assert.ok(['me', 'someone-else', 'platform', 'engine', 'nobody', 'not-known'].includes(waitsFor), what);
    assert.ok(action === null || ACTIONS.includes(action), what);
    assert.ok(!(waitsFor === 'nobody' && action), what);
    if (NEEDS_RECORD.includes(action)) assert.ok(given.delivery, `${action} without a record: ${what}`);
    if (action === 'analysisApproval') assert.ok(given.analysis && given.approvals && !given.unread.length, what);
    if (kind.approvals?.[0] === NOT_VALID && !(STATES[delivery] && LINE.indexOf(STATES[delivery].at ?? STATES[delivery].step) >= LINE.indexOf('merged'))) assert.ok(LINE.indexOf(at) <= LINE.indexOf('analysis-ready'), `a yes that is not valid moved it: ${what}`);
    assert.ok(missing.length === 0 || action === null, what);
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
