/**
 * The arithmetic of a two-variant experiment. Two-sided, equal variants.
 *
 * Sample size: n for each variant = (z(1 - a/2) + z(power))^2 * (variance A + variance B) / effect^2.
 * Share of units: Newcombe's score interval for a difference of two proportions. Mean: Welch's interval.
 */
const density = (z) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
/** The normal distribution by its power series, which converges for every z used here (|z| < 8). */
function cumulative(z) {
  let term = z;
  let sum = z;
  for (let i = 3; Math.abs(term) > 1e-17 * Math.abs(sum) && i < 400; i += 2) { term *= z * z / i; sum += term; }
  return 0.5 + density(z) * sum;
}
export function zOf(p) {
  let [low, high] = [-8, 8];
  for (let i = 0; i < 80; i += 1) { const mid = (low + high) / 2; if (cumulative(mid) < p) low = mid; else high = mid; }
  return (low + high) / 2;
}
/** Student's t from z by the Cornish-Fisher expansion; right to three figures from 5 degrees of freedom up. */
export function tOf(p, df) {
  const z = zOf(p);
  return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * df ** 3);
}

export function sampleSize({ type, baseline, standardDeviation, minimumEffect, significance, power }) {
  const other = baseline + minimumEffect;
  const variance = type === 'share' ? baseline * (1 - baseline) + other * (1 - other) : 2 * standardDeviation ** 2;
  return Math.ceil((zOf(1 - significance / 2) + zOf(power)) ** 2 * variance / minimumEffect ** 2);
}

function wilson(hits, n, z) {
  const p = hits / n;
  const middle = (p + z * z / (2 * n)) / (1 + z * z / n);
  const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n);
  return [middle - half, middle + half];
}
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const spread = (xs, mean) => sum(xs.map((x) => (x - mean) ** 2)) / (xs.length - 1);

/** { a, b, effect, low, high }: variant B minus variant A, with its interval. */
export function difference(type, xs, ys, significance) {
  const [a, b] = [sum(xs) / xs.length, sum(ys) / ys.length];
  const effect = b - a;
  if (type === 'share') {
    const z = zOf(1 - significance / 2);
    const [la, ha] = wilson(sum(xs), xs.length, z);
    const [lb, hb] = wilson(sum(ys), ys.length, z);
    return { a, b, effect, low: effect - Math.hypot(b - lb, ha - a), high: effect + Math.hypot(hb - b, a - la) };
  }
  const [va, vb] = [spread(xs, a) / xs.length, spread(ys, b) / ys.length];
  const df = (va + vb) ** 2 / (va ** 2 / (xs.length - 1) + vb ** 2 / (ys.length - 1));
  const half = va + vb === 0 ? 0 : tOf(1 - significance / 2, df) * Math.sqrt(va + vb);
  return { a, b, effect, low: effect - half, high: effect + half };
}
