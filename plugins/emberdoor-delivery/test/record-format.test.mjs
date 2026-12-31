/** The record tells which format it has, so that an older Emberdoor says "newer" and never "damaged" (docs/adr/0009, section 11). */
import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { evidence } from '../lib/evidence-command.mjs';
import { NEAR_END, RECORD_FORMAT, fileOfFormat, nearEnd } from '../lib/record-format.mjs';
import { status } from '../lib/status.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { keepReceipt, receiptFor } from './fixtures/receipts.mjs';

after(cleanTemps);
let c;
beforeEach(async () => { c = await cycle(); });
afterEach(() => c.close());
const NEXT = `format-${RECORD_FORMAT + 1}.json`;
const newer = () => {
  c.addToRecord(NEXT, '{"something": "this version does not know"}\n');
  c.addToRecord('schedules/one.json', '{}\n');
};

test('the first write says the format, once', async () => {
  c.upTo(56);
  await c.reconcile({ task: 'ORD-142' });
  c.upTo(145);
  assert.equal((await c.reconcile({ release: 'r-7' })).exitCode, 0);
  assert.deepEqual(Object.keys(c.p.record()).filter((f) => f.startsWith('format-')), [fileOfFormat().path]);
});

test('a record of a newer version is not measured, by every command, and never called damaged', async () => {
  c.upTo(145);
  await c.reconcile({ release: 'r-7' });
  newer();
  const before = c.p.record();
  const said = [await c.reconcile({ release: 'r-7' }), await c.reconcile({}), await c.promote(), verifyLedger(c.ctx(), { fetch: true }), status(c.ctx(), { fetch: true })];
  for (const r of said) {
    assert.deepEqual([r.exitCode, /written by a newer version of Emberdoor/.test(r.reason)], [2, true], `${r.command}: ${r.reason}`);
    assert.deepEqual(r.problems ?? [], []);
  }
  keepReceipt(c.root, receiptFor(c.main));
  const e = evidence(c.ctx(), { commit: c.main });
  assert.deepEqual([e.exitCode, /newer version/.test(e.reason)], [2, true], e.reason);
  assert.deepEqual(c.p.record(), before, 'and nothing was added to it');
});

test('what this version does not know, in a record of its own format, is still damage', async () => {
  c.upTo(145);
  await c.reconcile({ release: 'r-7' });
  c.addToRecord('schedules/one.json', '{}\n');
  assert.equal((await c.reconcile({ release: 'r-7' })).exitCode, 1);
});

test('a file of the format that says something else than its name is damage', async () => {
  c.upTo(145);
  await c.reconcile({ release: 'r-7' });
  c.addToRecord(fileOfFormat().path, '{"format": 7}\n');
  assert.equal(verifyLedger(c.ctx(), { fetch: true }).exitCode, 1);
});

test('the end of the record is announced before it is reached', () => {
  assert.equal(nearEnd(NEAR_END - 1), null);
  assert.match(nearEnd(NEAR_END), /40000 files.*50000/);
});
