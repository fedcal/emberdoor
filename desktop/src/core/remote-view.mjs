/**
 * What the pages may say of what a platform answered (state `remote`, src/parts/remote). Nothing here is a guess: what
 * the platform did not say stays "not read", and an empty list is "nothing" only when the whole of it was read.
 */
import { isSameName } from './remote-paths.mjs';

const SHORT = 7;
/** The states of a deployment that the app has a word for. Any other is the platform's own, and is shown as it is. */
const TRYING = Object.freeze(['queued', 'pending', 'in_progress', 'waiting']);
const FAILED = Object.freeze(['failure', 'error']);
export const LATER_WORDS = Object.freeze([...TRYING, ...FAILED, 'unknown']);
export const RESULTS = Object.freeze(['passed', 'failed', 'running', 'skipped', 'unclear']);

/** What was deployed, by its version, or by the commit when it has none. */
export const whatOf = ({ version, commit }) => (version ? { version } : { commit: commit.slice(0, SHORT) });

const isAnswer = (remote) => remote?.state === 'read';
/** Whether a reading is of what the delivery file says now: the same platform, repository and environments, each under the name that was read. */
function isOf(delivery, { state, platform, repository, asked, environments }) {
  if (delivery?.state !== 'found' || delivery.platform !== platform || !isSameName(delivery.repository, asked ?? repository)) return false;
  if (state !== 'read') return true;
  const isThere = ({ id, remoteName }) => environments.some((one) => one.id === id && isSameName(one.name, remoteName));
  return delivery.environments.length === environments.length && delivery.environments.every(isThere);
}
/**
 * The reading that a page may show or count, null when there is none. The file can change after it, by the form or by another
 * program: then it is of something else. Nobody looks at the state `remote` without asking here.
 */
export const readingOf = ({ delivery, remote }) => (remote && isOf(delivery, remote) ? remote : null);
/** There was a reading, and the file has changed since. */
export const isOutdated = ({ delivery, remote }) => Boolean(remote) && !isOf(delivery, remote);
/** Only a review waits for a person. A timer, or another rule of the platform, does not. */
const forPerson = ({ reason }) => reason === 'review';
/** What holds it: this person, another one, somebody that the platform does not name, a timer, or another rule. */
export function turnOf(item) {
  if (!forPerson(item)) return item.reason === 'timer' ? 'timer' : 'other';
  return item.mine === null ? 'unknown' : item.mine ? 'mine' : 'not-mine';
}
export const environmentIn = (remote, id) => (isAnswer(remote) ? remote.environments.find((one) => one.id === id) ?? null : null);

/** What is held on the platform, what this person may decide first. */
export function heldIn(remote) {
  const items = isAnswer(remote) ? remote.waiting?.items ?? [] : [];
  const mine = items.filter((item) => forPerson(item) && item.mine === true);
  return { mine, others: items.filter((item) => !mine.includes(item)) };
}

/** `yours`, `held` for what waits and is not known to be this person's, `nothing`, or `unknown`. */
export function decisionsIn(remote) {
  if (!isAnswer(remote)) return 'unknown';
  const { mine, others } = heldIn(remote);
  if (mine.length > 0) return 'yours';
  if (others.some(forPerson)) return 'held';
  const { state, more } = remote.waiting ?? {};
  return ['read', 'none'].includes(state) && !more ? 'nothing' : 'unknown';
}

/** The step of one environment on the line: how it looks, and which words with which deployment. */
export function stepOf(remote, id) {
  const environment = environmentIn(remote, id);
  if (!environment) return { state: 'blind', say: 'unread', of: null };
  const { mine, others } = heldIn(remote);
  const here = (items) => items.find((item) => item.environments.includes(id) && forPerson(item));
  if (here(mine)) return { state: 'wait', say: 'yours', of: here(mine) };
  if (here(others)) return { state: 'run', say: 'held', of: here(others) };
  const { last, later, state, more } = environment;
  if (later && FAILED.includes(later.state)) return { state: 'stop', say: 'failed', of: later };
  if (later && TRYING.includes(later.state)) return { state: 'run', say: 'trying', of: later };
  if (last) return last.inactive ? { state: 'blind', say: 'replaced', of: last } : { state: 'done', say: 'deployed', of: last };
  if (state === 'none') return { state: more ? 'blind' : 'todo', say: more ? 'unknown' : 'none', of: null };
  return { state: 'blind', say: state === 'read' ? 'unknown' : 'unread', of: null };
}

/** `[result, how many]` for the results that there are. */
export const countsOf = (checks) => RESULTS.map((result) => [result, checks[result]]).filter(([, count]) => count > 0);

/** The platforms that the app can ask. Of the others it only opens the pages. */
const ASKED = Object.freeze(['GitHub']);
export const canBeAsked = (delivery) => delivery?.state === 'found' && ASKED.includes(delivery.platform);
