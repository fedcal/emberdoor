import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { packProblems } from '../../foundry-core/lib/pack-rules.mjs';
import { findPack, loadPacks } from '../../foundry-core/lib/packs.mjs';
import { industryView } from '../../foundry-core/lib/industry-view.mjs';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = (plugin, dir = path.join(PLUGINS, plugin, 'packs')) => ({ plugin, root: path.join(PLUGINS, plugin), packsDir: dir });
const FILE = path.join(PLUGINS, 'foundry-industry', 'packs', 'retail.json');
const retail = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const loaded = loadPacks({ sources: [source('foundry-industry'), source('foundry-legal')] });
const view = (profile, scale, from = loaded) => industryView(from, findPack(from, 'industry/retail').pack, profile, scale);
const errors = (doc) => packProblems(doc, { file: FILE }).map((p) => p.message).join(' | ');
const change = (fn) => { const copy = structuredClone(retail); fn(copy); return copy; };

test('the shipped pack loads and its law references resolve to real controls', () => {
  assert.deepEqual(loaded.problems.filter((p) => p.file === FILE), []);
  const refs = view({}).references.filter((r) => r.law);
  assert.equal(refs.length, 3);
  assert.ok(refs.every((r) => r.instrument && !r.unresolved));
});

test('pack.v2.schema.json is byte-identical to its published state', () => {
  const bytes = fs.readFileSync(path.join(PLUGINS, 'foundry-core', 'schemas', 'pack.v2.schema.json'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '4c19a5adf7c23dbed5a37bc191f24dad8573577878bff41230f75753a3d3f786');
});

test('a pack with a control, or one that always loads, fails validation', () => {
  assert.match(errors(change((d) => { d.controls = []; })), /no "controls"/);
  assert.match(errors(change((d) => { d.pack.appliesWhen = { always: true }; })), /never loads unconditionally/);
});

test('a fact with no question, an undated or dangling reference, or an unread block fails', () => {
  assert.match(errors(change((d) => { d.questions = d.questions.filter((q) => q.fact !== 'product.payments'); })), /no questions\[\] entry/);
  assert.match(errors(change((d) => { delete d.pendingStandards[0].source; })), /source/);
  assert.match(errors(change((d) => { d.pendingStandards[0].checkedOn = '2999-01-01'; })), /future/);
  assert.match(errors(change((d) => { d.references[3].standard = 'nope'; })), /no pendingStandards entry/);
  assert.match(errors(change((d) => { d.protectedData = [{}]; })), /nothing reads or enforces it/);
  const unknownFact = change((d) => { d.pack.appliesWhen = { anyOf: ['sector.shops'] }; d.questions[0].fact = 'sector.shops'; });
  assert.match(errors(unknownFact), /not in the fact vocabulary/);
});

test('a reference to a control that does not exist, or a copied requirement, keeps the pack out', () => {
  const load = (doc) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'industry-'));
    fs.writeFileSync(path.join(dir, 'retail.json'), JSON.stringify(doc));
    return loadPacks({ sources: [source('foundry-industry', dir), source('foundry-legal')] });
  };
  const missing = load(change((d) => { d.references[0].law = 'eu#no-such-control'; }));
  assert.match(missing.problems.map((p) => p.message).join(), /not a control of that pack/);
  assert.ok(findPack(missing, 'industry/retail').error);
  const eu = loaded.packs.find((p) => p.id === 'eu' && p.kind === 'jurisdiction');
  const copied = eu.controls.find((c) => c.controlId === 'eu-eaa-accessibility').requirement;
  assert.match(load(change((d) => { d.records[0].purpose = copied; })).problems.map((p) => p.message).join(), /restated/);
});

test('without the law packs a reference is unresolved, not dropped', () => {
  const alone = loadPacks({ sources: [source('foundry-industry')] });
  assert.equal(view({}, 'solo', alone).references.filter((r) => r.unresolved).length, 3);
});

test('unknown facts raise questions and are never read as no', () => {
  const v = view({});
  assert.equal(v.applies, 'undetermined');
  assert.ok(v.questions.some((q) => q.fact === 'sector.retail') && v.questions.some((q) => q.fact === 'product.payments'));
  assert.ok(v.records.every((r) => r.applies === 'undetermined'));
});

test('membership is decided by a fact, which is named', () => {
  const v = view({ 'sector.retail': true, 'product.payments': false });
  assert.equal(v.applies, 'applies');
  assert.deepEqual(v.decidingFacts, ['sector.retail']);
  assert.ok(!v.records.some((r) => r.id === 'card-data-scope'));
  assert.deepEqual(view({ 'sector.retail': false, 'sector.consumer-goods': false }).records, []);
});

test('each record has an owner role, and solo scale hides the rest and counts them', () => {
  const solo = view({ 'sector.retail': true });
  assert.ok(solo.records.every((r) => r.ownerRole));
  assert.equal(solo.hiddenByScale, 1);
  assert.equal(view({ 'sector.retail': true }, 'sme').hiddenByScale, 0);
});
