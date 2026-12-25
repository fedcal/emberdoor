/** Service definitions and the readiness review (ROADMAP M117, REQ-CONS-TECH-040 and -041). */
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
const system = { id: 'shop', name: 'Online shop', owner: 'Ada Example', lifecycle: 'run', disposition: 'keep', evidence: 'docs/adr/0001-shop.md', reviewBy: '2099-01-31' };
const lines = d('readiness').example;
const files = Object.fromEntries(['docs/slo/shop.md', '.emberdoor/runbooks/restore-shop.md', ...lines.map((l) => l.evidence)].map((f) => [f, 'x']));
const service = row('services', { state: 'in-service' });
const run = (id, { services = [service], readiness = lines, more = {} } = {}) => checkRegister(id, {
  root: project({ ...files, ...kept('landscape', [system]), ...kept('services', services), ...kept('readiness', readiness), ...more }), loaded, on,
});
const withLine = (line, change) => lines.map((l) => (l.line === line ? JSON.parse(JSON.stringify({ ...l, ...change })) : l));

test('no file is 2 for both', () => {
  for (const id of ['services', 'readiness']) assert.equal(checkRegister(id, { root: project(), loaded, on }).code, 2, id);
});

test('a defined and reviewed service is clean', () => {
  for (const id of ['services', 'readiness']) {
    const r = run(id);
    assert.deepEqual([r.code, r.findings, r.unmeasured], [0, [], []], id);
  }
});

test('a running system without a service definition is named', () => {
  const second = { ...system, id: 'worker', name: 'Worker' };
  const r = run('services', { more: kept('landscape', [system, second]) });
  assert.equal(r.code, 1);
  assert.match(r.findings[0].message, /worker/);
});

test('a runbook or an objective file that is not there is a finding', () => {
  const r = run('services', { services: [{ ...service, restoreProcedure: '.emberdoor/runbooks/none.md' }] });
  assert.deepEqual(rulesOf(r), ['file-missing']);
});

test('a service declared in service with an open gap exits 1', () => {
  const r = run('readiness', { readiness: withLine('restore-tested', { state: 'gap', evidence: undefined }) });
  assert.equal(r.code, 1);
  assert.deepEqual(rulesOf(r), ['open-gap']);
});

test('a line without evidence is never passed', () => {
  assert.deepEqual(rulesOf(run('readiness', { readiness: withLine('runbook', { evidence: undefined }) })), ['no-evidence']);
});

test('an accepted gap needs a person, a reason and a date that has not passed', () => {
  const accepted = { state: 'accepted-gap', evidence: undefined, acceptedBy: 'Ada Example', acceptedUntil: '2027-03-01', notes: 'no second host yet' };
  assert.equal(run('readiness', { readiness: withLine('restore-tested', accepted) }).code, 0);
  assert.deepEqual(rulesOf(run('readiness', { readiness: withLine('restore-tested', { ...accepted, acceptedBy: undefined }) })), ['gap-accepted-by-nobody']);
  assert.deepEqual(rulesOf(run('readiness', { readiness: withLine('restore-tested', { ...accepted, acceptedUntil: '2026-12-01' }) })), ['acceptance-expired']);
});

test('a missing line, and a service in service that nobody reviewed, are findings', () => {
  assert.deepEqual(rulesOf(run('readiness', { readiness: lines.slice(1) })), ['line-not-reviewed']);
  const other = { ...service, id: 'shop-api' };
  assert.deepEqual(rulesOf(run('readiness', { services: [service, other] })), ['in-service-without-review']);
});
