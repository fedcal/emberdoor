/** What a verification run printed: the counts and the failed test ids of a known runner (ROADMAP M94). */
import { loadStacks } from './stack-data.mjs';

// Only the end of a run's output is parsed: a summary is at the end, and the cost stays bounded.
const MAX_OUTPUT = 64 * 1024;

const last = (re, text) => {
  let found = null;
  for (const m of String(text).slice(-MAX_OUTPUT).matchAll(re)) found = m;
  return found;
};

/** `{passed, failed, skipped}` from a known runner's summary; null when the runner is unknown or printed none. */
export function parseTestCounts(runner, output, data = loadStacks()) {
  const spec = runner ? data.runnerPatterns[runner] : null;
  if (!spec || !(spec.passed || spec.failed)) return null;
  const found = Object.fromEntries(['passed', 'failed', 'skipped'].map((k) => [k, spec[k] ? last(spec[k], output) : null]));
  if (!found.passed && !found.failed) return null;
  return Object.fromEntries(Object.entries(found).map(([k, m]) => [k, m ? Number(m[1]) : 0]));
}

/** The ids of the tests a known runner reported as failed, in output order, without repeats. */
export function failedTestIds(runner, output, data = loadStacks()) {
  const spec = runner ? data.runnerPatterns[runner] : null;
  if (!spec?.failedTest) return [];
  const ids = [];
  for (const m of String(output).slice(-MAX_OUTPUT).matchAll(spec.failedTest)) {
    const id = (m[1] ?? '').trim().slice(0, 300);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, 50);
}
