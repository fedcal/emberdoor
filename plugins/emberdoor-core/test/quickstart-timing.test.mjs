// scripts/quickstart-timing.mjs (ROADMAP M04). These run on every OS and Node line of the CI matrix,
// so they double as a check that the quickstart commands work in a fresh temporary directory everywhere.
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { runOnce, table, STEPS } from '../../../scripts/quickstart-timing.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'quickstart-timing.mjs');

test('every scriptable quickstart step succeeds in a fresh temp directory', () => {
  const rows = runOnce();
  assert.deepEqual(rows.map((r) => r.id), [1, 2, 3, 4, 6, 7]);
  for (const r of rows) assert.ok(r.seconds > 0 && r.seconds < 60, `${r.name}: ${r.seconds}s`);
  // the seeded fact is really there for the steps that follow it
  assert.match(rows.find((r) => r.id === 3).stdout, /^1\/1 facts listed/);
  assert.match(rows.find((r) => r.id === 4).stdout, /PostgreSQL 16 is the only supported database/);
});

test('the temp directory is removed even when a step fails, and the failure names the step', () => {
  const before = fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('emberdoor-quickstart-')).length;
  const broken = [STEPS[0], { id: 9, name: 'always fails', args: ['-e', 'process.exit(3)'] }];
  assert.throws(() => runOnce({ steps: broken }), /step 9 \(always fails\) failed: exit 3/);
  const after = fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('emberdoor-quickstart-')).length;
  assert.equal(after, before, 'no emberdoor-quickstart-* directory may be left behind');
});

test('a spawn error (missing executable) is a failure, not a zero-second pass', () => {
  assert.throws(() => runOnce({ execPath: path.join(os.tmpdir(), 'no-such-node-binary') }), /step 1 \(emberdoor init\) failed/);
});

test('table prints OS, Node, step and seconds, with a min to max range and a total', () => {
  const runs = [
    [{ id: 1, name: 'a', seconds: 0.1 }, { id: 2, name: 'b', seconds: 0.2 }],
    [{ id: 1, name: 'a', seconds: 0.3 }, { id: 2, name: 'b', seconds: 0.2 }],
  ];
  const out = table(runs, { platform: 'TestOS 1', node: 'v0.0.0' });
  assert.match(out, /^\| OS \| Node \| Step \| Seconds \(2 runs, min to max\) \|/);
  assert.match(out, /\| TestOS 1 \| v0\.0\.0 \| 1\. a \| 0\.100 to 0\.300 \|/);
  assert.match(out, /\| TestOS 1 \| v0\.0\.0 \| 2\. b \| 0\.200 \|/);
  assert.match(out, /\*\*Total\*\* \| 0\.300 to 0\.500 \|/);
});

test('the CLI prints the table, writes the job summary, and rejects a bad --runs', () => {
  const summary = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'qs-summary-')), 'summary.md');
  const ok = spawnSync(process.execPath, [SCRIPT, '--runs', '1'], { encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: summary } });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /\*\*Total\*\*/);
  assert.match(fs.readFileSync(summary, 'utf8'), /### Quickstart timing/);
  const bad = spawnSync(process.execPath, [SCRIPT, '--runs', '0'], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /--runs needs a positive integer/);
});
