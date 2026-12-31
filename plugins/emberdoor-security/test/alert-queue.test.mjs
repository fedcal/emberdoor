/** registers/alert-queue.json, the alert queue (ROADMAP M116, REQ-CONS-TECH-052 and -053). */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkRegister, checkRows, loadDescriptions } from '../../emberdoor-core/lib/registers.mjs';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const loaded = loadDescriptions({ pluginsDir: PLUGINS, enabled: null });
const d = (id) => loaded.registers.get(id).d;
const on = '2026-12-24';
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

/** A project that holds the given files. Objects are written as JSON. */
function project(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'reg-'));
  made.push(root);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}
const kept = (register, rows) => ({ [`.emberdoor/registers/${register}.json`]: { register, rows } });
const rulesOf = (result) => [...new Set(result.findings.map((f) => f.rule))].sort();
/** The first example row with some fields changed; a value of undefined removes the field. */
const row = (id, change = {}) => JSON.parse(JSON.stringify({ ...d(id).example[0], ...change }));
const ID = 'alert-queue';
const config = { '.emberdoor/config.json': { security: { alertQueue: { maxOpenAgeHours: 24, maxFalsePositives: 2, escalationMaxHours: 24 } } } };
const run = (rows, more = config) => checkRegister(ID, { root: project({ ...more, ...kept(ID, rows) }), loaded, on });
const open = { id: 'a-open', source: 'ci', rule: 'secret-scan', receivedAt: '2026-12-20T10:00:00Z' };
const wrong = (n, change = {}) => ({ id: `fp-${n}`, source: 'ci', rule: 'secret-scan', receivedAt: '2026-12-23T10:00:00Z', disposition: 'false-positive', evidence: 'a test value', ...change });

test('no queue file is 2, and so is a queue with no age limit chosen', () => {
  assert.equal(checkRegister(ID, { root: project(), loaded, on }).code, 2);
  const unset = run([open], {});
  assert.equal(unset.code, 2);
  assert.match(unset.unmeasured.join(), /How many hours may an alert stay open/);
});

test('a complete queue is clean', () => {
  assert.equal(run(d(ID).example).code, 0);
});

test('an alert with no disposition past the limit is listed with its age', () => {
  const r = run([open]);
  assert.equal(r.code, 1);
  assert.deepEqual(rulesOf(r), ['open-too-long']);
  assert.match(r.findings[0].message, /hours old, the limit is 24/);
});

test('each disposition is one of five and carries a line of evidence', () => {
  assert.deepEqual(rulesOf(run([wrong(1, { evidence: undefined })])), ['disposed-without-evidence']);
  assert.equal(run([wrong(1, { disposition: 'ignored' })]).code, 1);
  assert.deepEqual(rulesOf(run([wrong(1, { disposition: 'duplicate' })])), ['duplicate-of-nothing']);
});

test('a rule wrong three times with no change recorded needs tuning', () => {
  assert.equal(run([wrong(1), wrong(2)]).code, 0);
  assert.deepEqual(rulesOf(run([wrong(1), wrong(2), wrong(3)])), ['rule-needs-tuning']);
  assert.equal(run([wrong(1), wrong(2), wrong(3, { ruleChange: 'https://example.com/pr/7' })]).code, 0);
});

test('an escalation without what the next responder needs is a finding per missing thing', () => {
  const r = run([wrong(1, { disposition: 'escalated' })]);
  assert.deepEqual(rulesOf(r), ['escalation-incomplete']);
  assert.deepEqual(r.findings.map((x) => x.field).sort(), ['affectedAsset', 'collected', 'escalatedAt', 'escalatedTo', 'notDone']);
});

test('an escalation with no incident and not closed after the chosen hours is a finding', () => {
  const late = row(ID, { incident: undefined });
  assert.deepEqual(rulesOf(run([late])), ['escalation-unanswered']);
  assert.equal(run([{ ...late, closedAt: '2026-12-23T12:00:00Z' }]).code, 0);
});

test('each of the three limits left unchosen is 2: none has a default', () => {
  const all = { maxOpenAgeHours: 24, maxFalsePositives: 2, escalationMaxHours: 24 };
  for (const [key, ask] of [['maxFalsePositives', /false positives may one rule give/], ['escalationMaxHours', /Within how many hours must an escalation/]]) {
    const less = Object.fromEntries(Object.entries(all).filter(([k]) => k !== key));
    const r = run(d(ID).example, { '.emberdoor/config.json': { security: { alertQueue: less } } });
    assert.equal(r.code, 2, key);
    assert.match(r.unmeasured.join(), ask);
  }
});
