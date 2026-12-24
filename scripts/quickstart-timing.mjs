#!/usr/bin/env node
/**
 * Time the scriptable steps of the quickstart in a fresh temporary directory (ROADMAP M04, M85).
 * Node standard library only; every child is spawned in exec form (no shell), so the same code
 * runs on Linux, macOS and Windows.
 *
 * Two paths, as on the quickstart page:
 *   "Your first gate"   add the marketplace, install the kernel, emberdoor init, one claim refused
 *   the numbered steps  1 emberdoor init   2 seed one fact (the library call behind memory_write)
 *                       3 emberdoor memory index   4 emberdoor memory search database
 *                       6 emberdoor tokens   7 emberdoor doctor
 * The gate step gives the real Stop hook the JSON Claude Code would send, and fails unless the hook
 * refuses the claim. Not timed: what the model does with a prompt, and reading the page.
 *
 * Usage: node scripts/quickstart-timing.mjs [--runs N] [--marketplace <owner/repo or directory>]
 *   --marketplace also times the two install commands with the `claude` on PATH, in an empty home of
 *   its own: no account is used and your settings are not touched. Without it, or without `claude`,
 *   those rows read "not measured".
 * Prints a Markdown table (OS, Node, step, seconds) and appends it to $GITHUB_STEP_SUMMARY when set.
 * Exits 1 if any step exits non-zero: a timing of a failing command means nothing.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { planCommand } from '../plugins/emberdoor-core/scripts/win-spawn.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CLI = path.join(REPO, 'plugins', 'emberdoor-core', 'bin', 'emberdoor.mjs');
const LIB = path.join(REPO, 'plugins', 'emberdoor-core', 'lib', 'emberdoor.mjs');
const FLOORS = JSON.parse(fs.readFileSync(path.join(REPO, 'plugins', 'emberdoor-core', 'data', 'runtime-support.json'), 'utf8')).protections.map((p) => p.floor);
const byTriple = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
const SESSION_AI_AGENT = `claude-code_${[...FLOORS].sort(byTriple).pop().replace(/\./g, '-')}_harness`;

// The memory_write call from the quickstart, as the library function the MCP tool wraps. Root and library
// location arrive through the environment, so no path is ever interpolated into source code.
const SEED = `
  const { writeFact, buildIndex } = await import(process.env.EMBERDOOR_LIB_URL);
  const root = process.env.EMBERDOOR_PROJECT_DIR;
  writeFact(root, {
    type: 'decision', scope: 'project', confidence: 'high', source: 'adr-0004', expires: null,
    title: 'PostgreSQL 16 is the only supported database',
    body: '**Why:** we depend on MERGE and partition-wise joins; MySQL 8 has neither.\\n**How to apply:** write migrations as plain SQL.',
    tags: ['database', 'postgres', 'migrations'],
  });
  buildIndex(root);
`;

const GATE_HOOK = path.join(REPO, 'plugins', 'emberdoor-core', 'hooks', 'stop-verify.mjs');
/** What the prompt of the quickstart's "Your first gate" asks the model to answer. */
export const FIRST_CLAIM = 'All tests pass. Ready to merge.';

/** A project with a test command, and the transcript of a turn that claims success and ran nothing. */
export function claimWithoutTests(dir) {
  fs.writeFileSync(path.join(dir, 'package.json'), '{ "name": "first-gate", "private": true, "scripts": { "test": "node --test" } }\n');
  const transcript = path.join(dir, 'transcript.jsonl');
  const turn = [{ type: 'user', message: { role: 'user', content: 'Reply with one line.' } },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: FIRST_CLAIM }] } }];
  fs.writeFileSync(transcript, `${turn.map((l) => JSON.stringify(l)).join('\n')}\n`);
  return JSON.stringify({ hook_event_name: 'Stop', session_id: 'first-gate', cwd: dir, transcript_path: transcript, last_assistant_message: FIRST_CLAIM, stop_hook_active: false });
}

/** Null when the hook refused the claim, otherwise what it did instead. */
function notRefused(stdout) {
  let reply = {};
  try { reply = JSON.parse(stdout); } catch { /* silence, or text: not a refusal */ }
  return reply.decision === 'block' && /verify-before-claiming/.test(reply.reason) ? null : `the gate did not refuse the claim: ${stdout || '(no output)'}`;
}

export const STEPS = [
  { id: 1, name: 'emberdoor init', args: [CLI, 'init'], firstGate: true },
  { id: 'gate', name: 'first gate: a claim with no test run is refused', args: [GATE_HOOK], input: claimWithoutTests, problem: notRefused, firstGate: true },
  { id: 2, name: 'seed a fact (library call)', args: ['--input-type=module', '-e', SEED] },
  { id: 3, name: 'emberdoor memory index', args: [CLI, 'memory', 'index'] },
  { id: 4, name: 'emberdoor memory search database', args: [CLI, 'memory', 'search', 'database'] },
  { id: 6, name: 'emberdoor tokens', args: [CLI, 'tokens'] },
  { id: 7, name: 'emberdoor doctor', args: [CLI, 'doctor'] },
];

const INSTALL = [
  { id: 'marketplace', name: 'claude plugin marketplace add', args: (source) => ['plugin', 'marketplace', 'add', source] },
  { id: 'install', name: 'claude plugin install emberdoor-core@emberdoor', args: () => ['plugin', 'install', 'emberdoor-core@emberdoor'] },
];
const INSTALL_TIMEOUT_MS = 300_000;

function timed(step, run) {
  const t0 = performance.now();
  const r = run();
  const seconds = (performance.now() - t0) / 1000;
  const failure = r.error?.message ?? (r.status !== 0 ? `exit ${r.status}` : step.problem?.(r.stdout));
  if (failure) throw new Error(`step ${step.id} (${step.name}) failed: ${failure}\n${r.stdout ?? ''}${r.stderr ?? ''}`);
  return { id: step.id, name: step.name, seconds, stdout: r.stdout, firstGate: Boolean(step.firstGate) };
}

/** The two install commands in an empty home; `seconds` is null when there is nothing to time them with. */
function runInstall(marketplace, execClaude) {
  const none = () => INSTALL.map(({ id, name }) => ({ id, name, seconds: null, stdout: '', firstGate: true }));
  if (!marketplace) return none();
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-quickstart-home-')));
  try {
    const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };
    const claude = (args) => {
      const plan = planCommand(execClaude, args, { env });
      return spawnSync(plan.command, plan.args, { cwd: home, env, encoding: 'utf8', timeout: INSTALL_TIMEOUT_MS, ...plan.options });
    };
    const present = (() => { try { return claude(['--version']).status === 0; } catch { return false; } })();
    if (!present) return none();
    return INSTALL.map((step) => timed({ ...step, firstGate: true }, () => claude(step.args(marketplace))));
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

/** One pass over every step in a new temp directory. Returns [{ id, name, seconds, stdout, firstGate }]. */
export function runOnce({ steps = STEPS, execPath = process.execPath, marketplace = null, execClaude = 'claude' } = {}) {
  // realpath: macOS reports the temp directory as /var/... for /private/var/...; Windows can hand back an
  // 8.3 short name. The CLI canonicalises its root, so the directory we pin must be the canonical one.
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-quickstart-')));
  try {
    // `emberdoor doctor` exits 2 when it cannot read the Claude Code version (M95 preflight). A person
    // following the quickstart runs it inside Claude Code, which sets AI_AGENT; a CI runner has no
    // Claude Code at all, so this states the version a session would: the highest floor in the data.
    const env = { ...process.env, AI_AGENT: SESSION_AI_AGENT, EMBERDOOR_PROJECT_DIR: dir, EMBERDOOR_LIB_URL: pathToFileURL(LIB).href };
    const install = runInstall(marketplace, execClaude);
    return [...install, ...steps.map((step) => {
      const input = step.input?.(dir);
      return timed(step, () => spawnSync(execPath, step.args, { cwd: dir, env, encoding: 'utf8', input }));
    })];
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const fmt = (n) => n.toFixed(3);

/** Markdown table: one row per step with min to max over the runs, a row for the path to the first gate, and a total. */
export function table(runs, { platform = `${process.env.RUNNER_OS ?? os.type()} ${os.release()}`, node = process.version } = {}) {
  const lines = [`| OS | Node | Step | Seconds (${runs.length} run${runs.length === 1 ? '' : 's'}, min to max) |`, '|---|---|---|---|'];
  const range = (xs) => {
    if (xs.some((x) => x === null)) return 'not measured';
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    return fmt(lo) === fmt(hi) ? fmt(lo) : `${fmt(lo)} to ${fmt(hi)}`;
  };
  const row = (label, xs) => lines.push(`| ${platform} | ${node} | ${label} | ${range(xs)} |`);
  const sum = (steps) => steps.reduce((n, s) => n + (s.seconds ?? 0), 0);
  runs[0].forEach((step, i) => row(typeof step.id === 'number' ? `${step.id}. ${step.name}` : step.name, runs.map((r) => r[i].seconds)));
  const skipped = runs[0].some((s) => s.seconds === null) ? ' (without the rows not measured)' : '';
  if (runs[0].some((s) => s.firstGate)) row(`**Commands up to the first gate**${skipped}`, runs.map((r) => sum(r.filter((s) => s.firstGate))));
  row(`**Total**${skipped}`, runs.map(sum));
  return lines.join('\n');
}

function main(argv) {
  const valueOf = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] ?? '' : null);
  const n = Number(valueOf('--runs') ?? 3);
  const marketplace = valueOf('--marketplace');
  if (!Number.isInteger(n) || n < 1) { console.error('--runs needs a positive integer'); return 1; }
  if (marketplace !== null && (!marketplace || marketplace.startsWith('-'))) { console.error('--marketplace needs owner/repo or a directory'); return 1; }
  let runs;
  try { runs = Array.from({ length: n }, () => runOnce({ marketplace })); } catch (e) { console.error(e.message); return 1; }
  const out = table(runs);
  console.log(out);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Quickstart timing\n\n${out}\n`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
