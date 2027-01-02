// M34, task "stop-an-active-test-without-permission": the command that says whether the gate of active tests is on.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { run } from '../scripts/test-authorization-status.mjs';
import { answer, project } from './project.mjs';

const said = (config) => answer(run, ['--root', project({ '.emberdoor/config.json': config })], { json: false });

test('exit 0 while the gate is on, and exit 1 with the reason when the project switched it off', async () => {
  const on = await said({});
  assert.deepEqual([on.code, on.text], [0, 'test-authorization gate on\n']);
  const off = await said({ testAuthorizationGate: { disabled: true, reason: 'lab', since: '2026-12-01' } });
  assert.equal(off.code, 1);
  assert.match(off.text, /^test-authorization gate DISABLED: lab \(since 2026-12-01, 0 runs recorded\)/);
});
