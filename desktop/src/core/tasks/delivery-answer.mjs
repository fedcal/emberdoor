/**
 * What the delivery record says about one task, as one of seven answers. Pure: the program of the plugin reads the record and
 * the platform (computer/tasks/delivery-record.mjs), and this says what its words are worth.
 *
 *   recordIn(printed)          what `delivery status --json` printed of the whole record, or null
 *   changeIn(printed, key)     what `delivery read <key> --json` printed of the change: 'merged', 'open', 'none', or null for "not known"
 *   placesIn(file)             where the tasks and the code are, by the delivery file of the main branch
 *   judge(task, reading)       the answer: known, no-record, not-used, not-of-this-project, not-read or damaged
 *   confirm(answer, change)    the same with the word of GitHub beside it, or contradictory
 *   factOf(answer)             `delivery` of interface 1.3, and isNotRead(answer) whether its name is in `unread`
 *   isConfirmed(facts)         whether something that cannot be taken back may rest on it: a merge, all that follows
 *   isKnownNotMerged(facts)    whether nothing of the task is merged, as far as both can tell: a cancelling needs this one
 *   whyNoWork(facts)           why no agent begins on the task: 'already-merged', 'task-cancelled'; 'not-read' holds nobody; or null
 *
 * Whoever can push can add a well-formed step to the record. So a confirmed answer is a reason to go on and look, and never
 * takes the place of what the merge asks GitHub by itself.
 */
import { readText, valueOf } from '../json-text.mjs';
import { jiraIn } from './jira-task.mjs';
import { STATES } from './steps.mjs';

/** Whether each answer means that nobody could read the state. Then the work goes on before the merge, with a notice, and nothing after it. */
const NOT_READ = Object.freeze({ known: false, 'no-record': false, 'not-used': false, 'not-of-this-project': false, 'not-read': true, damaged: true, contradictory: true });
export const isNotRead = ({ answer }) => NOT_READ[answer] !== false;

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value !== '';
const isTime = (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value);

/** The report of a command, when the verdict is one of `exits` and goes with the way the program ended. */
function reportIn({ refused, code, stdout }, command, exits) {
  if (refused) return null;
  let report = null;
  try { report = JSON.parse(stdout); } catch { return null; }
  const isIt = isObject(report) && report.command === command && report.format === 1 && Object.hasOwn(exits, report.verdict);
  return isIt && exits[report.verdict] === code && report.exitCode === code ? report : null;
}

const isEntry = (one) => isObject(one) && isText(one.id) && isText(one.state) && isTime(one.since);
const isProblem = (one) => isObject(one) && isText(one.path) && isText(one.message);
/** All of a list or nothing: an entry that is not understood could be the one that counts. */
const entriesIn = (list) => (Array.isArray(list) && list.every(isEntry) && new Set(list.map(({ id }) => id)).size === list.length
  ? list.map(({ id, state, since, cause }) => ({ id, state, since, by: isText(cause?.ref) ? cause.ref : null })) : null);

/** The tasks that a release has, or null when it does not say it. */
const keysIn = (items) => (Array.isArray(items) && items.every(isText) ? [...items] : null);

export function recordIn(printed) {
  const report = reportIn(printed, 'status', { shown: 0, findings: 1 });
  if (!report || !isTime(report.record?.fetchedAt) || !(report.record.tip === null || isText(report.record.tip))) return null;
  const [tasks, listed] = [entriesIn(report.tasks), entriesIn(report.releases)];
  if (!tasks || !listed || !Array.isArray(report.problems) || !report.problems.every(isProblem)) return null;
  const releases = listed.map((one, i) => ({ ...one, items: keysIn(report.releases[i].items) }));
  return { tip: report.record.tip, problems: report.problems.map(({ path, message }) => ({ path, message })), tasks, releases };
}

export function changeIn(printed, key) {
  const report = reportIn(printed, 'read', { shown: 0 });
  const facts = report?.tasks?.find?.((one) => one?.id === key)?.facts;
  const change = Array.isArray(facts) ? facts.find((one) => one?.fact === 'change') : null;
  if (!change || !Array.isArray(report.gaps)) return null;
  if (change.status === 'known') return ['merged', 'open'].includes(change.value) ? change.value : null;
  // There is none only when the whole list was given, and nothing in it was left out.
  const isWhole = !change.reason && !report.gaps.some((gap) => gap?.what === 'changes');
  return change.status === 'none' && isWhole ? 'none' : null;
}

const HOST = 'https://github.com';
const NOWHERE = Object.freeze({ provider: null, place: null, repository: null });

/** Null when the file does not say it. A platform that this app does not know is a place that no task of it has. */
export function placesIn(file) {
  let said = null;
  try { said = valueOf(readText(file).root); } catch { return null; }
  if (!isObject(said) || !isObject(said.forge) || !isText(said.forge.provider)) return null;
  const { provider, repository, site = HOST } = said.forge;
  if (provider !== 'github' || String(site).replace(/\/$/, '') !== HOST) return NOWHERE;
  if (!isText(repository)) return null;
  const tracker = said.tracker?.provider ?? provider;
  if (tracker === provider) return { provider, place: repository, repository };
  if (tracker !== 'jira') return NOWHERE;
  const jira = jiraIn(file);
  return jira.state === 'found' && jira.project ? { provider: tracker, place: `${jira.site}/${jira.project}`, repository } : null;
}
const isOf = ({ source }, { provider, place }) => source.provider === provider && source.place.toLowerCase() === place.toLowerCase();

const answer = (name, more = {}) => Object.freeze({ answer: name, reason: null, recorded: null, confirmed: null, change: null, problems: [], ...more });
/** For a task that no record can be about, so nothing has to be read. */
export const NOT_OF_THIS_PROJECT = answer('not-of-this-project');
export const notRead = (reason) => answer('not-read', { reason });
const REWRITTEN = Object.freeze({ path: 'emberdoor/delivery', message: 'the branch no longer has the commit that was read before' });

/** `reading` is what computer/tasks/delivery-record.mjs answers. What is wrong comes before "there is no record". */
export function judge(task, reading) {
  if (reading.state === 'not-used') return answer('not-used');
  if (reading.state !== 'read') return notRead(reading.reason ?? null);
  const places = placesIn(reading.file);
  if (!places) return notRead('delivery-file');
  if (places.place === null || !isOf(task, places)) return NOT_OF_THIS_PROJECT;
  const problems = [...(reading.rewritten ? [REWRITTEN] : []), ...reading.problems];
  if (problems.length > 0) return answer('damaged', { problems });
  const found = reading.tasks.find(({ id }) => id === task.key);
  if (!found) return answer('no-record');
  // A task gets into a release only when it is merged, and a release that was refused sends it back to the development.
  const released = reading.releases.some(({ items }) => !Array.isArray(items) || items.includes(task.key));
  const { state, since } = (found.state === 'in_release' && reading.releases.find(({ id }) => found.by === `release/${id}`)) || found;
  return answer('known', { recorded: { state, since }, ofTask: found.state, released });
}

const CONFIRMS = Object.freeze({ merged: false, open: false, none: false });
const BEFORE = Object.freeze({ merged: null, open: true, none: true });
const BEGUN = Object.freeze({ ...BEFORE, none: false });
const AFTER = Object.freeze({ merged: true, open: false, none: null });
/** Whether the word of GitHub confirms each state of the record; null where the two cannot both be right. */
const SIDES = Object.freeze({
  ...Object.fromEntries(['planned', 'in_analysis', 'analysis_ready', 'assigned', 'in_development', 'blocked', 'cancelled'].map((state) => [state, BEFORE])),
  // The plugin gets to these only from a change. "None" says that GitHub does not find it, not that it is not merged.
  ...Object.fromEntries(['in_verification', 'dev_queued', 'in_functional_test', 'mergeable'].map((state) => [state, BEGUN])),
  // A change that is open on a merged task is a new one, and says nothing of the first.
  ...Object.fromEntries(['merged', 'in_release', 'delivered'].map((state) => [state, AFTER])),
});

/** A state in which the record knows of no merge. A release has only merged work, so none of its states is one. */
export const isBeforeMerge = (state) => Object.hasOwn(SIDES, state) && SIDES[state].merged === null;
/** Those that only a change can begin. */
export const beganWithChange = (state) => Object.hasOwn(SIDES, state) && SIDES[state] === BEGUN;

/** `change` is what changeIn answers. It never fills a hole of the record: of any other answer nothing changes. */
export function confirm(found, change) {
  if (found.answer !== 'known') return found;
  const side = Object.hasOwn(SIDES, found.ofTask) ? SIDES[found.ofTask] : CONFIRMS;
  const confirmed = change === null ? false : side[change];
  return confirmed === null ? answer('contradictory', { recorded: found.recorded, change }) : Object.freeze({ ...found, confirmed, change });
}

export const factOf = ({ answer: name, recorded }) => (name === 'known' ? recorded : null);
export const isConfirmed = ({ delivery, deliveryRead, unread }) => Boolean(delivery) && !unread.includes('delivery') && deliveryRead?.answer === 'known' && deliveryRead.confirmed === true;
/**
 * GitHub names one change for each task, the newest, so while one is open an older one can be merged. It is known that nothing is
 * only when GitHub has none at all, and no release of the record ever had the task.
 */
export const isKnownNotMerged = (facts) => isConfirmed(facts) && facts.deliveryRead.change === 'none' && facts.deliveryRead.released === false;

/** A word of a later plugin is not known, so it is like one that was not read. */
export function whyNoWork({ delivery, unread }) {
  if (unread.includes('delivery') || (delivery && !Object.hasOwn(STATES, delivery.state))) return 'not-read';
  if (!delivery) return null;
  if (delivery.state === 'cancelled') return 'task-cancelled';
  return isBeforeMerge(delivery.state) ? null : 'already-merged';
}
