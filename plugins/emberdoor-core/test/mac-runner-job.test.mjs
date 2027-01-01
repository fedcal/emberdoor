/**
 * The guard that lives on the Mac (job-started hook) and the workflow line that chooses the machine.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from './bounded-spawn.mjs';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanEnv, hookScript, jobMismatch, sha256Of } from '../../../scripts/lib/mac-runner.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const VERIFIER = path.join(root, 'scripts', 'mac-runner-hook.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mac-hook-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

const expected = { repo: 'owner/project', runId: '100', attempt: 1, event: 'workflow_dispatch', sha: 'a'.repeat(40) };
const jobEnv = {
  GITHUB_REPOSITORY: 'owner/project', GITHUB_RUN_ID: '100', GITHUB_RUN_ATTEMPT: '1',
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_SHA: 'a'.repeat(40),
};
const prPayload = (repo) => ({ pull_request: { head: { sha: expected.sha, repo: { full_name: repo } } } });

test('accepts exactly the expected job', () => {
  assert.equal(jobMismatch(expected, jobEnv, {}), null);
});

for (const [name, key] of [['run', 'GITHUB_RUN_ID'], ['repository', 'GITHUB_REPOSITORY'],
  ['commit', 'GITHUB_SHA'], ['attempt', 'GITHUB_RUN_ATTEMPT'], ['event', 'GITHUB_EVENT_NAME']]) {
  test(`rejects another ${name}`, () => assert.ok(jobMismatch(expected, { ...jobEnv, [key]: '999' }, {})));
}

test('for a pull request compares the head commit and head repository, not the merge commit', () => {
  const pr = { ...expected, event: 'pull_request' };
  const env = { ...jobEnv, GITHUB_EVENT_NAME: 'pull_request', GITHUB_SHA: 'b'.repeat(40) };
  assert.equal(jobMismatch(pr, env, prPayload('owner/project')), null);
  assert.match(jobMismatch(pr, env, prPayload('stranger/project')), /fork/);
});

/** A parent stands in for the runner's worker: it survives only if the hook lets the job go on. */
function runHook(env) {
  const dir = fs.mkdtempSync(path.join(tmp, 'h-'));
  const event = path.join(dir, 'event.json');
  const marker = path.join(dir, 'marker');
  const hook = path.join(dir, 'hook.sh');
  fs.writeFileSync(event, '{}');
  fs.writeFileSync(hook, hookScript({ node: process.execPath, verifier: VERIFIER, expected, marker }));
  const parent = spawnSync('/bin/bash', ['-c', '/bin/bash -e "$0"; echo survived', hook],
    { encoding: 'utf8', env: { ...env, GITHUB_EVENT_PATH: event, PATH: process.env.PATH } });
  return { parent, marker: fs.readFileSync(marker, 'utf8') };
}
const posix = { skip: process.platform === 'win32' && 'the runner and its hook are macOS only' };

test('the hook lets the expected job go on', posix, () => {
  const { parent, marker } = runHook(jobEnv);
  assert.match(parent.stdout, /survived/);
  assert.equal(marker, 'allowed\n');
});

test('the hook kills the worker for any other job, so that no step can follow', posix, () => {
  const { parent, marker } = runHook({ ...jobEnv, GITHUB_RUN_ID: '101' });
  assert.equal(parent.signal, 'SIGKILL');
  assert.doesNotMatch(parent.stdout, /survived/);
  assert.match(marker, /^refused: runId/);
});

test('the runner environment is built from nothing', () => {
  const env = cleanEnv('/x/job', 'someone');
  assert.deepEqual(Object.keys(env).sort(), ['HOME', 'LANG', 'LOGNAME', 'PATH', 'SHELL', 'TMPDIR', 'USER']);
  assert.equal(env.HOME, path.join('/x/job', 'home'));
});

test('the download checksum is a SHA-256 of the file', () => {
  const file = path.join(tmp, 'f');
  fs.writeFileSync(file, 'abc');
  assert.equal(sha256Of(file), createHash('sha256').update('abc').digest('hex'));
});

for (const workflow of ['validate.yml', 'desktop.yml']) test(`${workflow} offers the own machine only to non-fork events, when the variable is set`, () => {
  const yml = fs.readFileSync(path.join(root, '.github', 'workflows', workflow), 'utf8');
  const line = yml.split(/\r?\n/).find((l) => l.trim().startsWith('runs-on: ${{'));
  assert.equal(line?.trim(), 'runs-on: ${{ matrix.os == \'macos-latest\' && vars.MAC_RUNNER != \'\' && '
    + '(github.event_name != \'pull_request\' || github.event.pull_request.head.repo.full_name == github.repository) '
    + '&& vars.MAC_RUNNER || matrix.os }}');
});
