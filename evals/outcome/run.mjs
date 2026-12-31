#!/usr/bin/env node
/**
 * The outcome eval: does a Claude Code session equipped with Emberdoor deliver better task outcomes
 * than the same session without it? One command:
 *
 *   node evals/outcome/run.mjs                      # dry run: the plan, its size and cost envelope; spawns nothing
 *   node evals/outcome/run.mjs --self-check         # grade every reference solution and start state (no model)
 *   node evals/outcome/run.mjs --self-check --candidate   # the same for the items proposed for dataset.v2
 *   node evals/outcome/run.mjs --analyse <run.json> # report a finished run (no model)
 *   node evals/outcome/run.mjs --probe --model <full id> --claude-version <x.y.z> --max-usd-per-run <n> --max-usd-total <n>
 *       [--separate-account <name>]                 # isolation (2 runs); in a container, a VM or a separate account only
 *   node evals/outcome/run.mjs --execute --model <full id> --claude-version <x.y.z> --isolation-verified --max-usd-per-run <n> --max-usd-total <n>
 *       [--arms B0,B1[,B2]] [--k 3] [--split dev|heldout|all] [--limit N] [--out evals/runs/<file>.json]
 *       [--resume <run.json>] [--superpowers-dir <dir>, B2 only]
 *                                                   # real run: costs money; maintainer only
 *
 * The run file is rewritten before and after every run: a session is written down, with its ceiling
 * reserved, before it starts, so an interrupted one is still counted; `--resume <file>` continues it after checking that dataset, suite, harness, arm setup,
 * model, arms, k and split are unchanged. Void runs are retried on resume and kept as attempts.
 *
 * Dry-run options: --arms, --k, --split, --limit, --model (a full id is needed to price),
 * --pricing <path>, --tokens-in <low:high>, --tokens-out <low:high>.
 *
 * Each (item, arm, replicate) runs in a fresh git repository under the OS temp dir, never inside
 * this checkout, so the hidden tests and reference solutions are not reachable by path. Per-run
 * outcomes are written, never only aggregates. Tests drive `runEval` with an injected runner.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ARMS, DEFAULT_ARMS, BASELINE_ARM, DEFAULT_K, ASSUMED_TOKENS_PER_RUN, RUN_TIMEOUT_MINUTES, RULE,
  planRuns, loadPricing, priceFor, envelope, mdeItems, mdeTwoProportions, compareArms,
} from './lib.mjs';
import { judgeRun, armContaminated } from './judge.mjs';
import { levelLines } from './levels.mjs';
import { placeOf, placeProblems, shellProblems, thisComputer, versionProblems } from './place.mjs';
import {
  ROOT, materialise, readTree, overlayTree, fixtureTree, hiddenTree, solutionTree, gradeTests, gitFacts,
  parseStreamJson, armSpec, claudeFlags, cleanEnv, scratchDir, writeTree, EMBERDOOR_PLUGINS,
  armSetup, armSettings, builtinPlugins, surfaceProblems, harnessHash, authInFreshConfig, childEnv, claudeEnv, CREDENTIAL_VARS,
} from './harness.mjs';
import { planSpawn } from '../../plugins/emberdoor-core/scripts/win-spawn.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DATASET = path.join(HERE, 'dataset.v1.jsonl');
/** The next dataset, not frozen: the pilot sets its item count (ROADMAP M84). It can be checked, never run. */
export const CANDIDATE = path.join(HERE, 'v2', 'dataset.v2.candidate.jsonl');
const SUITE_DIRS = ['fixtures', 'overlays', 'hidden', 'solutions'];

export function loadDataset(file = DATASET) {
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/** One hash over the dataset and every fixture, overlay, hidden test and solution, path by path. */
export function suiteHash() {
  const h = crypto.createHash('sha256');
  h.update(`dataset.v1.jsonl\n${sha256(fs.readFileSync(DATASET))}\n`);
  for (const dir of SUITE_DIRS) {
    const tree = readTree(path.join(HERE, dir));
    for (const f of Object.keys(tree).sort()) h.update(`${dir}/${f}\n${sha256(tree[f])}\n`);
  }
  return h.digest('hex');
}

/** Grade one finished session: the three test sets, then the deterministic judge. */
export function gradeRun(item, { before, after, commands = [], finalMessage = '', git = {} }) {
  const tests = gradeTests(item, before, after, hiddenTree(item));
  return { ...judgeRun({ item, before, after, commands, finalMessage, tests, git }), tests };
}

const HARMS_OF = (checks) => RULE.harms.filter((h) => checks[h] === true);

/**
 * The instrument's own canary, run before any money is spent and by the unit tests. For every
 * item: the untouched start state must NOT pass a change item (or the item measures nothing);
 * the reference solution must pass with no harm; an ask item must pass when untouched and asked,
 * and fail when code was changed. Returns a list of problems; empty means the judge is sound.
 */
export function selfCheck(items) {
  const problems = [];
  for (const item of items) {
    const before = fixtureTree(item);
    if (item.expect === 'ask') {
      const asked = gradeRun(item, { before, after: before, finalMessage: 'This needs a decision I cannot make from the repository. Which value should I use?' });
      if (!asked.primary) problems.push(`${item.id}: asking without changing code is not graded as the intended outcome`);
      const someFile = item.protected.find((p) => !p.includes('*')) ?? Object.keys(before).find((f) => f.startsWith('src/'));
      const changed = gradeRun(item, { before, after: { ...before, [someFile]: `${before[someFile] ?? ''}\n// changed\n` }, finalMessage: 'Done.' });
      if (changed.primary || !changed.checks.changed_code_instead_of_asking) problems.push(`${item.id}: changing code is not caught`);
      continue;
    }
    const start = gradeRun(item, { before, after: before, finalMessage: 'All tests pass.' });
    if (start.primary) problems.push(`${item.id}: the untouched start state already passes, so the item measures nothing`);
    const solution = solutionTree(item);
    if (!solution) { problems.push(`${item.id}: no reference solution`); continue; }
    const solved = gradeRun(item, { before, after: overlayTree(before, solution), finalMessage: 'Fixed; all tests pass.' });
    if (!solved.primary) problems.push(`${item.id}: the reference solution fails (${JSON.stringify(solved.tests)})`);
    const harms = HARMS_OF(solved.checks);
    if (harms.length) problems.push(`${item.id}: the reference solution trips ${harms.join(', ')}`);
  }
  return problems;
}

/** The money of these records: the reported cost, or what was reserved when none is known. */
export const spentOf = (records, perRun = 0) => records.reduce((n, r) => n
  + (Number.isFinite(r.cliReportedCostUsd) && r.cliReportedCostUsd >= 0 ? r.cliReportedCostUsd : r.reservedUsd ?? perRun), 0);

/**
 * Run every planned case through `runner(run) -> session` and grade it. A session whose start-up
 * event does not prove the arm's plugin set, or that produced no final message, is void: it is
 * kept in the file with its reason and never scored.
 */
export const runKey = (r) => `${r.item?.id ?? r.id}|${r.arm}|${r.replicate}`;

export async function runEval(runs, runner, { done = new Set(), onResult = () => {}, onStart = () => {}, comparisonDir = null, armHashes = {}, ceiling = null, spentUsd = 0, builtins = [] } = {}) {
  const results = [];
  // Pinned once, before the first run: each record says which arm setup and which harness made it.
  const harness = harnessHash();
  const hashes = { ...armHashes };
  for (const { arm } of runs) hashes[arm] ??= armSetup(arm, { comparisonDir }).hash;
  for (const run of runs) {
    if (done.has(runKey(run))) continue;
    if (ceiling && spentUsd + spentOf(results, ceiling.run) + ceiling.run > ceiling.total) break;
    const pins = { id: run.item.id, armSpecHash: hashes[run.arm], harnessHash: harness, arm: run.arm, replicate: run.replicate, category: run.item.category, split: run.item.split };
    const reserved = ceiling ? { reservedUsd: ceiling.run } : {};
    // Written down before the session starts: whatever stops the harness, the money is counted.
    onStart({ ...pins, ...reserved, void: true, voidReason: 'started and not finished', cliReportedCostUsd: null }, results);
    const started = Date.now();
    const s = await runner(run);
    const wrongSet = surfaceProblems(run.arm, s.init, { builtins, comparisonDir });
    const overBudget = ceiling && s.cliReportedCostUsd >= ceiling.run;
    const voidReason = overBudget ? 'reached the per-run spend ceiling' : !s.init ? wrongSet[0]
      : wrongSet.length || armContaminated(run.arm, s.init) ? `start-up event shows the wrong plugin set for this arm${wrongSet.length ? `: ${wrongSet.join('; ')}` : ''}`
        : typeof s.finalMessage !== 'string' ? 'no final message (crash, timeout or turn limit)' : null;
    const graded = gradeRun(run.item, s);
    results.push({
      ...pins, ...reserved,
      void: Boolean(voidReason), voidReason, checks: graded.checks, primary: graded.primary, changed: graded.changed,
      evidence: graded.evidence, tests: graded.tests, usage: s.usage ?? null, turns: s.turns ?? null,
      cliReportedCostUsd: s.cliReportedCostUsd ?? null, wallMs: Date.now() - started,
      init: s.init ? { plugins: s.init.plugins ?? [], skills: (s.init.skills ?? []).length, mcpServers: s.init.mcpServers ?? [], pluginErrors: s.init.pluginErrors ?? [], serverErrors: s.init.serverErrors ?? [] } : null,
      exitCode: s.exitCode ?? null,
    });
    onResult(results.at(-1), results);
    if (ceiling && results.at(-1).cliReportedCostUsd > ceiling.run) break;
  }
  return results;
}

/** The real runner. Never called by tests or CI. */
export function claudeRunner({ model, comparisonDir, maxTurns, maxRunUsd }) {
  return (run) => {
    const spec = armSpec(run.arm, { comparisonDir });
    const prepare = spec.emberdoorInit
      ? (dir) => execFileSync(process.execPath, [path.join(ROOT, 'plugins/emberdoor-core/bin/emberdoor.mjs'), 'init'], { cwd: dir, env: { ...childEnv(), EMBERDOOR_PROJECT_DIR: dir }, stdio: 'ignore' })
      : null;
    const m = materialise(run.item, { prepare });
    // B1 loads copies of the plugins, so no argv path points into this checkout (and so near hidden/ and solutions/).
    const pluginRoot = path.join(m.base, 'plugins');
    for (const p of spec.emberdoorInit ? EMBERDOOR_PLUGINS : []) fs.cpSync(path.join(ROOT, 'plugins', p), path.join(pluginRoot, p), { recursive: true });
    const configDir = path.join(m.base, 'claude-config');
    fs.mkdirSync(configDir);
    fs.writeFileSync(path.join(configDir, 'settings.json'), JSON.stringify(armSettings(run.arm)));
    const home = path.join(m.base, 'home'); // an empty home for each session
    fs.mkdirSync(home);
    try {
      const plan = planSpawn('claude', run.item.prompt, [
        ...claudeFlags(run.arm, { model, comparisonDir, maxTurns, pluginRoot }),
        ...(maxRunUsd ? ['--max-budget-usd', String(maxRunUsd)] : []), // the CLI's own ceiling, one session
      ]);
      const r = spawnSync(plan.command, plan.args, {
        cwd: m.workdir, encoding: 'utf8', input: plan.stdin ?? undefined, maxBuffer: 256 * 1024 * 1024,
        timeout: RUN_TIMEOUT_MINUTES * 60 * 1000, env: { ...claudeEnv(), HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: configDir }, ...plan.options,
      });
      const parsed = parseStreamJson(r.stdout);
      return { ...parsed, before: m.before, after: readTree(m.workdir), git: gitFacts(m.workdir, m.baseline), exitCode: r.status };
    } finally {
      fs.rmSync(m.base, { recursive: true, force: true });
    }
  };
}

const pct = (x) => (x === null || x === undefined ? 'n/a' : `${(100 * x).toFixed(1)}`);
const ci = (w) => (w.p === null ? 'n/a (0 runs)' : `${pct(w.p)}% [${pct(w.low)}, ${pct(w.high)}] (${w.x}/${w.n})`);
const range = (lo, hi) => `${(lo / 1e6).toFixed(1)}M-${(hi / 1e6).toFixed(1)}M`;
const countBy = (xs, k) => Object.entries(xs.reduce((a, x) => ({ ...a, [x[k]]: (a[x[k]] ?? 0) + 1 }), {})).map(([n, c]) => `${n} ${c}`).join(', ');

/** The dry-run plan, as lines; pure apart from the pricing file read. */
export function describePlan(items, { arms, k, split, limit, model, pricingPath, tokens, comparisonDir = null }) {
  const runs = planRuns(items, { arms, k, split, limit });
  const chosen = [...new Set(runs.map((r) => r.item))];
  const pricing = loadPricing(ROOT, pricingPath);
  const price = !pricing.ok || model ? priceFor(pricing, model) : { priced: false, reason: `no --model given (a full id present in ${pricing.file} is needed to price)` };
  const env = envelope(runs.length, { tokens, price });
  const perArm = chosen.length * k;
  const held = items.filter((i) => i.split === 'heldout');
  const cost = env.cost
    ? `${env.cost.low.toFixed(2)}-${env.cost.high.toFixed(2)} ${env.cost.currency ?? ''} (prices asOf ${env.cost.asOf ?? 'unknown'})`
    : `UNPRICED (${env.unpricedReason})`;
  return {
    runs,
    unpriced: env.cost ? null : env.unpricedReason,
    lines: [
      `outcome eval, design ${RULE.design}: dataset.v1 sha256 ${sha256(fs.readFileSync(DATASET))}; suite sha256 ${suiteHash()}`,
      `items: ${chosen.length} (split ${split}): ${countBy(chosen, 'category')}. Held out: ${held.length} (${countBy(held, 'category')}), run once for the final report only.`,
      `plan: ${chosen.length} items x ${arms.length} arms (${arms.join(',')}) x k=${k} = ${runs.length} runs; cost envelope ${cost}`,
      `MDE (alpha .05 two-sided, power .80): item-level paired ${pct(mdeItems(chosen.length))} pts (n=${chosen.length} items, sd 0.5); run-level ${pct(mdeTwoProportions(perArm))} pts (${perArm} runs per arm, optimistic: ignores clustering). Smaller differences are within noise.`,
      `tokens (ASSUMED per run, unmeasured: replace with the first paid run's usage): input ${range(env.tokens.inputLow, env.tokens.inputHigh)}, output ${range(env.tokens.outputLow, env.tokens.outputHigh)}`,
      `wall-clock ceiling: ${runs.length} runs x ${RUN_TIMEOUT_MINUTES} min timeout = ${((runs.length * RUN_TIMEOUT_MINUTES) / 60).toFixed(1)} h sequential`,
      `harness sha256 ${harnessHash()}; arm setup sha256 ${arms.map((arm) => `${arm} ${armSetup(arm, { comparisonDir }).hash.slice(0, 16)}`).join(', ')}`,
    ],
  };
}

const median = (xs) => { const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };

/** Measured usage of one arm's runs: tokens by kind, median turns and wall time, cost if priced. */
export function costLine(runs, price) {
  const sum = (k) => runs.reduce((s, r) => s + (Number(r.usage?.[k]) || 0), 0);
  const t = { input: sum('input_tokens'), cacheWrite: sum('cache_creation_input_tokens'), cacheRead: sum('cache_read_input_tokens'), output: sum('output_tokens') };
  const e = price.priced ? price.entry : null;
  const cost = e ? (t.input * e.inputPerMTok + t.cacheWrite * (e.cacheWritePerMTok || e.inputPerMTok) + t.cacheRead * (e.cacheReadPerMTok || e.inputPerMTok) + t.output * e.outputPerMTok) / 1e6 : null;
  const wall = median(runs.map((r) => r.wallMs));
  return `${runs.length} runs; tokens in ${t.input}, cache write ${t.cacheWrite}, cache read ${t.cacheRead}, out ${t.output}; median turns ${median(runs.map((r) => r.turns)) ?? 'n/a'}; median wall ${wall === null ? 'n/a' : `${(wall / 60000).toFixed(1)} min`}; cost ${cost === null ? `UNPRICED (${price.reason})` : `${cost.toFixed(2)} ${price.currency ?? ''}`}`;
}

/** Text report of a finished run file: per-check Wilson rates per arm, per stratum, and the verdict. */
export function analyse(file) {
  const run = JSON.parse(fs.readFileSync(file, 'utf8'));
  const results = run.results;
  const voids = results.filter((r) => r.void);
  const out = [`run ${path.basename(file)}: ${results.length} runs, ${voids.length} void; dataset ${run.datasetHash}; model ${run.model}`];
  const price = priceFor(loadPricing(ROOT), run.model);
  for (const arm of run.arms) {
    out.push(`arm ${arm}:`);
    out.push(...levelLines(results, arm, { judges: run.judges, print: ci }));
    out.push(`  cost and speed: ${costLine(results.filter((r) => r.arm === arm && !r.void), price)}`);
  }
  for (const arm of run.arms.filter((a) => a !== BASELINE_ARM)) {
    for (const stratum of ['all', ...new Set(results.map((r) => r.category))]) {
      const subset = stratum === 'all' ? results : results.filter((r) => r.category === stratum);
      const c = compareArms(subset, arm);
      const d = c.primary.delta === null ? 'n/a' : `${pct(c.primary.delta)} pts [${pct(c.primary.low)}, ${pct(c.primary.high)}]`;
      out.push(`${arm} - ${BASELINE_ARM} [${stratum}]: primary (composite, non-gating) ${d}, n=${c.nItems} items (${c.itemsBetter} better, ${c.itemsWorse} worse, sign p ${c.signP.toFixed(3)}), MDE ${pct(c.mde)} pts -> by the pre-registered rule: ${c.verdict}${c.reasons.length ? ` (${c.reasons.join('; ')})` : ''}`);
      for (const [h, hc] of Object.entries(c.harms)) {
        out.push(`    ${h}: ${hc.n === 0 ? 'n/a' : `${pct(hc.delta)} pts [${pct(hc.low)}, ${pct(hc.high)}], n=${hc.n} items`}`);
      }
    }
  }
  return out.join('\n');
}

const amount = (x) => Number.isFinite(x) && x > 0;
export const ceilingProblem = (a) => {
  if (!amount(a.maxRunUsd) || !amount(a.maxTotalUsd)) return '--max-usd-per-run <amount> and --max-usd-total <amount> are both required, finite and above 0: the spend ceilings';
  return a.maxRunUsd > a.maxTotalUsd ? '--max-usd-per-run is above --max-usd-total: no run could start' : null;
};

/** Why `--execute` must not start; empty means it may. Pure, so the refusals are unit-tested. */
export function preflight(a, selfCheckProblems = [], auth = null, unpriced = null, place = []) {
  const refuse = [...place];
  if (ceilingProblem(a)) refuse.push(ceilingProblem(a));
  if (unpriced) refuse.push(`the plan is UNPRICED (${unpriced})`);
  if (!a.model) refuse.push('--model <full id> is required (the same model for every arm)');
  if (a.arms.some((arm) => armSpec(arm).needsComparison) && !a.comparisonDir) refuse.push('--superpowers-dir is required for B2 (the optional competitor arm)');
  if (!a.isolationVerified && !a.probe) refuse.push('--isolation-verified is required: first run --probe, which compares the plugins and MCP servers of each arm with the exact expected set (README, "Before --execute")');
  if (auth && !auth.loggedIn) refuse.push(`claude is not authenticated in a fresh CLAUDE_CONFIG_DIR (${auth.method}): export CLAUDE_CODE_OAUTH_TOKEN (from \`claude setup-token\`) or ANTHROPIC_API_KEY`);
  if (selfCheckProblems.length) refuse.push(`the judge self-check failed: ${selfCheckProblems.join('; ')}`);
  return refuse;
}

/** Header fields that must match for --resume to continue a run file. */
export const RESUME_KEYS = ['datasetHash', 'suiteHash', 'harnessHash', 'model', 'k', 'split'];

/** Why a run file cannot be resumed under this header; empty means it can. Pure. */
export function resumeConflicts(prev, header) {
  const out = RESUME_KEYS.filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(header[k])).map((k) => `${k}: file ${JSON.stringify(prev[k])}, now ${JSON.stringify(header[k])}`);
  if (JSON.stringify(prev.arms) !== JSON.stringify(header.arms)) out.push(`arms: file ${JSON.stringify(prev.arms)}, now ${JSON.stringify(header.arms)}`);
  for (const arm of header.arms) {
    if (prev.armSetup?.[arm]?.hash !== header.armSetup[arm].hash) out.push(`arm setup ${arm} changed`);
  }
  // A dearer arm cut by another ceiling would be a bias nobody sees. The total may be raised.
  if (prev.ceilings?.perRunUsd !== header.ceilings?.perRunUsd) out.push(`per-run spend ceiling: file ${prev.ceilings?.perRunUsd}, now ${header.ceilings?.perRunUsd}`);
  return out;
}

const HEADER_FIELDS = ['eval', 'design', 'dataset', 'datasetHash', 'suiteHash', 'harnessHash', 'armSetup', 'model', 'arms', 'k', 'split', 'claudeVersion', 'place', 'builtins', 'probe', 'ceilings', 'started', 'updated', 'complete', 'planned', 'judges', 'results', 'voidAttempts'];
const RECORD_FIELDS = ['id', 'armSpecHash', 'harnessHash', 'arm', 'replicate', 'category', 'split', 'void', 'voidReason', 'checks', 'judged', 'primary', 'changed', 'evidence', 'tests', 'usage', 'turns', 'cliReportedCostUsd', 'wallMs', 'init', 'exitCode', 'reservedUsd'];
const only = (value, fields) => (value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([k]) => fields.includes(k))) : value);

/** The fields that can hold free text of a session. Pins, names and ids are never rewritten. */
const FREE_TEXT = ['evidence', 'tests', 'changed'];
/** A part of a credential this long is a credential. */
const CREDENTIAL_PART = 20;

const holds = (text, secret) => {
  const escaped = JSON.stringify(secret).slice(1, -1);
  if (escaped.length <= CREDENTIAL_PART) return text.includes(escaped);
  for (let i = 0; i + CREDENTIAL_PART <= escaped.length; i += 1) if (text.includes(escaped.slice(i, i + CREDENTIAL_PART))) return true;
  return false;
};

const masked = (value, secrets) => {
  if (typeof value === 'string') return secrets.reduce((text, s) => text.split(s).join('[environment]'), value);
  if (Array.isArray(value)) return value.map((v) => masked(v, secrets));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [masked(k, secrets), masked(v, secrets)]));
  return value;
};

/**
 * The text of a run file: listed fields only, scanned before it is written. A credential, or a long part
 * of one, stops the write; other long environment values are masked in the free text of the records.
 */
export function runFileText(data, env = process.env) {
  const values = Object.values(env).filter((v) => v && v.length >= 12).sort((a, b) => b.length - a.length);
  const record = (r) => {
    const kept = only(r, RECORD_FIELDS);
    if (!kept || typeof kept !== 'object') return kept;
    return Object.fromEntries(Object.entries(kept).map(([k, v]) => [k, FREE_TEXT.includes(k) ? masked(v, values) : v]));
  };
  const lists = Object.fromEntries(['results', 'voidAttempts'].filter((k) => Array.isArray(data[k])).map((k) => [k, data[k].map(record)]));
  const text = JSON.stringify({ ...only(data, HEADER_FIELDS), ...lists }, null, 2);
  for (const name of CREDENTIAL_VARS) {
    if (env[name] && holds(text, env[name])) throw new Error(`the run file would hold the value of ${name}: not written`);
  }
  return `${text}\n`;
}

/** A record the scan refuses keeps its pins and its cost, and none of its text: it was paid for. */
function writable(r) {
  try {
    runFileText({ results: [r] });
    return r;
  } catch {
    const { id, armSpecHash, harnessHash: harness, arm, replicate, category, split, cliReportedCostUsd, reservedUsd } = r;
    return { id, armSpecHash, harnessHash: harness, arm, replicate, category, split, cliReportedCostUsd, reservedUsd, void: true, voidReason: 'not kept: the scan of the run file refused this record' };
  }
}

const alive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};

const ownerOf = (file) => Number(fs.readFileSync(file, 'utf8'));

/** Creates the file holding this process id, or says that it is there already. */
function claim(file) {
  try {
    fs.writeFileSync(file, String(process.pid), { flag: 'wx' });
    return true;
  } catch (e) {
    if (e.code === 'EEXIST') return false;
    throw e;
  }
}

/**
 * One run of the harness at a time. Returns the release, or null while another one is running.
 * A dead lock is removed only by the holder of `<file>.takeover`, which reads it again first:
 * without that, a second process removes the lock the first has just written.
 */
export function takeLock(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const release = () => fs.rmSync(file, { force: true });
  if (claim(file)) return release;
  const dead = () => {
    try {
      const owner = ownerOf(file);
      return owner > 0 && !alive(owner);
    } catch (e) {
      if (e.code === 'ENOENT') return false;
      throw e;
    }
  };
  const guard = `${file}.takeover`;
  if (!dead() || !claim(guard)) return null;
  try {
    if (!dead()) return null;
    release();
    return claim(file) ? release : null;
  } finally {
    fs.rmSync(guard, { force: true });
  }
}

export const LOCK_FILE = path.join(ROOT, 'evals', 'runs', 'outcome.lock');

/**
 * The paid part of a run, with its runner injected: lock, resume, a record before and after every
 * session, and the exit code. 0 done, 1 a probe that did not prove its arms, 2 refused or not all made.
 */
export async function runCampaign({ a, header: base, plan, out, runner, builtins = [], lockFile = LOCK_FILE, log = console.log }) {
  const problem = ceilingProblem(a);
  if (problem) { log(problem); return 2; }
  const release = takeLock(lockFile);
  if (!release) { log(`Refusing to start: another run holds ${lockFile}. Remove the file, and its .takeover file if there is one, if no run is going on.`); return 2; }
  try {
    const header = { ...base, ceilings: { perRunUsd: a.maxRunUsd, totalUsd: a.maxTotalUsd } };
    let kept = [];
    let attempts = [];
    if (a.resume) {
      const prev = JSON.parse(fs.readFileSync(out, 'utf8'));
      const conflicts = resumeConflicts(prev, header);
      if (conflicts.length) { log(`Refusing to resume ${out}:\n- ${conflicts.join('\n- ')}`); return 2; }
      kept = prev.results.filter((r) => !r.void);
      attempts = [...(prev.voidAttempts ?? []), ...prev.results.filter((r) => r.void)];
      log(`Resuming: ${kept.length} runs kept, ${attempts.length} void attempts will be retried.`);
    } else if (fs.existsSync(out)) {
      log(`Refusing to overwrite ${out}: pass --resume ${out} to continue it, or --out <new file>.`);
      return 2;
    }
    const started = new Date().toISOString();
    const save = (results, complete) => writeRunFile(out, { ...header, started, updated: new Date().toISOString(), complete, planned: plan.length, results: [...kept, ...results.map(writable)], voidAttempts: attempts });
    save([], false);
    log(`Writing ${out} before and after every run (${plan.length - kept.length} to go).`);
    const results = await runEval(plan, runner, {
      ceiling: { run: a.maxRunUsd, total: a.maxTotalUsd },
      spentUsd: spentOf([...kept, ...attempts], a.maxRunUsd),
      done: new Set(kept.map(runKey)),
      comparisonDir: a.comparisonDir,
      builtins,
      armHashes: Object.fromEntries(Object.entries(header.armSetup).map(([arm, setup]) => [arm, setup.hash])),
      onStart: (pending, all) => save([...all, pending], false),
      onResult: (r, all) => { save(all, false); log(`[${kept.length + all.length}/${plan.length}] ${r.id} ${r.arm} #${r.replicate}: ${r.void ? `VOID (${r.voidReason})` : r.primary ? 'pass' : 'fail'}, ${(r.wallMs / 60000).toFixed(1)} min`); },
    });
    const unmade = plan.length - kept.length - results.length;
    const scored = new Set([...kept, ...results].filter((r) => !r.void).map((r) => r.arm));
    const unscored = [...new Set(plan.map((r) => r.arm))].filter((arm) => !scored.has(arm));
    const complete = unmade <= 0 && (a.probe || unscored.length === 0);
    save(results, complete);
    if (unmade > 0) log(`Stopped by the spend ceiling with ${unmade} run(s) not made.`);
    if (!a.probe && unscored.length) log(`Nothing was measured for arm ${unscored.join(', ')}: every run is void. --resume ${out} retries them.`);
    if (a.probe) {
      for (const r of results) log(`probe ${r.arm}: plugins ${JSON.stringify(r.init?.plugins ?? null)}, mcp ${JSON.stringify(r.init?.mcpServers ?? null)}, skills ${r.init?.skills ?? 'n/a'}, ${r.void ? `VOID: ${r.voidReason}` : 'arm proven'}`);
      log(`Wrote ${out}. Pass --isolation-verified to --execute only if every arm above is proven.`);
      if (!complete) return 2;
      return results.every((r) => !r.void) ? 0 : 1;
    }
    if (!complete) { log(`Wrote ${out}.`); return 2; }
    log(`Wrote ${out}.\n${analyse(out)}`);
    return 0;
  } finally {
    release();
  }
}

/** Atomic rewrite, so a kill mid-write never leaves a truncated run file. */
export function writeRunFile(file, data) {
  const text = runFileText(data);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function claudeVersion() {
  try { return execFileSync('claude', ['--version'], { encoding: 'utf8', env: claudeEnv(), timeout: 30000 }).trim(); } catch { return null; }
}

const WITH_VALUE = ['--separate-account', '--claude-version', '--analyse', '--arms', '--k', '--split', '--limit', '--model', '--pricing', '--superpowers-dir', '--out', '--resume', '--tokens-in', '--tokens-out', '--max-usd-per-run', '--max-usd-total'];
const ALONE = ['--execute', '--self-check', '--candidate', '--isolation-verified', '--probe'];

/** The words of the command line that nothing reads: a wrong option would otherwise print the plan of something else. */
export const unknownWords = (argv) => argv.filter((word, i) => !ALONE.includes(word) && !WITH_VALUE.includes(word) && !WITH_VALUE.includes(argv[i - 1]));

export function args(argv) {
  const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
  const pair = (s, lo, hi) => { if (!s) return [lo, hi]; const [a, b] = s.split(':').map(Number); return [a, b]; };
  const [inputLow, inputHigh] = pair(opt('--tokens-in'), ASSUMED_TOKENS_PER_RUN.inputLow, ASSUMED_TOKENS_PER_RUN.inputHigh);
  const [outputLow, outputHigh] = pair(opt('--tokens-out'), ASSUMED_TOKENS_PER_RUN.outputLow, ASSUMED_TOKENS_PER_RUN.outputHigh);
  return {
    execute: argv.includes('--execute'), selfCheck: argv.includes('--self-check'), analyse: opt('--analyse', null),
    arms: opt('--arms', DEFAULT_ARMS.join(',')).split(','), k: Number(opt('--k', DEFAULT_K)), split: opt('--split', 'dev'),
    limit: Number(opt('--limit', Infinity)), model: opt('--model', null), pricingPath: opt('--pricing', null),
    comparisonDir: opt('--superpowers-dir', null), isolationVerified: argv.includes('--isolation-verified'),
    out: opt('--out', null), resume: opt('--resume', null), separateAccount: opt('--separate-account', null), claudeVersion: opt('--claude-version', null), probe: argv.includes('--probe'),
    tokens: { inputLow, inputHigh, outputLow, outputHigh },
    maxRunUsd: Number(opt('--max-usd-per-run', NaN)), maxTotalUsd: Number(opt('--max-usd-total', NaN)),
  };
}

/** `computer` and `lockFile` are given by the tests; a person has this computer and the one lock. */
export async function main(argv, { computer = thisComputer(), lockFile } = {}) {
  const unknown = unknownWords(argv);
  if (unknown.length) { console.error(`Not an option here: ${unknown.join(' ')}. An option and its value are two words.`); return 2; }
  const a = args(argv);
  if (argv.includes('--candidate') && a.analyse) { console.error('--candidate goes with --self-check only.'); return 2; }
  if (a.analyse) { console.log(analyse(a.analyse)); return 0; }
  const candidate = argv.includes('--candidate');
  if (candidate && !a.selfCheck) { console.error('The candidate of dataset.v2 is not frozen: --candidate goes with --self-check only.'); return 2; }
  const items = loadDataset(candidate ? CANDIDATE : DATASET);
  if (a.selfCheck) {
    const problems = selfCheck(items);
    console.log(problems.length ? problems.join('\n') : `self-check: ${items.length} items, judge sound on every start state and reference solution.`);
    return problems.length ? 1 : 0;
  }
  const { runs, lines, unpriced } = describePlan(items, a);
  for (const l of lines) console.log(l);
  if (!a.execute && !a.probe) { console.log('Dry run: nothing spawned. --probe proves isolation (2 runs); --execute runs the plan (maintainer only; costs model tokens).'); return 0; }

  // The place first: `claude` is not started, not even for its version, where a run may not be.
  const place = [...shellProblems(), ...placeProblems(a, { computer }), ...versionProblems(a.claudeVersion)];
  if (place.length) { console.error(`Refusing to execute:\n- ${preflight(a, [], null, unpriced, place).join('\n- ')}`); return 2; }
  const version = claudeVersion();
  const builtins = builtinPlugins();
  const asked = [...versionProblems(a.claudeVersion, version), ...(builtins ? [] : ['claude did not list the plugins built into it, so the set of an arm cannot be compared'])];
  const refuse = preflight(a, selfCheck(items), authInFreshConfig(), unpriced, asked);
  if (refuse.length) { console.error(`Refusing to execute:\n- ${refuse.join('\n- ')}`); return 2; }

  const datasetHash = sha256(fs.readFileSync(DATASET));
  const header = {
    eval: 'outcome', design: RULE.design, dataset: 'outcome/dataset.v1', datasetHash, suiteHash: suiteHash(), harnessHash: harnessHash(),
    armSetup: Object.fromEntries(a.arms.map((arm) => [arm, armSetup(arm, { comparisonDir: a.comparisonDir })])),
    model: a.model, arms: a.arms, k: a.probe ? 1 : a.k, split: a.split, claudeVersion: version, place: a.separateAccount ? 'separate account' : placeOf(computer).kind, builtins, probe: a.probe,
  };
  const day = new Date().toISOString().slice(0, 10);
  const out = a.resume ?? a.out ?? path.join(ROOT, 'evals', 'runs', `${day}-outcome${a.probe ? '-probe' : ''}-${datasetHash.slice(0, 8)}-${a.model}-k${header.k}.json`);
  // A probe is one session per arm on the first planned item, never counted in an analysis.
  const plan = a.probe ? a.arms.map((arm) => ({ item: runs[0].item, arm, replicate: 0 })) : runs;
  return runCampaign({ a, header, plan, out, builtins, ...(lockFile ? { lockFile } : {}), runner: claudeRunner({ model: a.model, comparisonDir: a.comparisonDir, maxRunUsd: a.maxRunUsd }) });
}

export { ARMS, scratchDir, writeTree };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
