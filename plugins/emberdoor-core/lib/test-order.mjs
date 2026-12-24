/**
 * Test-order evidence and fail-first proof, read from the events of a turn (ROADMAP M94:
 * REQ-SP-014, REQ-K410E-010, REQ-ECCS-026). Pure functions over lib/transcript.mjs events.
 *
 *   testOrder(events)      was a test seen failing before the first source file was written?
 *   failFirst(events)      for a bug fix: a test failed before the fix and a run passed after it
 *   tddDecision(order, level)   allow | warn | deny. `gate` exists for the replay measurement
 *                          (evals/verify-gate/replay.mjs); the live configuration accepts only
 *                          `off` and `warn` (lib/emberdoor.mjs), because the discipline checks
 *                          never block (maintainer decision, 2026-12-08).
 *   defectRecords(text, proof)  defect ids named in the turn, each with the failing-first test id
 */
import { failed } from './run-verdict.mjs';

const posix = (file) => String(file ?? '').replace(/\\/g, '/');
const SOURCE_EXT = new Set(['js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'cts', 'tsx', 'vue', 'svelte', 'py', 'go', 'rs', 'java', 'kt', 'scala',
  'cs', 'fs', 'vb', 'rb', 'php', 'swift', 'c', 'h', 'cc', 'cpp', 'hpp', 'm', 'mm', 'ex', 'exs', 'erl', 'dart', 'lua', 'clj', 'hs', 'ml', 'zig']);
const TEST_DIR = /(?:^|\/)(?:tests?|__tests__|specs?|e2e|testing)\//i;
const TEST_NAME = /(?:[._-](?:test|spec)\.[^./]+|_test\.[^./]+|(?:^|\/)test_[^/]+\.py|Tests?\.(?:java|kt|cs|swift|scala))$/;

export function isTestFile(file) {
  const f = posix(file);
  return TEST_DIR.test(f) || TEST_NAME.test(f);
}

/** A code file that is not a test. Manifests, configuration, workflows and documentation are not source. */
export function isSourceFile(file) {
  const f = posix(file);
  const ext = /\.([A-Za-z0-9]+)$/.exec(f)?.[1]?.toLowerCase();
  return Boolean(ext) && SOURCE_EXT.has(ext) && !isTestFile(f);
}

const isTestRun = (e) => e.type === 'run' && e.kind === 'test';
const failedRun = (e) => isTestRun(e) && failed(e);
const passedRun = (e) => isTestRun(e) && (e.exitCode === 0 || e.provedBy === 'output');
const sourceEdits = (events) => events.map((e, i) => (e.type === 'edit' && isSourceFile(e.file) ? i : -1)).filter((i) => i >= 0);

/**
 * @param {Array} events  oldest first
 * @param {{complete?: boolean}} opts  false when the transcript window did not reach the start of the turn
 * @returns {{verdict: 'ok'|'violation'|'not-applicable'|'unknown', detail: string|null}}
 */
export function testOrder(events, { complete = true } = {}) {
  const edits = sourceEdits(events);
  if (!edits.length) return complete ? { verdict: 'not-applicable', detail: null } : { verdict: 'unknown', detail: 'the transcript window does not reach the start of the turn' };
  const first = edits[0];
  if (events.slice(0, first).some(failedRun)) return { verdict: 'ok', detail: null };
  if (!complete) return { verdict: 'unknown', detail: 'the transcript window does not reach the start of the turn' };
  return { verdict: 'violation', detail: `${posix(events[first].file)} was written before any failing test run` };
}

export function tddDecision(order, level) {
  if (order?.verdict !== 'violation') return 'allow';
  return level === 'gate' ? 'deny' : level === 'warn' ? 'warn' : 'allow';
}

/** @returns {{applies: boolean, proof: 'proved'|'no fail-first proof'|'not-applicable', testId: string|null}} */
export function failFirst(events, { bugFix = false } = {}) {
  if (!bugFix) return { applies: false, proof: 'not-applicable', testId: null };
  const edits = sourceEdits(events);
  const first = edits.length ? edits[0] : events.length;
  const lastEdit = edits.length ? edits[edits.length - 1] : -1;
  const failing = events.slice(0, first).find(failedRun);
  const passing = events.slice(lastEdit + 1).some(passedRun);
  if (!failing || !passing) return { applies: true, proof: 'no fail-first proof', testId: null };
  return { applies: true, proof: 'proved', testId: failing.failed?.[0] ?? null };
}

const BUG_FIX = /\b(?:fix(?:es|ed|ing)?|bug|regression|defect|hotfix|crash(?:es|ed|ing)?|broken)\b|\b(?:correggi|corretto|risolv\w+|difetto|regressione)\b/i;
/** Whether the request that opened the turn, or the reply that ends it, speaks of a bug fix. Advisory wording match. */
export const looksLikeBugFix = (...texts) => texts.some((t) => BUG_FIX.test(String(t ?? '')));

const DEFECT_ID = /#\d+|\b[A-Z][A-Z0-9]{1,9}-\d+\b/g;
/** One record per defect id named in `text` (one with a null id when none is), each carrying the failing-first test id. */
export function defectRecords(text, proof) {
  if (!proof?.applies) return [];
  const failingTestId = proof.proof === 'proved' ? proof.testId : null;
  const ids = [...new Set(String(text ?? '').match(DEFECT_ID) ?? [])].slice(0, 20);
  return (ids.length ? ids : [null]).map((id) => ({ id, failingTestId }));
}
