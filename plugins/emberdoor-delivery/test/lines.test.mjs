// What a pipeline may put on a commit, from files that a job with the code of a change wrote.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cleanTemps, emberdoor, emberdoorJson, project, tenant } from './fixtures/project.mjs';

after(cleanTemps);
const D = `sha256:${'a'.repeat(64)}`;
function say(data, args = [], runner = emberdoorJson) {
  const dir = project(tenant());
  fs.writeFileSync(path.join(dir, 'x.json'), typeof data === 'string' ? data : JSON.stringify(data));
  return runner(dir, ['lines', 'x.json', ...args]);
}
test('a test, a digest that runs and one that was built each have their line', () => {
  const results = { command: 'results', kind: 'unit', evidence: { status: 'fail', ran: 12, failed: 1, skipped: 2 } };
  assert.equal(say(results, [], emberdoor).out.trim(), 'emberdoor/tests/unit\tfailure\tran 12, failed 1, skipped 2');
  assert.deepEqual(say(results, ['--environment', 'acceptance']).data.lines[0][0], 'emberdoor/tests/acceptance/unit');
  assert.deepEqual(say({ command: 'observe', components: [{ id: 'api', targets: [D, D] }] }, ['--environment', 'acceptance']).data.lines, [['emberdoor/runs/acceptance/api', 'success', D]]);
  assert.deepEqual(say({ command: 'build', components: [{ id: 'api', digest: D }] }).data.lines, [['emberdoor/build/api', 'success', D]]);
});
test('anything else gives no line and exit 2: a name with a line break, a count that is no count, two digests, another command, no JSON', () => {
  for (const [data, args] of [
    [{ command: 'results', kind: 'unit\nemberdoor/tests/e2e\tsuccess', evidence: { status: 'pass', ran: 1, failed: 0, skipped: 0 } }],
    [{ command: 'results', kind: 'unit', evidence: { status: 'pass', ran: '1', failed: 0, skipped: 0 } }],
    [{ command: 'results', kind: 'unit', evidence: { status: 'constructor', ran: 1, failed: 0, skipped: 0 } }],
    [{ command: 'observe', components: [{ id: 'api', targets: [D, D.replace('a', 'b')] }] }, ['--environment', 'acceptance']],
    [{ command: 'observe', components: [{ id: 'api', targets: [D] }] }],
    [{ command: 'build', components: [] }], [{ command: 'constructor' }], ['no json'], ['null'],
  ]) {
    const r = say(data, args);
    assert.deepEqual([r.status, r.data.lines], [2, []], r.all);
  }
});
