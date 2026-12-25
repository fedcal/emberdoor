/**
 * What holds for every write on a platform, whichever it is (interface 2.2 in docs/requirements/app-tasks-interfaces.md).
 * Plain functions: who asks, keeps and sends is src/services/tasks/writes.mjs.
 *
 * The rule under all of them: `not-sent` and `done` are said only with a proof. Everything else is `unknown`.
 */
import { canBeByRule } from './automatic.mjs';
import { CALL_OUTCOMES, CHANGE_KINDS, REASONS } from './platform.mjs';

/** Nobody can make these happen by themselves, whatever a file of the project says. */
export const NEVER_BY_RULE = Object.freeze(['merge', 'start-deployment', 'answer-deployment', 'move-main', 'delete-branch', 'create']);
/** Those of a reading, and the three of a write. */
export const WRITE_REASONS = Object.freeze([...REASONS, 'already-so', 'changed', 'not-allowed']);

const GITHUB_PLACE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
const JIRA_PLACE = /^[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net\/[A-Z][A-Z0-9_]{1,49}$/;
/** Whose place it is, or null: the account of GitHub has no dot in its name, and a site of Jira does. */
export const providerOf = (place) => (JIRA_PLACE.test(place) ? 'jira' : GITHUB_PLACE.test(place) ? 'github' : null);

export const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** `names` and nothing else. */
export const hasOnly = (value, names) => isObject(value) && Object.keys(value).every((name) => names.includes(name));

const NAMES = ['kind', 'place', 'target', 'with', 'because'];
/** Whether the target can be one of that place: the id of a task names its place. What `with` holds is for the adapter to check. */
function isTarget(target, provider, place) {
  if (target === null) return true;
  if (typeof target !== 'string' || target === '' || target.length > 300) return false;
  return !/^(?:github|jira|local):/.test(target) || target.startsWith(`${provider}:${place}#`);
}

/** Nobody said a task, or it has the form of an id. Anything else would be on the disk with the write, and the list could not be read. */
const isAbout = (about) => about === undefined || (isObject(about) && (about.task === undefined || (typeof about.task === 'string' && /^(?:github|jira|local):./.test(about.task) && about.task.length <= 300)));

/** Why nothing can be prepared from this change, or null. */
export function whyNotChange(change, about) {
  const { kind, place, target, with: withWhat, because = '' } = isObject(change) ? change : {};
  const provider = typeof place === 'string' && !place.includes('\n') ? providerOf(place) : null;
  const good = isAbout(about) && hasOnly(change, NAMES) && CHANGE_KINDS.includes(kind) && provider !== null && isTarget(target, provider, place) && isObject(withWhat) && typeof because === 'string';
  if (!good) return 'bad-change';
  if (because === '') return null;
  // The name of a rule is not a yes: the service of the rules says each time whether it goes by itself.
  if (NEVER_BY_RULE.includes(kind)) return 'never-by-rule';
  return canBeByRule({ kind, because }) ? null : 'no-rule';
}

/** The task it is for: said by who asks, or the target when that is the id of a task. Null for a new one. */
export const taskOf = ({ target }, about) => about?.task ?? (/^(?:github|jira):/.test(target ?? '') ? target : null);

const isText = (value) => value === null || typeof value === 'string';
export const reasonFrom = (reason) => (WRITE_REASONS.includes(reason) ? reason : 'unexpected-answer');
/** A word of a closed list, by its form: a sentence of a platform does not have it. */
export const detailFrom = (detail) => (typeof detail === 'string' && /^[a-z][a-z0-9-]{0,59}$/.test(detail) ? detail : null);
const madeFrom = (made) => (typeof made === 'string' && made !== '' && made.length <= 300 ? made : null);
/** The numbers of what looks like the thing and may be another one: for a person to look at, and nothing is concluded from them. */
export const MOST_CANDIDATES = 10;
const isListOfNames = (list) => Array.isArray(list) && list.length > 0 && list.length <= MOST_CANDIDATES && list.every((one) => typeof one === 'string' && /^\w[\w./#-]{0,99}$/.test(one));
const withDetail = (detail) => (detailFrom(detail) ? { detail } : {});

/** The end of a call that nobody has heard of. What an earlier answer said that it made stays. */
export const unknownCall = ({ what, before, after, made }, reason, detail) => ({ what, before, after, ...(madeFrom(made) ? { made } : {}), outcome: 'unknown', reason, ...withDetail(detail) });
export const notSent = ({ what, before, after }, reason, detail) => ({ what, before, after, outcome: 'not-sent', ...(reason ? { reason: reasonFrom(reason) } : {}), ...withDetail(detail) });

/** One entry of `calls` out of what an adapter answered. It is believed only in the words of the interface, and `done` only with the value read back. */
export function callFrom(call, answer) {
  if (!isObject(answer) || !CALL_OUTCOMES.includes(answer.outcome)) return unknownCall(call, 'unexpected-answer', 'program-error');
  const { outcome, readBack, reason, detail } = answer;
  const { what, after } = call;
  const wasRead = isText(readBack);
  const made = madeFrom(answer.made) ?? madeFrom(call.made);
  // What has a number did arrive, whoever cannot find it now.
  if (made && outcome === 'not-sent') return unknownCall({ ...call, made }, 'no-network', 'not-seen');
  const seen = { what, before: isText(answer.before) ? answer.before : call.before, after, ...(wasRead ? { readBack } : {}), ...(made ? { made } : {}) };
  if (outcome === 'done') return wasRead && readBack === after ? { ...seen, outcome, ...withDetail(detail) } : { ...seen, outcome: 'unknown', reason: 'changed', detail: 'read-back-differs' };
  return { ...seen, outcome, reason: reasonFrom(reason), ...withDetail(detail), ...(outcome === 'unknown' && isListOfNames(answer.candidates) ? { candidates: answer.candidates } : {}) };
}

/** These may have been there and be gone again, or not be shown yet. So a look never proves that they did not arrive, whatever its adapter says. */
const NEVER_MISSING = Object.freeze(['comment', 'issue', 'create']);
/** The same for the answer of a look, which concludes about an attempt that somebody else may have seen the end of. `timeKnown`: isTimeKnown. */
export function callFromLook(call, answer, timeKnown) {
  const entry = callFrom(call, answer);
  // What rests on the time of the attempt cannot be concluded, and waiting does not help.
  if (!timeKnown && (entry.outcome === 'not-sent' || (entry.outcome === 'unknown' && entry.detail === 'too-early'))) return { ...unknownCall(call, 'no-network', 'time-not-known'), before: entry.before };
  return entry.outcome === 'not-sent' && NEVER_MISSING.includes(call.what) ? unknownCall(call, 'no-network', 'not-seen') : entry;
}

/**
 * A person says that this number is the thing that was sent. The app has no proof, so it is not said as if it had one: `saidBy` tells
 * who did, and there is no `readBack`. Only src/services/tasks/write-chooser.mjs makes one, and an adapter cannot: `callFrom` drops it.
 */
export const saidByPerson = ({ what, before, after }, made) => ({ what, before, after, made, outcome: 'done', saidBy: 'person' });

/** How the whole ended. Nothing done and nothing unknown is `refused`: no change was made, and each call says why. */
export function overallOf(calls) {
  const has = (outcome) => calls.some((call) => call.outcome === outcome);
  if (calls.every(({ outcome }) => outcome === 'done')) return 'done';
  if (has('done')) return 'partly';
  return has('unknown') ? 'unknown' : 'refused';
}
export const isUnknown = ({ calls }) => calls.some(({ outcome }) => outcome === 'unknown');
/** What is done already. After a call that is not, no other one is sent, so these are always the first ones. */
export const doneOf = ({ calls }) => { const end = calls.findIndex(({ outcome }) => outcome !== 'done'); return end < 0 ? calls : calls.slice(0, end); };

/** The times of the attempts before this one, as an adapter is given them (interface 2.3). */
export const sentAtOf = (attempts) => (attempts.length === 0 ? null : { first: attempts[0], last: attempts.at(-1) });

/** How long after it began a request can no longer arrive: 90 seconds to send, a minute for the call, and twice the clocks. */
export const SETTLED_MS = 5 * 60_000;
/** When a run of the app has lasted so long, the number of a program from before it may be that of another one, and a person can let the write go. */
export const FORGOTTEN_MS = 60 * 60_000;
export const isSettled = (attempts, now) => attempts.length === 0 || now.getTime() - Date.parse(attempts.at(-1)) > SETTLED_MS;
/**
 * False when the last attempt lies in the future: the clock was ahead when it began, so nobody knows when that was, and waiting for
 * that day would lock a person out. A few minutes are only a clock that was put right, and are waited for as usual.
 */
export const isTimeKnown = (attempts, now) => attempts.length === 0 || Date.parse(attempts.at(-1)) - now.getTime() <= SETTLED_MS;

/** The parts of a reading that the person was shown: any difference between two of them, and nothing is sent. */
export function whyNotSame(shown, now) {
  if (shown.account.accountId !== now.account.accountId || shown.account.name !== now.account.name) return 'other-account';
  const told = ({ calls }) => JSON.stringify(calls.map(({ what, before, after, more = [] }) => [what, before, after, more.map(({ name, value }) => [name, value])]));
  return told(shown) === told(now) ? null : 'changed-by-another';
}

const isCall = (call) => isObject(call) && typeof call.what === 'string' && isText(call.before) && isText(call.after) && CALL_OUTCOMES.includes(call.outcome) && isText(call.made ?? null) && [undefined, 'person'].includes(call.saidBy) && (call.candidates === undefined || isListOfNames(call.candidates));
/** Whether what the history tells of a write is that: where it was, and each of its calls. */
export const isToldWrite = (one) => isObject(one) && typeof one.place === 'string' && Array.isArray(one.calls) && one.calls.every(isCall);
/** Whether a record of the disk is one of a write. A list with one that is not is a list that cannot be read: it may be the unknown one. */
export const isWrite = (one) => isObject(one) && typeof one.writeId === 'string' && isObject(one.change) && CHANGE_KINDS.includes(one.change.kind) && isText(one.task) && typeof one.at === 'string'
  && isObject(one.account) && typeof one.account.name === 'string' && Array.isArray(one.calls) && one.calls.length > 0 && one.calls.every(isCall)
  && Array.isArray(one.attempts) && one.attempts.every((at) => Number.isFinite(Date.parse(at))) && (one.program === null || Number.isInteger(one.program));

export const resultOf = ({ writeId, account, at, by, calls }, outcome = overallOf(calls)) => ({ writeId, outcome, account: account.name, at, by, calls });
