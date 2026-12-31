#!/usr/bin/env node
/**
 * Report a finished run of run.mjs. No model.
 *
 *   node evals/graph/report.mjs <run.json> [--max-excluded 0.1]
 *
 * Exit 0 reported · 2 could not measure (unreadable run, or too many items without usage).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const tokensOf = (u) => (u ? ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].reduce((n, k) => n + (u[k] ?? 0), 0) : null);

/** 95% percentile bootstrap of the median, seeded. */
function interval(xs) {
  let seed = 20261224;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const ms = Array.from({ length: 10_000 }, () => median(xs.map(() => xs[Math.floor(next() * xs.length)]))).sort((a, b) => a - b);
  return [ms[250], ms[9750]];
}

export function report(run, { maxExcluded = 0.1 } = {}) {
  const items = run.items ?? [];
  const usable = items.filter((i) => tokensOf(i.A0?.usage) !== null && tokensOf(i.A1?.usage) !== null);
  const excluded = items.length - usable.length;
  if (!usable.length || excluded / items.length > maxExcluded) {
    return { code: 2, verdict: 'could-not-measure', items: items.length, excluded };
  }
  const looked = (a) => usable.map((i) => i[a].lookups ?? 0);
  const arm = (a) => {
    const t = usable.map((i) => tokensOf(i[a].usage));
    return {
      tokens: { label: 'measured', median: median(t), min: Math.min(...t), max: Math.max(...t) },
      expectedFound: usable.reduce((n, i) => n + i[a].found, 0),
      expected: usable.reduce((n, i) => n + i.expected, 0),
      // A briefing of A1 with no graph_lookup event measured the same thing as A0. Using the graph is what the
      // agent is told to do, and nothing enforces it.
      graphLookups: { total: looked(a).reduce((x, y) => x + y, 0), medianPerBriefing: median(looked(a)), briefingsWithNone: looked(a).filter((n) => !n).length },
    };
  };
  const diff = usable.map((i) => tokensOf(i.A0.usage) - tokensOf(i.A1.usage));
  return {
    code: 0, verdict: 'reported', model: run.model, claudeVersion: run.claudeVersion, date: run.date,
    items: items.length, excluded, A0: arm('A0'), A1: arm('A1'),
    A0minusA1: { label: 'measured', median: median(diff), ci95: interval(diff) },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, flag, value] = process.argv.slice(2);
  let out;
  try {
    out = report(JSON.parse(fs.readFileSync(file, 'utf8')), flag === '--max-excluded' ? { maxExcluded: Number(value) } : {});
  } catch (err) {
    out = { code: 2, verdict: 'could-not-measure', reason: err.message };
  }
  process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  process.exitCode = out.code;
}
