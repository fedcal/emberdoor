/**
 * From GitHub's answers to neutral facts: pure functions, no call. Node standard library only.
 * Everything here is hostile text. A thing whose shape is not known gives null and is left out, with a
 * count; it is never completed by a guess.
 */
import { isItemKey, isReleaseId } from '../ids.mjs';
import { isDay } from '../plain-values.mjs';

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isTime = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v) && isDay(v.slice(0, 10)) && Number.isFinite(Date.parse(v));
export const isCommit = (v) => typeof v === 'string' && /^[a-f0-9]{40,64}$/.test(v);
export const isId = (v) => Number.isSafeInteger(v) && v > 0;
const optional = (check, v) => v === null || v === undefined || check(v);
const MAX_BODY = 262_144;
const MAX_CLOSED = 50;

export const accountOf = (user) => (isId(user?.id) ? { provider: 'github', accountId: String(user.id) } : null);

export function issueOf(x) {
  if (!isObject(x) || !isId(x.number) || !['open', 'closed'].includes(x.state) || !isTime(x.created_at) || !optional(isTime, x.closed_at) || !Array.isArray(x.assignees) || !Array.isArray(x.labels)) return null;
  const labels = x.labels.map((l) => (typeof l === 'string' ? l : l?.name)).filter((l) => typeof l === 'string');
  return { key: String(x.number), title: typeof x.title === 'string' ? x.title : '', open: x.state === 'open', reason: x.state_reason ?? null, createdAt: x.created_at, closedAt: x.closed_at ?? null, assignees: x.assignees.map(accountOf).filter(Boolean), labels };
}

/** The items a change says it closes, by the keywords GitHub documents, in this repository only. */
export function closes(body, repository) {
  const text = typeof body === 'string' ? body.slice(0, MAX_BODY) : '';
  const found = [...text.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?[ \t]+(?:([\w.-]{1,100}\/[\w.-]{1,100}))?#(\d{1,9})\b/gi)]
    .filter(([, repo]) => !repo || repo.toLowerCase() === repository.toLowerCase()).map(([, , n]) => String(Number(n)));
  return [...new Set(found)].filter(isItemKey).slice(0, MAX_CLOSED);
}

export function changeOf(x, repository) {
  if (!isObject(x) || !isId(x.number) || !['open', 'closed'].includes(x.state) || !isTime(x.created_at) || !optional(isTime, x.merged_at) || !optional(isTime, x.closed_at) || !isCommit(x.head?.sha)) return null;
  if (x.merged_at && !isCommit(x.merge_commit_sha)) return null;
  const own = typeof x.head.repo?.full_name === 'string' && x.head.repo.full_name.toLowerCase() === repository.toLowerCase();
  return {
    number: x.number, createdAt: x.created_at, head: x.head.sha, branch: typeof x.head.ref === 'string' ? x.head.ref : '',
    target: typeof x.base?.ref === 'string' ? x.base.ref : null,
    merged: x.merged_at ? { commit: x.merge_commit_sha, at: x.merged_at } : null, closed: x.state === 'closed' && !x.merged_at && x.closed_at ? { at: x.closed_at } : null,
    lastAt: x.merged_at ?? x.closed_at ?? (isTime(x.updated_at) ? x.updated_at : x.created_at),
    // A stranger can write "closes #1" in a change from a fork: until somebody merges it, it moves nothing.
    counts: own || Boolean(x.merged_at), closes: closes(x.body, repository),
  };
}

/** The neutral state of an issue. A label counts when the delivery file maps it; two that disagree do not. */
function itemState({ open, reason, labels }, stateMap) {
  if (!open) return { completed: 'done', not_planned: 'cancelled', duplicate: 'cancelled' }[reason] ?? 'unmapped';
  const mapped = [...new Set(labels.filter((l) => Object.hasOwn(stateMap, l)).map((l) => stateMap[l]))];
  if (mapped.length > 1) return 'unmapped';
  return mapped[0] ?? 'ready';
}

/**
 * The history of an item from its events, or null when it does not end where the item is now (events are
 * missing, or of a kind this version does not know): then only the present is known, not since when.
 */
export function itemHistory(issue, events, stateMap) {
  const ref = `item/${issue.key}`;
  let now = { open: true, reason: null, labels: [], assignees: [] };
  const facts = [{ state: 'planned', assignee: null, at: issue.createdAt, ref }];
  const same = (a, b) => a?.accountId === b?.accountId;
  for (const e of events) {
    if (!isObject(e) || !isTime(e.created_at)) continue;
    const who = accountOf(e.assignee);
    const label = e.label?.name;
    if (e.event === 'assigned' && who) now = { ...now, assignees: [...now.assignees.filter((a) => !same(a, who)), who] };
    else if (e.event === 'unassigned' && who) now = { ...now, assignees: now.assignees.filter((a) => !same(a, who)) };
    else if (e.event === 'labeled') now = { ...now, labels: [...new Set([...now.labels, label])] };
    else if (e.event === 'unlabeled') now = { ...now, labels: now.labels.filter((l) => l !== label) };
    else if (e.event === 'closed') now = { ...now, open: false, reason: e.state_reason ?? issue.reason };
    else if (e.event === 'reopened') now = { ...now, open: true, reason: null };
    else continue;
    const fact = { state: itemState(now, stateMap), assignee: now.assignees[0] ?? null, at: e.created_at, ref };
    const last = facts.at(-1);
    // An open item nobody took is planned, whatever happened to its labels.
    const state = fact.state === 'ready' && !fact.assignee ? 'planned' : fact.state;
    if (state !== last.state || !same(fact.assignee, last.assignee)) facts.push({ ...fact, state });
  }
  const ends = now.open === issue.open && now.assignees.length === issue.assignees.length && now.assignees.every((a) => issue.assignees.some((b) => same(a, b)))
    && itemState(now, stateMap) === itemState(issue, stateMap);
  return ends ? facts : null;
}

const FAILED = ['failure', 'timed_out', 'startup_failure', 'error'];
/** Checks and the older statuses on one commit as { id, at, result }, or null. */
export function checkOf(x) {
  if (!isObject(x) || !isId(x.id)) return null;
  if (typeof x.state === 'string') return isTime(x.created_at) ? { id: `status/${x.id}`, at: x.created_at, result: x.state === 'success' ? 'passed' : x.state === 'pending' ? 'running' : FAILED.includes(x.state) ? 'failed' : 'other' } : null;
  if (x.status !== 'completed') return { id: `check/${x.id}`, at: isTime(x.started_at) ? x.started_at : null, result: 'running' };
  const result = x.conclusion === 'success' ? 'passed' : x.conclusion === 'skipped' ? 'skipped' : FAILED.includes(x.conclusion) ? 'failed' : 'other';
  return { id: `check/${x.id}`, at: isTime(x.completed_at) ? x.completed_at : null, result };
}

/** A check says passed or failed and never how many tests ran, so only a failure is a result here. */
export const testsFrom = (checks, commit) => checks.filter((c) => c.at && c.result !== 'running').map((c) => ({
  // Each one is a kind of its own: two with one name must not hide each other's failure.
  kind: c.id.replace('/', '-'), status: c.result === 'failed' ? 'fail' : 'could-not-measure', ran: 0, skipped: 0, commit, at: c.at, ref: c.id,
}));

export function releaseOf(x) {
  if (!isObject(x) || x.draft !== false || !isTime(x.published_at) || !isReleaseId(x.tag_name)) return null;
  return { id: x.tag_name, publishedAt: x.published_at, prerelease: x.prerelease === true };
}

export function deploymentOf(x) {
  if (!isObject(x) || !isId(x.id) || !isCommit(x.sha) || typeof x.environment !== 'string' || !isTime(x.created_at)) return null;
  return { id: x.id, commit: x.sha, environment: x.environment, createdAt: x.created_at };
}

const DEPLOYED = { success: 'succeeded', failure: 'failed', error: 'failed', inactive: 'replaced', in_progress: 'started', queued: 'started', pending: 'started', waiting: 'waiting' };
/** The last thing the platform says about a deployment, or null. */
export function statusOf(list) {
  const known = list.filter((s) => isObject(s) && isId(s.id) && isTime(s.created_at) && Object.hasOwn(DEPLOYED, s.state));
  const last = known.reduce((best, s) => (!best || s.created_at > best.created_at || (s.created_at === best.created_at && s.id > best.id) ? s : best), null);
  return last ? { status: DEPLOYED[last.state], at: last.created_at } : null;
}
