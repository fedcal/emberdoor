// Reads what Godot printed. Patterns come from data/godot.json.
export const lines = (text) => text.split('\n');

/** The error lines the project has not accepted, each once, with how many times it appeared. */
export function errorLines(output, pattern, allowed = []) {
  const re = new RegExp(pattern);
  const seen = new Map();
  for (const line of lines(output)) {
    if (!re.test(line) || allowed.some((a) => line.includes(a.line))) continue;
    const key = line.trim().slice(0, 300);
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return [...seen].map(([line, times]) => (times > 1 ? `${line} (x${times})` : line));
}

export const hasMarker = (output, marker) => lines(output).some((l) => l.includes(marker));

const last = (output, pattern) => lines(output).map((l) => new RegExp(pattern).exec(l)).filter(Boolean).pop();
const count = (m) => (m && m[1] !== 'none' ? Number(m[1]) : 0);

/**
 * What a test runner said: { state: 'broken' | 'none' | 'unread' | 'counted', passed, failed }.
 * 'unread' means no summary was found: the run is then not a result.
 */
export function testCounts(output, runner) {
  if (runner.broken.some((s) => output.includes(s))) return { state: 'broken' };
  if (runner.noTests.some((s) => output.includes(s))) return { state: 'none' };
  if (runner.summary) {
    // Over the whole text: a summary of gdUnit4 4.x counts only with the closing line after it.
    const m = [...output.matchAll(new RegExp(runner.summary, 'gm'))].pop();
    if (!m) return { state: 'unread' };
    const { total, errors, failed, skipped } = Object.fromEntries(Object.entries(m.groups).map(([k, v]) => [k, Number(v)]));
    const bad = errors + failed;
    const ran = total - skipped;
    return ran <= 0 && !bad ? { state: 'none' } : { state: 'counted', passed: Math.max(ran - bad, 0), failed: bad };
  }
  const ran = last(output, runner.ran);
  const passed = last(output, runner.passed);
  if (!ran || !passed) return { state: 'unread' };
  const asserts = last(output, runner.failedAsserts);
  const failed = count(last(output, runner.failed)) || (asserts && asserts[1] !== asserts[2] ? 1 : 0);
  return count(ran) === 0 ? { state: 'none' } : { state: 'counted', passed: count(passed), failed, errors: count(last(output, runner.errors)) };
}
