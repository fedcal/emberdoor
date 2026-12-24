#!/usr/bin/env node
/**
 * CLI wall time and scaling (evals/perf, items 3 and 5).
 *
 * Part A: each `emberdoor` subcommand a user runs, spawned N times in a fresh `emberdoor init` project
 *         seeded with 19 facts (the size of this repository's own memory on 2026-12-08).
 * Part B: memory scaling at 19, 200 and 2,000 synthetic facts: the library writeFact call behind
 *         memory_write (per call), `emberdoor memory index`, `emberdoor memory search` for a term that
 *         hits ~1% of facts and for one that hits none, and the prompt-context hook (per prompt).
 * Part C: `emberdoor gates report` against metrics logs of 0, 100 KB, 1 MB, 5 MB (the roll size) and
 *         5 MB + a rolled 5 MB generation.
 *
 * Closed model, one command at a time; every run's exit status is recorded and must be stable.
 * Usage: node evals/perf/bench-cli.mjs [--n 30] [--sizes 19,200,2000] [--scratch <dir>]
 * Writes evals/perf/results/cli.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { REPO, CLI, LIB, stats, timeNode, machineInfo, freshProject, writeResult, flags, scratchRoot } from './lib.mjs';

const f = flags(process.argv.slice(2));
const N = Number(f.n || 30);
const SIZES = String(f.sizes || '19,200,2000').split(',').map(Number);
const scratch = scratchRoot(f);
const { writeFact } = await import(pathToFileURL(LIB).href);

/** Seed `count` facts; fact i carries the unique tag `topic<i % 100>`, so `topic7` hits ~1%. */
function seed(proj, count) {
  const perCall = [];
  for (let i = 0; i < count; i += 1) {
    const t0 = performance.now();
    writeFact(proj, {
      type: i % 3 ? 'convention' : 'decision', scope: 'project', confidence: 'medium', source: `bench-${i}`, expires: null,
      title: `Synthetic fact ${i} on subsystem topic${i % 100} and rule ${i}`,
      body: `**Why:** generated for the scaling benchmark, entry ${i}.\n**How to apply:** apply rule ${i} of topic${i % 100} when touching module m${i}.`,
      tags: [`topic${i % 100}`, `m${i}`],
    });
    perCall.push(performance.now() - t0);
  }
  return perCall;
}

function bench(proj, args, n = N, opts = {}) {
  const ms = []; const codes = new Set(); let last = null;
  for (let i = 0; i < n; i += 1) {
    const r = timeNode(args, { cwd: proj, env: { CLAUDE_PROJECT_DIR: proj }, ...opts });
    if (r.error) throw r.error;
    ms.push(r.ms); codes.add(r.status); last = r;
  }
  return { ...stats(ms), samples: ms.map((x) => Math.round(x * 100) / 100), exitCodes: [...codes], stdoutHead: last.stdout.split('\n').slice(0, 3).join(' | ').slice(0, 200) };
}

// ------------------------------------------------------------- Part A
const projA = freshProject(scratch, 'cli');
seed(projA, 19);
const floor = path.join(projA, 'empty.mjs');
fs.writeFileSync(floor, '');
const packRef = 'jurisdiction/global-baseline';
const COMMANDS = {
  'node (empty script, floor)': [floor],
  'emberdoor --help': [CLI, '--help'],
  'emberdoor doctor': [CLI, 'doctor'],
  'emberdoor tokens': [CLI, 'tokens'],
  'emberdoor gates report': [CLI, 'gates', 'report'],
  'emberdoor memory index': [CLI, 'memory', 'index'],
  'emberdoor memory search database': [CLI, 'memory', 'search', 'database'],
  'emberdoor models audit': [CLI, 'models', 'audit'],
  'emberdoor packs list': [CLI, 'packs', 'list'],
  [`emberdoor packs check ${packRef}`]: [CLI, 'packs', 'check', packRef],
  'emberdoor runbooks': [CLI, 'runbooks'],
};
const cli = {};
for (const [name, args] of Object.entries(COMMANDS)) {
  const cold = timeNode(args, { cwd: projA, env: { CLAUDE_PROJECT_DIR: projA } });
  cli[name] = { cold: Math.round(cold.ms * 100) / 100, ...bench(projA, args) };
  process.stderr.write(`${name}: p50 ${cli[name].p50} ms exit ${cli[name].exitCodes}\n`);
}

// ------------------------------------------------------------- Part B
const HOOK = path.join(REPO, 'plugins', 'emberdoor-core', 'hooks', 'prompt-context.mjs');
const scaling = {};
for (const size of SIZES) {
  const proj = freshProject(scratch, `facts${size}`);
  const t0 = performance.now();
  const perCall = seed(proj, size);
  const seedSeconds = (performance.now() - t0) / 1000;
  const lastWrites = perCall.slice(-Math.min(50, perCall.length));
  const prompt = (q) => ({ input: JSON.stringify({ cwd: proj, hook_event_name: 'UserPromptSubmit', prompt: q, session_id: 's' }), env: { CLAUDE_PLUGIN_ROOT: path.join(REPO, 'plugins', 'emberdoor-core') } });
  const idxFile = path.join(proj, '.emberdoor', 'memory', 'INDEX.md');
  scaling[size] = {
    seedSeconds: Math.round(seedSeconds * 100) / 100,
    writeFactLast50: stats(lastWrites),
    memoryIndex: bench(proj, [CLI, 'memory', 'index']),
    indexBytes: fs.statSync(idxFile).size,
    searchHit1pct: bench(proj, [CLI, 'memory', 'search', 'topic7']),
    searchNoHit: bench(proj, [CLI, 'memory', 'search', 'zzqqnomatch']),
    promptContextHit: bench(proj, [HOOK], N, prompt('Which rule applies to subsystem topic7 here?')),
    promptContextNoHit: bench(proj, [HOOK], N, prompt('Please rename the variable foo to bar in the helper.')),
    tokens: bench(proj, [CLI, 'tokens'], Math.min(N, 10)),
    project: proj,
  };
  process.stderr.write(`facts ${size}: seed ${seedSeconds.toFixed(1)}s search p50 ${scaling[size].searchHit1pct.p50}\n`);
}

// ------------------------------------------------------------- Part C
const GATES = ['rm-recursive-force', 'git-push-force', 'read-before-write', 'secret:aws-access-key-id'];
const KINDS = ['gate_blocked', 'gate_escalated', 'override_used'];
function fillLog(file, bytes) {
  const lines = [];
  let size = 0; let i = 0;
  while (size < bytes) {
    const l = JSON.stringify({ ts: new Date(1765000000000 + i * 1000).toISOString(), kind: KINDS[i % 3], gate: GATES[i % 4] });
    lines.push(l); size += l.length + 1; i += 1;
  }
  fs.writeFileSync(file, lines.length ? `${lines.join('\n')}\n` : '');
  return lines.length;
}
const LOGS = [['empty', 0, 0], ['100KB', 100 * 1024, 0], ['1MB', 2 ** 20, 0], ['5MB', 5 * 2 ** 20, 0], ['5MB+rolled 5MB', 5 * 2 ** 20, 5 * 2 ** 20]];
const gates = {};
for (const [label, live, rolled] of LOGS) {
  const proj = freshProject(scratch, 'gates');
  const m = path.join(proj, '.emberdoor', 'metrics');
  const lines = fillLog(path.join(m, 'events.jsonl'), live) + (rolled ? fillLog(path.join(m, 'events.1.jsonl'), rolled) : 0);
  gates[label] = { lines, ...bench(proj, [CLI, 'gates', 'report'], Math.min(N, 20)) };
  process.stderr.write(`gates report ${label}: p50 ${gates[label].p50}\n`);
}

console.log(writeResult('cli', { machine: machineInfo(), n: N, cli, scaling, gatesReport: gates }));
