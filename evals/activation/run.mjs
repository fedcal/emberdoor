#!/usr/bin/env node
/**
 * Does a request in plain words load the Emberdoor skill or agent it should?
 *
 *   node evals/activation/run.mjs                      # the plan, how precise it can be, its cost; starts nothing
 *   node evals/activation/run.mjs --inventory          # which shipped assets have cases; exit 1 while some have none
 *   node evals/activation/run.mjs --phrases            # trigger phrases two descriptions share (question Q62)
 *   node evals/activation/run.mjs --assets 'emberdoor-core:*' --trials 5 --model <full id> --cap 0.50
 *   ... --execute --approval fact-00NN                 # costs money; the maintainer only
 *   node evals/activation/run.mjs --report <run.json>  # print a finished run
 *
 * --execute is refused until a `decision` fact in this project's memory names the plan's hash.
 * Exit codes: 0 done, 1 a finding (no case, or an asset that did not load, or loaded where it should not),
 * 2 refused, mistyped or not measured.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadPricing, priceFor, envelope } from '../outcome/lib.mjs';
import { authInFreshConfig, cleanEnv } from '../outcome/harness.mjs';
import { writeRunFile } from '../outcome/run.mjs';
import { planSpawn } from '../../plugins/emberdoor-core/scripts/win-spawn.mjs';
import { activeFacts } from '../../plugins/emberdoor-core/lib/emberdoor.mjs';
import {
  ASSUMED_TOKENS_PER_TRIAL, DEFAULT_TRIALS, FINDINGS, coverage, finished, firedAssets, inventory, loadCases, matchAssets, offered, planHash, planTrials, sharedPhrases, summarise, worstHalfWidth,
} from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');
export const CASES = path.join(HERE, 'cases.v1.jsonl');
const TRIAL_TIMEOUT_MS = 5 * 60 * 1000;
/** Choosing an asset needs none of these; without them a trial cannot change or fetch anything. */
const DENIED = ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'WebFetch', 'WebSearch'];

const FLAGS = ['--inventory', '--phrases', '--execute'];
const VALUES = ['--report', '--assets', '--trials', '--model', '--cap', '--approval', '--pricing', '--out'];

/** The options, or an error for one that does not exist: a mistyped option must not plan something else. */
export function args(argv) {
  const given = new Map();
  for (let i = 0; i < argv.length; i += 1) {
    const n = argv[i];
    if (FLAGS.includes(n)) { given.set(n, true); continue; }
    if (!VALUES.includes(n)) throw new Error(`unknown option ${n}; there are ${[...FLAGS, ...VALUES].join(', ')}`);
    i += 1;
    if (argv[i] === undefined || argv[i].startsWith('--')) throw new Error(`${n} needs a value`);
    given.set(n, argv[i]);
  }
  const opt = (n, d = null) => given.get(n) ?? d;
  return {
    inventory: given.has('--inventory'), phrases: given.has('--phrases'), execute: given.has('--execute'), report: opt('--report'),
    assets: opt('--assets', '*'), trials: Number(opt('--trials', DEFAULT_TRIALS)), model: opt('--model'), cap: Number(opt('--cap', NaN)),
    approval: opt('--approval'), pricing: opt('--pricing'), out: opt('--out'),
  };
}

export function describePlan(a, { root = ROOT, cases = loadCases(CASES) } = {}) {
  const { assets } = inventory(root);
  const unknown = a.assets.split(',').filter((p) => !matchAssets(p, assets.map((x) => x.id)).length);
  if (unknown.length) throw new Error(`no shipped asset that the model may choose is called ${unknown.join(', ')}`);
  const ids = matchAssets(a.assets, assets.map((x) => x.id)).filter((id) => cases.some((c) => c.asset === id));
  const chosen = assets.filter((x) => ids.includes(x.id));
  const plan = planTrials(cases, { assets: ids, trials: a.trials });
  const hash = planHash(plan, chosen, { model: a.model, capPerTrialUsd: a.cap });
  const price = a.model ? priceFor(loadPricing(root, a.pricing), a.model) : { priced: false, reason: 'no --model' };
  const env = envelope(plan.length, { tokens: ASSUMED_TOKENS_PER_TRIAL, price });
  const pos = plan.filter((t) => t.expect === 'fires');
  const perAsset = ids.length ? pos.length / ids.length : 0;
  const reviewed = cases.filter((c) => ids.includes(c.asset) && c.origin === 'reviewed').length;
  const lines = [
    `Assets: ${ids.length} of ${assets.length} shipped (the rest have no case, or were not asked for)`,
    `Runs:   ${plan.length} (${pos.length} that should load the asset, ${plan.length - pos.length} near misses that should not; ${a.trials} per request)`,
    `Precision: ${perAsset ? `an asset's rate rests on ${perAsset} runs, so the true rate can be up to ${Math.round(worstHalfWidth(perAsset) * 100)} points away on either side (95% interval, widest case)` : 'nothing to measure'}`,
    `Requests: ${reviewed} reviewed by a person, ${cases.filter((c) => ids.includes(c.asset)).length - reviewed} generated`,
    `Tokens: ${env.tokens.inputLow.toLocaleString('en')} to ${env.tokens.inputHigh.toLocaleString('en')} in, ${env.tokens.outputLow.toLocaleString('en')} to ${env.tokens.outputHigh.toLocaleString('en')} out (ASSUMED: no run exists yet)`,
    env.cost ? `Cost:   ${env.cost.low.toFixed(2)} to ${env.cost.high.toFixed(2)} ${env.cost.currency ?? ''} (prices of ${env.cost.asOf ?? 'an unknown date'})` : `Cost:   UNPRICED (${env.unpricedReason})`,
    Number.isFinite(a.cap) ? `Cap:    ${a.cap} USD for each run, so never more than ${(a.cap * plan.length).toFixed(2)} USD` : 'Cap:    none given (--cap <usd per run> is required to execute)',
    `Plan:   ${hash}`,
  ];
  return { plan, ids, assets: chosen, hash, lines };
}

/** Why --execute must not start; empty means it may. `facts` are the active facts of the project. */
export function refusals(a, { hash, plan, facts, auth }) {
  const out = [];
  if (!plan.length) out.push('the plan is empty');
  if (!a.model || !/^claude-/.test(a.model)) out.push('--model <full id> is required (an alias can change between runs)');
  if (!(a.cap > 0)) out.push('--cap <usd per run> is required');
  const fact = facts.find((f) => f.id === a.approval);
  if (!fact || fact.type !== 'decision' || !String(fact.body).includes(hash)) {
    out.push(`--approval must name an active \`decision\` fact whose text holds the plan hash ${hash}: the maintainer approves this plan and its cap, nobody else`);
  }
  if (auth && !auth.loggedIn) out.push(`claude is not signed in inside a fresh configuration folder (${auth.method}): export CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY`);
  return out;
}

export function trialFlags(trial, a, pluginsDir = path.join(ROOT, 'plugins')) {
  const plugin = trial.asset.split(':')[0];
  return ['--output-format', 'stream-json', '--verbose', '--model', a.model, '--max-turns', '2',
    '--max-budget-usd', String(a.cap), '--no-session-persistence', '--disallowedTools', DENIED.join(','),
    ...[...new Set(['emberdoor-core', plugin])].flatMap((p) => ['--plugin-dir', path.join(pluginsDir, p)])];
}

/** One request, in an empty folder with an empty configuration. */
function claudeTrial(trial, a) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'activation-'));
  const config = fs.mkdtempSync(path.join(os.tmpdir(), 'activation-cfg-'));
  try {
    const s = planSpawn('claude', trial.prompt, trialFlags(trial, a));
    const r = spawnSync(s.command, s.args, {
      cwd, encoding: 'utf8', input: s.stdin ?? undefined, timeout: TRIAL_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024,
      env: { ...cleanEnv(), CLAUDE_CONFIG_DIR: config }, ...s.options,
    });
    return r.stdout;
  } finally { for (const d of [cwd, config]) fs.rmSync(d, { recursive: true, force: true }); }
}

/** Runs the plan and rewrites the file after each trial, so a stop loses one trial at most. */
export function execute({ plan, ids }, a, header, { runTrial = claudeTrial, save = () => {} } = {}) {
  const results = [];
  for (const t of plan) {
    const stdout = runTrial(t, a);
    const fired = firedAssets(stdout);
    // A choice that was made counts even if the budget ended the turn. Silence counts only in a finished
    // turn of a session that had the asset on offer.
    results.push({ id: t.id, asset: t.asset, expect: t.expect, origin: t.origin, trial: t.trial, fired, void: !fired.includes(t.asset) && !(finished(stdout) && offered(stdout, t.asset)) });
    save({ ...header, complete: results.length === plan.length, assets: summarise(results, ids), results });
  }
  return summarise(results, ids);
}

const pct = (w) => (w.p === null ? 'not measured' : `${w.x} of ${w.n} (95% ${Math.round(w.low * 100)}-${Math.round(w.high * 100)}%)`);
export const reportLines = (rows) => rows.map((r) => `${r.verdict.padEnd(12)} ${r.asset}: loaded ${pct(r.fires)}; on a near miss ${pct(r.falseFires)}${r.siblings.length ? `; instead: ${r.siblings.join(', ')}` : ''}${r.void ? `; ${r.void} void` : ''}`);
const verdictCode = (rows) => (rows.some((r) => FINDINGS.includes(r.verdict)) ? 1 : !rows.length || rows.some((r) => r.verdict !== 'FIRES' || r.void) ? 2 : 0);

function report(file) {
  const run = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(run?.assets)) throw new Error(`${file} is not the report of a run`);
  console.log(run.assets.length ? reportLines(run.assets).join('\n') : 'The report holds no asset: nothing was measured.');
  return run.complete ? verdictCode(run.assets) : 2;
}

function main(argv) {
  const a = args(argv);
  if (a.report) return report(a.report);
  const { assets, commandOnly } = inventory(ROOT);
  const cases = loadCases(CASES);
  if (a.inventory) {
    const c = coverage(assets, cases);
    console.log(`${c.covered}/${c.total} assets have cases; ${commandOnly.length} more are started only by the user.`);
    for (const id of c.missing) console.log(`  no case: ${id}`);
    for (const id of c.orphan) console.log(`  the case names an asset that is not shipped: ${id}`);
    return c.missing.length || c.orphan.length ? 1 : 0;
  }
  if (a.phrases) {
    const { pairs, common, silent } = sharedPhrases(assets);
    console.log(`${pairs.length} pairs of ${assets.length} descriptions share a three-word phrase in their "Use when" part.`);
    for (const p of pairs.slice(0, 20)) console.log(`  ${p.phrases.length}  ${p.a} + ${p.b}: ${p.phrases.join(' | ')}`);
    console.log(`Phrases in more than two descriptions: ${common.map(([p, n]) => `${p} (${n})`).join(', ') || 'none'}`);
    console.log(`Descriptions with no "Use when" phrase: ${silent.length}`);
    return 0;
  }
  const d = describePlan(a);
  console.log(d.lines.join('\n'));
  if (!a.execute) { console.log('Dry run: nothing was started.'); return 0; }
  const early = refusals(a, { ...d, facts: activeFacts(ROOT) });
  const refuse = early.length ? early : refusals(a, { ...d, facts: activeFacts(ROOT), auth: authInFreshConfig() });
  if (refuse.length) { console.error(`Refusing to execute:\n- ${refuse.join('\n- ')}`); return 2; }
  const v = spawnSync('claude', ['--version'], { encoding: 'utf8', env: cleanEnv(), timeout: 30000 });
  const at = new Date().toISOString();
  const header = { eval: 'activation', cases: 'activation/cases.v1', plan: d.hash, approval: a.approval, model: a.model, claudeCode: String(v.stdout ?? '').trim() || null, at, trials: a.trials };
  const out = path.resolve(a.out ?? path.join(ROOT, 'evals', 'runs', `activation-${at.replace(/[:.]/g, '-')}.json`));
  const rows = execute(d, a, header, { save: (data) => writeRunFile(out, data) });
  console.log(`${reportLines(rows).join('\n')}\nWrote ${out}`);
  return verdictCode(rows);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 2; }
}
