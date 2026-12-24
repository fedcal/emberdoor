/** One JSON line for each result of Node's test runner; read by scripts/run-box-tests.mjs. */
export default async function* boxReporter(source) {
  for await (const { type, data } of source) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    yield `${JSON.stringify({
      file: data.file ?? null, name: data.name, top: data.nesting === 0, suite: data.details?.type === 'suite',
      failed: type === 'test:fail', skipped: Boolean(data.skip) || Boolean(data.todo) || data.skip === '' || data.todo === '',
    })}\n`;
  }
}
