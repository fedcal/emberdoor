/**
 * Where a task is, whose turn it is, and the one thing to do next: worked out from facts that were already read
 * (interface 1.3 in docs/requirements/app-tasks-interfaces.md), never set by anybody. Pure.
 *
 * Two sides are compared. The *work* is what the delivery record, a run and the analysis with its approvals say; the
 * *platform* is the state of the task there. When facts disagree the earlier step is shown, with the reason.
 */
import { LINE, PHASES, STATES, SYNC, TAKE, TO_READ } from './steps.mjs';

const at = (step) => LINE.indexOf(step);
const isLater = (one, other) => at(one.step) > at(other.step);
const isOnLine = (row) => LINE.includes(row.step);
const known = (table, name) => (typeof name === 'string' && Object.hasOwn(table, name) ? table[name] : null);
const why = (name, values = {}) => [`task.why.${name}`, values];
const rowOf = (state) => { const row = known(STATES, state); return row && { ...row, why: why(row.why) }; };
const nativeOf = (task) => task.fields.state.read;

/**
 * What the approvals say of the analysis that is there now: `{ lapsed, last }`. The last answer counts. `lapsed` is why
 * a yes, or the one that was taken back, is no longer about what is there now.
 */
function answerOn({ task, analysis, approvals, taskNow }) {
  const given = approvals.filter(({ subject }) => subject.kind === 'analysis' && subject.id === task.key);
  const last = given.at(-1) ?? null;
  if (!last || !analysis) return { last, lapsed: null };
  const { version, document, task: text } = last.subject;
  const isThisOne = version === analysis.version && document === analysis.document;
  if (last.answer === 'withdrawn') return { last, lapsed: 'withdrawn' };
  if (last.answer === 'yes' && !isThisOne) return { last, lapsed: 'analysis-changed' };
  if (last.answer === 'yes' && text !== taskNow) return { last, lapsed: 'task-changed' };
  return { last: isThisOne ? last : null, lapsed: null };
}

const gate = (state, reason, values) => ({ ...rowOf(state), why: why(reason, values) });

/** What the analysis allows. `holds`: the task goes no further than this, whatever else says that it did. */
function gateOf({ analysis, approvals }, { last, lapsed }) {
  if (!analysis) return null;
  if (analysis.blocking > 0) return { ...gate('in_analysis', 'blocking', { count: analysis.blocking }), holds: true };
  if (analysis.missing.length > 0) return { ...gate('in_analysis', 'incomplete', { count: analysis.missing.length }), holds: true };
  if (approvals === null) return { ...gate('analysis_ready', 'approvals-unread'), turn: 'not-known', holds: false };
  if (lapsed) return { ...gate('analysis_ready', 'lapsed', { version: last.subject.version }), holds: true };
  if (last?.answer === 'no') return { ...gate('in_analysis', 'refused', { version: last.subject.version }), holds: true };
  if (last?.answer === 'yes') return { ...rowOf('assigned'), holds: false };
  return { ...rowOf('analysis_ready'), holds: true, waits: true };
}

/** A run that goes on. Its questions are for the person, on a panel of their own. */
function runOf(run) {
  const phase = run && known(PHASES, run.phase);
  if (!phase) return null;
  const { step, panel } = phase;
  return run.waiting > 0
    ? { step, turn: 'me', action: panel, why: why('question', { count: run.waiting }), asks: true }
    : { step, turn: 'engine', action: TO_READ[step] ?? null, why: why('agents') };
}

/**
 * What the work itself says, or null when no fact does. `record` is the row of the delivery record on the line. Its words
 * before the development are worked out from the files that the app read by itself, so those files take their place.
 */
function workOf({ record, run, analysis }) {
  const isFar = record && at(record.step) >= at('in-development');
  const isMerged = record && at(record.step) >= at('merged');
  const reached = isFar && run ? (isLater(run, record) ? record : run) : isFar ? record : run;
  // After the merge an analysis no longer brings the task back: `lapsed` still says what happened to it.
  if (analysis?.holds && !isMerged && (!reached || isLater(reached, analysis))) return reached ? heldBack(analysis) : analysis;
  return reached ?? analysis ?? record;
}

/** Something else says that the task is further on. An analysis that nobody answered is then more than "to approve". */
const heldBack = (analysis) => (analysis.waits ? { ...analysis, why: why('not-approved') } : analysis);

const differs = (row, task) => ({ ...row, why: why('differs', { state: nativeOf(task) ?? '' }) });

/** The platform is behind: what is left to do is to bring the two together, never what was already done. */
const behind = (row, task) => ({ ...differs(row, task), turn: 'assignee', action: SYNC });

/** The two sides together. `rows` are the steps that the state of the platform stands for. */
function together(work, rows, task) {
  const line = rows.filter(isOnLine).sort((one, other) => at(one.step) - at(other.step));
  if (line.length === 0) {
    const [halt] = rows;
    if (!halt) return work;
    return work && at(work.step) >= at('merged') ? differs(work, task) : { ...halt, at: halt.at ?? work?.step ?? null };
  }
  if (!work) return line[0];
  if (line.some(({ step }) => step === work.step)) return work;
  const before = line.findLast((row) => isLater(work, row));
  if (before) return behind(before, task);
  // What already says why the task went back, such as an approval that lapsed, says more than "they differ".
  return work.holds ? heldBack(work) : differs(work, task);
}

/** The record says that the task stopped. The platform may not have been told, or may have let it go on. */
function halted(row, work, rows, task) {
  const place = { ...row, at: row.at ?? work?.step ?? null };
  return row.at || rows.length === 0 || rows.some(({ step }) => step === row.step) ? place : behind(place, task);
}

function turnOf(turn, { task, me }) {
  if (turn !== 'assignee' && turn !== 'person') return turn;
  if (task.source.provider === 'local') return 'me';
  if (!me) return 'not-known';
  const people = task.fields.assignees.read;
  if (turn === 'person' || people?.length === 0) return 'me';
  // An account of one platform is never compared with one of another.
  if (people === null || me.provider !== task.source.provider) return 'not-known';
  return people.includes(me.accountId) ? 'me' : 'someone-else';
}

/** What is asked of the person at this step, as `[action]`: one id or null. */
function actionOf(row, waitsFor, task) {
  const { step, action } = row;
  if (action === TO_READ[step]) return action;
  if (waitsFor !== 'me') return null;
  const isFree = !task.fields.assignees.read?.length;
  return step === 'to-do' && action === TO_READ['in-analysis'] && isFree ? TAKE : action;
}

/** A word that the table does not have, of the record, of the run or of the platform; or null. */
function strangerIn({ task, mapped, delivery, run }) {
  if (delivery && !known(STATES, delivery.state)) return delivery.state;
  if (run && !known(PHASES, run.phase)) return run.phase;
  return mapped?.some((word) => !known(STATES, word)) ? nativeOf(task) ?? mapped.find((word) => !known(STATES, word)) : null;
}

/** Nothing says where the task is. One that is only on this computer has no platform to ask. */
function nowhere(task) {
  const first = rowOf('planned');
  if (task.source.provider === 'local') return first;
  const state = nativeOf(task);
  return { ...first, turn: 'not-known', action: null, why: state === null ? why('unread') : why('unmapped', { state }) };
}

export function stepOf(facts) {
  const { task, approvals, delivery, mapped } = facts;
  const answer = answerOn({ ...facts, approvals: approvals ?? [] });
  const record = delivery && rowOf(delivery.state);
  const rows = (mapped ?? []).map(rowOf).filter(Boolean);
  const work = workOf({ record: record && isOnLine(record) ? record : null, run: runOf(facts.run), analysis: gateOf(facts, answer) });
  const found = record && !isOnLine(record) ? halted(record, work, rows, task) : together(work, rows, task) ?? nowhere(task);
  const stranger = strangerIn(facts);
  const row = stranger === null ? found : { ...found, turn: 'not-known', action: null, why: why('unknown', { state: stranger }) };
  const waitsFor = turnOf(row.turn, facts);
  return { step: row.step, at: isOnLine(row) ? row.step : row.at, waitsFor, action: row.action && actionOf(row, waitsFor, task), why: row.why, lapsed: answer.lapsed };
}
