import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

export const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'parse');
export const fixture = (...p) => fs.readFileSync(path.join(FIXTURES, ...p));
export const fixturePath = (...p) => path.join(FIXTURES, ...p);

/** Assert the could-not-measure shape, optionally with a reason. */
export function assertCnm(result, reason) {
  assert.equal(result.ok, false, 'expected a could-not-measure result');
  assert.equal(result.status, 'could-not-measure');
  if (reason) assert.equal(result.reason, reason);
}

/** Plain-object copy so deepEqual ignores null prototypes. */
export const plain = (v) => JSON.parse(JSON.stringify(v));
