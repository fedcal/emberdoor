/**
 * Where a task is, whose turn it is, and the one thing to do next: worked out from facts that were already read
 * (interface 1.3 in docs/requirements/app-tasks-interfaces.md), never set by anybody. Pure.
 *
 * Two sides are compared. The *work* is what the delivery record, a run and the analysis with its approvals say; the
 * *platform* is the state of the task there. When facts disagree the earlier step is shown, with the reason. No action is
 * offered on a fact that is absent or was not read, and `missing` names it.
 */
import { APPROVE, LINE, NEEDS, PHASES, STATES, SYNC, TAKE, TO_READ } from './steps.mjs';

const at = (step) => LINE.indexOf(step);
const isLater = (one, other) => at(one.step) > at(other.step);
const isOnLine = (row) => LINE.includes(row.step);
const known = (table, name) => (typeof name === 'string' && Object.hasOwn(table, name) ? table[name] : null);
const why = (name, values = {}) => [`task.why.${name}`, values];
const rowOf = (state) => { const row = known(STATES, state); return row && { ...row, why: why(row.why) }; };
const nativeOf = (task) => task.fields.state.read;

const isCount = (value) => Number.isInteger(value) && value >= 0;
/** Read from its beginning to its end. Of one that was read in part nobody can say what is still open in it. */
const isWhole = (analysis) => Boolean(analysis) && isCount(analysis.version) && isCount(analysis.blocking) && Array.isArray(analysis.missing) && /^sha256:[a-f0-9]{64}$/.test(analysis.document);

const areTexts = (...values) => values.every((value) => typeof value === 'string');
/** Anybody who can push can write such a file, so nothing is taken for granted of what is in it. */
const hasSubject = (approval) => areTexts(approval?.subject?.kind, approval?.subject?.id);
const isAnswer = (approval) => hasSubject(approval) && areTexts(approval.by?.provider, approval.by?.accountId) && ['yes', 'no', 'withdrawn'].includes(approval.answer);
/** Who said yes may always take it back, also when they could not say yes now: that only takes something away. */
const takesBack = (approval, standing) => approval.answer === 'withdrawn' && standing?.answer === 'yes' && approval.subject.version === standing.subject.version
  && approval.by.provider === standing.by.provider && approval.by.accountId === standing.by.accountId;
/** A withdrawal that is only on this computer so far. The service gives it, so no file of the repository can say it of itself. */
const isUnwritten = (one) => one?.written === false;

/**
 * What the approvals say of the analysis that is there now: `{ lapsed, last, answers, notValid }`. Each comes judged by the
 * service `approvals`: one whose `valid` is true is an answer, and the last of them counts. `lapsed` is why a yes, or the
 * one that was taken back, is no longer about what is there now. `notValid` is how many files moved nothing, whatever
 * they answered, with those that are not an approval at all.
 */
export function answerOn({ task, analysis, approvals, taskNow }) {
  const isOfAnother = (approval) => hasSubject(approval) && (approval.subject.kind !== 'analysis' || approval.subject.id !== task.key);
  const given = (approvals ?? []).filter((one) => !isOfAnother(one?.approval));
  const { answers, last } = given.reduce((so, one) => {
    const counts = isAnswer(one?.approval) && (one.valid === true || takesBack(one.approval, so.last) || (isUnwritten(one) && one.approval.answer === 'withdrawn'));
    return counts ? { answers: so.answers + 1, last: one.approval } : so;
  }, { answers: 0, last: null });
  return { answers, notValid: given.length - answers, ...lastOf(last, analysis, taskNow) };
}

function lastOf(last, analysis, taskNow) {
  if (!last || !analysis) return { last, lapsed: null };
  const { version, document: approved, task: text } = last.subject;
  const isThisOne = version === analysis.version && approved === analysis.document;
  if (last.answer === 'withdrawn') return { last, lapsed: 'withdrawn' };
  if (last.answer === 'yes' && !isThisOne) return { last, lapsed: 'analysis-changed' };
  if (last.answer === 'yes' && text !== taskNow) return { last, lapsed: 'task-changed' };
  return { last: isThisOne ? last : null, lapsed: null };
}

const gate = (state, reason, values) => ({ ...rowOf(state), why: why(reason, values) });

/** What the analysis allows. `holds`: the task goes no further than this, whatever else says that it did. */
function gateOf({ analysis, approvals, approvalsLost }, { last, lapsed }) {
  if (!analysis) return null;
  if (analysis.blocking > 0) return { ...gate('in_analysis', 'blocking', { count: analysis.blocking }), holds: true };
  if (analysis.missing.length > 0) return { ...gate('in_analysis', 'incomplete', { count: analysis.missing.length }), holds: true };
  // The platform lost an answer that may end a yes, or the analysis: a yes that is here says nothing until it is there again.
  if (approvalsLost) return { ...gate('analysis_ready', 'answers-lost'), turn: 'not-known', holds: true };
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

/** The platform is ahead. What already says why the task went back, such as an approval that lapsed, says more than "they differ". */
const ahead = (work, task) => (work.holds ? heldBack(work) : differs(work, task));

/** The platform is behind: what is left to do is to bring the two together, never what was already done. */
const behind = (row, task) => ({ ...differs(row, task), turn: 'assignee', action: SYNC });

/** A release that stopped is far along the line. When the work says that it is not there yet, the work is right. */
const isAhead = (halt, work) => Boolean(halt.at && work) && at(work.step) < at(halt.at);

/** The two sides together. `rows` are the steps that the state of the platform stands for. */
function together(work, rows, task) {
  const line = rows.filter(isOnLine).sort((one, other) => at(one.step) - at(other.step));
  if (line.length === 0) {
    const [halt] = rows;
    if (!halt) return work;
    if (work && (at(work.step) >= at('merged') || isAhead(halt, work))) return ahead(work, task);
    return { ...halt, at: halt.at ?? work?.step ?? null };
  }
  if (!work) return line[0];
  if (line.some(({ step }) => step === work.step)) return work;
  const before = line.findLast((row) => isLater(work, row));
  if (before) return behind(before, task);
  return ahead(work, task);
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

/** Whether a fact is there, for those of `NEEDS` that are more than "not null". */
const IS_THERE = {
  analysis: ({ analysis }) => isWhole(analysis),
  // `confirmed` is null when the platform was not asked: the button opens a panel, and that one asks before it does anything.
  delivery: ({ delivery, deliveryRead }) => delivery !== null && deliveryRead?.confirmed !== false,
  text: ({ task: { fields } }) => [fields.title, fields.text, fields.conditions].every((field) => !field || field.read !== null),
};
const isThere = (name, facts) => (IS_THERE[name] ? IS_THERE[name](facts) : facts[name] !== null);
/** An analysis that is there in part, or that somebody answered and is not there, was not read either. */
const wasRead = (name, facts, answers) => !facts.unread.includes(name) && !(name === 'analysis' && !isWhole(facts.analysis) && (facts.analysis || answers > 0));

/** The facts that would have to be known before `action` is offered. */
export function lackingFor(action, facts, answers) {
  const { there, read } = NEEDS[action] ?? { there: [], read: [] };
  return [...there.filter((name) => !isThere(name, facts)), ...read.filter((name) => !wasRead(name, facts, answers))];
}
/** Why nobody knows whose turn it is, where a fact would say it. */
const lackingForTurn = ({ task, me, approvals, analysis }) => [[!me, 'me'], [task.fields.assignees.read === null, 'assignees'], [analysis && approvals === null, 'approvals']].filter(([is]) => is).map(([, name]) => name);

/** Why an action that needs the record is held back: only the platform says it, or only the record does. A record that was not read is named by the page. */
function whyHeld(row, { task, delivery, unread }) {
  if (delivery !== null) return why('record-only');
  return unread.includes('delivery') ? row.why : why('platform-only', { state: nativeOf(task) ?? '' });
}

/** The step as it is given back. An action that lacks a fact is taken away, and nobody knows whose turn it is. */
function told(row, facts, { lapsed, notValid, answers }) {
  const { task } = facts;
  const turn = turnOf(row.turn, facts);
  const wanted = row.action && actionOf(row, turn, task);
  const missing = wanted ? lackingFor(wanted, facts, answers) : row.action && turn === 'not-known' ? lackingForTurn(facts) : [];
  const isHeld = Boolean(wanted) && missing.length > 0;
  return {
    step: row.step, at: isOnLine(row) ? row.step : row.at, waitsFor: isHeld && turn === 'me' ? 'not-known' : turn, action: isHeld ? null : wanted, missing,
    why: isHeld && missing.includes('delivery') ? whyHeld(row, facts) : row.why, lapsed, notValid,
  };
}

/**
 * What is left while a withdrawal waits to be written, whatever the step: the app starts nothing for this task. Before the
 * merge the main button leads to where it is written again. After it there is no main button, and the page says why.
 */
function heldByWithdrawal(found) {
  const lapsed = 'withdrawn';
  if (at(found.at) < at('merged')) return { ...found, lapsed, waitsFor: 'me', action: APPROVE, missing: [] };
  const waitsFor = ['me', 'nobody'].includes(found.waitsFor) ? 'not-known' : found.waitsFor;
  return { ...found, lapsed, waitsFor, action: null, missing: [...found.missing, 'withdrawal'] };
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
  const { task, delivery, mapped } = facts;
  const analysis = isWhole(facts.analysis) ? facts.analysis : null;
  const answer = answerOn({ ...facts, analysis });
  const record = delivery && rowOf(delivery.state);
  const rows = (mapped ?? []).map(rowOf).filter(Boolean);
  const work = workOf({ record: record && isOnLine(record) ? record : null, run: runOf(facts.run), analysis: gateOf({ ...facts, analysis }, answer) });
  const found = record && !isOnLine(record) ? halted(record, work, rows, task) : together(work, rows, task) ?? nowhere(task);
  const stranger = strangerIn(facts);
  const row = stranger === null ? found : { ...found, turn: 'not-known', action: null, why: why('unknown', { state: stranger }) };
  const step = told(row, facts, answer);
  return facts.approvals?.some(isUnwritten) ? heldByWithdrawal(step) : step;
}
