/** The five phases of a security test (ROADMAP M36): none says anything without a permission that covers the test now. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { CATEGORIES, loadPrograms } from '../../emberdoor-core/lib/test-authorization/programs.mjs';
import { phases, run } from '../scripts/test-phase.mjs';
import { at, authorizedProject, permission, planned, sha256 } from '../../emberdoor-core/test/authorization-fixture.mjs';
import { answer } from './project.mjs';

const { phases: all } = phases();
const provided = (change = {}) => permission({ allowedActivities: [...CATEGORIES], hosting: 'third-party', provider: 'AWS', providerNotice: { path: 'docs/provider.txt', sha256: sha256('rules') }, ...change });
const active = (activity, { permissions = [provided()], change = {} } = {}) => authorizedProject({ permissions, tests: [planned(activity, change)], files: { 'docs/provider.txt': 'rules' } });
const ask = (root, phase, activity, json = false) => answer(run, ['--root', root, '--phase', phase, '--test', `test-${activity}`], { json });
/** Any sentence of any phase: one of them in an answer that refuses is a leak. */
const said = all.flatMap((p) => [p.title, ...p.settle, ...p.cover, ...p.record, ...p.stop, ...p.handOn]);
const refused = async (root, phase, activity, codes, why) => {
  const r = await ask(root, phase, activity);
  assert.ok(codes.includes(r.code), `${phase} ${why}: ${r.code}\n${r.text}`);
  assert.match(r.text, /REFUSED/);
  for (const line of said) assert.ok(!r.text.includes(line), `${phase} said "${line}" while refusing`);
};

for (const { id, activities: [activity] } of all) {
  test(`${id} refuses without an active test-authorization, and says nothing about the phase`, async () => {
    await refused(authorizedProject({ permissions: null, tests: null }), id, activity, [2], 'no registers');
    await refused(active(activity, { permissions: [] }), id, activity, [1, 2], 'no permission');
    await refused(active(activity, { permissions: [provided({ validTo: at(-1) })] }), id, activity, [1, 2], 'expired');
    await refused(active(activity, { permissions: [provided({ validFrom: at(2) })], change: { startsAt: at(3), endsAt: at(4) } }), id, activity, [1], 'not begun');
    await refused(active(activity, { permissions: [provided({ state: 'ended' })] }), id, activity, [1, 2], 'ended');
    await refused(active(activity, { permissions: [provided({ allowedActivities: CATEGORIES.filter((c) => c !== activity) })] }), id, activity, [1], 'activity');
    await refused(active(activity, { change: { targets: ['198.51.100.7'] } }), id, activity, [1, 2], 'target');
    await refused(active(activity, { change: { state: 'cancelled' } }), id, activity, [1], 'cancelled');
  });
  test(`${id} speaks for a covered test, with the stop rule and who to call`, async () => {
    const { code, text } = await ask(active(activity), id, activity);
    assert.equal(code, 0, text);
    assert.match(text, /covered by auth-1 until/);
    assert.match(text, /Stop at once when: A service stops answering/);
    assert.match(text, /Call first: Grace Example/);
  });
}

test('a test of another kind does not open a phase', async () => {
  await refused(active('wireless-testing'), 'web-api', 'wireless-testing', [1], 'other phase');
  await refused(active('network-scanning'), 'post-exploitation', 'network-scanning', [1], 'other phase');
});

test('the cloud phase needs the rules of the provider, and one that was read here', async () => {
  const own = { hosting: 'own', provider: undefined, providerNotice: undefined };
  await refused(active('network-scanning', { permissions: [provided(own)] }), 'cloud-tenant', 'network-scanning', [1], 'no provider');
  await refused(active('network-scanning', { permissions: [provided({ provider: 'Example Hosting' })] }), 'cloud-tenant', 'network-scanning', [2], 'provider not read');
  await refused(active('network-scanning', { permissions: [provided({ provider: 'Example Hosting' })], change: { state: 'cancelled' } }), 'cloud-tenant', 'network-scanning', [1], 'cancelled, and provider not read');
  for (const [name, page] of [['AWS', 'aws.amazon.com'], ['Microsoft Azure', 'microsoft.com'], ['Google Cloud', 'cloud.google.com']]) {
    const { code, text } = await ask(active('network-scanning', { permissions: [provided({ provider: name })] }), 'cloud-tenant', 'network-scanning');
    assert.equal(code, 0, text);
    assert.ok(text.includes(page) && /read on 2026-12-31/.test(text), name);
  }
});

test('the phases use every kind of activity, and name no program the gate knows', () => {
  assert.deepEqual([...new Set(all.flatMap((p) => p.activities))].sort(), [...CATEGORIES].sort());
  assert.deepEqual(all.map((p) => p.id), ['web-api', 'network', 'identity', 'cloud-tenant', 'post-exploitation']);
  const words = new Set(said.join(' ').toLowerCase().match(/[a-z0-9.-]+/g));
  for (const name of loadPrograms().keys()) assert.ok(!words.has(name), name);
});

test('the brief about the providers and the data say the same pages', () => {
  const brief = fs.readFileSync(new URL('../../../docs/research/security/2026-12-31-cloud-testing-policies.md', import.meta.url), 'utf8');
  const { providers } = JSON.parse(fs.readFileSync(new URL('../data/provider-testing-rules.json', import.meta.url), 'utf8'));
  for (const p of providers) for (const page of p.pages) assert.ok(brief.includes(page), page);
});
