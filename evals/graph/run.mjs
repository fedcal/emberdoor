#!/usr/bin/env node
/**
 * The paid measurement, prepared for the maintainer. Without --execute it prints the plan and a cost
 * envelope and starts nothing.
 *
 *   node evals/graph/run.mjs                                   # dry run (also --dry-run)
 *   node evals/graph/run.mjs --execute --model <full id> --max-budget-usd <per run> [--limit N]
 *
 * A0 is a session that searches with Read, Grep and Glob. A1 is the same session that may also run
 * the graph command and is told it exists. This is NOT yet the comparison of the roadmap, which is
 * `context-broker` with and without the plugin: the broker has no graph rule today.
 * NOT VERIFIED: that `--setting-sources ""` with `--strict-mcp-config` keeps every installed plugin
 * out. Check one run of each arm before the full set.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadQuestions, snapshot, ROOT, GRAPH_CLI } from './lib.mjs';
import { loadPricing, priceFor, envelope } from '../outcome/lib.mjs';
import { parseStreamJson } from '../outcome/harness.mjs';

/** Assumed tokens of one session, for the envelope only. Nothing measured stands behind them. */
export const ASSUMED = Object.freeze({ inputLow: 10_000, inputHigh: 100_000, outputLow: 200, outputHigh: 2_000 });
const ARMS = ['A0', 'A1'];

export function prompt(arm, q) {
  const graph = arm === 'A1' ? `A graph of this project is built. Ask it first: node "${GRAPH_CLI}" importers <file> --root .\n` : '';
  return `${graph}${q.question}\nReply with the paths only, one per line, relative to the project root.`;
}

export function flags(arm, { model, budget }) {
  const tools = ['Read', 'Grep', 'Glob', ...(arm === 'A1' ? ['Bash'] : [])];
  const allowed = ['Read', 'Grep', 'Glob', ...(arm === 'A1' ? [`Bash(node "${GRAPH_CLI}":*)`] : [])];
  return ['--output-format', 'stream-json', '--verbose', '--model', model, '--max-budget-usd', String(budget),
    '--tools', tools.join(','), '--allowedTools', allowed.join(','), '--setting-sources', '', '--strict-mcp-config'];
}

export function plan(argv) {
  const at = (name) => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };
  const questions = loadQuestions().slice(0, Number(at('--limit') ?? Infinity));
  const model = at('--model');
  const runs = questions.length * ARMS.length;
  const price = model ? priceFor(loadPricing(ROOT), model) : { priced: false, reason: 'pass --model with the full id to price' };
  return { execute: argv.includes('--execute'), model, budget: at('--max-budget-usd'), questions, runs, envelope: envelope(runs, { tokens: ASSUMED, price }) };
}

/** What one finished session says: usage, the expected files it named, and how often it ran the graph. */
export function outcome(stdout, q) {
  const { usage, finalMessage, cliReportedCostUsd, commands } = parseStreamJson(stdout);
  const named = new Set((finalMessage ?? '').split('\n').map((l) => l.replace(/[`*\s-]+$|^[`*\s-]+/g, '')));
  return {
    usage, costUsd: cliReportedCostUsd, found: q.expected.filter((f) => named.has(f)).length,
    graphCommands: commands.filter((c) => c.includes(GRAPH_CLI)).length,
  };
}

function session(cwd, arm, q, opts) {
  const r = spawnSync('claude', ['-p', ...flags(arm, opts)], { cwd, input: prompt(arm, q), encoding: 'utf8', timeout: 10 * 60_000, maxBuffer: 256 * 1024 * 1024 });
  return outcome(r.stdout, q);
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
    execFileSync(process.execPath, [GRAPH_CLI, 'build', '--root', dirs.A1]);
    // The graph is asked through its command; its file must not turn up in A1's own searches.
    fs.appendFileSync(path.join(dirs.A1, '.git', 'info', 'exclude'), '.emberdoor/graph/\n');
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
