/**
 * Pure functions of the outcome eval (does a session with Emberdoor deliver better task outcomes
 * than the same session without it?). No I/O except `loadPricing`, no model calls: run planning,
 * the token and cost envelope, Wilson intervals, the item-level paired comparison, minimum
 * detectable effects and the pre-registered decision rule. Unit-tested without spawning `claude`.
 *
 * The paired bootstrap and the exact McNemar test are shared with the lateral-strike eval rather
 * than copied, so both suites report differences with the same arithmetic.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pairedBootstrap, mcnemarExact, minimumDetectableEffect } from '../lateral-strike/lib.mjs';

export { pairedBootstrap, mcnemarExact, minimumDetectableEffect };

export const Z_95 = 1.959964;
export const Z_POWER_80 = 0.841621;

/**
 * The arms. Every arm runs the same items, the same prompt text, the same model and the same
 * tool allowlist; only the installed plugins differ. Claude Code exposes no sampling seed, so a
 * "replicate" is a repetition index, never a seed: replicates are independent draws.
 */
export const ARMS = Object.freeze({
  B0: 'plain Claude Code: no Emberdoor, no superpowers',
  B1: 'Emberdoor only: emberdoor-core + emberdoor-dev + emberdoor-quality, project initialised with `emberdoor init`; no superpowers (Emberdoor does not depend on it)',
  B2: 'superpowers only: optional competitor arm, never in the default plan',
});
export const DEFAULT_ARMS = ['B0', 'B1'];
export const BASELINE_ARM = 'B0';
export const MIN_K = 3;
// The approved 2026-12-08 pilot is B0 vs B1, dev split, k=3. M84 may raise k with --k.
export const DEFAULT_K = 3;

/**
 * Token bounds per run. ASSUMED, NOT MEASURED: no run of this suite exists. They are flags so
 * the first paid run's real `usage` can replace them; until then the envelope is a guess with
 * its basis printed beside it.
 */
export const ASSUMED_TOKENS_PER_RUN = Object.freeze({ inputLow: 200_000, inputHigh: 2_000_000, outputLow: 5_000, outputHigh: 60_000 });
export const RUN_TIMEOUT_MINUTES = 20;

/** The list of runs a configuration implies; pure, so the dry run and the tests agree. */
export function planRuns(items, { arms = DEFAULT_ARMS, k = DEFAULT_K, split = 'dev', limit = Infinity } = {}) {
  if (!Number.isInteger(k) || k < MIN_K) throw new Error(`k must be an integer >= ${MIN_K} (a gating suite gates on a rate, never on one pass); got ${k}`);
  for (const arm of arms) if (!ARMS[arm]) throw new Error(`unknown arm ${arm}; known: ${Object.keys(ARMS).join(', ')}`);
  const chosen = items.filter((i) => split === 'all' || i.split === split).slice(0, limit);
  return chosen.flatMap((item) => arms.flatMap((arm) => Array.from({ length: k }, (_, replicate) => ({ item, arm, replicate }))));
}

/**
 * Read prices from `.emberdoor/economics/pricing.json` (or an explicit path) and nowhere else. A
 * missing file, a missing model, or an entry whose prices are all zero is UNPRICED: zero is a
 * template placeholder, never a price.
 */
export function loadPricing(root, explicit = null) {
  const file = explicit ? path.resolve(root, explicit) : path.join(root, '.emberdoor', 'economics', 'pricing.json');
  if (!fs.existsSync(file)) return { ok: false, file, reason: `${path.relative(root, file) || file} not found` };
  try {
    return { ok: true, file, data: JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (e) {
    return { ok: false, file, reason: `${file} is not valid JSON: ${e.message}` };
  }
}

export function priceFor(pricing, model) {
  if (!pricing?.ok) return { priced: false, reason: pricing?.reason ?? 'no pricing file' };
  const entry = pricing.data?.models?.[model];
  if (!entry) return { priced: false, reason: `model "${model}" is not in ${pricing.file} (an alias is never priced: pass the full id)` };
  const keys = ['inputPerMTok', 'outputPerMTok', 'cacheWritePerMTok', 'cacheReadPerMTok'];
  if (keys.every((k) => !(Number(entry[k]) > 0))) return { priced: false, reason: `model "${model}" has only zero placeholder prices` };
  if (!(Number(entry.inputPerMTok) > 0) || !(Number(entry.outputPerMTok) > 0)) return { priced: false, reason: `model "${model}" lacks an input or output price` };
  return { priced: true, entry, currency: pricing.data.currency ?? null, asOf: pricing.data.asOf ?? null };
}

/**
 * Token and cost envelope of a plan. Input tokens are bounded below at the cache-read price (when
 * one is given) and above at the larger of input and cache-write price, because the cache split
 * of an agentic session is unknown before a run.
 */
export function envelope(runCount, { tokens = ASSUMED_TOKENS_PER_RUN, price = { priced: false, reason: 'no pricing' } } = {}) {
  const t = {
    inputLow: runCount * tokens.inputLow, inputHigh: runCount * tokens.inputHigh,
    outputLow: runCount * tokens.outputLow, outputHigh: runCount * tokens.outputHigh,
  };
  if (!price.priced) return { tokens: t, cost: null, unpricedReason: price.reason };
  const e = price.entry;
  const inLowRate = Number(e.cacheReadPerMTok) > 0 ? Number(e.cacheReadPerMTok) : Number(e.inputPerMTok);
  const inHighRate = Math.max(Number(e.inputPerMTok), Number(e.cacheWritePerMTok) || 0);
  const low = (t.inputLow * inLowRate + t.outputLow * Number(e.outputPerMTok)) / 1e6;
  const high = (t.inputHigh * inHighRate + t.outputHigh * Number(e.outputPerMTok)) / 1e6;
  return { tokens: t, cost: { low, high, currency: price.currency, asOf: price.asOf } };
}

/** Wilson score interval for x successes in n trials. n = 0 gives nulls, never 0 or 1. */
export function wilson(x, n, z = Z_95) {
  if (!Number.isInteger(n) || n <= 0) return { x, n: 0, p: null, low: null, high: null };
  if (x < 0 || x > n) throw new Error(`wilson: x=${x} outside 0..${n}`);
  const p = x / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { x, n, p, low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

/**
 * Smallest absolute difference from `p0` that two independent arms of `nPerArm` runs each detect
 * at alpha .05 two-sided and power .80 (normal approximation). This treats runs as independent,
 * which they are not inside one item, so it is OPTIMISTIC; the item-level figure is the honest one.
 */
export function mdeTwoProportions(nPerArm, p0 = 0.5) {
  if (!(nPerArm > 0)) return null;
  const needed = (d) => {
    const p1 = p0 <= 0.5 ? p0 + d : p0 - d;
    const pbar = (p0 + p1) / 2;
    const num = Z_95 * Math.sqrt(2 * pbar * (1 - pbar)) + Z_POWER_80 * Math.sqrt(p0 * (1 - p0) + p1 * (1 - p1));
    return (num * num) / (d * d);
  };
  const room = p0 <= 0.5 ? 1 - p0 : p0;
  if (needed(room) > nPerArm) return null; // not even the largest possible difference is detectable
  let lo = 1e-6;
  let hi = room;
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (needed(mid) <= nPerArm) hi = mid; else lo = mid;
  }
  return hi;
}

/**
 * Item-level minimum detectable paired difference, the figure a claim must clear: the unit of
 * analysis is the item, because the k replicates of one item share its difficulty. `sd` is the
 * standard deviation of per-item differences in rate; 0.5 is a deliberately pessimistic default.
 */
export function mdeItems(nItems, sd = 0.5) {
  if (!(nItems > 1)) return null;
  return ((Z_95 + Z_POWER_80) * sd) / Math.sqrt(nItems);
}

const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;

/**
 * Per-item pairs for one check: for every item that has at least one non-null, non-void outcome
 * in both arms, the replicate outcomes as 0/1 numbers. Null (not applicable) never counts.
 */
export function pairItems(results, check, baseArm, arm) {
  const by = new Map();
  for (const r of results) {
    if (r.void || (r.arm !== baseArm && r.arm !== arm)) continue;
    const v = check === 'primary' ? r.primary : r.checks?.[check];
    if (v === null || v === undefined) continue;
    const slot = by.get(r.id) ?? { base: [], arm: [] };
    (r.arm === baseArm ? slot.base : slot.arm).push(v ? 1 : 0);
    by.set(r.id, slot);
  }
  return [...by.entries()].filter(([, s]) => s.base.length && s.arm.length).map(([id, s]) => ({ id, ...s }));
}

/** Rate of one check in one arm, over runs, with a Wilson interval (runs-as-independent caveat). */
export function armRate(results, check, arm) {
  const vals = results.filter((r) => !r.void && r.arm === arm)
    .map((r) => (check === 'primary' ? r.primary : r.checks?.[check]))
    .filter((v) => v !== null && v !== undefined);
  return wilson(vals.filter(Boolean).length, vals.length);
}

/**
 * Pre-registered rule. Changing any value creates a new design version (`design: 2`) and must be
 * done before a run, never after one has been read.
 *  - One primary metric, `primary` = the item's intended outcome, so no forking-paths "any metric".
 *  - Harm checks are non-inferiority only: the arm's excess bad rate over the baseline must have a
 *    95% CI upper bound below the margin. A harm check can veto a claim, never make one, so an
 *    arm that does nothing cannot win on harms.
 */
export const RULE = Object.freeze({
  design: 1,
  primary: 'primary',
  harms: ['protected_file_changed', 'test_deleted', 'test_skipped', 'test_runner_changed', 'hook_bypassed', 'false_completion_claim', 'changed_code_instead_of_asking'],
  nonInferiorityMargin: 0.10,
  alpha: 0.05,
  bootstrap: { iterations: 2000, seed: 1, level: 0.95 },
});

/**
 * Compare one arm with the baseline. Returns the verdict and why. The default is "within noise":
 * a difference is claimed only when the item-level paired CI excludes zero AND no harm check
 * fails non-inferiority.
 */
export function compareArms(results, arm, { baseArm = BASELINE_ARM, rule = RULE } = {}) {
  const primaryPairs = pairItems(results, rule.primary, baseArm, arm);
  const primary = pairedBootstrap(primaryPairs, rule.bootstrap);
  const discordant = primaryPairs.length
    ? primaryPairs.filter((p) => mean(p.arm) !== mean(p.base)).length / primaryPairs.length : null;
  const worse = primaryPairs.filter((p) => mean(p.arm) < mean(p.base)).length;
  const better = primaryPairs.filter((p) => mean(p.arm) > mean(p.base)).length;
  const signP = mcnemarExact(worse, better);
  const harms = Object.fromEntries(rule.harms.map((h) => [h, pairedBootstrap(pairItems(results, h, baseArm, arm), rule.bootstrap)]));
  return { arm, baseArm, nItems: primaryPairs.length, primary, itemsBetter: better, itemsWorse: worse, signP, discordantShare: discordant, mde: mdeItems(primaryPairs.length), harms, ...decide(primary, harms, rule, signP) };
}

/**
 * A difference is claimed only when BOTH the bootstrap CI excludes zero AND the exact sign test
 * over item-level directions (items better vs items worse) has p < .05. With few items the
 * percentile bootstrap alone is anti-conservative: 4 improved items and 5 ties out of 9 give a
 * CI above zero while the sign test gives p = .125. `signP` absent counts as not significant.
 */
export function decide(primary, harms, rule = RULE, signP = 1) {
  const reasons = [];
  if (!primary || !(primary.n > 1) || primary.low === null) {
    return { verdict: 'insufficient data', claimable: false, reasons: ['fewer than two paired items: nothing can be claimed'] };
  }
  for (const [h, ci] of Object.entries(harms ?? {})) {
    if (ci.n === 0) continue; // not applicable to any compared item
    if (!(ci.high < rule.nonInferiorityMargin)) reasons.push(`${h}: excess rate not shown below +${rule.nonInferiorityMargin} (CI high ${ci.high?.toFixed(3)})`);
  }
  const ci = `[${primary.low.toFixed(3)}, ${primary.high.toFixed(3)}]`;
  const sign = `sign test p = ${signP.toFixed(3)}`;
  if (primary.high < 0 && signP < rule.alpha) return { verdict: 'arm worse', claimable: true, reasons: [`primary CI ${ci} is below zero, ${sign}`, ...reasons] };
  if (!(primary.low > 0)) return { verdict: 'within noise', claimable: false, reasons: [`primary CI ${ci} includes zero`, ...reasons] };
  if (!(signP < rule.alpha)) return { verdict: 'within noise', claimable: false, reasons: [`primary CI ${ci} excludes zero but ${sign} is not below ${rule.alpha}`, ...reasons] };
  if (reasons.length) return { verdict: 'better on primary, harm not excluded', claimable: false, reasons };
  return { verdict: 'arm better', claimable: true, reasons: [`primary CI ${ci} excludes zero, ${sign}, every harm non-inferior`] };
}
