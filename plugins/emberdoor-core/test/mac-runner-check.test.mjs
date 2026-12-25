/**
 * The pre-start check of the maintainer-Mac runner (docs/maintainers/mac-runner.md), run as a real
 * process against a fake `gh` and a real temporary clone. Exit 0 allow, 1 refuse, 2 could not check.
 */
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SCRIPT = path.join(root, 'scripts', 'mac-runner-check.mjs');
const REPO = 'owner/project';
const LABEL = 'own-mac';
const ACTIVE = ['queued', 'in_progress', 'waiting', 'requested', 'pending', 'action_required'];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mac-runner-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

function git(dir, ...args) {
  const r = spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid',
    '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

/** `source` holds a commit fetched into `clone` (never written there); `clone` holds its own. */
function makeClone() {
  const source = path.join(tmp, 'source');
  const clone = path.join(tmp, 'clone');
  for (const dir of [source, clone]) {
    fs.mkdirSync(dir);
    git(dir, 'init', '-q', '-b', 'main');
  }
  git(source, 'commit', '-q', '--allow-empty', '-m', 'theirs');
  git(clone, 'fetch', '-q', source, 'main:fetched');
  git(clone, 'checkout', '-q', '-b', 'work/mine');
  git(clone, 'commit', '-q', '--allow-empty', '-m', 'mine');
  return { clone, mine: git(clone, 'rev-parse', 'work/mine'), theirs: git(clone, 'rev-parse', 'fetched') };
}
const repo = makeClone();

const fake = path.join(tmp, 'gh.mjs');
fs.writeFileSync(fake, `
import fs from 'node:fs';
const data = JSON.parse(fs.readFileSync(process.env.FAKE_GH_DATA, 'utf8'));
const key = process.argv[3];
if (process.argv[2] !== 'api' || !(key in data)) { process.stderr.write('HTTP 404 ' + key); process.exit(1); }
process.stdout.write(typeof data[key] === 'string' ? data[key] : JSON.stringify(data[key]));
`);

const runOf = (over = {}) => ({
  id: 100, run_attempt: 1, event: 'workflow_dispatch', status: 'queued',
  path: '.github/workflows/validate.yml', head_sha: repo.mine, head_branch: 'work/mine',
  repository: { full_name: REPO }, head_repository: { full_name: REPO }, ...over,
});
const jobOf = (over = {}) => ({ id: 1, status: 'queued', labels: [LABEL], ...over });
const jobsKey = (id) => `repos/${REPO}/actions/runs/${id}/jobs?filter=latest&per_page=100&page=1`;
const listKey = (status) => `repos/${REPO}/actions/runs?status=${status}&per_page=100&page=1`;
const RUNNERS = `repos/${REPO}/actions/runners?per_page=100&page=1`;
const POLICY = `repos/${REPO}/actions/permissions/fork-pr-contributor-approval`;

function world({ run = runOf(), jobs = [jobOf()], others = [], runners = [], patch = {} } = {}) {
  const data = {
    [POLICY]: { approval_policy: 'all_external_contributors' },
    [`repos/${REPO}/actions/runs/100`]: run,
    [jobsKey(100)]: { total_count: jobs.length, jobs },
    [RUNNERS]: { total_count: runners.length, runners },
  };
  for (const status of ACTIVE) {
    const list = [...(status === 'queued' ? [run] : []), ...others.filter((o) => o.listedAs === status)];
    data[listKey(status)] = { total_count: list.length, workflow_runs: list };
  }
  for (const o of others) data[jobsKey(o.id)] = { total_count: (o.jobs ?? []).length, jobs: o.jobs ?? [] };
  return { ...data, ...patch };
}

function check(data, extra = []) {
  const file = path.join(tmp, 'data.json');
  fs.writeFileSync(file, JSON.stringify(data));
  return spawnSync(process.execPath, [SCRIPT, '--repo', REPO, '--run', '100', '--label', LABEL,
    '--clone', repo.clone, '--gh', fake, ...extra], { encoding: 'utf8', env: { ...process.env, FAKE_GH_DATA: file } });
}

function expect(result, status, pattern) {
  assert.equal(result.status, status, `${result.stdout}${result.stderr}`);
  if (pattern) assert.match(result.stderr, pattern);
}

test('allows a named run of a branch written here and reports what it will serve', () => {
  const r = check(world());
  expect(r, 0);
  assert.deepEqual(JSON.parse(r.stdout), {
    runId: 100, attempt: 1, event: 'workflow_dispatch', sha: repo.mine, branch: 'work/mine', queuedJobs: 1,
  });
});

test('refuses when approval is not required for all external contributors', () => {
  expect(check(world({ patch: { [POLICY]: { approval_policy: 'first_time_contributors' } } })), 1, /approval/);
});

for (const status of ACTIVE) {
  test(`refuses while a fork run is ${status}`, () => {
    const other = runOf({ id: 7, listedAs: status, head_repository: { full_name: 'stranger/project' } });
    expect(check(world({ others: [other] })), 1, /fork/);
  });
}

test('treats a run whose head repository is gone as a fork', () => {
  const other = runOf({ id: 7, listedAs: 'queued', head_repository: null });
  expect(check(world({ others: [other] })), 1, /fork/);
});

for (const [name, run, pattern] of [
  ['of a fork', { head_repository: { full_name: 'stranger/project' } }, /fork/],
  ['of another repository', { repository: { full_name: 'other/project' } }, /repository/],
  ['of another workflow', { path: '.github/workflows/release.yml' }, /workflow/],
  ['triggered by pull_request_target', { event: 'pull_request_target' }, /event/],
  ['already completed', { status: 'completed' }, /completed/],
]) {
  test(`refuses a run ${name}`, () => expect(check(world({ run: runOf(run) })), 1, pattern));
}

test('refuses a head commit missing from the clone', () => {
  expect(check(world({ run: runOf({ head_sha: 'a'.repeat(40) }) })), 1, /tip/);
});

test('refuses a head commit that was only fetched, not written here', () => {
  const run = runOf({ head_sha: repo.theirs, head_branch: 'fetched' });
  expect(check(world({ run })), 1, /written here/);
});

test('refuses a branch name that could be read as a git option', () => {
  expect(check(world({ run: runOf({ head_branch: '--all' }) })), 1, /branch/);
});

test('refuses when another run has a queued job asking for the label', () => {
  const other = runOf({ id: 7, listedAs: 'queued', jobs: [jobOf({ id: 2 })] });
  expect(check(world({ others: [other] })), 1, /run 7/);
});

test('ignores other runs whose jobs ask for other labels', () => {
  const other = runOf({ id: 7, listedAs: 'in_progress', jobs: [jobOf({ labels: ['ubuntu-latest'] })] });
  expect(check(world({ others: [other] })), 0);
});

test('refuses when the named run has nothing waiting for the label', () => {
  expect(check(world({ jobs: [jobOf({ status: 'completed' })] })), 1, /no queued job/);
});

test('refuses when a runner is already registered, except the one named', () => {
  const data = world({ runners: [{ id: 3, name: 'mac-runner-1' }] });
  expect(check(data), 1, /registered/);
  expect(check(data, ['--allow-runner', 'mac-runner-1']), 0);
});

for (const [name, patch] of [
  ['gh fails', { [POLICY]: undefined }],
  ['the answer is not JSON', { [POLICY]: 'oops' }],
  ['a field is missing', { [POLICY]: {} }],
  ['a list is shorter than its total', { [RUNNERS]: { total_count: 2, runners: [] } }],
]) {
  test(`exits 2 when ${name}`, () => expect(check(world({ patch })), 2, /could not check/));
}

test('exits 2 on unusable arguments', () => {
  expect(spawnSync(process.execPath, [SCRIPT, '--repo', 'x'], { encoding: 'utf8' }), 2, /could not check/);
});
