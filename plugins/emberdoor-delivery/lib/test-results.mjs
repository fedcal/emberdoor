/**
 * The files that a run of tests left, in one form for every stack (REQ-DELIV-030). Node standard library only.
 *
 *   evidenceOfTests(files, { kind, commit, format, since }) ->
 *       { kind, commit, status, ran, passed, failed, skipped, suites, problems }
 *   files = [{ name, text, modifiedAt }]  or  { name, missing: why } since = when the build of that commit began, in milliseconds
 *
 * `status` is pass, fail or could-not-measure, the words of the neutral facts (lib/facts.mjs). No file, no test that
 * ran, a file that cannot be read and one that is older than the build each give could-not-measure, unless a test is
 * red: a red test is red whatever else is missing. `ran` counts what passed or failed, never what was skipped.
 */
import { readJunit } from './junit.mjs';
import { clean } from './text.mjs';

/** Each format that the delivery file may name, and its reader. A new one is one line and one file. */
export const READERS = Object.freeze({ 'junit-xml': readJunit });

const MAX_BYTES = 32 * 1024 * 1024;
const sum = (suites, key) => suites.reduce((n, s) => n + s[key], 0);

function readOne({ name, text, modifiedAt, missing }, { format, since }) {
  if (missing) return { problem: missing };
  if (since !== null && modifiedAt < since) return { problem: 'it is older than the build of this commit, so it belongs to another run' };
  if (Buffer.byteLength(text) > MAX_BYTES) return { problem: `it is larger than ${MAX_BYTES} bytes` };
  const reader = Object.hasOwn(READERS, format) ? READERS[format] : null;
  return reader ? reader(text, name) : { problem: `this version cannot read the format ${clean(format, 40)}` };
}

function statusOf({ ran, failed, problems }) {
  if (failed > 0) return 'fail';
  return problems.length || ran === 0 ? 'could-not-measure' : 'pass';
}

export function evidenceOfTests(files, { kind, commit, format, since = null }) {
  const read = files.map((f) => ({ name: f.name, ...readOne(f, { format: f.format ?? format, since }) }));
  const suites = read.flatMap((r) => r.suites ?? []).map((s) => ({ ...s, name: clean(s.name) }));
  const problems = [
    ...(files.length ? [] : [{ file: null, message: 'there is no result file' }]),
    ...read.filter((r) => r.problem).map((r) => ({ file: clean(r.name), message: r.problem })),
  ];
  const counts = { passed: sum(suites, 'passed'), failed: sum(suites, 'failed'), skipped: sum(suites, 'skipped') };
  const ran = counts.passed + counts.failed;
  const nothing = files.length && !ran && !problems.length ? [{ file: null, message: 'no test ran' }] : [];
  return { kind, commit, status: statusOf({ ran, failed: counts.failed, problems }), ran, ...counts, suites, problems: [...problems, ...nothing] };
}
