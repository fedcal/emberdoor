#!/usr/bin/env node
/**
 * The paid measurement, prepared for the maintainer. Without --execute it prints the plan and a cost
 * envelope and starts nothing.
 *
 *   node evals/graph/run.mjs                                   # dry run (also --dry-run)
 *   node evals/graph/run.mjs --execute --model <full id> --max-budget-usd <per run> [--limit N]
 *
 * Both arms are the agent `context-broker` with the same tools and the same question. A0 has the kernel
 * only and searches with Glob and Grep, as it does today. A1 also has emberdoor-graph, with a graph built
 * before the first question. Nothing in the prompt names the graph: whether the broker uses it is part of
 * what is measured, and the report counts its lookups.
 * NOT VERIFIED, because no session was ever started: that `--setting-sources ""` with `--strict-mcp-config`
 * keeps every installed plugin out, and that `--agent` finds an agent of a `--plugin-dir`. Check one item
 * (`--limit 1`) before the full set.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadQuestions, lookups, snapshot, ROOT, GRAPH_CLI, KERNEL } from './lib.mjs';
import { stateName } from '../../plugins/emberdoor-graph/lib/state-folders.mjs';
import { loadPricing, priceFor, envelope } from '../outcome/lib.mjs';
import { parseStreamJson } from '../outcome/harness.mjs';

/** Assumed tokens of one session, for the envelope only. Nothing measured stands behind them. */
export const ASSUMED = Object.freeze({ inputLow: 10_000, inputHigh: 100_000, outputLow: 200, outputHigh: 2_000 });
const ARMS = ['A0', 'A1'];

export const prompt = (q) => `${q.question}\nReply with the paths only, one per line, relative to the project root.`;

export function flags(arm, { model, budget }) {
  const plugins = ['emberdoor-core', ...(arm === 'A1' ? ['emberdoor-graph'] : [])];
  const allowed = ['Read', 'Grep', 'Glob', `Bash(node "${KERNEL}" graph:*)`];
  return [...plugins.flatMap((p) => ['--plugin-dir', path.join(ROOT, 'plugins', p)]), '--agent', 'emberdoor-core:context-broker', '--output-format', 'stream-json', '--verbose', '--model', model, '--max-budget-usd', String(budget),
    '--tools', 'Read,Grep,Glob,Bash,Skill', '--allowedTools', allowed.join(','), '--setting-sources', '', '--strict-mcp-config'];
}

export function plan(argv) {
  const at = (name) => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };
  const questions = loadQuestions().slice(0, Number(at('--limit') ?? Infinity));
  const model = at('--model');
  const runs = questions.length * ARMS.length;
  const price = model ? priceFor(loadPricing(ROOT), model) : { priced: false, reason: 'pass --model with the full id to price' };
  return { execute: argv.includes('--execute'), model, budget: at('--max-budget-usd'), questions, runs, envelope: envelope(runs, { tokens: ASSUMED, price }) };
}

/** What one finished session says: usage, and how many of the expected files it named. */
export function outcome(stdout, q) {
  const { usage, finalMessage, cliReportedCostUsd } = parseStreamJson(stdout);
  const named = new Set((finalMessage ?? '').split('\n').map((l) => l.replace(/[`*\s-]+$|^[`*\s-]+/g, '')));
  return { usage, costUsd: cliReportedCostUsd, found: q.expected.filter((f) => named.has(f)).length };
}

function session(cwd, arm, q, opts) {
  const before = lookups(cwd);
  const r = spawnSync('claude', ['-p', ...flags(arm, opts)], { cwd, input: prompt(q), encoding: 'utf8', timeout: 10 * 60_000, maxBuffer: 256 * 1024 * 1024 });
  return { ...outcome(r.stdout, q), lookups: lookups(cwd) - before };
}

function main(argv) {
  const p = plan(argv);
  const e = p.envelope;
  process.stdout.write(`${p.questions.length} questions x ${ARMS.length} arms = ${p.runs} sessions\n`);
  process.stdout.write(`estimated tokens: input ${e.tokens.inputLow}-${e.tokens.inputHigh}, output ${e.tokens.outputLow}-${e.tokens.outputHigh}\n`);
  process.stdout.write(e.cost ? `estimated cost: ${e.cost.low.toFixed(2)}-${e.cost.high.toFixed(2)} ${e.cost.currency} (prices as of ${e.cost.asOf})\n` : `cost not estimated: ${e.unpricedReason}\n`);
  if (!p.execute) { process.stdout.write('dry run: no session started\n'); return 0; }
  if (!p.model || !(Number(p.budget) > 0)) { process.stderr.write('--execute needs --model and --max-budget-usd\n'); return 2; }
  // One copy per arm: a graph lying in A0's tree would be searched like any other file.
  const dirs = Object.fromEntries(ARMS.map((a) => [a, snapshot(p.questions[0].commit)]));
  const date = new Date().toISOString().slice(0, 10);
  const out = path.join(ROOT, 'evals', 'runs', `graph-${date}-${process.pid}.json`);
  const run = { model: p.model, claudeVersion: execFileSync('claude', ['--version'], { encoding: 'utf8' }).trim(), date, items: [] };
  try {
    for (const arm of ARMS) {
      const settings = path.join(dirs[arm], '.claude', 'settings.local.json');
      fs.mkdirSync(path.dirname(settings), { recursive: true });
      fs.writeFileSync(settings, JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-graph@emberdoor': arm === 'A1' } }));
    }
    execFileSync(process.execPath, [GRAPH_CLI, 'build', '--root', dirs.A1]);
    // The graph is asked through its command; its file must not turn up in A1's own searches.
    fs.appendFileSync(path.join(dirs.A1, '.git', 'info', 'exclude'), `${stateName(dirs.A1)}/graph/\n`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    for (const q of p.questions) {
      const item = { id: q.id, expected: q.expected.length };
      for (const arm of ARMS) item[arm] = session(dirs[arm], arm, q, p);
      run.items.push(item);
      fs.writeFileSync(out, `${JSON.stringify(run, null, 2)}\n`); // an interrupted run keeps what finished
    }
  } finally {
    for (const dir of Object.values(dirs)) fs.rmSync(dir, { recursive: true, force: true });
  }
  process.stdout.write(`wrote ${path.relative(ROOT, out)}; now: node evals/graph/report.mjs ${path.relative(ROOT, out)}\n`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
