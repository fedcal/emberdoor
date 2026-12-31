/**
 * guard-bash on the delivery file (ROADMAP M152, REQ-DELIV-008, first criterion): an agent's write to it
 * through the shell is asked, as the same write by a file tool is (guard-write.test.mjs). The other forms
 * are in delivery-file-guard.test.mjs.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { makeRoot, outcome, runShell } from './shell-corpus.mjs';

const FILE = ['.emberdoor', 'delivery.json'].join('/');
const root = makeRoot();
after(() => fs.rmSync(root, { recursive: true, force: true }));

const WRITES = [
  ['bash', `echo '{}' > ${FILE}`],
  ['bash', `mv draft.json ${FILE}`],
  ['bash', `rm ${FILE}`],
  ['powershell', `Set-Content -Path ${FILE.replace('/', '\\')} -Value x`],
];

for (const [shell, command] of WRITES) {
  test(`${shell}: ${command} is asked, and the reason says why`, async () => {
    const o = outcome(await runShell(root, command, { shell }));
    assert.deepEqual([o.decision, o.rule], ['ask', 'protected-path'], JSON.stringify(o));
    assert.match(o.reason, /what a pipeline runs|programs/);
  });
}

test('reading it is not asked', async () => {
  assert.equal(outcome(await runShell(root, `cat ${FILE}`)).decision, 'none');
});
