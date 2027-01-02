/** A file that may not be read is "could not measure" (2), never a crash that reads as "found" (1). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { description, project } from './helpers.mjs';

// Windows has no read permission to take away this way, and root reads the file anyway.
const skip = process.platform === 'win32' || process.getuid?.() === 0;

for (const [script, setup, rel, argv] of [
  ['deliberation-lint.mjs', { files: { 'in.json': '{}' } }, 'in.json', ['in.json']],
  ['assumption-lint.mjs', { rows: { assumptions: [{ ...description('assumptions').example[0], grade: 'E', measuredOn: undefined, risk: 'in.json' }] }, files: { 'in.json': '{}' } }, 'in.json', ['--on', '2026-12-31']],
  ['comms-check.mjs', { files: { 'in.md': 'x' } }, 'in.md', ['--facts', 'in.md']],
  ['board-pack-lint.mjs', { files: { 'in.md': 'x' } }, 'in.md', ['in.md']],
  ['decision-rights-lint.mjs', { rows: { 'decision-rights': description('decision-rights').example }, files: { 'docs/adr/0001-a.md': 'x' } }, 'docs/adr/0001-a.md', []],
]) {
  test(`${script} given an unreadable ${rel} exits 2 and names it`, { skip }, () => {
    const p = project(setup);
    fs.chmodSync(path.join(p.root, rel), 0o000);
    const r = p.script(script, ...argv);
    assert.equal(r.code, 2, JSON.stringify(r));
    assert.ok(r.unmeasured.some((u) => u.includes('cannot be read')), JSON.stringify(r.unmeasured));
  });
}
