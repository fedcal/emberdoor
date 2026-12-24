#!/usr/bin/env node
/**
 * Offers the maintainer's Mac to ONE job of ONE named run, then removes every trace of the runner.
 *
 *   node scripts/mac-runner.mjs start --repo OWNER/REPO --run ID --label LABEL
 *   node scripts/mac-runner.mjs status --repo OWNER/REPO
 *   node scripts/mac-runner.mjs stop --repo OWNER/REPO
 *
 * Exit 0 done, 1 refused or no job served, 2 could not check or operate.
 * Procedure, limits and what a job can still reach: docs/maintainers/mac-runner.md.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { cleanEnv, hookScript, NAME_PREFIX, sha256Of } from './lib/mac-runner.mjs';
import { ghApi, LABEL_RE, preflight, Refused, REPO_RE } from './lib/mac-runner-check.mjs';

const scripts = path.dirname(fileURLToPath(import.meta.url));
const pin = JSON.parse(fs.readFileSync(path.join(scripts, 'data', 'mac-runner.json'), 'utf8'));
const SENTINEL = '.mac-runner';
const WAIT_MS = 5 * 60_000;
const LIMIT_MS = 30 * 60_000;

const say = (text) => process.stdout.write(`${text}\n`);
const gh = (...args) => execFileSync('gh', ['api', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const runnersOf = (repo) => ghApi('gh', `repos/${repo}/actions/runners?per_page=100`).runners;

/** A folder of our own, outside every repository; nothing without the sentinel is ever deleted. */
function prepareBase(base) {
  if (fs.existsSync(base) && !fs.existsSync(path.join(base, SENTINEL))) {
    throw new Error(`${base} exists and was not made by this script`);
  }
  fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(base, SENTINEL), '');
  if (spawnSync('git', ['-C', base, 'rev-parse', '--git-dir']).status === 0) {
    throw new Error(`${base} is inside a git repository`);
  }
}

async function download(base) {
  const file = path.join(base, path.basename(pin.url));
  if (!fs.existsSync(file)) {
    const response = await fetch(pin.url, { signal: AbortSignal.timeout(10 * 60_000) });
    if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`);
    fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  if (sha256Of(file) !== pin.sha256) {
    fs.rmSync(file);
    throw new Refused(`SHA-256 of the runner download does not match ${pin.sha256}; the file was deleted`);
  }
  return file;
}

function layout(base, tarball, expected) {
  const job = fs.mkdtempSync(path.join(base, 'job-'));
  const dirs = Object.fromEntries(['runner', 'work', 'home', 'tmp'].map((d) => [d, path.join(job, d)]));
  Object.values(dirs).forEach((d) => fs.mkdirSync(d, { mode: 0o700 }));
  const env = cleanEnv(job, os.userInfo().username);
  execFileSync('/usr/bin/tar', ['-xzf', tarball, '-C', dirs.runner], { env });
  const marker = path.join(job, 'marker');
  const hook = path.join(job, 'job-started.sh');
  const verifier = path.join(scripts, 'mac-runner-hook.mjs');
  fs.writeFileSync(hook, hookScript({ node: process.execPath, verifier, expected, marker }), { mode: 0o700 });
  return { job, dirs, env, marker, hook };
}

/** The registration token is read into memory and handed over by environment, never argv or file. */
function register({ dirs, env }, repo, name, label) {
  const token = gh('-X', 'POST', `repos/${repo}/actions/runners/registration-token`, '--jq', '.token');
  const args = ['--url', `https://github.com/${repo}`, '--name', name, '--labels', label, '--work', dirs.work,
    '--no-default-labels', '--ephemeral', '--disableupdate', '--unattended'];
  const r = spawnSync(path.join(dirs.runner, 'config.sh'), args, {
    cwd: dirs.runner, env: { ...env, ACTIONS_RUNNER_INPUT_TOKEN: token }, stdio: ['ignore', 'inherit', 'inherit'], timeout: 5 * 60_000,
  });
  if (r.status !== 0) throw new Error('the runner could not be registered');
}

function killGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch (e) {
    if (e.code !== 'ESRCH') say(`could not signal process group ${pid}: ${e.message}`);
  }
}

/** One job, at low priority, in its own process group, with two deadlines. */
async function serve({ dirs, env, marker, hook }, stateFile, state) {
  const child = spawn('/usr/bin/nice', ['-n', '10', path.join(dirs.runner, 'run.sh')], {
    cwd: dirs.runner, env: { ...env, ACTIONS_RUNNER_HOOK_JOB_STARTED: hook },
    stdio: ['ignore', 'inherit', 'inherit'], detached: true,
  });
  fs.writeFileSync(stateFile, JSON.stringify({ ...state, pgid: child.pid }));
  const started = Date.now();
  let done = false;
  child.on('exit', () => { done = true; });
  child.on('error', (e) => { say(`runner: ${e.message}`); done = true; });
  while (!done && !state.stopping) {
    const elapsed = Date.now() - started;
    if (elapsed > LIMIT_MS || (elapsed > WAIT_MS && !fs.existsSync(marker))) break;
    await sleep(1000);
  }
  if (!done) say(state.stopping ? 'stop requested' : 'time limit reached');
  killGroup(child.pid, 'SIGTERM');
  if (!done) await sleep(10_000);
  killGroup(child.pid, 'SIGKILL');
  return fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').trim() : 'no job was assigned';
}

function unregister(repo, match) {
  for (const runner of runnersOf(repo).filter((r) => match(r.name))) {
    gh('-X', 'DELETE', `repos/${repo}/actions/runners/${runner.id}`);
    say(`removed runner ${runner.name}`);
  }
}

async function start({ repo, run, label, base }) {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') throw new Error('this runner is for an Apple silicon Mac');
  if (!/^\d+$/.test(run ?? '') || !LABEL_RE.test(label ?? '')) throw new Error('start needs --run ID and --label LABEL');
  const name = `${NAME_PREFIX}${run}-${process.pid}`;
  const check = () => preflight({ repo, runId: Number(run), label, clone: path.dirname(scripts), allowRunner: name });
  check();
  prepareBase(base);
  const stateFile = path.join(base, 'state.json');
  const state = { pid: process.pid, stopping: false };
  // `wx` makes this the lock: a second start fails here instead of running beside the first.
  fs.writeFileSync(stateFile, JSON.stringify(state), { flag: 'wx' });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { state.stopping = true; });
  let paths;
  try {
    const tarball = await download(base);
    const { sha, attempt, event } = check();
    paths = layout(base, tarball, { repo, runId: run, attempt, event, sha });
    register(paths, repo, name, label);
    check();
    const outcome = await serve(paths, stateFile, state);
    say(outcome);
    return outcome === 'allowed' ? 0 : 1;
  } finally {
    if (paths) fs.rmSync(paths.job, { recursive: true, force: true });
    fs.rmSync(stateFile, { force: true });
    unregister(repo, (n) => n === name);
  }
}

const commandOf = (pid) => spawnSync('/bin/ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }).stdout ?? '';

async function stop({ repo, base }) {
  const stateFile = path.join(base, 'state.json');
  if (fs.existsSync(stateFile)) {
    const { pid, pgid } = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    // A recorded number may have been reused: signal it only if it is still our program.
    if (commandOf(pid).includes('mac-runner.mjs')) {
      process.kill(pid, 'SIGTERM');
      for (let i = 0; i < 60 && commandOf(pid).includes('mac-runner.mjs'); i += 1) await sleep(1000);
    } else if (pgid && commandOf(pgid).includes(base)) {
      killGroup(pgid, 'SIGKILL');
    }
  }
  unregister(repo, (n) => n.startsWith(NAME_PREFIX));
  if (fs.existsSync(path.join(base, SENTINEL))) fs.rmSync(base, { recursive: true, force: true });
  return status({ repo, base });
}

function status({ repo, base }) {
  const runners = runnersOf(repo);
  const left = spawnSync('/usr/bin/pgrep', ['-fl', `${base}/`], { encoding: 'utf8' }).stdout ?? '';
  say(`runners registered: ${runners.length}${runners.map((r) => ` ${r.name}(${r.status})`).join('')}`);
  say(`folder ${base}: ${fs.existsSync(base) ? 'present' : 'absent'}`);
  say(left ? `processes started from the folder:\n${left.trim()}` : 'processes started from the folder: none');
  return runners.length || left ? 1 : 0;
}

try {
  const string = { type: 'string' };
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { repo: string, run: string, label: string } });
  const command = { start, stop, status }[positionals[0]];
  if (!command || !REPO_RE.test(values.repo ?? '')) throw new Error('usage: start|status|stop --repo OWNER/REPO');
  process.exitCode = await command({ ...values, base: path.join(os.homedir(), '.ci-mac-runner') });
} catch (e) {
  const refused = e instanceof Refused;
  process.stderr.write(`${refused ? 'refused' : 'could not proceed'}: ${e.message}\n`);
  process.exitCode = refused ? 1 : 2;
}
