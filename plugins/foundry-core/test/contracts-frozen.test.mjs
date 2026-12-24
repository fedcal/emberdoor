/** A published contract is never edited (fact-0003), and the firm layer adds nothing to one (REQ-CONS-ORG-008). */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { test } from 'node:test';

const PINS = JSON.parse(fs.readFileSync(new URL('./fixtures/contract-hashes.json', import.meta.url), 'utf8'));
const schema = (id) => fs.readFileSync(new URL(`../schemas/${id}.schema.json`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

test('every contract published before the firm layer is byte for byte what it was', () => {
  assert.ok(PINS['handoff.v2'] && PINS['adr.v1'] && PINS['review.v1']);
  for (const [id, hash] of Object.entries(PINS)) {
    assert.equal(createHash('sha256').update(schema(id)).digest('hex'), hash, `${id} changed: a published contract is never edited, add a new version`);
  }
});
