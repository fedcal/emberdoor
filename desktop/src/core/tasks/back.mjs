/**
 * Going back, pausing, cancelling and opening again (screen E-29). Pure. The step of a task is worked out and never set, so
 * each way is what it changes: a state of the platform that the app reads back as that step, the withdrawal of a yes, or a new
 * task. A way that would not be read back so is not offered.
 */
import { hidesSomething } from '../plain.mjs';
import { looksLikeToken } from '../secrets.mjs';
import { LONGEST_TITLE } from './create.mjs';
import { beganWithChange, isBeforeMerge, isKnownNotMerged } from './delivery-answer.mjs';
import { isPlaced } from './page.mjs';
import { stateFor } from './state-map.mjs';
import { answerOn } from './step-of.mjs';
import { LINE, STATES } from './steps.mjs';

/** Those that write a state on the platform, and the step that each is for. Going on has the step where the task was. */
const TO_STEP = Object.freeze({ pause: 'stopped', cancel: 'cancelled', restart: 'to-do', resume: null });
export const writesState = (way) => Object.hasOwn(TO_STEP, way);
/** Why is written always for these: in a month nobody remembers. */
export const NEEDS_REASON = Object.freeze(['pause', 'cancel']);

/** What a step allows is only sure when these were read: one of them may say that the task is further on, or that agents work on it. The delivery
 * record is not one of them: by the maintainer's decision a pause goes on without it, and what cannot be taken back asks for it below. */
const NEEDED = Object.freeze(['mapped', 'approvals', 'analysis', 'run']);
const isAfterMerge = (step) => LINE.indexOf(step) >= LINE.indexOf('merged');
/**
 * What the app itself knows of the merges of a task, from its history and from the writes that are open: `{ last, isUnsure }`.
 * `last` is when the last one that arrived did, or null. One whose end nobody knows, also after it was let go, and notes that
 * cannot all be read, leave it unsure.
 */
export function mergesIn(id, { state, entries }, open) {
  const told = entries.filter(({ what, write }) => what === 'write' && write.kind === 'merge').map(({ write }) => write);
  const waiting = open.state === 'ok' && open.writes.some(({ task, kind }) => task === id && kind === 'merge');
  const isRead = open.state === 'ok' && ['found', 'absent'].includes(state);
  const last = told.filter(({ outcome }) => outcome === 'done').map(({ at }) => at).toSorted((one, other) => Date.parse(one) - Date.parse(other)).at(-1) ?? null;
  return { last, isUnsure: !isRead || waiting || told.some(({ outcome }) => !['done', 'refused', 'cancelled'].includes(outcome)) };
}

/**
 * Whether the work is merged: true, false, or null when nobody knows. The record and the card can be behind a merge that this
 * app has sent. A record that went on after it can be of a release that was sent back: then the app says neither.
 */
function isMergedBy({ delivery, merges = { last: null, isUnsure: false } }) {
  if (delivery && !isBeforeMerge(delivery.state)) return true;
  if (merges.last !== null) return delivery && Date.parse(delivery.since) > Date.parse(merges.last) ? null : true;
  return delivery && !merges.isUnsure ? false : null;
}
const saysMergedThere = ({ deliveryRead }) => deliveryRead?.answer === 'contradictory' && deliveryRead.change === 'merged';
/** Why there is no record to rest on, by the answer that there was. One that says "cancelled" does not follow the merge by itself, as the others do. */
const whyNoRecord = (facts) => (saysMergedThere(facts) && facts.deliveryRead.recorded?.state !== 'cancelled' ? 'merged-there' : facts.deliveryRead?.answer ?? 'merge-not-known');
/**
 * Two things have to say that nothing is merged: the record with GitHub (`isKnownNotMerged`), and the notes of the app, which know
 * of a merge that it has sent also when GitHub does not tie that pull request to the task. Null when both do, or what is in the way.
 */
function whyNotKnown(facts) {
  const { delivery, deliveryRead } = facts;
  if (!delivery) return whyNoRecord(facts);
  if (isMergedBy(facts) !== false) return 'merge-unclear';
  if (isKnownNotMerged(facts)) return null;
  if (deliveryRead?.released) return 'was-released';
  if (deliveryRead?.change === 'open') return 'change-open';
  return deliveryRead?.change === 'none' && beganWithChange(delivery.state) ? 'change-gone' : 'not-confirmed';
}
const nothing = (unsure) => ({ can: [], cannot: [], unsure });
const not = (why, ...ways) => ways.map((way) => ({ way, why }));

/** Whether somebody's yes to the analysis that is there now stands. */
export function hasStandingYes(facts) {
  const { last, lapsed } = answerOn(facts);
  return last?.answer === 'yes' && lapsed === null;
}

/**
 * Cancelling cannot be taken back whole, and it hides code that is merged. So it takes a record that says that it is not, and a
 * pause does not: it goes back to where it was.
 */
function cancelling(facts) {
  const why = whyNotKnown(facts);
  return why === null ? { can: ['cancel'], cannot: [] } : { can: [], cannot: not(why, 'cancel') };
}
/** Two reasons say how to cancel too, which is no way to these. */
const WITHOUT_CANCELLING = Object.freeze({ 'change-open': 'still-open', 'change-gone': 'not-found' });
/** What only a merged task has. */
function notYet(facts) {
  const why = whyNotKnown(facts) ?? 'not-merged';
  return not(WITHOUT_CANCELLING[why] ?? why, 'previous', 'revert');
}

function beforeMerge(facts) {
  const out = notYet(facts);
  if (facts.run) return { can: [], cannot: [...not('running', 'pause', 'analysis', 'cancel'), ...out] };
  // GitHub says that the work is merged: a pause would stop something that is over.
  if (saysMergedThere(facts)) return { can: [], cannot: [...not(whyNoRecord(facts), 'pause', 'analysis', 'cancel'), ...out] };
  const cancel = cancelling(facts);
  const hasYes = hasStandingYes(facts);
  return { can: ['pause', ...(hasYes ? ['analysis'] : []), ...cancel.can], cannot: [...(hasYes ? [] : not('no-approval', 'analysis')), ...cancel.cannot, ...out] };
}
function stopped(facts) {
  const { run, delivery } = facts;
  const out = notYet(facts);
  // The record is not of this part: a state of the platform would not make the task go on.
  if (delivery?.state === 'blocked') return { can: [], cannot: [...not('by-record', 'resume', 'cancel'), ...out] };
  const cancel = run ? { can: [], cannot: not('running', 'cancel') } : cancelling(facts);
  return { can: ['resume', ...cancel.can], cannot: [...cancel.cannot, ...out] };
}
/** Opened again it begins from the start, so a yes that still stands is taken back first: with it the app would call the platform late. */
function cancelled(facts) {
  // What was not read may say that the task is cancelled there, and then it would not open.
  const why = facts.unread.includes('delivery') ? whyNoRecord(facts) : facts.delivery?.state === 'cancelled' ? 'by-record' : hasStandingYes(facts) ? 'stands' : null;
  return why ? { can: [], cannot: not(why, 'restart') } : { can: ['restart'], cannot: [] };
}
const afterMerge = (step) => ({ can: step === 'done' ? ['reopen', 'revert'] : ['revert'], cannot: [...not('merged', 'pause', 'cancel'), ...not('no-page', 'previous')] });

/**
 * `{ can, cannot: [{ way, why }], unsure }` for the facts of a task and its step. `unsure` says why nobody knows: then nothing
 * is offered, because something of it could not be taken back. `facts.merges` is what `mergesIn` gives.
 */
export function waysOf(facts, step) {
  const unread = facts.unread.filter((name) => NEEDED.includes(name));
  if (unread.length === 0) return placed(facts, step);
  // Without the network the platform cannot be asked for the approvals. A pause and going on can be taken back, so they stay, and nothing else does.
  if (!facts.approvalsUnasked || unread.some((name) => name !== 'approvals')) return nothing('not-read');
  const found = placed(facts, step);
  const stays = (way) => way === 'pause' || way === 'resume' || way === 'reopen';
  return { ...found, can: found.can.filter(stays), cannot: [...found.cannot.filter(({ way }) => !found.can.includes(way)), ...not('not-confirmed', ...found.can.filter((way) => !stays(way)))] };
}

/** The delivery state is not up to date: the record was not read, or the platform was not asked for the approvals. */
export const isStale = ({ unread, approvalsUnasked }) => approvalsUnasked === true || unread.includes('delivery');

/** The ways of a task whose facts are there. */
function placed(facts, step) {
  if (!isPlaced(step)) return nothing('not-known');
  if (facts.approvals?.some(({ written }) => written === false)) return nothing('withdrawal');
  // The step that is shown is the earlier one: a card that was left behind does not undo a merge.
  if (isMergedBy(facts)) return { ...afterMerge(facts.delivery ? STATES[facts.delivery.state].step : step.step), unsure: null };
  const found = isAfterMerge(step.step) || isAfterMerge(step.at) ? afterMerge(step.step) : step.step === 'stopped' ? stopped(facts) : step.step === 'cancelled' ? cancelled(facts) : beforeMerge(facts);
  return { ...found, unsure: null };
}

/** An issue says one of these; a state of a board is anything else. */
const isIssueState = (state) => state === 'open' || /^closed(?::|$)/.test(state);

/** Why no state can be written for this task at all, or null. */
function whyNoState({ source: { provider, projectItem }, fields: { state } }, maps) {
  if (provider === 'local') return 'local';
  // Jira has a state for every task: one that is not here was not read.
  if (provider === 'jira') return state.read === null ? 'state-unread' : maps.state === 'known' ? null : 'map-unread';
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

/**
 * `{ state: 'ready', from, to, change }` of interface 2.2, or `{ state }` with the reason why there is none. On Jira there is no
 * `change` yet: the step that leads to `to` is asked for when the person chose the way (`stepChange` of take.mjs).
 */
export function changeFor(way, { task, maps, from = null, at = null }) {
  const why = whyNoState(task, maps);
  if (why) return { state: why };
  const { to, state } = targetOf(way, { maps, from, at });
  if (state) return { state };
  const read = task.fields.state.read;
  const { provider, place, projectItem } = task.source;
  const now = provider === 'github' && (read === null || isIssueState(read)) ? null : read;
  if (now === to) return { state: 'shared' };
  if (provider === 'jira') return { state: 'ready', from: now, to };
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

/** How a text names a task: on GitHub with the sign that makes a link of its number. */
export const referenceTo = ({ key, source: { provider } }) => (provider === 'github' ? `#${key}` : key);
/** What the page of a new task begins with. `follows` says which task it comes after. */
export const draftFor = ({ title, follows }, reason) => ({ title: [...title].slice(0, LONGEST_TITLE).join(''), text: `${follows}\n\n${reason.trim()}`, first: '', second: '' });
