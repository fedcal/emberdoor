/** The record tells which format it has, so that an older Emberdoor says "newer" and never "damaged" (docs/adr/0009, section 11). */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, afterEach, beforeEach, test } from 'node:test';

import { evidence } from '../lib/evidence-command.mjs';
import { NEAR_END, RECORD_FORMAT, fileOfFormat, nearEnd } from '../lib/record-format.mjs';
import { STATES, allowed } from '../lib/states.mjs';
import { status } from '../lib/status.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { CORE, cleanTemps } from './fixtures/project.mjs';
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

/**
 * What a record of each format looks like: the contract of a step, the moves, and the places and fields of the files of a whole cycle.
 * When this fails, the shape has changed. Raise RECORD_FORMAT and add a line. A line changes only while no release has shipped its number.
 */
const SHAPES = { 1: '0f0f1732f78931d269bcede1f9ff532f66a9197293a4a0cc7da2c880da6d2685' };
const withoutWords = (x) => (Array.isArray(x) ? x.map(withoutWords) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().filter((k) => k !== 'description' || typeof x[k] !== 'string').map((k) => [k, withoutWords(x[k])])) : x);
const fieldsOf = (x, at = '') => (Array.isArray(x) ? x.flatMap((y) => fieldsOf(y, `${at}[]`)) : x && typeof x === 'object' ? Object.keys(x).flatMap((k) => fieldsOf(x[k], `${at}.${k}`)) : [at]);
const placeOf = (file) => file.replace(/[0-9a-f]{40,64}/g, '<hash>').replace(/^(tasks|releases)\/[^/]+/, '$1/<id>').replace(/\d+(?=\.json$)/, '<n>');

test('a change of the shape of the record raises the number of the format', async () => {
  c.upTo(56);
  await c.reconcile({ task: 'ORD-142' });
  keepReceipt(c.root, receiptFor(c.main));
  assert.equal(evidence(c.ctx(), { commit: c.main }).exitCode, 0);
  c.upTo(145);
  await c.reconcile({ release: 'r-7' });
  const files = Object.entries(c.p.record());
  const moves = Object.entries(STATES).flatMap(([kind, all]) => [null, ...all].flatMap((from) => all.filter((to) => allowed(kind, from, to)).map((to) => `${kind} ${from} ${to}`)));
  const step = JSON.parse(fs.readFileSync(path.join(CORE, 'schemas', 'delivery-step.v1.schema.json'), 'utf8'));
  const shape = { step: withoutWords(step), moves, files: [...new Set(files.flatMap(([file, text]) => fieldsOf(JSON.parse(text)).map((f) => `${placeOf(file)} ${f}`)))].sort() };
  assert.ok(new Set(files.map(([file]) => placeOf(file))).size >= 5, 'steps, results, a receipt and the format');
  const now = crypto.createHash('sha256').update(JSON.stringify(shape)).digest('hex');
  assert.deepEqual(Object.keys(SHAPES).map(Number), Array.from({ length: RECORD_FORMAT }, (_, i) => i + 1), 'one line for each number');
  assert.equal(now, SHAPES[RECORD_FORMAT], 'the shape of the record changed: raise RECORD_FORMAT and add a line to SHAPES');
});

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
