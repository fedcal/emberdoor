/**
 * One JSON line for each result of Node's test runner, and one for each summary; read by
 * scripts/run-box-tests.mjs.
 *
 *   { result: { file, name, top, suite, failed, skipped } }
 *   { summary: { file, success, passed } }   file is null for the summary of the whole run
 *
 * The runner writes the summary of a file when that file reached its end, and leaves it out when the
 * process ended before: it is the only event that tells the two apart.
 */
const marked = (v) => Boolean(v) || v === '';

export default async function* boxReporter(source) {
  for await (const { type, data } of source) {
    if (type === 'test:summary') {
      yield `${JSON.stringify({ summary: { file: data.file ?? null, success: data.success, passed: data.counts.passed } })}\n`;
    }
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    yield `${JSON.stringify({ result: {
      file: data.file ?? null, name: data.name, top: data.nesting === 0, suite: data.details?.type === 'suite',
      failed: type === 'test:fail', skipped: [data.skip, data.todo, data.expectFailure].some(marked),
    } })}\n`;
  }
}
