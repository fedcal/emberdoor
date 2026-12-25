/** A published contract is never edited (fact-0003), and the firm layer adds nothing to one (REQ-CONS-ORG-008). */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { test } from 'node:test';

const PINS = JSON.parse(fs.readFileSync(new URL('./fixtures/contract-hashes.json', import.meta.url), 'utf8'));
const schema = (id) => fs.readFileSync(new URL(`../schemas/${id}.schema.json`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

test('every contract with a pin is byte for byte what it was', () => {
  assert.ok(Object.keys(PINS).length >= 15, 'a pin is never taken away: 15 contracts were published before the firm layer');
  for (const [id, hash] of Object.entries(PINS)) {
    assert.equal(createHash('sha256').update(schema(id)).digest('hex'), hash, `${id} changed: a published contract is never edited, add a new version. One still marked incubating changes in its interface document first, then its pin here`);
  }
});
