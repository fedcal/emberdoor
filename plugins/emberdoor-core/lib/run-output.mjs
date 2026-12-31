/**
 * What a verification run printed (ROADMAP M94): the counts and the failed test ids of a known
 * runner, and whether the output contradicts a pass (review finding H3).
 *
 * An exit status of 0 is what the runtime recorded; the output can still say that tests failed,
 * that no test ran, or nothing at all from a runner that always prints a summary. Each of those
 * takes the credit away. Only summary lines anchored to the start of a line are read, so a log
 * line such as "2 failed to connect" is not a count. Node standard library only.
 */
import { loadStacks } from './stack-data.mjs';

// Only the end of a run's output is parsed: a summary is at the end, and the cost stays bounded.
const MAX_OUTPUT = 64 * 1024;
/** What Claude Code records for a shell call that succeeded in silence (observed, 2.1.339 to 2.1.352). */
export const NO_OUTPUT = /^\s*\((?:Bash|PowerShell|Shell) completed with no output\)\s*$/;

const tailOf = (text) => String(text ?? '').slice(-MAX_OUTPUT);
const each = (re, text) => (re ? [...tailOf(text).matchAll(re)] : []);
const last = (re, text) => each(re, text).at(-1) ?? null;
const add = (a, b) => (a ?? 0) + (b ?? 0);

/** Marks counts whose output said how many failed, rather than leaving it out. Not part of the record. */
const seen = (counts, failedShown) => Object.defineProperty(counts, 'failedShown', { value: failedShown, enumerable: false });

/** `{passed, failed, skipped}` from one runner's summary; null when it printed none. */
function countsOf(spec, output) {
  if (spec.summary) {
    const found = each(spec.summary, output);
    if (!found.length) return null;
    const used = spec.sum ? found : found.slice(-1);
    let total = 0; let failed = 0; let skipped = 0;
    for (const m of used) {
      const g = m.groups ?? {};
      total += Number(g.total ?? 0);
      failed += add(Number(g.failed ?? 0), Number(g.errors ?? 0));
      skipped += Number(g.skipped ?? 0);
    }
    skipped += each(spec.skippedEach, output).length; // a runner that lists them, and counts them among the passed
    return seen({ passed: Math.max(0, total - failed - skipped), failed, skipped }, true);
  }
  if (!(spec.passed || spec.failed || spec.skipped)) return null;
  const pick = (re) => {
    if (!re) return null;
    const found = each(re, output);
    if (!found.length) return null;
    return spec.sum ? found.reduce((n, m) => n + Number(m[1]), 0) : Number(found.at(-1)[1]);
  };
  const counts = { passed: pick(spec.passed), failed: pick(spec.failed), skipped: pick(spec.skipped) };
  if (counts.passed === null && counts.failed === null && counts.skipped === null) return null; // "4 skipped" alone is a summary too
  return seen({ passed: counts.passed ?? 0, failed: counts.failed ?? 0, skipped: counts.skipped ?? 0 }, counts.failed !== null);
}

/**
 * The counts of the last summary; of the one with the most passes when the last counts none and no failure. A workspace
 * prints one summary per package, and a last package with no test does not undo the tests of the others.
 */
function fullest(spec, output) {
  const last_ = countsOf(spec, output);
  if (!last_ || last_.passed > 0 || last_.failed > 0 || spec.sum || !spec.passed) return last_;
  const most = Math.max(0, ...each(spec.passed, output).map((m) => Number(m[1])));
  return most > 0 ? seen({ ...last_, passed: most }, last_.failedShown) : last_;
}

/** How many tests passed by any summary the data knows, whatever ran them (`npm test`, `make test`); null when none says. */
export function passedIn(output, data = loadStacks()) {
  const found = Object.values(data.runnerPatterns).map((spec) => countsOf(spec, output)?.passed ?? 0);
  return Math.max(0, ...found) || null;
}

/** `{passed, failed, skipped}` from a known runner's summary; null when the runner is unknown or printed none. */
export function parseTestCounts(runner, output, data = loadStacks()) {
  const spec = runner ? data.runnerPatterns[runner] : null;
  return spec ? countsOf(spec, output) : null;
}

/**
 * Every line of a summary of a runner the data knows, in output order: where it ends, and how many
 * failures it counts (null when the line does not say).
 */
export function summaries(output, data = loadStacks()) {
  const text = tailOf(output);
  const found = [];
  for (const spec of Object.values(data.runnerPatterns)) {
    const add_ = (re, count) => { for (const m of each(re, text)) found.push({ end: m.index + m[0].length, failed: count(m) }); };
    add_(spec.summary, (m) => add(Number(m.groups?.failed ?? 0), Number(m.groups?.errors ?? 0)));
    add_(spec.failed, (m) => Number(m[1]));
    for (const re of [spec.passed, spec.skipped, spec.ran]) add_(re, () => null);
  }
  return found.sort((a, b) => a.end - b.end);
}

/** Does this text hold a line that would be read as a runner's summary? */
export const summaryIn = (text, data = loadStacks()) => summaries(text, data).length > 0;

/** The ids of the tests a known runner reported as failed, in output order, without repeats. */
export function failedTestIds(runner, output, data = loadStacks()) {
  const spec = runner ? data.runnerPatterns[runner] : null;
  if (!spec?.failedTest) return [];
  const ids = [];
  for (const m of each(spec.failedTest, output)) {
    const id = (m[1] ?? '').trim().slice(0, 300);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, 50);
}

/**
 * Does the output take the credit of an exit status 0 away?
 * @param {{runner: string|null, flaw: string|null, ownOutput: boolean}} run
 * @returns {{tests: object|null, problem: string|null, counts?: object|null, positive?: boolean, empty?: boolean, newly?: boolean}} empty: it
 * ran and executed no test; newly: before `verify.emptyRun` this runner's empty run was taken for a pass; problem: why the
 * output contradicts a pass; counts: as `tests`, also from a runner the command does not name; positive: tests ran and passed
 */
export function outputVerdict({ runner, flaw = null, ownOutput = true }, output, data = loadStacks()) {
  const text = String(output ?? '');
  const empty = text.trim() === '' || NO_OUTPUT.test(text);
  const spec = runner ? data.runnerPatterns[runner] : null;
  let from = spec;
  const tests = spec && ownOutput ? fullest(spec, text) : null;
  if (!ownOutput) return { tests: null, problem: flaw === 'may-skip' ? 'it was allowed to run no test, and its output is not here to show one that ran' : null }; // its output went to a file: nothing to read
  // A runner the gate does not know (`npm test`): the anchored summaries of the runners it knows.
  let counts = tests;
  if (!counts && !spec) {
    for (const s of Object.values(data.runnerPatterns)) {
      if (s.anchored && (counts = fullest(s, text))) { from = s; break; }
    }
  }
  const failedPackages = spec?.failedPackage ? each(spec.failedPackage, text).length : 0;
  if (counts?.failed > 0) return { tests, counts, problem: `its output reports ${counts.failed} failed test${counts.failed === 1 ? '' : 's'}` };
  if (failedPackages) return { tests, problem: 'its output reports a failed package' };
  const ranLines = Object.values(spec ? { spec } : data.runnerPatterns).some((s) => s.ran && last(s.ran, text));
  const positive = (counts?.passed ?? 0) > 0 || ranLines;
  const saysNone = data.noTests_.some((re) => re.test(tailOf(text)));
  if (counts && !positive) return { tests, counts, empty: true, newly: from?.emptyIsNew === true && !saysNone, problem: counts.skipped > 0 ? `its output reports that every test was skipped (${counts.skipped}), so none ran` : 'its output reports that no test ran' };
  if (!positive && saysNone) return { tests, empty: true, problem: 'its output reports that no test ran' };
  if (empty && spec?.alwaysPrints) return { tests, problem: 'it printed nothing, and this runner always prints a summary', unknown: true };
  if (flaw === 'may-skip' && !positive) return { tests, problem: 'it was allowed to run no test, and its output does not show a test that ran' };
  return { tests, counts, positive, problem: null };
}
