/**
 * A reporter for `node --test` that says at the end how long the tests of each file took, longest first:
 * `file-time <seconds> <file>`. It is what scripts/data/test-parts.json is refreshed from.
 */
import path from 'node:path';

export default async function* fileTimes(source) {
  const times = new Map();
  for await (const { type, data } of source) {
    if ((type !== 'test:pass' && type !== 'test:fail') || data.nesting !== 0 || !data.file) continue;
    times.set(data.file, (times.get(data.file) ?? 0) + data.details.duration_ms);
  }
  for (const [file, ms] of [...times].sort((a, b) => b[1] - a[1])) {
    yield `file-time ${(ms / 1000).toFixed(1)} ${path.relative(process.cwd(), file).replaceAll('\\', '/')}\n`;
  }
}
