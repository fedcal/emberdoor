/** Platform profile and customisations (ROADMAP M118, REQ-CONS-TECH-060 and -061). */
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
const files = { 'docs/adr/0003-discounts.md': 'x' };
const run = (id, rows, profile = d('platform-profile').example) => checkRegister(id, { root: project({ ...files, ...kept('platform-profile', profile), ...kept(id, rows) }), loaded, on });

test('no file is 2, filled ones are 0', () => {
  for (const id of ['platform-profile', 'customisations']) {
    assert.equal(checkRegister(id, { root: project(), loaded, on }).code, 2, id);
    assert.equal(run(id, d(id).example).code, 0, id);
  }
});

test('an unknown platform is reported, and a word nobody listed is refused', () => {
  assert.deepEqual(rulesOf(run('platform-profile', [row('platform-profile', { family: 'not-known' })])), ['unknown-platform']);
  assert.deepEqual(rulesOf(run('platform-profile', [row('platform-profile', { family: 'sapp' })])), ['wrong-value']);
});

test('a production tenant of somebody else needs an authorisation', () => {
  const theirs = row('platform-profile', { purpose: 'production', tenantIsMine: false });
  assert.deepEqual(rulesOf(run('platform-profile', [theirs])), ['no-authorisation-for-client-tenant']);
  assert.equal(run('platform-profile', [{ ...theirs, authorisation: 'https://example.com/agreement' }]).code, 0);
});

test('a customisation with no reason or no upgrade note exits 1', () => {
  for (const field of ['reason', 'upgradeImpact']) {
    const r = run('customisations', [row('customisations', { [field]: undefined })]);
    assert.equal(r.code, 1, field);
    assert.equal(r.findings[0].field, field);
  }
});

test('a customisation points at a platform of the profile', () => {
  assert.deepEqual(rulesOf(run('customisations', [row('customisations', { platform: 'erp' })])), ['unknown-reference']);
});
