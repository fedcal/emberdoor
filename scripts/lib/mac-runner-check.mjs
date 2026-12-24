/**
 * The questions asked before the maintainer's Mac is offered to one workflow run.
 * Everything fails closed: an answer that cannot be read is never taken as "yes".
 */
import { spawnSync } from 'node:child_process';

/** Run or approval states from which a job can still reach a runner. */
const ACTIVE = ['queued', 'in_progress', 'waiting', 'requested', 'pending', 'action_required'];
const EVENTS = ['workflow_dispatch', 'pull_request', 'push'];
const WORKFLOW = '.github/workflows/validate.yml';
const MAX_PAGES = 10;
/** Reflog subjects of commits created in this clone, as opposed to fetched or fast-forwarded. */
const WRITTEN = /^(commit( \([a-z-]+\))?: |cherry-pick: |merge .*: Merge made by )/;

export class Refused extends Error {}
export class Unchecked extends Error {}

const need = (ok, message) => { if (!ok) throw new Unchecked(message); };
const refuseIf = (bad, message) => { if (bad) throw new Refused(message); };

/** `gh api <path>`; a `.mjs` stand-in (the tests) is run with this Node. */
export function ghApi(gh, apiPath) {
  const [cmd, pre] = gh.endsWith('.mjs') ? [process.execPath, [gh]] : [gh, []];
  const r = spawnSync(cmd, [...pre, 'api', apiPath], { encoding: 'utf8', timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
  need(r.status === 0, `gh api ${apiPath} failed: ${(r.stderr || r.error?.message || '').trim()}`);
  try {
    return JSON.parse(r.stdout);
  } catch {
    throw new Unchecked(`gh api ${apiPath} did not answer with JSON`);
  }
}

/** Every item of a paginated list. A list that ends before its stated total is not an answer. */
function listAll(api, apiPath, field) {
  const items = [];
  const join = apiPath.includes('?') ? '&' : '?';
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const body = api(`${apiPath}${join}per_page=100&page=${page}`);
    need(Array.isArray(body?.[field]) && Number.isInteger(body.total_count), `${apiPath}: no ${field} or total_count`);
    items.push(...body[field]);
    if (items.length >= body.total_count) return items;
    need(body[field].length > 0, `${apiPath}: the list ends before its total`);
  }
  throw new Unchecked(`${apiPath}: more than ${MAX_PAGES} pages`);
}

const jobsOf = (api, repo, runId) =>
  listAll(api, `repos/${repo}/actions/runs/${runId}/jobs?filter=latest`, 'jobs').map((job) => {
    need(Array.isArray(job.labels) && typeof job.status === 'string', `run ${runId}: a job without labels or status`);
    return job;
  });

function checkApproval({ api, repo }) {
  const policy = api(`repos/${repo}/actions/permissions/fork-pr-contributor-approval`)?.approval_policy;
  need(typeof policy === 'string', 'the fork approval policy has no approval_policy field');
  refuseIf(policy !== 'all_external_contributors',
    `approval is not required for all external contributors (approval_policy: ${policy})`);
}

/** Every unfinished run, refusing as soon as one of them comes from another repository. */
function activeRuns({ api, repo }) {
  const runs = new Map();
  for (const status of ACTIVE) {
    for (const run of listAll(api, `repos/${repo}/actions/runs?status=${status}`, 'workflow_runs')) {
      // A null head repository (deleted fork) is as foreign as a named one.
      refuseIf(run.head_repository?.full_name !== repo,
        `run ${run.id} (${status}) comes from a fork: ${run.head_repository?.full_name ?? 'deleted repository'}`);
      runs.set(run.id, run);
    }
  }
  return [...runs.values()];
}

function namedRun({ api, repo, runId }) {
  const run = api(`repos/${repo}/actions/runs/${runId}`);
  need(run?.id === runId && run.repository && typeof run.status === 'string', `run ${runId}: incomplete answer`);
  refuseIf(run.repository.full_name !== repo, `run ${runId} belongs to another repository`);
  refuseIf(run.head_repository?.full_name !== repo, `run ${runId} comes from a fork`);
  refuseIf(run.path !== WORKFLOW, `run ${runId} is of another workflow: ${run.path}`);
  refuseIf(!EVENTS.includes(run.event), `run ${runId} has an event that is not served: ${run.event}`);
  refuseIf(run.status === 'completed', `run ${runId} is already completed`);
  need(/^[0-9a-f]{40}$/.test(run.head_sha) && Number.isInteger(run.run_attempt), `run ${runId}: no head commit or attempt`);
  return run;
}

/** The head commit must be the tip of the same branch here, and have been created here. */
function checkWrittenHere({ clone }, run) {
  const branch = run.head_branch;
  refuseIf(!/^[A-Za-z0-9_][A-Za-z0-9._/-]*$/.test(branch ?? ''), `unusable branch name: ${branch}`);
  const git = (...args) => spawnSync('git', ['-C', clone, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  need(git('rev-parse', '--git-dir').status === 0, `${clone} is not a readable git clone`);
  const tip = git('rev-parse', '--verify', '--quiet', `refs/heads/${branch}^{commit}`).stdout.trim();
  refuseIf(tip !== run.head_sha, `${run.head_sha} is not the tip of the local branch ${branch}`);
  const log = git('log', '-g', '--all', '--format=%H%x09%gs');
  need(log.status === 0, 'the reflogs cannot be read');
  const written = log.stdout.split('\n').some((line) => {
    const [sha, subject = ''] = line.split('\t');
    return sha === run.head_sha && WRITTEN.test(subject);
  });
  refuseIf(!written, `no reflog shows that ${run.head_sha} was written here`);
}

/** Only the named run may have a job waiting for the label; returns how many it has. */
function checkLabel({ api, repo, label, runId }, runs) {
  const wants = (job) => job.status !== 'completed' && job.labels.includes(label);
  for (const run of runs.filter((r) => r.id !== runId)) {
    refuseIf(jobsOf(api, repo, run.id).some(wants), `run ${run.id} also has a job asking for this label`);
  }
  const queued = jobsOf(api, repo, runId).filter((job) => job.status === 'queued' && job.labels.includes(label));
  refuseIf(queued.length === 0, `run ${runId} has no queued job asking for this label`);
  return queued.length;
}

function checkNoRunner({ api, repo, allowRunner }) {
  const other = listAll(api, `repos/${repo}/actions/runners`, 'runners').find((r) => r.name !== allowRunner);
  refuseIf(other, `a runner is already registered: ${other?.name}`);
}

/** Throws {@link Refused} or {@link Unchecked}; returns what the runner is about to serve. */
export function preflight({ repo, runId, label, clone, gh = 'gh', allowRunner }) {
  const ctx = { repo, runId, label, clone, allowRunner, api: (p) => ghApi(gh, p) };
  checkApproval(ctx);
  const runs = activeRuns(ctx);
  const run = namedRun(ctx);
  checkWrittenHere(ctx, run);
  const queuedJobs = checkLabel(ctx, runs);
  checkNoRunner(ctx);
  return { runId, attempt: run.run_attempt, event: run.event, sha: run.head_sha, branch: run.head_branch, queuedJobs };
}

export const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
export const LABEL_RE = /^[a-z0-9-]{1,64}$/;
