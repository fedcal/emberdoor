/** separation-check (ROADMAP M124, REQ-CONS-FIN-007, -016.1, -039.3, -040.2). */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../lib/emberdoor.mjs';

const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));

const SCRIPT = fileURLToPath(new URL('../scripts/separation-check.mjs', import.meta.url));
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sep-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
/** What the published schema says of a document; validate gives a list, or { errors }. */
const schemaErrors = (doc) => { const { schema, dir } = loadSchema(doc.schema, SCHEMAS); const r = validate(schema, doc, { schemaDir: dir }); return Array.isArray(r) ? r : r.errors; };
let n = 0;
function check(files, level = 'high') {
  const dir = path.join(tmp, `${n += 1}`, 'wave');
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, doc] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), typeof doc === 'string' ? doc : JSON.stringify(doc));
  const r = spawnSync(process.execPath, [SCRIPT, dir, '--escalate-at', level], { cwd: tmp, encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}
const finding = (severity) => ({ schema: 'finding.v1', producedBy: 'x', id: 'f-1', severity, title: 't', summary: 's', failureScenario: 'n', confidence: 'high' });
const work = { schema: 'workpaper.v1', producedBy: 'ledger-preparer' };
const review = (by, findings = []) => ({ schema: 'review.v1', producedBy: by, target: 'wp.json', dimension: 'audit', verdict: 'pass', findings, summary: 's' });
const handoff = (to) => ({ schema: 'handoff.v2', producedBy: 'internal-audit-analyst', to: [to], wave: 'w', status: 'complete', artifacts: [{ path: '.emberdoor/blackboard/w/review.json' }], summary: 's' });

test('somebody else reviewed: 0; the preparer reviewed its own work, also under its long name: 1', () => {
  assert.deepEqual(schemaErrors(review('internal-audit-analyst')), []);
  assert.deepEqual(schemaErrors(handoff('ledger-preparer')), []);
  assert.equal(check({ 'wp.json': work, 'review.json': review('internal-audit-analyst') }).code, 0);
  for (const by of ['ledger-preparer', 'emberdoor-accounting:ledger-preparer']) {
    const r = check({ 'wp.json': work, 'review.json': review(by) });
    assert.equal(r.code, 1);
    assert.match(r.text, /review\.json: ledger-preparer reviewed its own work/);
  }
});

test('a serious finding needs a handoff to the preparer that names the review; a lighter one does not', () => {
  const files = { 'wp.json': work, 'review.json': review('internal-audit-analyst', [finding('high')]) };
  assert.equal(check(files).code, 1);
  assert.equal(check(files, 'critical').code, 0);
  assert.equal(check({ ...files, 'h.json': handoff('emberdoor-accounting:ledger-preparer') }).code, 0);
  assert.equal(check({ ...files, 'h.json': handoff('somebody-else') }).code, 1);
});

test('no review, no producer, no target and broken JSON are 2', () => {
  assert.equal(check({ 'wp.json': work }).code, 2);
  assert.equal(check({ 'wp.json': { ...work, producedBy: undefined }, 'review.json': review('a') }).code, 2);
  assert.equal(check({ 'review.json': review('a') }).code, 2);
  assert.equal(check({ 'review.json': '{' }).code, 2);
  assert.equal(check({ 'wp.json': work, 'review.json': review('a') }, 'severe').code, 2);
});

test('a finding with a severity this check does not know is not passed over: 2', () => {
  for (const level of ['severe', 'HIGH', undefined]) assert.equal(check({ 'wp.json': work, 'review.json': review('internal-audit-analyst', [finding(level)]) }).code, 2, String(level));
});
