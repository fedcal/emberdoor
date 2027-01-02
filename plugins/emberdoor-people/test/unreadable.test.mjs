/** A file that may not be read is "could not measure" (2), never a crash that reads as "found" (1). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { description, project } from './helpers.mjs';

// Windows has no read permission to take away this way, and root reads the file anyway.
const skip = process.platform === 'win32' || process.getuid?.() === 0;

for (const [script, setup, rel, argv] of [
  ['screening-check.mjs', { files: { 'in.md': 'x' } }, 'in.md', ['in.md']],
  ['job-ad-check.mjs', { files: { 'in.md': 'x' } }, 'in.md', ['in.md']],
  ['job-ad-check.mjs', { files: { 'in.md': 'x', '.emberdoor/compliance/profile.json': '{}' } }, '.emberdoor/compliance/profile.json', ['in.md']],
  ['access-review.mjs', { rows: { 'access-campaigns': [description('access-campaigns').example[0]] }, files: { [description('access-campaigns').example[0].export]: 'x' }, config: { people: { accessInactiveDays: 90, accessReviewDays: 180 } } }, description('access-campaigns').example[0].export, ['--campaign', description('access-campaigns').example[0].campaign, '--on', '2026-12-31']],
  ['learning-plan-check.mjs', { rows: { 'skill-needs': [description('skill-needs').example[0]], 'skill-holders': description('skill-holders').example }, files: { 'in.json': '{}' } }, 'in.json', ['--need', description('skill-needs').example[0].id, '--plan', 'in.json']],
]) {
  test(`${script} given an unreadable ${rel} exits 2 and names it`, { skip }, () => {
    const p = project(setup);
    fs.chmodSync(path.join(p.root, rel), 0o000);
    const r = p.script(script, ...argv);
    assert.equal(r.code, 2, JSON.stringify(r));
    assert.ok(r.unmeasured.some((u) => u.includes('cannot be read')), JSON.stringify(r.unmeasured));
  });
}
