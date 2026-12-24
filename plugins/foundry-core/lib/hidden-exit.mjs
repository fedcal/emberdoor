/**
 * A test run whose exit code a pipe or a later command hides (ROADMAP M94, review of 2026-12-24,
 * B3). `npm test 2>&1 | tail -20` is how agents run tests: refusing it refused honest work. The
 * runner's own summary, printed after the last test, says what the exit code would have said.
 *
 * It is read only when nothing else on the line can have printed it: one test run, followed in its
 * pipeline by filters that pass text through, and around it only commands that print no summary.
 * Pure functions. Node standard library only.
 */
import { loadStacks } from './stack-data.mjs';
import { outputVerdict } from './run-output.mjs';

/** These keep the end of the output; the others may drop the line that counts the failures. */
const KEEPS_END = new Set(['tail', 'tee', 'cat']);
const FILTERS = new Set([...KEEPS_END, 'head', 'grep', 'egrep', 'rg']);
const QUIET = new Set(['cd', 'pushd', 'popd', 'set', 'export', 'true', 'sleep', 'mkdir']);
const LOOKS_LIKE_RESULT = /pass|fail|ok\b|tests?\b/i;
const prints = (seg) => !(QUIET.has(seg.name) || (seg.name === 'echo' && !seg.args.some((a) => LOOKS_LIKE_RESULT.test(a))));

/**
 * @param {Array<{pipelines: Array<{segs: number[]}>}>} lists the line as shell-run.mjs reads it
 * @param {Array<{name: string, args: string[]}>} segs
 * @param {Map<number, string>} kinds the kind of each segment that is a verification command
 * @param {number} at the segment of the test run
 * @returns {'end'|'part'|null} how much of its output the line shows; null when it cannot be told apart
 */
export function shownOutput(lists, segs, kinds, at) {
  if ([...kinds].some(([k, kind]) => k !== at && kind === 'test')) return null;
  let shown = null;
  for (const list of lists) {
    if (list.end === '&') return null;
    for (const { segs: own } of list.pipelines) {
      const from = own.indexOf(at);
      if (from === -1) { if (own.some((k) => !kinds.has(k) && prints(segs[k]))) return null; continue; }
      const after = own.slice(from + 1).map((k) => segs[k]);
      if (from !== 0 || !after.every((s) => FILTERS.has(s.name))) return null;
      shown = after.every((s) => KEEPS_END.has(s.name)) ? 'end' : 'part';
    }
  }
  return shown;
}

/** Lines by which a runner, npm or make says that something failed beside the counts. */
const TROUBLE = /^(?:(?:#|ℹ) cancelled [1-9]|Test Suites:[^\n]{0,80}\b[1-9]\d* failed|[ \t]*Test Files[ \t][^\n]{0,80}\b[1-9]\d* failed|[ \t]*Errors[ \t]+[1-9]|(?:=+ )?[^\n]{0,120}\b[1-9]\d* errors?\b[^\n]{0,80} in [\d.]+s|npm (?:ERR!|error)|FAIL\b|error:|make(?:\[\d+\])?: \*\*\*|[^\n]{0,20}BUILD FAIL|[^\n]{0,20}ELIFECYCLE|Jest: [^\n]{0,80}threshold|ERROR: Coverage)/m;

/**
 * What the output proves without an exit code.
 * @returns {{tests: object|null, verdict: 'passed'|'failed'|null}}
 */
export function hiddenVerdict(part, output, data = loadStacks()) {
  const { tests, counts, positive, problem } = outputVerdict(part, output, data);
  if (counts?.failed > 0) return { tests, verdict: 'failed' };
  if (problem || !positive || TROUBLE.test(String(output ?? '').slice(-64 * 1024))) return { tests: null, verdict: null };
  if (part.shown === 'part' && counts?.failedShown !== true) return { tests: null, verdict: null };
  return { tests, verdict: 'passed' };
}
