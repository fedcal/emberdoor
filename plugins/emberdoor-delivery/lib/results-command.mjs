/**
 * `emberdoor delivery results <kind> [--environment <id>] [--commit <id>] [--since <time>]` (REQ-DELIV-030).
 *
 * Reads the files that the delivery file names for one kind of test, and says in one form what they hold. A pipeline
 * runs it after the tests and stops on 1 and on 2, so a job whose tests left nothing behind is not green.
 *
 * Exit: 0 at least one test ran and none failed; 1 one failed, or the delivery file is wrong; 2 nothing proves either.
 */
import { evidenceOfTests } from './test-results.mjs';
import { declared, readDeclared } from './result-files.mjs';
import { readTenant } from './tenant.mjs';
import { clean } from './text.mjs';

const COMMIT = /^[a-f0-9]{40,64}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const EXIT = { pass: 0, fail: 1, 'could-not-measure': 2 };
const REPORT = { command: 'results', format: 1, verdict: 'could-not-measure', exitCode: 2, reason: null, kind: null, environment: null, evidence: null };

export function results(ctx, { key: kind, environment = null, commit = null, since = null }) {
  const about = { ...REPORT, kind: clean(kind, 63), environment };
  if (commit !== null && !COMMIT.test(commit)) return { ...about, reason: 'that is not the id of a commit' };
  if (since !== null && !(TIME.test(since) && Number.isFinite(Date.parse(since)))) return { ...about, reason: 'that is not a time such as 2026-12-01T08:00:00Z' };
  const read = readTenant(ctx.root, ctx.kernel);
  if (!read.tenant) return { ...about, exitCode: read.unreadable ? 2 : 1, verdict: read.unreadable ? 'could-not-measure' : 'refused', reason: `the delivery file cannot be used: ${read.problems[0].text}` };
  const list = declared(read.tenant, kind, { environment });
  if (!list) return { ...about, reason: `the delivery file names no result file for ${about.kind}${environment ? ` in ${clean(environment)}` : ''}` };
  const evidence = evidenceOfTests(readDeclared(ctx.root, list, ctx.kernel), { kind, commit, since: since ? Date.parse(since) : null });
  return { ...about, verdict: evidence.status, exitCode: EXIT[evidence.status], evidence };
}

const WORDS = { pass: 'Passed', fail: 'Failed', refused: 'Not read', 'could-not-measure': 'Could not measure: this is not a pass' };
export function renderResults(r) {
  const e = r.evidence;
  return [
    ...(e ? [`${clean(r.kind)}: ${e.passed} passed, ${e.failed} failed, ${e.skipped} skipped, in ${e.suites.length} suites`, ...e.problems.map((p) => `  ${p.file ? `${p.file}: ` : ''}${p.message}`)] : []),
    `${WORDS[r.verdict]}${r.reason ? `: ${clean(r.reason, 400)}` : ''} (exit ${r.exitCode})`,
  ].join('\n');
}
