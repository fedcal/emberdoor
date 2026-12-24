/**
 * Gate labels (ROADMAP M100, REQ-BENCH-E-004): a human says, per gate event, whether the gate
 * was right. `emberdoor gates report --labels <file>` turns labels into precision with Wilson 95 %
 * intervals. Node standard library only; local files only.
 *
 * Label file: JSON Lines, one object per line:
 *   { "id": "g-001", "gate": "rm-recursive-force", "kind": "blocked" | "escalated",
 *     "pattern": "tp" | "fp" | "ambiguous", "harm": "yes" | "no" | "ambiguous",
 *     "labeller": "<name>", "date": "YYYY-MM-DD" }
 *
 * An `ambiguous` label makes a figure a RANGE: the low end counts only definite hits, the high
 * end counts the ambiguous ones too, and each end has its own interval.
 *
 * Agreement. Two label files from two different people give Cohen's kappa over the events both
 * labelled (matched by `id`). With one file, or with the same labeller in both, nothing is
 * computed and the report says "agreement not measured". A kappa is never printed for one person.
 */
import fs from 'node:fs';

const Z = 1.96;
export const PATTERN = Object.freeze(['tp', 'fp', 'ambiguous']);
export const HARM = Object.freeze(['yes', 'no', 'ambiguous']);
export const KINDS = Object.freeze(['blocked', 'escalated']);
const GATE_ID = /^[a-z0-9][a-z0-9-]{0,63}(?::[a-z0-9][a-z0-9-]{0,63})?$/;
const LABELLER = /^[A-Za-z0-9 ._@-]{1,64}$/;

/** Wilson score interval for k of n, in percent with one decimal. n = 0 has no interval. */
export function wilson(k, n) {
  if (!n) return null;
  const p = k / n;
  const z2 = Z * Z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (Z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  const pct = (x) => Math.round(Math.min(1, Math.max(0, x)) * 1000) / 10;
  return [pct(centre - half), pct(centre + half)];
}

/** Parse one label file's text: `{ labels, rejected }`. Invalid lines are counted, never echoed. */
export function parseLabels(text) {
  const labels = [];
  const seen = new Set();
  let rejected = 0;
  for (const line of String(text).replace(/^﻿/, '').split('\n')) {
    if (!line.trim()) continue;
    let o;
    try { o = JSON.parse(line); } catch { rejected += 1; continue; }
    const ok = o && typeof o === 'object' && !Array.isArray(o)
      && typeof o.gate === 'string' && GATE_ID.test(o.gate)
      && KINDS.includes(o.kind) && PATTERN.includes(o.pattern) && HARM.includes(o.harm)
      && typeof o.labeller === 'string' && LABELLER.test(o.labeller)
      && (o.id === undefined || (typeof o.id === 'string' && /^[\w.:-]{1,64}$/.test(o.id)));
    // An id labelled twice in one file counts once; the repeats are rejected (M100 review F13).
    if (!ok || (o.id !== undefined && seen.has(o.id))) { rejected += 1; continue; }
    if (o.id !== undefined) seen.add(o.id);
    labels.push({ id: o.id, gate: o.gate, kind: o.kind, pattern: o.pattern, harm: o.harm, labeller: o.labeller });
  }
  return { labels, rejected };
}

export function readLabelFile(file) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw new Error('unreadable');
  return parseLabels(fs.readFileSync(file, 'utf8'));
}

const count = (rows, field, v) => rows.filter((r) => r[field] === v).length;

/** `{ n, low, high, lowCi, highCi }` for one field where `hit` is the value that counts. */
function figure(rows, field, hit) {
  const definite = count(rows, field, hit);
  const high = definite + count(rows, field, 'ambiguous');
  return { n: rows.length, low: definite, high, lowCi: wilson(definite, rows.length), highCi: wilson(high, rows.length) };
}

/** Precision per gate, then the three aggregates of the benchmark: blocks, escalations, all. */
export function precision(labels) {
  const gates = [...new Set(labels.map((l) => l.gate))].sort();
  const row = (name, rows) => ({ name, pattern: figure(rows, 'pattern', 'tp'), harm: figure(rows, 'harm', 'yes') });
  const of = (kind) => labels.filter((l) => l.kind === kind);
  return {
    gates: gates.map((g) => row(g, labels.filter((l) => l.gate === g))),
    blocks: row('all blocks', of('blocked')),
    escalations: row('all escalations', of('escalated')),
    all: row('all gate events', labels),
  };
}

/** Cohen's kappa over the pattern labels of events both files labelled; null when undefined. */
export function agreement(a, b) {
  const first = a.labels.filter((l) => l.id);
  const second = new Map(b.labels.filter((l) => l.id).map((l) => [l.id, l]));
  const pairs = first.filter((l) => second.has(l.id)).map((l) => [l.pattern, second.get(l.id).pattern]);
  const n = pairs.length;
  if (!n) return { n: 0, kappa: null };
  const observed = pairs.filter(([x, y]) => x === y).length / n;
  const expected = PATTERN.reduce((s, c) => s + (pairs.filter(([x]) => x === c).length / n) * (pairs.filter(([, y]) => y === c).length / n), 0);
  return { n, kappa: expected === 1 ? null : Math.round(((observed - expected) / (1 - expected)) * 1000) / 1000 };
}

/** Fewer pairs than this and a kappa is noise, so none is printed (M100 review F13). */
export const MIN_KAPPA_PAIRS = 10;

/** One reason per case why agreement is or is not measured. */
function agreementLines(sets) {
  const first = sets[0];
  if (sets.length < 2) return ['agreement not measured: one file only', labellersOf(first).length <= 1 ? 'single labeller: not a kappa' : 'one file only: not a kappa'];
  const counts = sets.map((x) => labellersOf(x).length);
  if (counts[1] === 0) return ['agreement not measured: file 2 holds no valid label'];
  const many = counts.findIndex((c) => c > 1);
  if (many !== -1) return [`agreement not measured: file ${many + 1} names more than one labeller`];
  if (labellersOf(sets[0])[0] === labellersOf(sets[1])[0]) return ['agreement not measured: both files name the same labeller'];
  const a = agreement(sets[0], sets[1]);
  const events = (n) => `${n} event${n === 1 ? '' : 's'} labelled by both`;
  if (a.n < MIN_KAPPA_PAIRS) return [`agreement not measured: too few pairs (${events(a.n)}; at least ${MIN_KAPPA_PAIRS} needed)`];
  if (a.kappa === null) return [`agreement not measured: kappa is undefined when every label is the same (${events(a.n)})`];
  return [`Cohen's kappa (pattern, ${events(a.n)}): ${a.kappa}`];
}

const labellersOf = (set) => [...new Set(set.labels.map((l) => l.labeller))].sort();

const fig = (f) => {
  if (!f.n) return 'n/a';
  const range = f.low === f.high ? `${f.low}` : `${f.low}-${f.high}`;
  const pct = (k) => (Math.round((k / f.n) * 1000) / 10).toFixed(1);
  const pcts = f.low === f.high ? `${pct(f.low)}%` : `${pct(f.low)}-${pct(f.high)}%`;
  const ci = (c) => `[${c[0]}, ${c[1]}]`;
  return `${range}/${f.n}, ${pcts} ${f.low === f.high ? ci(f.lowCi) : `${ci(f.lowCi)} / ${ci(f.highCi)}`}`;
};

/** The report text for one or two label sets. */
export function renderLabelReport(sets) {
  const merged = sets.flatMap((s) => s.labels);
  const first = sets[0];
  const p = precision(first.labels);
  const lines = [
    'Gate precision from human labels (Wilson 95% intervals; a range means ambiguous labels)',
    `labellers: ${labellersOf(first).length}${sets.length > 1 ? ` in file 1, ${labellersOf(sets[1]).length} in file 2` : ''}`,
    `labels read: ${first.labels.length}, rejected lines: ${sets.reduce((s, x) => s + x.rejected, 0)}`,
    '',
  ];
  for (const r of [...p.gates, p.blocks, p.escalations, p.all]) {
    lines.push(`${r.name}: n=${r.pattern.n}`, `  pattern-correct: ${fig(r.pattern)}`, `  harm-averted:    ${fig(r.harm)}`);
  }
  lines.push('');
  lines.push(...agreementLines(sets));
  void merged;
  return lines.join('\n');
}
