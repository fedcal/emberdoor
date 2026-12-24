#!/usr/bin/env node
/**
 * SessionStart in a real git repository (evals/perf, item 1 supplement).
 *
 * session-start.mjs runs three git subprocesses (rev-parse, status --porcelain, log -1). In a
 * directory that is not a repository they fail at once, so bench-hooks.mjs understates the cost.
 * This script times the hook inside a throwaway clone given with --repo (it runs `emberdoor init`
 * there), clean and then with --untracked N untracked files.
 *
 * Usage: node evals/perf/bench-session-git.mjs --repo <throwaway clone> [--n 50] [--untracked 2000]
 * Writes evals/perf/results/session-git.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO, CLI, stats, timeNode, machineInfo, writeResult, flags } from './lib.mjs';

const f = flags(process.argv.slice(2));
if (!f.repo) { console.error('usage: bench-session-git.mjs --repo <throwaway clone> [--n 50] [--untracked 2000]'); process.exit(1); }
const repo = path.resolve(f.repo);
if (repo === REPO || REPO.startsWith(`${repo}${path.sep}`)) { console.error('refusing to benchmark inside the Emberdoor checkout itself'); process.exit(1); }
const N = Number(f.n || 50);
const UNTRACKED = Number(f.untracked || 2000);
const HOOK = path.join(REPO, 'plugins', 'emberdoor-core', 'hooks', 'session-start.mjs');
const env = { CLAUDE_PROJECT_DIR: repo, CLAUDE_PLUGIN_ROOT: path.join(REPO, 'plugins', 'emberdoor-core') };
if (spawnSync(process.execPath, [CLI, 'init'], { cwd: repo, env: { ...process.env, ...env } }).status !== 0) throw new Error('emberdoor init failed');
const input = JSON.stringify({ cwd: repo, hook_event_name: 'SessionStart', source: 'startup', session_id: 's' });
const time = () => {
  const ms = []; let status;
  for (let i = 0; i < N; i += 1) { const r = timeNode([HOOK], { input, env, cwd: repo }); ms.push(r.ms); status = r.status; }
  return { ...stats(ms), exit: status };
};
const tracked = spawnSync('git', ['ls-files'], { cwd: repo, encoding: 'utf8' }).stdout.split('\n').filter(Boolean).length;
const clean = time();
const dir = path.join(repo, 'bench-untracked');
fs.mkdirSync(dir, { recursive: true });
for (let i = 0; i < UNTRACKED; i += 1) fs.writeFileSync(path.join(dir, `f${i}.txt`), `${i}\n`);
const dirty = time();
const gitStatus = timeNode(['-e', `require('child_process').execFileSync('git',['status','--porcelain'],{cwd:${JSON.stringify(repo)}})`]);
fs.rmSync(dir, { recursive: true, force: true });
console.log(writeResult('session-git', { machine: machineInfo(), n: N, trackedFiles: tracked, clean, untracked: UNTRACKED, dirty, gitStatusOnceMs: Math.round(gitStatus.ms) }));
