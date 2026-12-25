#!/usr/bin/env node
/**
 * The "Scan wide, strike narrow" eval harness (ROADMAP §4.1, M13). One command, later:
 *
 *   node evals/lateral-strike/run.mjs                       # dry run: print the plan and its size, spawn nothing
 *   node evals/lateral-strike/run.mjs --execute --k 3       # real run: costs money; maintainer only
 *       [--arms C0,C1,C2,C3] [--split dev|heldout] [--limit N] [--out evals/runs/<date>-<hash>.json]
 *
 * Each (item, arm, seed) runs in a fresh git worktree at the item's parent commit, with the
 * pilot agent's text replaced by the arm's materialisation. Per-item outcomes are written, never
 * only aggregates. Tests drive `runEval` with an injected fake runner; nothing here is run by CI.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ARMS, materialiseArm, gradeItem } from './lib.mjs';
import { extractCard } from '../../scripts/lib/lateral-card.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
export const DATASET = path.join(HERE, 'dataset.v1.jsonl');

export function loadDataset(file = DATASET) {
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

/** The list of runs a configuration implies; pure, so the dry run and the tests agree. */
export function planRuns(items, { arms = Object.keys(ARMS), k = 3, split = 'dev', limit = Infinity } = {}) {
  const chosen = items.filter((i) => i.split === split).slice(0, limit);
  return chosen.flatMap((item) => arms.flatMap((arm) => Array.from({ length: k }, (_, seed) => ({ item, arm, seed }))));
}

/** Run every planned case through `runner(run, materialised) -> { text, artifacts, usage }`. */
export async function runEval(runs, runner, { pilotFile, card }) {
  const results = [];
  for (const run of runs) {
    const agent = pilotFile[run.item.agent];
    const materialised = materialiseArm(run.arm, agent, card);
    const started = Date.now();
    const output = await runner(run, materialised);
    results.push({
      id: run.item.id, arm: run.arm, seed: run.seed, class: run.item.class, agent: run.item.agent,
      checks: gradeItem(run.item, output), usage: output?.usage ?? null, wallMs: Date.now() - started,
    });
  }
  return results;
}

/** The real runner: a worktree at the parent commit, the arm's agent text, `claude -p --agent`. */
export function claudeRunner(run, materialised) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lateral-eval-'));
  execFileSync('git', ['-C', ROOT, 'worktree', 'add', '--detach', dir, run.item.source.parent], { stdio: 'ignore' });
  try {
    const agentsDir = path.join(dir, '.claude', 'agents');
    fs.mkdirSync(agentsDir, { recursive: true });
    fs.writeFileSync(path.join(agentsDir, `${run.item.agent}.md`), materialised.agent);
    const r = spawnSync('claude', ['-p', '--agent', run.item.agent, '--output-format', 'json', `${materialised.promptPrefix}${run.item.input}`], { cwd: dir, encoding: 'utf8', timeout: 15 * 60 * 1000 });
    let parsed = {};
    try { parsed = JSON.parse(r.stdout); } catch { /* recorded as empty output */ }
    return { text: parsed.result ?? '', artifacts: [], usage: parsed.usage ?? null };
  } finally {
    execFileSync('git', ['-C', ROOT, 'worktree', 'remove', '--force', dir], { stdio: 'ignore' });
  }
}

function pilotTexts() {
  const pilot = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/emberdoor-core/data/lateral-pilot.json'), 'utf8'));
  return Object.fromEntries(pilot.agents.map((a) => [a.name, fs.readFileSync(path.join(ROOT, a.file), 'utf8')]));
}

async function main(argv) {
  const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
  const arms = opt('--arms', 'C0,C1,C2,C3').split(',');
  const runs = planRuns(loadDataset(), { arms, k: Number(opt('--k', 3)), split: opt('--split', 'dev'), limit: Number(opt('--limit', Infinity)) });
  const datasetHash = crypto.createHash('sha256').update(fs.readFileSync(DATASET)).digest('hex');
  console.log(`dataset.v1 sha256 ${datasetHash}; ${runs.length} runs (${arms.join(',')}).`);
  if (!argv.includes('--execute')) { console.log('Dry run: nothing spawned. Add --execute to run (costs model tokens).'); return; }
  const card = extractCard(fs.readFileSync(path.join(ROOT, 'plugins/emberdoor-core/references/lateral-strike.md'), 'utf8'));
  const results = await runEval(runs, claudeRunner, { pilotFile: pilotTexts(), card });
  const out = opt('--out', path.join(ROOT, 'evals', 'runs', `${new Date().toISOString().slice(0, 10)}-${datasetHash.slice(0, 8)}.json`));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ dataset: 'lateral-strike/dataset.v1', datasetHash, arms, results }, null, 2) + '\n');
  console.log(`Wrote ${out}. Analyse with lib.mjs pairedBootstrap / decide, per stratum.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
