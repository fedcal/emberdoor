/** The time limit on a pattern is for one that runs on and on, never for a machine that is slow. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const VALUES = new URL('../lib/register-values.mjs', import.meta.url).href;
const STALLED = new URL('./helpers/stalled-thread.mjs', import.meta.url).href;

/** Run lines of module code that have `problems(pattern, value)`, and give what they print. */
function ask(code, { stallMs } = {}) {
  const whole = `import { valueProblems } from ${JSON.stringify(VALUES)};
const problems = (pattern, value) => valueProblems({ type: 'text', pattern }, value, {});
${code}`;
  const preload = stallMs ? ['--import', STALLED] : [];
  const r = spawnSync(process.execPath, [...preload, '--input-type=module', '-e', whole],
    { encoding: 'utf8', timeout: 30_000, env: { ...process.env, STALL_MS: String(stallMs ?? 0) } });
  assert.equal(r.status, 0, r.stderr);
  return { said: JSON.parse(r.stdout), err: r.stderr };
}

test('a thread that is held up for a second does not make a good value unmeasured', () => {
  const r = ask("console.log(JSON.stringify(problems('[0-9]+', '12')));", { stallMs: 1_200 });
  assert.match(r.err, /stalled/, 'the stall did not happen, so nothing was tried');
  assert.deepEqual(r.said, []);
});

test('a pattern that runs on is stopped, and the next value does not wait as long', () => {
  const { said } = ask(`const value = 'a'.repeat(40) + '!';
const out = [0, 1].map(() => { const from = Date.now(); const [p] = problems('(a+)+', value); return { ...p, ms: Date.now() - from }; });
console.log(JSON.stringify(out));`);
  for (const p of said) assert.match(p.message, /took too long to check/);
  assert.ok(said.every((p) => p.unmeasured));
  assert.ok(said[1].ms < said[0].ms / 2, JSON.stringify(said.map((p) => p.ms)));
});
