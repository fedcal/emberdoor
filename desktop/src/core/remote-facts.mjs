/**
 * What the answers of the platform say, and no more than that. An answer in another form is `unreadable`, never
 * half read. No order is taken for granted: none is promised. What goes into another question, a number or a
 * commit, is checked here.
 */
import { partState } from './remote-answer.mjs';
import { LATEST } from './remote-paths.mjs';

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value !== '';
const isId = (value) => Number.isSafeInteger(value) && value > 0;
const isCommit = (value) => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
const isTime = (value) => isText(value) && !Number.isNaN(Date.parse(value));
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const isListOf = (good) => (value) => Array.isArray(value) && value.every((one) => isRecord(one) && good(one));

/** The state of a part and what was read, or null: an answer that is not `good` counts as unreadable. */
function open(answer, good) {
  const state = partState(answer);
  if (state !== 'read') return { state, body: null };
  return good(answer.body) ? { state, body: answer.body } : { state: 'unreadable', body: null };
}

/** The name that the repository has now, or null. `pattern` is the one for a name that a project can give. */
export const repositoryIn = (answer, pattern) => (isRecord(answer.body) && isText(answer.body.full_name) && pattern.test(answer.body.full_name) ? answer.body.full_name : null);

/** Drafts and previews are left out by the platform. `missing` is no release, for a repository that was read. */
export function releaseOf(answer) {
  const { state, body } = open(answer, (one) => isRecord(one) && isText(one.tag_name) && isTime(one.published_at));
  return { state: answer.missing ? 'none' : state, version: body?.tag_name ?? null, at: body?.published_at ?? null };
}

/** `(commit) => version`: a tag on that very commit. With several, the one of the release; else none is chosen. */
export function versionsOf(answer, release) {
  const { body } = open(answer, isListOf((tag) => isText(tag.name) && isCommit(tag.commit?.sha)));
  const tags = Map.groupBy(body ?? [], ({ commit }) => commit.sha);
  return (commit) => {
    const names = (tags.get(commit) ?? []).map(({ name }) => name);
    if (names.length === 1) return names[0];
    return names.includes(release.version) ? release.version : null;
  };
}

const newestFirst = (one, other) => Date.parse(other.created_at) - Date.parse(one.created_at) || other.id - one.id;

/** The deployments under exactly this name, the newest first. `cut` when there can be older ones. */
export function deploymentsOf(answer, name) {
  const { state, body } = open(answer, isListOf((one) => isId(one.id) && isCommit(one.sha) && isTime(one.created_at) && isText(one.environment)));
  if (body === null) return { state, list: [], cut: false };
  const list = body.filter(({ environment }) => environment === name).toSorted(newestFirst);
  return { state: list.length > 0 ? 'read' : 'none', list, cut: body.length >= LATEST };
}

/**
 * How a deployment went: `kind` is `succeeded`, `other`, or `unclear`. The platform turns one that succeeded to
 * `inactive` when it is replaced or taken down, and forgets old states after 90 days: an `inactive` alone does not say which it was.
 */
export function resultOf(answer, deployment) {
  const { state, body } = open(answer, isListOf((one) => isId(one.id) && isText(one.state) && isTime(one.created_at)));
  if (body === null) return { state };
  const [newest, ...older] = body.toSorted(newestFirst);
  if (!newest) return { state, kind: 'other', word: 'unknown', at: deployment.created_at };
  if (newest.state === 'success') return { state, kind: 'succeeded', inactive: false, at: newest.created_at };
  if (newest.state !== 'inactive') return { state, kind: 'other', word: newest.state, at: newest.created_at };
  const success = older.find((one) => one.state === 'success');
  return success ? { state, kind: 'succeeded', inactive: true, at: success.created_at } : { state, kind: 'unclear' };
}

const NO_CHECKS = Object.freeze({ passed: 0, failed: 0, running: 0, skipped: 0, unclear: 0 });
const CONCLUSIONS = { success: 'passed', neutral: 'passed', skipped: 'skipped', failure: 'failed', timed_out: 'failed', startup_failure: 'failed' };
const GOING = ['queued', 'in_progress', 'waiting', 'requested', 'pending'];
const STATUSES = { success: 'passed', failure: 'failed', error: 'failed', pending: 'running' };
const wordIn = (table, key) => (typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : 'unclear');

function wordOf({ status, conclusion }) {
  if (GOING.includes(status)) return 'running';
  return status === 'completed' ? wordIn(CONCLUSIONS, conclusion) : 'unclear';
}

/** All the checks on a commit, of both kinds that the platform has. Those it counts and did not give are `unclear`. */
export function checksOf(runs, combined) {
  const isWhole = (list) => (one) => isRecord(one) && isCount(one.total_count) && isListOf(() => true)(one[list]);
  const [made, told] = [open(runs, isWhole('check_runs')), open(combined, isWhole('statuses'))];
  const failed = [made, told].find(({ body }) => body === null);
  if (failed) return { state: failed.state, result: null, ...NO_CHECKS };
  const words = [...made.body.check_runs.map(wordOf), ...told.body.statuses.map(({ state }) => wordIn(STATUSES, state))];
  const missing = Math.max(0, made.body.total_count - made.body.check_runs.length) + Math.max(0, told.body.total_count - told.body.statuses.length);
  const count = (word) => words.filter((one) => one === word).length;
  const counts = { passed: count('passed'), failed: count('failed'), running: count('running'), skipped: count('skipped'), unclear: count('unclear') + missing };
  const result = ['failed', 'running', 'unclear', 'passed', 'skipped'].find((word) => counts[word] > 0) ?? null;
  return { state: result ? 'read' : 'none', result, ...counts };
}

/** The runs that wait. `cut` when the platform counts more than it gave. */
export function runsOf(answer) {
  const { state, body } = open(answer, (one) => isRecord(one) && isCount(one.total_count) && isListOf((run) => isId(run.id) && isCommit(run.head_sha) && isTime(run.run_started_at))(one.workflow_runs));
  if (body === null) return { state, runs: [], cut: false };
  return { state: body.total_count + body.workflow_runs.length > 0 ? 'read' : 'none', runs: body.workflow_runs.slice(0, LATEST), cut: body.total_count > Math.min(body.workflow_runs.length, LATEST) };
}

function reasonOf({ reviewers, wait_timer: timer }) {
  if (Array.isArray(reviewers) && reviewers.length > 0) return 'review';
  return Number.isFinite(timer) && timer > 0 ? 'timer' : 'other';
}

/** What waits in one run, or null when that could not be read. `mine` is what the platform says of this person, or null. */
export function itemsOf(answer, run, { idOf, versionOf }) {
  const { body } = open(answer, isListOf((one) => isId(one.environment?.id) && isText(one.environment.name)));
  return body && body.map((one) => ({
    id: `${run.id}-${one.environment.id}`, environment: idOf(one.environment.name), name: one.environment.name,
    version: versionOf(run.head_sha), commit: run.head_sha, startedAt: run.run_started_at,
    reason: reasonOf(one), mine: typeof one.current_user_can_approve === 'boolean' ? one.current_user_can_approve : null,
  }));
}
