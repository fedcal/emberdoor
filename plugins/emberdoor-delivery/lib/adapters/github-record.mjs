/**
 * The adapter that fills the record from GitHub: the history of a task and of a release as the neutral facts of lib/facts.mjs.
 * Node standard library only. It only reads, and its client can do nothing else: it writes no check on a commit.
 *
 *   create({ tenant, client, kernel, now }) -> { readTask, readRelease, runRef }
 *
 * The engine computes every recorded step again at each run, so the same past has to come out every time. That is why this does not
 * use the present state that lib/adapters/github-reader.mjs shows: it reads each push, each attempt of a check and each event, with
 * the time that the platform gives. What it cannot read whole is `could-not-measure`, and never a shorter history.
 *
 * NOT KNOWN from GitHub, and never guessed:
 *   - how many tests ran in a check: lib/adapters/github-history.mjs says how a pipeline can tell
 *   - which build this is, by digest. A candidate is a commit whose checks are good, with no digests, so nothing that was deployed
 *     can be said to be it: a task waits before an environment of development, and a release at `cut`
 *   - who approved a deployment and when: the review of a run has no time
 *   - that the branch it goes into has moved on since the checks ran. The rule "Require branches to be up to date before merging" of
 *     the platform holds that
 *   - a link between an item and a change that was made by hand and not with a word in the change, and an earlier target of a change
 */
import { isReleaseId } from '../ids.mjs';
import { loadPlatforms } from '../data.mjs';
import { changeOf, deploymentOf, isCommit, isId, isObject, isTime, issueOf, itemHistory, releaseOf } from './github-facts.mjs';
import { checksOf, commitBefore, deploymentSteps, headsOf, mentionsIn } from './github-history.mjs';
import { readAnalysis } from './github-analysis.mjs';
import { Unknown, createAsk, unknown } from './github-ask.mjs';

export { BASE_URL, PUBLIC_HOST, headers, isCredential } from './github.mjs';
export { createGhSend as createSend } from './github-cli.mjs';
/** The client of this adapter refuses anything but GET. */
export const READ_ONLY = true;

const PAGE = 100;
const MOST = Object.freeze({ changes: 20, heads: 25, deployments: 10, workflows: 30, attempts: 10 });
const NOT_FOUND = Object.freeze({ status: 'not-found' });
const shape = () => unknown('answer-shape');
const same = (a, b) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase();

export function create({ tenant, client, kernel, now = null }) {
  const { repository } = tenant.forge;
  const ask = createAsk({ repository, client });

  /** The items of the project have to be the issues of this repository: a number of another place is another item. */
  function itemsAreHere() {
    const { provider = 'github', project = null } = tenant.tracker ?? {};
    if (provider !== 'github') unknown('items-on-another-platform', { tracker: loadPlatforms().tracker[provider]?.name ?? provider });
    if (project !== null && !same(project, repository)) unknown('items-in-another-repository');
  }

  /** A list that comes with its own count: when the two differ, a part is missing. */
  async function counted(path, field, what) {
    let total = null;
    const list = await ask.list('task.read', path, what, { pick: (d) => { total = d.total_count; return d[field]; } });
    return list.length === total ? list : unknown('facts-not-whole', { what });
  }

  /** Each run of a workflow on the commit, with the jobs of every attempt and the conclusion of each earlier one. */
  async function workflowsOn(commit) {
    const what = `runs of the pipelines on ${commit}`;
    const found = await counted(`/actions/runs?head_sha=${commit}`, 'workflow_runs', what);
    if (found.length > MOST.workflows) unknown('facts-not-whole', { what });
    const workflows = [];
    for (const run of found) {
      if (!isId(run?.id) || !isId(run.run_attempt) || run.head_sha !== commit) shape();
      if (run.run_attempt > MOST.attempts) unknown('facts-not-whole', { what: `attempts of run ${run.id}` });
      const jobs = await counted(`/actions/runs/${run.id}/jobs?filter=all`, 'jobs', `jobs of run ${run.id}`);
      const earlier = [];
      for (let n = 1; n < run.run_attempt; n += 1) earlier.push(await ask.one('task.read', `/actions/runs/${run.id}/attempts/${n}`));
      workflows.push({ run, jobs, earlier });
    }
    return workflows;
  }

  const checked = new Map();
  /** What the platform says of one commit, and the candidate that it makes. */
  function commitClosely(commit) {
    if (!checked.has(commit)) checked.set(commit, (async () => {
      const at = `/commits/${commit}`;
      // The pipelines first: one that says it has ended then has all its jobs in the lists that are read after it.
      const suites = await counted(`${at}/check-suites`, 'check_suites', `checks on ${commit}`);
      const workflows = await workflowsOn(commit);
      const runs = await counted(`${at}/check-runs?filter=all`, 'check_runs', `checks on ${commit}`);
      const statuses = await ask.list('task.read', `${at}/statuses`, `statuses on ${commit}`);
      const { tests, history } = checksOf({ runs, suites, workflows, statuses }, commit) ?? shape();
      if (!history.length) return { tests, candidates: [] };
      const tree = (await ask.one('task.read', `/git/commits/${commit}`))?.tree?.sha;
      const built = { commit, tree: isCommit(tree) ? tree : shape(), digests: [] };
      // The same commit once for each change of its checks: the last one by time is what counts.
      return { tests, candidates: history.map(({ at, receipt, unsettled }) => (receipt ? { ...built, at, ref: `commit/${commit}`, receipt } : { ...built, at, ref: `unsettled/${unsettled}` })) };
    })());
    return checked.get(commit);
  }

  /** The first commit of a branch whose creation is not listed. It counts only when it was made before the change was opened. */
  async function creationOf(change, pushes) {
    const commit = commitBefore(change, pushes, PAGE);
    if (!commit) return [];
    const made = (await ask.one('task.read', `/git/commits/${commit}`))?.committer?.date;
    if (!isTime(made)) shape();
    return made <= change.createdAt ? [{ id: 1, before: '', after: commit, timestamp: made }] : [];
  }

  async function headsIn(change) {
    // The pushes of a fork are in another repository. A change of one counts only when it is merged, with the commit it had then.
    if (!change.own) return [{ commit: change.head, at: change.createdAt }];
    const pushes = await ask.one('task.read', `/activity?ref=${encodeURIComponent(`refs/heads/${change.branch}`)}&direction=desc&per_page=${PAGE}`);
    if (!Array.isArray(pushes)) shape();
    const heads = headsOf(change, [...await creationOf(change, pushes), ...pushes]);
    return heads && heads.length <= MOST.heads ? heads : unknown('pushes-not-shown', { change: change.number });
  }

  /** The changes that count for the item, the oldest first. The platform lists on the item each one that speaks of it. */
  async function changesOf(key, events) {
    const numbers = mentionsIn(events, repository) ?? shape();
    if (numbers.length > MOST.changes) unknown('facts-not-whole', { what: `changes that speak of item ${key}` });
    const read = [];
    for (const n of numbers) read.push(changeOf(await ask.one('task.read', `/pulls/${n}`), repository) ?? shape());
    return read.filter((c) => c.counts && c.closes.includes(key)).sort((a, b) => a.number - b.number);
  }

  /** Whether a change is only the analysis of the task. Work on the same branch is refused: when it began is not shown. */
  async function isAnalysis(change, key) {
    if (!change.own || change.branch !== `analysis/${key}`) return false;
    const files = await ask.list('task.read', `/pulls/${change.number}/files`, `files of change ${change.number}`);
    if (files.some((f) => typeof f?.filename !== 'string')) shape();
    return files.every((f) => f.filename.startsWith(`docs/tasks/${key}/`)) || unknown('work-on-analysis-branch', { change: change.number });
  }

  const branchOf = (change) => ({ at: change.createdAt, ref: /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(change.branch) ? `branch/${change.branch}` : `change/${change.number}` });

  async function task(key) {
    itemsAreHere();
    const given = /^[1-9]\d{0,8}$/.test(key) ? await ask.one('task.read', `/issues/${key}`, { absent: true }) : null;
    // The platform gives a change under the number of an issue as well.
    if (!given || given.pull_request !== undefined) return NOT_FOUND;
    const issue = issueOf(given);
    if (issue?.key !== key) shape();
    const events = await ask.list('task.read', `/issues/${key}/timeline`, `events of item ${key}`, { pages: 5 });
    const items = itemHistory(issue, events, tenant.tracker?.stateMap ?? {}) ?? unknown('events-do-not-lead', { item: key });
    const facts = { branches: [], changes: [], candidates: [], tests: [] };
    const seen = new Set();
    for (const change of await changesOf(key, events)) {
      if (await isAnalysis(change, key)) { facts.branches.push({ ...branchOf(change), analysis: true }); continue; }
      const heads = await headsIn(change);
      facts.branches.push(branchOf(change));
      facts.changes.push({
        at: change.createdAt, ref: `change/${change.number}`, heads, bases: [], merged: change.merged, closed: change.closed,
        ...(change.target ? { targets: [{ branch: change.target, at: change.createdAt }] } : {}),
      });
      for (const { commit } of heads) {
        if (seen.has(commit)) continue;
        seen.add(commit);
        const { tests, candidates } = await commitClosely(commit);
        facts.tests.push(...tests);
        facts.candidates.push(...candidates);
      }
    }
    const isBegun = facts.branches.some((b) => !b.analysis);
    const analysis = tenant.taskRules ? await readAnalysis({ ask, key, issue: given, repository, rules: tenant.taskRules, isBegun, kernel, now }) : {};
    return { status: 'ok', facts: { id: key, project: tenant.tracker?.project ?? null, items, ...facts, deployments: [], observations: [], ...analysis } };
  }

  /** The commit of a tag, through an annotated tag when there is one, and its tree. */
  async function commitOf(tag) {
    let object = (await ask.one('release.read', `/git/ref/tags/${encodeURIComponent(tag)}`))?.object;
    if (object?.type === 'tag' && isCommit(object.sha)) object = (await ask.one('release.read', `/git/tags/${object.sha}`))?.object;
    if (object?.type !== 'commit' || !isCommit(object.sha)) shape();
    const tree = (await ask.one('release.read', `/git/commits/${object.sha}`))?.tree?.sha;
    return { commit: object.sha, tree: isCommit(tree) ? tree : shape() };
  }

  /** The commits that a release adds to the one before it, or all that it has when it is the first. */
  async function commitsIn(id, commit, publishedAt) {
    const what = `commits of release ${id}`;
    const all = (await ask.list('release.read', '/releases', 'releases')).map(releaseOf).filter(Boolean);
    const before = all.filter((r) => r.publishedAt < publishedAt).sort((a, b) => (a.publishedAt < b.publishedAt ? -1 : 1)).at(-1);
    if (!before) return ask.list('release.read', `/commits?sha=${commit}`, what);
    let total = null;
    const commits = await ask.list('release.read', `/compare/${encodeURIComponent(before.id)}...${encodeURIComponent(id)}`, what, { pick: (d) => { total = d.total_commits; return d.commits; } });
    return commits.length === total ? commits : unknown('facts-not-whole', { what });
  }

  /** The items that the merged changes among these commits say they close. */
  async function itemsIn(commits) {
    if (!commits.length) return [];
    const dates = commits.map((c) => (isCommit(c?.sha) && isTime(c.commit?.committer?.date) ? c.commit.committer.date : shape())).sort();
    // A change was touched last when it was merged or later, and its merge is not older than the commit that it made.
    const until = (found) => typeof found.at(-1)?.updated_at === 'string' && found.at(-1).updated_at < dates[0];
    const changes = (await ask.list('release.read', '/pulls?state=closed&sort=updated&direction=desc', 'merged changes', { pages: 5, until })).map((x) => changeOf(x, repository) ?? shape());
    const held = new Set(commits.map((c) => c.sha));
    return [...new Set(changes.filter((c) => c.merged && held.has(c.merged.commit)).flatMap((c) => c.closes))].sort((a, b) => a - b);
  }

  /** Where that commit was deployed, in the environments of the delivery file. It is not known which build that was. */
  async function deploymentsOf(commit) {
    const found = (await ask.list('release.read', `/deployments?sha=${commit}`, 'deployments')).map((x) => deploymentOf(x) ?? shape());
    if (found.length > MOST.deployments) unknown('facts-not-whole', { what: 'deployments of that commit' });
    const out = [];
    for (const d of found) {
      const environment = tenant.environments.find((e) => (e.forgeEnvironment ?? e.id) === d.environment)?.id;
      if (!environment) continue;
      const steps = deploymentSteps(await ask.list('release.read', `/deployments/${d.id}/statuses`, `steps of deployment ${d.id}`));
      out.push(...steps.map((s) => ({ ...s, environment, digests: [], ref: `deployment/${d.id}` })));
    }
    return out;
  }

  async function release(id) {
    itemsAreHere();
    const given = isReleaseId(id) ? await ask.one('release.read', `/releases/tags/${encodeURIComponent(id)}`, { absent: true }) : null;
    if (!given || (isObject(given) && given.draft === true)) return NOT_FOUND;
    const { publishedAt } = releaseOf(given) ?? shape();
    const { commit, tree } = await commitOf(id);
    const items = await itemsIn(await commitsIn(id, commit, publishedAt));
    return { status: 'ok', facts: {
      id, commit, tree, digests: [], previous: null, items, at: publishedAt, ref: `release/${id}`,
      deployments: await deploymentsOf(commit), observations: [], tests: [], decisions: [], displaced: [], successors: [],
    } };
  }

  const answered = (read) => async (id) => {
    try { return await read(id); } catch (error) {
      if (error instanceof Unknown) return { status: 'could-not-measure', reason: error.reason };
      throw error;
    }
  };
  return {
    readTask: answered(task),
    readRelease: answered(release),
    runRef: (env) => (env.GITHUB_ACTIONS === 'true' && /^\d{1,20}$/.test(env.GITHUB_RUN_ID ?? '') ? `run/${env.GITHUB_RUN_ID}` : null),
  };
}
