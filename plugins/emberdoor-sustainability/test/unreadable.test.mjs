/** A file that may not be read is "could not measure" (2), never a crash that reads as "found" (1). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { project } from './helpers.mjs';

// Windows has no read permission to take away this way, and root reads the file anyway.
const skip = process.platform === 'win32' || process.getuid?.() === 0;

for (const [script, setup, rel, argv] of [
  ['emissions-inventory.mjs', { files: { 'in.csv': 'x', 'f.json': '{}' } }, 'in.csv', ['in.csv', '--factors', 'f.json']],
  ['emissions-inventory.mjs', { files: { 'in.csv': 'x', 'f.json': '{}' } }, 'f.json', ['in.csv', '--factors', 'f.json']],
]) {
  test(`${script} given an unreadable ${rel} exits 2 and names it`, { skip }, () => {
    const p = project(setup);
    fs.chmodSync(path.join(p.root, rel), 0o000);
    const r = p.script(script, ...argv);
    assert.equal(r.code, 2, JSON.stringify(r));
    assert.ok(r.unmeasured.some((u) => u.includes('cannot be read')), JSON.stringify(r.unmeasured));
  });
}
