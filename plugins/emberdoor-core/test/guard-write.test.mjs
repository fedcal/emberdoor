/**
 * guard-write on the delivery file (ROADMAP M152, REQ-DELIV-008, first criterion): an agent's write to it
 * by a file tool is asked, never let through and never denied. The other forms are in
 * delivery-file-guard.test.mjs; the shell is in guard-bash.test.mjs.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { GUARD_WRITE, makeRoot, outcome, runHook, runWrite } from './shell-corpus.mjs';

const FILE = ['.emberdoor', 'delivery.json'].join('/');
const root = makeRoot();
after(() => fs.rmSync(root, { recursive: true, force: true }));

const TOOLS = {
  Write: { content: '{}\n' },
  Edit: { old_string: '{}', new_string: '{"tenant":"other"}' },
  MultiEdit: { edits: [{ old_string: '{}', new_string: '{"tenant":"other"}' }] },
};

for (const [tool, input] of Object.entries(TOOLS)) {
  test(`${tool} on the delivery file is asked, and the reason says why`, async () => {
    const file = path.join(root, ...FILE.split('/'));
    const o = outcome(await runHook(GUARD_WRITE, { cwd: root, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: { file_path: file, ...input } }, root));
    assert.deepEqual([o.decision, o.rule], ['ask', 'protected-path'], JSON.stringify(o));
    assert.match(o.reason, /what a pipeline runs|programs/);
  });
}

test('an ordinary file beside it is not asked', async () => {
  assert.equal(outcome(await runWrite(root, 'docs/delivery.json', '{}\n')).decision, 'none');
});
