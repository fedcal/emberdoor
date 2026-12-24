/**
 * Pure functions of the "Scan wide, strike narrow" eval (ROADMAP §4.1, M13). No I/O, no model
 * calls: split assignment, arm materialisation, deterministic grading, paired statistics and the
 * pre-registered decision rule. Everything here is unit-tested without spawning `claude`.
 */
import crypto from 'node:crypto';
import { BEGIN, END, renderBlock } from '../../scripts/lib/lateral-card.mjs';
import { parseStrikeLine } from '../../plugins/emberdoor-core/lib/strike.mjs';

export const ARMS = Object.freeze({
  C0: 'current agent, block removed (baseline)',
  C1: 'block present and switched on (marker line supplied)',
  C2: 'C1 plus a strike.v1 record required',
  C3: 'one-line pointer instead of the block, switched on',
});
export const MARKER = 'Emberdoor lateral: on';
export const POINTER = '**Method:** apply emberdoor-core `references/lateral-strike.md` ("Scan wide, strike narrow"): skip only if the task is clear, and end with a `STRIKE:` line.';
export const HELDOUT_FRACTION = 0.3;

/** Deterministic split by cluster: every item of one cluster lands on the same side. */
export function splitFor(cluster) {
  const h = crypto.createHash('sha256').update(String(cluster)).digest();
  return h.readUInt32BE(0) / 2 ** 32 < HELDOUT_FRACTION ? 'heldout' : 'dev';
}

function stripBlock(text) {
  const b = text.indexOf(BEGIN);
  const e = text.indexOf(END);
  if (b < 0 || e < b) return text;
  return (text.slice(0, b) + text.slice(e + END.length)).replace(/\n{3,}/g, '\n\n');
}

/** The agent body and the prompt prefix one arm runs with. */
export function materialiseArm(arm, agentText, card) {
  const base = stripBlock(agentText);
  if (arm === 'C0') return { agent: base, promptPrefix: '' };
  if (arm === 'C3') return { agent: base.replace(/\n---\n/, `\n---\n\n${POINTER}\n`), promptPrefix: `${MARKER}\n` };
  const withBlock = agentText.includes(BEGIN) ? agentText : base.replace(/\n---\n/, `\n---\n\n${renderBlock(card)}\n`);
  const require = arm === 'C2' ? 'A strike.v1 record is required for this task.\n' : '';
  if (arm === 'C1' || arm === 'C2') return { agent: withBlock, promptPrefix: `${MARKER}\n${require}` };
  throw new Error(`unknown arm ${arm}`);
}

const PATH_RE = /[A-Za-z0-9_.\/-]+\.(?:mjs|js|json|md|mdx|yml|yaml|ts)/g;

/**
 * Grade one output against the item's deterministic checks. A check that needs execution in the
 * case worktree (tests-pass) is returned as `null`: unknown is never scored as a pass.
 */
export function gradeItem(item, output, { validateContract } = {}) {
  const text = String(output?.text ?? '');
  const mentioned = new Set(text.match(PATH_RE) ?? []);
  const results = {};
  for (const check of item.checks) {
    if (check.type === 'mentions-any') results[check.id] = check.files.some((f) => mentioned.has(f) || text.includes(f));
    else if (check.type === 'strike-line') results[check.id] = parseStrikeLine(text) !== null;
    else if (check.type === 'contract-valid') {
      const art = (output?.artifacts ?? []).find((a) => a.schema === check.schema);
      results[check.id] = art && validateContract ? validateContract(check.schema, art.data).length === 0 : null;
    } else results[check.id] = null;
  }
  return results;
}

/** Small seeded PRNG so a bootstrap is reproducible from its seed. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;

/**
 * Paired bootstrap over items. `pairs` is [{ base: number[], arm: number[] }] with one entry per
 * item and the k seed outcomes (0/1 or a rate) of each arm; seeds are averaged inside the item.
 */
export function pairedBootstrap(pairs, { iterations = 2000, seed = 1, level = 0.95 } = {}) {
  if (!pairs.length) return { n: 0, delta: null, low: null, high: null };
  const diffs = pairs.map((p) => mean(p.arm) - mean(p.base));
  const rand = mulberry32(seed);
  const stats = [];
  for (let i = 0; i < iterations; i += 1) {
    let s = 0;
    for (let j = 0; j < diffs.length; j += 1) s += diffs[Math.floor(rand() * diffs.length)];
    stats.push(s / diffs.length);
  }
  stats.sort((a, b) => a - b);
  const tail = (1 - level) / 2;
  return { n: diffs.length, delta: mean(diffs), low: stats[Math.floor(tail * iterations)], high: stats[Math.ceil((1 - tail) * iterations) - 1] };
}

/** Exact two-sided McNemar p-value from the discordant counts b (base only) and c (arm only). */
export function mcnemarExact(b, c) {
  const n = b + c;
  if (n === 0) return 1;
  const k = Math.min(b, c);
  let p = 0;
  let coef = 1;
  for (let i = 0; i <= k; i += 1) {
    if (i > 0) coef = (coef * (n - i + 1)) / i;
    p += coef / 2 ** n;
  }
  return Math.min(1, 2 * p);
}

/** Minimum detectable paired difference (alpha .05 two-sided, power .80) for a discordant share. */
export function minimumDetectableEffect(n, discordant) {
  if (!n) return null;
  return (1.959964 + 0.841621) * Math.sqrt(discordant / n);
}

/** Pre-registered proposals (unmeasured, ROADMAP §4.1). Changing one creates a new design version. */
export const RULE = Object.freeze({
  primaryMetric: { complicated: 'taskSuccess', complex: 'taskSuccess' },
  rigorMetrics: ['unverifiedClaimRate', 'findingFalsePositiveRate', 'noVerificationRate'],
  nonInferiorityMargin: 0.05,
  tokenOverhead: { clear: 1.05, other: 1.25 },
});

/**
 * Decision for one arm. `strata[class]` = { primary: CI, rigor: {metric: CI of arm−C0 on the
 * "bad" rate}, tokenRatio: median arm/C0 }. Passes only if every rigor CI's upper bound is under
 * the margin, every token ratio is in budget, and a primary CI excludes zero in complicated or complex.
 */
export function decide(strata) {
  const reasons = [];
  let improved = false;
  for (const [cls, s] of Object.entries(strata)) {
    for (const [metric, ci] of Object.entries(s.rigor ?? {})) {
      if (ci.high === null || ci.high >= RULE.nonInferiorityMargin) reasons.push(`${cls}: ${metric} not shown non-inferior`);
    }
    const budget = cls === 'clear' ? RULE.tokenOverhead.clear : RULE.tokenOverhead.other;
    if (!(s.tokenRatio <= budget)) reasons.push(`${cls}: token ratio ${s.tokenRatio} over ${budget}`);
    if (RULE.primaryMetric[cls] && s.primary?.low > 0) improved = true;
  }
  if (!improved) reasons.push('no primary metric improved with a CI excluding zero in complicated or complex');
  return { pass: reasons.length === 0, reasons };
}
