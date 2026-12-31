/** M31: a requirement that touches a price, data, a market or a policy names the departments that must act. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { project } from './helpers.mjs';

const REQ = { schema: 'requirement.v1', producedBy: 'requirements-analyst', id: 'REQ-0042', kind: 'functional', title: 'The yearly plan costs less than twelve monthly ones', userStory: 'As a customer, I want a lower price for a year so that I stay', acceptanceCriteria: [{ given: 'a customer', when: 'they choose a year', then: 'the total is shown' }], priority: 'must' };
const MANIFEST = { schema: 'change-impact.v1', producedBy: 'Ada Rossi', id: 'CHG-7', change: { event: 'pricing-change', summary: 'A yearly plan.' }, departments: [{ department: 'finance', artefacts: [{ path: 'finance/prices.csv' }] }] };
const run = (items, manifests = {}, ...argv) => project({ files: { 'reqs.json': typeof items === 'string' ? items : JSON.stringify(items), ...Object.fromEntries(Object.entries(manifests).map(([k, v]) => [`changes/${k}`, typeof v === 'string' ? v : JSON.stringify(v)])) } }).script('impact-gate.mjs', 'reqs.json', ...argv);
const rules = (r) => r.findings.map((f) => f.rule);
const citing = (...tracesTo) => [{ ...REQ, tracesTo }];

test('a pricing requirement without a manifest is rejected, with one it passes', () => {
  const r = run([REQ]);
  assert.equal(r.code, 1);
  assert.match(r.findings[0].message, /REQ-0042 touches pricing \("price"\)/);
  assert.equal(run(citing('impact:CHG-7'), { 'yearly.json': MANIFEST }).code, 0);
  assert.equal(run({ ...REQ, title: 'Il prezzo annuale' }).code, 1, 'one object, in Italian');
  assert.equal(run([{ ...REQ, title: 'Export to CSV', userStory: 'As a user, I want a file' }]).code, 0);
});

test('a price, a field, a country said in other words, in English and Italian', () => {
  const says = (title) => run([{ number: 1, title, body: '' }]);
  const pairs = [['The Pro plan goes from €10 to €12', 'pricing'], ['Raise the monthly fee', 'pricing'], ['Il piano Pro passa da 10 a 12 euro', 'pricing'], ['Aumentare il canone mensile', 'pricing'],
    ["Collect the customer's email", 'data'], ['Ask for a phone number', 'data'], ["Raccogliere l'email del cliente", 'data'], ['Chiedere il cognome', 'data'],
    ['Launch in Germany', 'markets'], ['Open the shop to the United States', 'markets'], ['Lanciare in Germania', 'markets'], ['Vendere anche in Francia', 'markets']];
  for (const [title, subject] of pairs) assert.match(says(title).findings[0]?.message ?? 'nothing', new RegExp(`touches ${subject}`), title);
  for (const title of ['Send an email when the export ends', 'Launch in a new tab', 'Open the file in the editor', 'Aprire in una nuova scheda']) assert.equal(says(title).code, 0, title);
});

test('a department the change table does not know, or one it expects and the manifest leaves out, is said', () => {
  const r = run(citing('impact:CHG-7'), { 'yearly.json': { ...MANIFEST, departments: [{ department: 'banana', artefacts: [{ path: 'a.md' }] }] } });
  assert.match(r.facts.join('\n'), /banana is not a department of the change table/);
  assert.match(r.facts.join('\n'), /leaves out .*finance/);
});

test('the manifest it cites exists, validates and is about that change', () => {
  assert.deepEqual(rules(run(citing('impact:CHG-8'), { 'yearly.json': MANIFEST })), ['manifest-missing']);
  assert.deepEqual(rules(run(citing('impact:CHG-7'), { 'yearly.json': { ...MANIFEST, departments: [] } })), ['manifest-not-valid']);
  assert.deepEqual(rules(run(citing('impact:CHG-7'), { 'yearly.json': { ...MANIFEST, change: { event: 'new-market', summary: 'x' } } })), ['another-change']);
  assert.equal(run(citing('impact:CHG-7'), { 'yearly.json': '{' }).code, 2);
});

test('an item that only mentions the subject says why, and a person reads it', () => {
  const r = run(citing('impact:none: it shows the price, it does not change it'));
  assert.equal(r.code, 0);
  assert.ok(r.facts.some((f) => /it shows the price/.test(f)));
  assert.equal(run(citing('impact:none')).code, 1, 'no reason given');
});

test('a backlog as gh writes it, and what cannot be read', () => {
  const issue = { number: 12, title: 'Ask for the date of birth at sign-up', body: 'Given a visitor' };
  const r = run([issue]);
  assert.match(r.findings[0].message, /^#12 touches data/);
  const birth = { ...MANIFEST, change: { event: 'new-personal-data-field', summary: 'Date of birth.' } };
  assert.equal(run([{ ...issue, body: 'impact:CHG-7' }], { 'birth.json': birth }).code, 0);
  assert.equal(run([]).code, 2);
  assert.equal(run('nope').code, 2);
  assert.equal(run([{ a: 1 }]).code, 2);
  assert.equal(project({}).script('impact-gate.mjs', 'reqs.json').code, 2);
});
