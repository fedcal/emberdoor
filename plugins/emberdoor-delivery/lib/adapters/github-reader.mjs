/**
 * What GitHub shows now of a repository, read only: items, changes, checks, releases, deployments.
 * Node standard library only. Only reads: every call is a GET of data/operations.json's read operations.
 *
 *   createReader({ repository, stateMap, client }) -> { read(key, { items }) } -> a snapshot, in neutral words
 *   (`items: false` when the project's items live on another platform, so issues here are not its tasks):
 *     { problem, absent, private, gaps[], tasks[], releases[], environments[]|null }
 *   gap = { what, reason, failed }   `failed`: it was asked and not given. Otherwise it is a limit of this
 *                                    reader, or something the repository does not have
 *
 * It looks closely at a few subjects only (LIMITS below), because each one costs up to four calls and a
 * run has a limit. Of the others it says that it did not.
 */
import { approvalOf } from './github.mjs';
import { changeOf, checkOf, deploymentOf, isCommit, isObject, issueOf, itemHistory, releaseOf, statusOf, testsFrom } from './github-facts.mjs';
import { isItemKey, isReleaseId } from '../ids.mjs';
import { sentenceOf } from '../messages.mjs';

export const LIMITS = Object.freeze({ size: 50, pages: 4, events: 2, checks: 2, commits: 3, closeTasks: 10, closeReleases: 3, environments: 10 });
const SHAPE = 'the platform answered in a shape this version does not know';
const NOT_FOUND = 'the platform has none, or this credential may not see it';
const DELETED = 'the platform gives none: either none ran, or it no longer keeps them';

const later = (a, b) => (b > a ? b : a);
const earlier = (a, b) => (b < a ? b : a);

/** The calls, each asked once in a run. `list` reads page after page and says when it stopped early. */
function asker(repository, client) {
  const base = `/repos/${repository.split('/').map(encodeURIComponent).join('/')}`;
  const kept = new Map();
  const one = async (operation, path) => {
    if (!kept.has(path)) kept.set(path, await client.request(operation, `${base}${path}`));
    const r = kept.get(path);
    if (r.status === 'ok') return { data: r.data, reason: null, absent: false };
    return { data: null, reason: sentenceOf(r.reason) ?? NOT_FOUND, absent: r.status === 'not-found' };
  };
  const list = async (operation, path, { pages = LIMITS.pages, pick = (d) => d } = {}) => {
    let items = [];
    for (let n = 1; n <= pages; n += 1) {
      const r = await one(operation, `${path}${path.includes('?') ? '&' : '?'}per_page=${LIMITS.size}&page=${n}`);
      if (r.reason) return { items, more: false, reason: r.reason };
      const got = isObject(r.data) || Array.isArray(r.data) ? pick(r.data) : null;
      if (!Array.isArray(got)) return { items, more: false, reason: SHAPE };
      items = [...items, ...got];
      if (got.length < LIMITS.size) return { items, more: false, reason: null };
    }
    return { items, more: true, reason: null };
  };
  return { one, list };
}

/** A list turned into neutral entries. What cannot be read is counted, and a repeated entry kept once. */
function entries(answer, what, parse, id, gaps, noted = () => true) {
  const read = answer.items.map((x) => [x, parse(x)]);
  const odd = read.filter(([x, e]) => !e && noted(x)).length;
  if (answer.reason) gaps.push({ what, reason: answer.reason, failed: true });
  if (answer.more) gaps.push({ what, reason: `reading stopped after the ${answer.items.length} that changed last${what === 'tasks' ? ', items and changes together' : ''}; there are more`, failed: false });
  if (odd) gaps.push({ what, reason: `${odd} left out: a name or a shape this version cannot use`, failed: false });
  return [...new Map(read.filter(([, e]) => e).map(([, e]) => [id(e), e])).values()];
}

export function createReader({ repository, stateMap, client }) {
  const ask = asker(repository, client);

  /** Checks and older statuses of one commit, counted: the last attempt of each. The site counts every attempt, and a skipped one as passed. */
  async function checksOf(commit) {
    const runs = await ask.list('task.read', `/commits/${commit}/check-runs?filter=latest`, { pages: LIMITS.checks, pick: (d) => d.check_runs });
    const old = await ask.list('task.read', `/commits/${commit}/status`, { pages: 1, pick: (d) => d.statuses });
    const failed = runs.reason ?? old.reason;
    if (failed) return { list: [], count: null, reason: failed, failed: true };
    const list = [...runs.items, ...old.items].map(checkOf);
    if (list.includes(null)) return { list: [], count: null, reason: SHAPE, failed: true };
    if (!list.length) return { list, count: null, reason: DELETED, failed: false };
    const count = { passed: 0, failed: 0, skipped: 0, running: 0, other: 0 };
    for (const c of list) count[c.result] += 1;
    return { list, count, reason: runs.more || old.more ? 'there are more than were read' : null, failed: false };
  }

  /** One item and the change that counts for it, as neutral facts. */
  async function lookClosely(task, gaps) {
    const events = await ask.list('task.read', `/issues/${task.key}/timeline`, { pages: LIMITS.events });
    const history = events.reason || events.more ? null : itemHistory(task.issue, events.items, stateMap);
    if (events.reason) gaps.push({ what: `history of ${task.key}`, reason: events.reason, failed: true });
    const { change } = task;
    if (!change) return { ...task, close: true, why: history ? null : HISTORY, facts: history && factsOf(task, history, null, []) };
    const commit = await ask.one('task.read', `/git/commits/${change.head}`);
    const checks = await checksOf(change.head);
    if (checks.failed) gaps.push({ what: `checks of ${task.key}`, reason: checks.reason, failed: true });
    const said = commit.data?.committer?.date;
    // The author's clock wrote this time: it is held between the start of the change and its last move.
    const at = typeof said === 'string' && !Number.isNaN(Date.parse(said)) ? earlier(later(said, change.createdAt), change.lastAt) : change.createdAt;
    const facts = history && factsOf(task, history, { ...change, at }, testsFrom(checks.list, change.head));
    return { ...task, close: true, why: history ? null : HISTORY, checks: { count: checks.count, reason: checks.reason }, facts };
  }
  const HISTORY = 'its history on the platform is not complete, or not one this version can follow';

  function factsOf(task, items, change, tests) {
    const facts = { id: task.key, project: null, items, branches: [], changes: [], candidates: [], tests, deployments: [], observations: [] };
    if (!change) return facts;
    const ref = `change/${change.number}`;
    const named = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(change.branch);
    return {
      ...facts, // The app writes an analysis on a branch of this name, and work on another one.
      branches: [{ at: change.createdAt, ref: named ? `branch/${change.branch}` : ref, ...(change.branch === `analysis/${task.key}` ? { analysis: true } : {}) }],
      changes: [{ at: change.createdAt, ref, heads: [{ commit: change.head, at: change.at }], bases: [], merged: change.merged, closed: change.closed, ...(change.target ? { targets: [{ branch: change.target, at: change.createdAt }] } : {}) }],
    };
  }

  /** The commit a tag names, through an annotated tag when there is one. */
  async function commitOf(tag) {
    let r = await ask.one('release.read', `/git/ref/tags/${encodeURIComponent(tag)}`);
    if (r.data?.object?.type === 'tag' && isCommit(r.data.object.sha)) r = await ask.one('release.read', `/git/tags/${r.data.object.sha}`);
    const sha = r.data?.object?.type === 'commit' && isCommit(r.data.object.sha) ? r.data.object.sha : null;
    if (!sha) return { reason: r.reason ?? SHAPE };
    const c = await ask.one('release.read', `/git/commits/${sha}`);
    return isCommit(c.data?.tree?.sha) ? { commit: sha, tree: c.data.tree.sha } : { reason: c.reason ?? SHAPE };
  }

  /** The commits a release adds to the one before it. */
  async function commitsOf(release, previous) {
    if (!previous) return { set: null, reason: 'there is no earlier release among those read to compare it with' };
    const range = `${encodeURIComponent(previous.id)}...${encodeURIComponent(release.id)}`;
    const r = await ask.list('release.read', `/compare/${range}`, { pages: LIMITS.commits, pick: (d) => d.commits });
    if (r.reason || r.more) return { set: null, reason: r.reason ?? 'it holds more commits than were read', failed: Boolean(r.reason) };
    return { set: new Set(r.items.map((c) => c?.sha)), reason: null };
  }

  /** The last deployment of each environment, and those of the releases looked at. */
  async function deploymentsOf(gaps) {
    const all = entries(await ask.list('release.read', '/deployments', { pages: 2 }), 'deployments', deploymentOf, (d) => d.id, gaps);
    const failed = gaps.some((g) => g.what === 'deployments' && g.failed);
    const statuses = new Map();
    const withStatus = async (d) => {
      if (!statuses.has(d.id)) {
        const r = await ask.list('release.read', `/deployments/${d.id}/statuses`, { pages: 1 });
        if (r.reason) gaps.push({ what: `deployment ${d.id}`, reason: r.reason, failed: true });
        statuses.set(d.id, r.reason ? null : statusOf(r.items));
      }
      const s = statuses.get(d.id);
      return { ref: `deployment/${d.id}`, commit: d.commit, environment: d.environment, status: s?.status ?? 'not-known', at: s?.at ?? d.createdAt };
    };
    const lastIn = (name) => all.filter((d) => d.environment === name).reduce((b, d) => (!b || d.createdAt > b.createdAt || (d.createdAt === b.createdAt && d.id > b.id) ? d : b), null);
    return { failed, withStatus, lastIn, of: (commit) => all.filter((d) => d.commit === commit) };
  }

  async function environmentsOf(deployments, gaps) {
    const r = await ask.list('environment.read', '/environments', { pages: 1, pick: (d) => d.environments });
    if (r.reason) { gaps.push({ what: 'environments', reason: r.reason, failed: true }); return null; }
    const named = r.items.filter((e) => typeof e?.name === 'string');
    if (!named.length) gaps.push({ what: 'environments', reason: 'the repository has no environment on the platform, so where a release runs is not known', failed: false });
    if (named.length > LIMITS.environments) gaps.push({ what: 'environments', reason: `only the first ${LIMITS.environments} of ${named.length} were looked at`, failed: false });
    const out = [];
    for (const e of named.slice(0, LIMITS.environments)) {
      const last = deployments.lastIn(e.name);
      out.push({ name: e.name, approval: approvalOf(e), deployment: last ? await deployments.withStatus(last) : null, reason: deployments.failed ? 'the deployments were not given' : null });
    }
    return out;
  }

  /** One release: its commit, the commits it adds, and where its commit was deployed. */
  async function releaseClosely(release, previous, deployments, gaps) {
    const c = await commitOf(release.id);
    if (c.reason) gaps.push({ what: `release ${release.id}`, reason: c.reason, failed: true });
    const added = await commitsOf(release, previous);
    if (added.failed) gaps.push({ what: `content of ${release.id}`, reason: added.reason, failed: true });
    const where = [];
    if (c.commit && !deployments.failed) for (const d of deployments.of(c.commit).slice(0, LIMITS.environments)) where.push(await deployments.withStatus(d));
    return { ...release, close: true, commit: c.commit ?? null, tree: c.tree ?? null, added, deployments: deployments.failed || !c.commit ? null : where };
  }

  /** The items, each with the change that counts for it: the one merged last, or the one open last. */
  function tasksFrom(issues, changes, changesFailed) {
    return issues.map((issue) => {
      const mine = changes.filter((c) => c.closes.includes(issue.key));
      const counting = mine.filter((c) => c.counts && !c.closed);
      const change = counting.reduce((b, c) => (!b || c.createdAt > b.createdAt || (c.createdAt === b.createdAt && c.number > b.number) ? c : b), null);
      const strangers = mine.filter((c) => !c.counts).length;
      const changeReason = changesFailed ? 'the changes were not given' : strangers ? `${strangers} from a fork, which count only when merged` : null;
      return { key: issue.key, title: issue.title, issue, open: issue.open, closedAs: issue.reason, createdAt: issue.createdAt, closedAt: issue.closedAt, assignee: issue.assignees[0] ?? null, change, changeKnown: !changesFailed, changeReason, close: false, checks: null, facts: null, why: null };
    });
  }

  /** Which tasks are worth the calls: the asked one, then those somebody works on, the newest change first. */
  const order = (tasks) => [...tasks].sort((a, b) => Number(Boolean(b.change)) - Number(Boolean(a.change)) || Number(Boolean(b.assignee)) - Number(Boolean(a.assignee))
    || Number(!b.open) - Number(!a.open) || Number(b.key) - Number(a.key));
  /** Open, nobody on it, no change and no label that means something: the list says it all. */
  const plain = (t) => t.open && !t.assignee && !t.change && !t.issue.labels.some((l) => Object.hasOwn(stateMap, l));

  async function readTasks(key, gaps) {
    const isPull = (x) => isObject(x) && x.pull_request !== undefined;
    const answer = key === null ? await ask.list('task.read', '/issues?state=all&sort=updated&direction=desc') : await (async () => {
      const r = await ask.one('task.read', `/issues/${key}`);
      return { items: r.data ? [r.data] : [], more: false, reason: r.absent ? null : r.reason };
    })();
    const issues = entries(answer, 'tasks', (x) => (isPull(x) ? null : issueOf(x)), (i) => i.key, gaps, (x) => !isPull(x));
    if (key !== null && !issues.length) return { tasks: [], changes: [] };
    const pulls = await ask.list('task.read', '/pulls?state=all&sort=updated&direction=desc');
    const changes = entries(pulls, 'changes', (x) => changeOf(x, repository), (c) => c.number, gaps);
    const tasks = tasksFrom(issues, changes, Boolean(pulls.reason));
    const chosen = new Set(order(tasks.filter((t) => !plain(t))).slice(0, LIMITS.closeTasks).map((t) => t.key));
    const out = [];
    for (const t of tasks) {
      if (plain(t)) out.push({ ...t, close: true, facts: factsOf(t, [{ state: 'planned', assignee: null, at: t.createdAt, ref: `item/${t.key}` }], null, []) });
      else out.push(chosen.has(t.key) ? await lookClosely(t, gaps) : t);
    }
    return { tasks: out, changes };
  }

  async function readReleases(key, tasks, gaps) {
    const list = entries(await ask.list('release.read', '/releases', { pages: 2 }), 'releases', releaseOf, (r) => r.id, gaps, (x) => x?.draft !== true)
      .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0));
    const deployments = await deploymentsOf(gaps);
    const wanted = key === null ? list.slice(0, LIMITS.closeReleases) : list.filter((r) => r.id === key);
    // For one item: the first releases published after its change was merged, one of which should hold it.
    const merged = key !== null && !wanted.length ? tasks[0]?.change?.merged?.at : null;
    if (merged) wanted.push(...list.filter((r) => r.publishedAt >= merged).slice(-LIMITS.closeReleases));
    const out = [];
    for (const r of list) out.push({ ...r, newest: r === list[0], ...(wanted.includes(r) ? await releaseClosely(r, list[list.indexOf(r) + 1], deployments, gaps) : { close: false }) });
    return { releases: out, deployments };
  }

  return {
    async read(key = null, { items = true } = {}) {
      const none = (problem, more = {}) => ({ problem, absent: false, private: null, gaps: [], tasks: [], releases: [], environments: null, changes: [], changesReason: null, ...more });
      const repo = await ask.one('repository.read', '');
      if (repo.reason) return none(repo.absent ? 'the repository was not found, or this credential may not see it' : repo.reason);
      if (typeof repo.data?.full_name !== 'string' || typeof repo.data.private !== 'boolean') return none(SHAPE);
      if (repo.data.full_name.toLowerCase() !== repository.toLowerCase()) return none('the repository has another name now: write the new one');
      const gaps = [];
      const number = items && key !== null && /^\d{1,9}$/.test(key);
      const { tasks, changes } = (key === null && items) || number ? await readTasks(key, gaps) : { tasks: [], changes: [] };
      const askReleases = key === null || !tasks.length || Boolean(tasks[0].change?.merged);
      const { releases, deployments } = askReleases ? await readReleases(key, tasks, gaps) : { releases: [], deployments: null };
      // A release names its items through the changes, so for one release the changes are read too.
      const forItems = items && key !== null && !tasks.length && releases.some((r) => r.id === key)
        ? entries(await ask.list('task.read', '/pulls?state=all&sort=updated&direction=desc'), 'changes', (x) => changeOf(x, repository), (c) => c.number, gaps) : changes;
      const changesReason = !items ? 'the items of this project are on another platform' : gaps.find((g) => g.what === 'changes' && (g.failed || /there are more/.test(g.reason)))?.reason ?? null;
      const environments = key === null ? await environmentsOf(deployments, gaps) : null;
      const absent = key !== null && !(isItemKey(key) && tasks.length) && !(isReleaseId(key) && releases.some((r) => r.id === key));
      return { problem: null, absent, private: repo.data.private, gaps, tasks, releases, environments, changes: forItems, changesReason };
    },
  };
}
