#!/usr/bin/env node
/**
 * Time the scriptable steps of the quickstart in a fresh temporary directory (ROADMAP M04, closing M03's
 * "Windows and Linux are not measured"). Node standard library only; every child is spawned in exec form
 * (no shell), so the same code runs on Linux, macOS and Windows.
 *
 * The steps are the ones the "How long it takes" section of the quickstart lists:
 *   1 foundry init   2 seed one fact (the library call behind memory_write)   3 foundry memory index
 *   4 foundry memory search database   6 foundry tokens   7 foundry doctor
 * Not timed, for the reasons the quickstart gives: the /plugin commands and the agent turns.
 *
 * Usage: node scripts/quickstart-timing.mjs [--runs N]
 * Prints a Markdown table (OS, Node, step, seconds) and appends it to $GITHUB_STEP_SUMMARY when set.
 * Exits 1 if any step exits non-zero: a timing of a failing command means nothing.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CLI = path.join(REPO, 'plugins', 'foundry-core', 'bin', 'foundry.mjs');
const LIB = path.join(REPO, 'plugins', 'foundry-core', 'lib', 'foundry.mjs');
const FLOORS = JSON.parse(fs.readFileSync(path.join(REPO, 'plugins', 'foundry-core', 'data', 'runtime-support.json'), 'utf8')).protections.map((p) => p.floor);
const byTriple = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
const SESSION_AI_AGENT = `claude-code_${[...FLOORS].sort(byTriple).pop().replace(/\./g, '-')}_harness`;

// The memory_write call from the quickstart, as the library function the MCP tool wraps. Root and library
// location arrive through the environment, so no path is ever interpolated into source code.
const SEED = `
  const { writeFact, buildIndex } = await import(process.env.FOUNDRY_LIB_URL);
  const root = process.env.FOUNDRY_PROJECT_DIR;
  writeFact(root, {
    type: 'decision', scope: 'project', confidence: 'high', source: 'adr-0004', expires: null,
    title: 'PostgreSQL 16 is the only supported database',
    body: '**Why:** we depend on MERGE and partition-wise joins; MySQL 8 has neither.\\n**How to apply:** write migrations as plain SQL.',
    tags: ['database', 'postgres', 'migrations'],
  });
  buildIndex(root);
`;

export const STEPS = [
  { id: 1, name: 'foundry init', args: [CLI, 'init'] },
  { id: 2, name: 'seed a fact (library call)', args: ['--input-type=module', '-e', SEED] },
  { id: 3, name: 'foundry memory index', args: [CLI, 'memory', 'index'] },
  { id: 4, name: 'foundry memory search database', args: [CLI, 'memory', 'search', 'database'] },
  { id: 6, name: 'foundry tokens', args: [CLI, 'tokens'] },
  { id: 7, name: 'foundry doctor', args: [CLI, 'doctor'] },
];

/** One pass over every step in a new temp directory. Returns [{ id, name, seconds, stdout }]. */
export function runOnce({ steps = STEPS, execPath = process.execPath } = {}) {
  // realpath: macOS reports the temp directory as /var/... for /private/var/...; Windows can hand back an
  // 8.3 short name. The CLI canonicalises its root, so the directory we pin must be the canonical one.
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-quickstart-')));
  // The quickstart is followed inside a project. An empty directory has no stack, and `foundry doctor`
  // then exits 2 on its verify-profile line (M94): this is the smallest project that has one.
  fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify({ name: 'quickstart', private: true, scripts: { test: 'node --test' } }, null, 2)}\n`);
  try {
    // `foundry doctor` exits 2 when it cannot read the Claude Code version (M95 preflight). A person
    // following the quickstart runs it inside Claude Code, which sets AI_AGENT; a CI runner has no
    // Claude Code at all, so this states the version a session would: the highest floor in the data.
    const env = { ...process.env, AI_AGENT: SESSION_AI_AGENT, FOUNDRY_PROJECT_DIR: dir, FOUNDRY_LIB_URL: pathToFileURL(LIB).href };
    return steps.map((step) => {
      const t0 = performance.now();
      const r = spawnSync(execPath, step.args, { cwd: dir, env, encoding: 'utf8' });
      const seconds = (performance.now() - t0) / 1000;
      if (r.error || r.status !== 0) {
        throw new Error(`step ${step.id} (${step.name}) failed: ${r.error?.message ?? `exit ${r.status}`}\n${r.stdout}${r.stderr}`);
      }
      return { id: step.id, name: step.name, seconds, stdout: r.stdout };
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const fmt = (n) => n.toFixed(3);

/** Markdown table: one row per step with min to max over the runs, and a total row. */
export function table(runs, { platform = `${process.env.RUNNER_OS ?? os.type()} ${os.release()}`, node = process.version } = {}) {
  const lines = [`| OS | Node | Step | Seconds (${runs.length} run${runs.length === 1 ? '' : 's'}, min to max) |`, '|---|---|---|---|'];
  const range = (xs) => {
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    return fmt(lo) === fmt(hi) ? fmt(lo) : `${fmt(lo)} to ${fmt(hi)}`;
  };
  runs[0].forEach((step, i) => {
    lines.push(`| ${platform} | ${node} | ${step.id}. ${step.name} | ${range(runs.map((r) => r[i].seconds))} |`);
  });
  lines.push(`| ${platform} | ${node} | **Total** | ${range(runs.map((r) => r.reduce((n, s) => n + s.seconds, 0)))} |`);
  return lines.join('\n');
}

function main(argv) {
  const at = argv.indexOf('--runs');
  const n = at >= 0 ? Number(argv[at + 1]) : 3;
  if (!Number.isInteger(n) || n < 1) { console.error('--runs needs a positive integer'); return 1; }
  let runs;
  try { runs = Array.from({ length: n }, () => runOnce()); } catch (e) { console.error(e.message); return 1; }
  const out = table(runs);
  console.log(out);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Quickstart timing\n\n${out}\n`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
