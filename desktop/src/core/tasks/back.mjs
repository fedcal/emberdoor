/**
 * Going back, pausing, cancelling and opening again (screen E-29). Pure. The step of a task is worked out and never set, so
 * each way is what it changes: a state of the platform that the app reads back as that step, the withdrawal of a yes, or a new
 * task. A way that would not be read back so is not offered.
 */
import { hidesSomething } from '../plain.mjs';
import { looksLikeToken } from '../secrets.mjs';
import { LONGEST_TITLE } from './create.mjs';
import { isPlaced } from './page.mjs';
import { stateFor } from './state-map.mjs';
import { answerOn } from './step-of.mjs';
import { LINE } from './steps.mjs';

/** Those that write a state on the platform, and the step that each is for. Going on has the step where the task was. */
const TO_STEP = Object.freeze({ pause: 'stopped', cancel: 'cancelled', restart: 'to-do', resume: null });
export const writesState = (way) => Object.hasOwn(TO_STEP, way);
/** Why is written always for these: in a month nobody remembers. */
export const NEEDS_REASON = Object.freeze(['pause', 'cancel']);

/** What a step allows is only sure when these were read: one of them may say that the task is further on. */
const NEEDED = Object.freeze(['mapped', 'approvals', 'delivery', 'analysis']);
const isAfterMerge = (step) => LINE.indexOf(step) >= LINE.indexOf('merged');
const nothing = (unsure) => ({ can: [], cannot: [], unsure });
const not = (why, ...ways) => ways.map((way) => ({ way, why }));

/** Whether somebody's yes to the analysis that is there now stands. */
export function hasStandingYes(facts) {
  const { last, lapsed } = answerOn(facts);
  return last?.answer === 'yes' && lapsed === null;
}

function beforeMerge(facts) {
  const out = not('not-merged', 'previous', 'revert');
  if (facts.run) return { can: [], cannot: [...not('running', 'pause', 'analysis', 'cancel'), ...out] };
  return hasStandingYes(facts) ? { can: ['pause', 'analysis', 'cancel'], cannot: out } : { can: ['pause', 'cancel'], cannot: [...not('no-approval', 'analysis'), ...out] };
}
function stopped({ run, delivery }) {
  const out = not('not-merged', 'previous', 'revert');
  // The record is not of this part: a state of the platform would not make the task go on.
  if (delivery?.state === 'blocked') return { can: [], cannot: [...not('by-record', 'resume', 'cancel'), ...out] };
  return run ? { can: ['resume'], cannot: [...not('running', 'cancel'), ...out] } : { can: ['resume', 'cancel'], cannot: out };
}
/** Opened again it begins from the start, so a yes that still stands is taken back first: with it the app would call the platform late. */
function cancelled(facts) {
  const why = facts.delivery?.state === 'cancelled' ? 'by-record' : hasStandingYes(facts) ? 'stands' : null;
  return why ? { can: [], cannot: not(why, 'restart') } : { can: ['restart'], cannot: [] };
}
const afterMerge = (step) => ({ can: step === 'done' ? ['reopen', 'revert'] : ['revert'], cannot: [...not('merged', 'pause', 'cancel'), ...not('no-page', 'previous')] });

/**
 * `{ can, cannot: [{ way, why }], unsure }` for the facts of a task and its step. `unsure` says why nobody knows: then nothing
 * is offered, because something of it could not be taken back.
 */
export function waysOf(facts, step) {
  if (facts.unread.some((name) => NEEDED.includes(name))) return nothing('not-read');
  if (!isPlaced(step)) return nothing('not-known');
  if (facts.approvals?.some(({ written }) => written === false)) return nothing('withdrawal');
  const found = isAfterMerge(step.step) || isAfterMerge(step.at) ? afterMerge(step.step) : step.step === 'stopped' ? stopped(facts) : step.step === 'cancelled' ? cancelled(facts) : beforeMerge(facts);
  return { ...found, unsure: null };
}

/** An issue says one of these; a state of a board is anything else. */
const isIssueState = (state) => state === 'open' || /^closed(?::|$)/.test(state);

/** Why no state can be written for this task at all, or null. */
function whyNoState({ source: { provider, projectItem } }, maps) {
  if (provider === 'local') return 'local';
  if (provider !== 'github') return 'other-platform';
  // An issue on no board is open or closed: neither says that it waits.
  if (!projectItem) return 'no-board';
  if (/^\d+$/.test(projectItem)) return 'old-card';
  return maps.state === 'known' ? null : 'map-unread';
}

/** `{ to }`, or `{ state }` when there is none. `from` is the state that this app took away with a pause, `at` the step the work says. */
function targetOf(way, { maps, from, at }) {
  if (way === 'resume') {
    const to = from ?? (at && !isAfterMerge(at) ? stateFor(maps, at) : null);
    return to ? { to } : { state: 'not-recorded' };
  }
  const step = TO_STEP[way];
  const to = stateFor(maps, step);
  if (to === null) return { state: 'no-map' };
  const reads = maps.reads.get(to) ?? [];
  const isOwn = way === 'restart' ? reads.includes(step) : reads.length === 1 && reads[0] === step;
  return isOwn ? { to } : { state: 'shared' };
}

/** `{ state: 'ready', from, to, change }` of interface 2.2, or `{ state }` with the reason why there is none. */
export function changeFor(way, { task, maps, from = null, at = null }) {
  const why = whyNoState(task, maps);
  if (why) return { state: why };
  const { to, state } = targetOf(way, { maps, from, at });
  if (state) return { state };
  const read = task.fields.state.read;
  const now = read === null || isIssueState(read) ? null : read;
  if (now === to) return { state: 'shared' };
  const { place, projectItem } = task.source;
  return { state: 'ready', from: now, to, change: { kind: 'state', place, target: task.id, with: { item: projectItem, from: now, to } } };
}
export const commentWith = ({ id, source: { place } }, text) => ({ kind: 'comment', place, target: id, with: { text } });

/** Everybody who sees the task reads it, so it is looked at like a text that goes out. */
export const LONGEST_REASON = 1000;
export function whyNotReason(reason) {
  if (typeof reason !== 'string' || reason.trim() === '') return 'missing';
  if (hidesSomething(reason.replaceAll('\n', ' '))) return 'hidden';
  if (reason.trim().length > LONGEST_REASON) return 'long';
  return looksLikeToken(reason) ? 'token' : null;
}

/**
 * The line of the history for one press: `{ what, id, way, why, from, to, left, ended }`. `left` is what was not written, and
 * `ended` is there when nothing of it was. It is written before anything leaves.
 */
export const WAY_BACK = 'way-back';
/**
 * The last one that changed the state, or undefined. One that is still to be known does not count, unless the task is in the state
 * that it was for: the app can stop between a write and its note.
 */
export const lastArrived = (entries, state) => entries.findLast(({ what, ended, left, to }) => what === WAY_BACK && !ended && (!left.includes('state') || to === state));
/** The state that a pause of this app took away, while the task is still where that pause put it. */
export const pausedFrom = (line, state) => (line?.way === 'pause' && line.to === state ? line.from : null);
/** The state is there and the comment is not. */
export const isHalf = (line, state) => Boolean(line?.left.includes('comment')) && line.to === state;
/** A comment that may have arrived is not sent again: nobody could tell two of them apart. */
export const leftAfter = (left, kind, outcome) => (outcome === 'done' || (outcome === 'unknown' && kind === 'comment') ? left.filter((one) => one !== kind) : left);

/** What the page of a new task begins with. `follows` says which task it comes after: a number that GitHub makes a link of. */
export const draftFor = ({ title, follows }, reason) => ({ title: [...title].slice(0, LONGEST_TITLE).join(''), text: `${follows}\n\n${reason.trim()}`, first: '', second: '' });
