// The landscape report over the competitor register (ROADMAP M25, REQ-ECCS-021).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../skills/map-competitors/scripts/read-register.mjs';

const score = (competitor, dimension, value, evidence = ['https://example.com/e']) => ({ competitor, dimension, score: value, scoredOn: '2026-02-01', evidence });
const register = (more = {}) => ({
  own: 'Ours',
  rubric: { inclusion: 'tools that do the same job', covered: 3, history: [{ at: '2026-01-01', weights: { export: 2, search: 1 } }] },
  scores: [score('Ours', 'export', 4), score('Ours', 'search', 2), score('Acme', 'export', 1), score('Acme', 'search', 5)],
  ...more,
});
function read(doc) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'map-'));
  if (doc) { fs.mkdirSync(path.join(root, 'marketing')); fs.writeFileSync(path.join(root, 'marketing/competitors.json'), JSON.stringify(doc)); }
  let out = '';
  const code = main(['--root', root, '--on', '2026-03-01'], (s) => { out += s; }, (s) => { out += s; });
  return { code, out };
}

test('a supported register: totals, the own product, the white space and the bias controls', () => {
  const r = read(register());
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\| Ours \(own\) \| 4 \| 2 \| 10 \|/);
  assert.match(r.out, /\| Acme \| 1 \| 5 \| 7 \|/);
  assert.match(r.out, /No compared product reaches 3 on: export\./);
  assert.match(r.out, /## Bias controls/);
});

test('weights changed after the first score: the change and its day are stated', () => {
  const doc = register();
  doc.rubric.history.push({ at: '2026-02-10', weights: { export: 1, search: 3 } });
  assert.match(read(doc).out, /Weights changed on 2026-02-10, after the first score of 2026-02-01/);
});

test('a score with no evidence is marked unsupported and not totalled', () => {
  const doc = register();
  doc.scores[2] = score('Acme', 'export', 1, []);
  const r = read(doc);
  assert.equal(r.code, 1);
  assert.match(r.out, /\| Acme \| unsupported \| 5 \| not totalled \|/);
});

test('an expired claim is a finding; no register is not measured; no threshold, no white space', () => {
  const expired = read(register({ expiryDays: { default: 30 }, claims: [{ competitor: 'Acme', claim: 'x', retrievedOn: '2026-01-01' }] }));
  assert.equal(expired.code, 1);
  assert.match(expired.out, /expired/);
  assert.equal(read(null).code, 2);
  const doc = register();
  delete doc.rubric.covered;
  assert.match(read(doc).out, /Not computed/);
});
