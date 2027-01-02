/** The example on the page of the two gates about tests and production is what their hook answers. No program named here is ever started. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { authorizedProject, project } from './authorization-fixture.mjs';

const HOOK = fileURLToPath(new URL('../hooks/guard-test-authorization.mjs', import.meta.url));
const SHOP = { service: { changeGate: { enabled: true, commands: [{ command: 'npm run deploy:prod', target: 'shop' }] } } };
const GATES = {
  'guard-test-authorization': () => authorizedProject(),
  'production-change': () => project({ '.emberdoor/config.json': SHOP }),
};

for (const [id, make] of Object.entries(GATES)) for (const loc of ['en', 'it']) {
  test(`${loc}/${id}: the published answer is the real one`, () => {
    const page = fs.readFileSync(new URL(`../../../site/src/content/docs/${loc}/reference/gates/${id}.md`, import.meta.url), 'utf8');
    const [input, output] = [...page.matchAll(/```text\n([^]*?)\n```/g)].map((m) => m[1]);
    const root = make();
    const r = spawnSync(process.execPath, [HOOK], { cwd: root, encoding: 'utf8', input: JSON.stringify({ session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: input }, cwd: root }) });
    assert.equal((r.status === 2 ? r.stderr : r.stdout).trim().replaceAll(root, '<project>'), output);
    assert.ok(page.includes(`(exit ${r.status}, ${r.status === 2 ? 'stderr' : 'stdout'})`));
  });
}
