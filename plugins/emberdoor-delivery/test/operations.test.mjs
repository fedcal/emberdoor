// M153 · what Emberdoor writes, seen from the platform: REQ-DELIV-013.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { reconcile } from '../lib/reconcile.mjs';
import { loadOperations, loadPlatforms } from '../lib/data.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { releaseFacts, taskFacts } from './fixtures/history.mjs';

after(cleanTemps);

test('in a complete cycle the only writes are the record and the check', async () => {
  const p = await platform({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() } });
  const refs = () => git(p.remote, ['for-each-ref', '--format=%(refname) %(objectname)']).split('\n');
  const before = refs();
  const r = await reconcile(p.ctx(p.clone()), { task: 'ORD-142', release: 'r-7' });
  await p.close();
  assert.equal(r.exitCode, 0, JSON.stringify(r));
  assert.equal(r.subjects.find((s) => s.kind === 'task').state, 'delivered');

  // Seen from the platform: every request it got.
  const requests = p.server.calls.map((c) => `${c.method} ${c.path.replace(/[a-f0-9]{40}/, '<commit>')}`);
  assert.deepEqual(requests, ['GET /releases/r-7', 'GET /tasks/ORD-142', 'GET /checks/<commit>', 'POST /checks/<commit>']);
  // Seen from the remote: one branch more, and nothing else moved.
  const added = refs().filter((x) => !before.includes(x));
  assert.equal(added.length, 1);
  assert.match(added[0], /^refs\/heads\/emberdoor\/delivery /);

  // Seen from the report: the same calls, and each one is an operation of the table.
  const table = loadOperations();
  const writes = r.calls.filter((c) => table.get(c.operation).tier !== 'read').map((c) => table.get(c.operation).writes);
  assert.deepEqual(r.calls.map((c) => c.operation), ['release.read', 'task.read', 'check.read', 'check.write', 'record.push']);
  assert.deepEqual(writes, ['check', 'record']);
});

test('the table holds no write to a tracker or a chat: the platforms\' own automations do that', () => {
  const kinds = Object.keys(loadPlatforms()).filter((k) => ['tracker', 'chat'].includes(k));
  assert.deepEqual(kinds.sort(), ['chat', 'tracker']);
  for (const o of loadOperations().values()) {
    if (o.tier === 'read') continue;
    // `setup` is for a person who said yes, and refuses to run in a pipeline (setup.test.mjs): there, the record and the check are all.
    assert.ok(['record', 'check', 'setup'].includes(o.writes), o.id);
    assert.doesNotMatch(`${o.id} ${o.what}`, /\b(item|comment|message|channel|chat|board|tracker|notice)\b/i, o.id);
  }
});
