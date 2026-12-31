/**
 * What GitHub says of the checks on a commit and of its deployments, for the record: the part `ci` of lib/platform-parts.mjs.
 * Node standard library only. It only reads, and its client can do nothing else.
 *
 *   create({ tenant, client }) -> { readTaskRuns, readReleaseRuns, runRef }
 *
 * It knows commits, and no task or release: it is asked about the commits that the code platform named, and holds every answer against
 * them. lib/adapters/github-history.mjs says when the checks on a commit are good.
 *
 * NOT KNOWN from GitHub, and never guessed:
 *   - how many tests ran in a check: a pipeline says it with a status on the commit
 *   - which build this is, by digest. A candidate is a commit whose checks are good, with no digests, so nothing that was deployed can be
 *     said to be it: a task waits before an environment of development, and a release at `cut`
 *   - who approved a deployment and when: the review of a run has no time
 *   - what happened to an environment as a whole, so there is no readEnvironment and nothing goes to production on this alone
 */
import { deploymentOf, isCommit, isId } from './github-facts.mjs';
import { checksOf, deploymentSteps } from './github-history.mjs';
import { answered, createAsk, unknown } from './github-ask.mjs';

export { BASE_URL, PUBLIC_HOST, headers, isCredential } from './github.mjs';
export const READ_ONLY = true;

const MOST = Object.freeze({ deployments: 10, workflows: 30, attempts: 10 });
const shape = () => unknown('answer-shape');
/** An answer that names a commit names this one. */
const about = (list, commit) => (list.some((x) => x?.head_sha !== undefined && x.head_sha !== commit) ? unknown('answer-about-another', { asked: `commit ${commit}` }) : list);

function commitReader(ask) {
  /** A list that comes with its own count: when the two differ, a part is missing. */
  async function counted(path, field, what) {
    let total = null;
    const list = await ask.list('task.read', path, what, { pick: (d) => { total = d.total_count; return d[field]; } });
    return list.length === total ? list : unknown('facts-not-whole', { what });
  }

  /** Each run of a workflow on the commit, with the jobs of every attempt and the conclusion of each earlier one. */
  async function workflowsOn(commit) {
    const what = `runs of the pipelines on ${commit}`;
    const found = about(await counted(`/actions/runs?head_sha=${commit}`, 'workflow_runs', what), commit);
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

  async function read(commit) {
    const at = `/commits/${commit}`;
    // The pipelines first: one that says it has ended then has all its jobs in the lists that are read after it.
    const suites = about(await counted(`${at}/check-suites`, 'check_suites', `checks on ${commit}`), commit);
    const workflows = await workflowsOn(commit);
    const runs = about(await counted(`${at}/check-runs?filter=all`, 'check_runs', `checks on ${commit}`), commit);
    const statuses = await ask.list('task.read', `${at}/statuses`, `statuses on ${commit}`);
    const { tests, history } = checksOf({ runs, suites, workflows, statuses }, commit) ?? shape();
    if (!history.length) return { tests, candidates: [] };
    const made = await ask.one('task.read', `/git/commits/${commit}`);
    if (made?.sha !== commit) unknown('answer-about-another', { asked: `commit ${commit}` });
    const built = { commit, tree: isCommit(made.tree?.sha) ? made.tree.sha : shape(), digests: [] };
    // The same commit once for each change of its checks: the last one by time is what counts.
    return { tests, candidates: history.map(({ at: when, unsettled }) => ({ ...built, at: when, ...(unsettled ? { ref: `unsettled/${unsettled}`, unsettled: true } : { ref: `commit/${commit}` }) })) };
  }

  const checked = new Map();
  return (commit) => { if (!checked.has(commit)) checked.set(commit, read(commit)); return checked.get(commit); };
}

export function create({ tenant, client }) {
  const ask = createAsk({ repository: tenant.forge.repository, client });
  const commitClosely = commitReader(ask);

  /** Where that commit was deployed, in the environments of the delivery file. It is not known which build that was. */
  async function deploymentsOf(commit) {
    const found = (await ask.list('release.read', `/deployments?sha=${commit}`, 'deployments')).map((x) => deploymentOf(x) ?? shape());
    if (found.some((d) => d.commit !== commit)) unknown('answer-about-another', { asked: `commit ${commit}` });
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

  async function taskRuns(id, changes) {
    const [candidates, tests] = [[], []];
    for (const commit of new Set(changes.flatMap((c) => c.heads.map((h) => h.commit)))) {
      const said = await commitClosely(commit);
      candidates.push(...said.candidates);
      tests.push(...said.tests);
    }
    return { status: 'ok', id, candidates, tests, deployments: [], observations: [] };
  }

  const releaseRuns = async (id, { commit }) => ({
    status: 'ok', id, digests: [], previous: null, tests: [], deployments: await deploymentsOf(commit), observations: [], decisions: [], displaced: [],
  });

  return {
    readTaskRuns: answered(taskRuns), readReleaseRuns: answered(releaseRuns),
    /** Every attempt is a run of its own, and the first one too. */
    runRef: (env) => (env.GITHUB_ACTIONS === 'true' && /^\d{1,20}$/.test(env.GITHUB_RUN_ID ?? '')
      ? `run/${env.GITHUB_RUN_ID}${/^[1-9]\d{0,5}$/.test(env.GITHUB_RUN_ATTEMPT ?? '') ? `/attempts/${env.GITHUB_RUN_ATTEMPT}` : ''}` : null),
  };
}
