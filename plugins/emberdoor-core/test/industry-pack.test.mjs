// The industry kind of a pack (ROADMAP M132, REQ-CONS-IND-001 to -003, -019).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { packFormat, packProblems, factKnown, V1_FACTS } from '../lib/pack-rules.mjs';
import { evaluatePredicate, loadPacks } from '../lib/packs.mjs';
import { checkPacks } from '../../../scripts/lib/pack-gate.mjs';
import { INDUSTRY_FACTS } from '../lib/industry-pack.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.dirname(CORE);
const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'industry-pack-')); temps.push(d); return d; };

const example = (over = {}) => ({
  schema: 'pack.v5',
  pack: { id: 'example', kind: 'industry', name: 'Example', scope: 'A fixture.', lastReviewed: null, basis: 'Fictitious.', appliesWhen: { anyOf: ['sector.robotics', 'sector.health'] } },
  questions: [{ fact: 'sector.robotics', question: 'A robot?', whoAnswers: 'owner', changes: 'r1' }, { fact: 'sector.health', question: 'Health?', whoAnswers: 'owner', changes: 'r1' }],
  references: [{ id: 'dpia', law: 'eu#eu-gdpr-35-dpia' }, { id: 'std', standard: 'iso-x' }],
  pendingStandards: [{ id: 'iso-x', designation: 'ISO X', publisher: 'ISO', source: 'https://www.iso.org', checkedOn: '2026-12-08', edition: 'unknown', searched: ['iso.org: refused'] }],
  records: [
    { id: 'r1', title: 'Record', purpose: 'Why.', ownerRole: 'owner', locate: { globs: ['docs/r1.md'] }, repoObservable: 'full', freshness: 'each release', references: ['dpia', 'std'], scale: ['solo'] },
    { id: 'r2', title: 'Decision', purpose: 'Why.', ownerRole: 'owner', locate: { decision: 'd1' }, repoObservable: 'none', freshness: 'when it changes', scale: ['solo'] },
  ],
  decisions: [{ id: 'd1', question: 'Which?', ownerRole: 'owner', blocks: 'release', answers: ['yes', 'no'] }],
  boundary: { never: ['says that a duty is met'], notCovered: [] },
  scale: { notes: 'Small.' },
  ...over,
});
const messages = (doc, file = null) => packProblems(doc, { file }).map((p) => p.message).join('\n');
const lint = (args, cwd = tmp()) => spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'packs', 'lint', ...args], { cwd, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: cwd } });
const write = (doc, name = 'example.json') => { const f = path.join(tmp(), name); fs.writeFileSync(f, JSON.stringify(doc)); return f; };

test('a sound industry pack is accepted', () => {
  assert.equal(packFormat(example()), 'pack.v5');
  assert.equal(messages(example(), '/x/example.json'), '');
});

test('a control, or a pack that always loads, fails validation', () => {
  assert.match(messages(example({ controls: [{ controlId: 'x' }] })), /contains no controls/);
  assert.match(messages(example({ pack: { ...example().pack, appliesWhen: { always: true } } })), /never loads unconditionally/);
  assert.match(messages(example({ pack: { ...example().pack, appliesWhen: { noneOf: ['sector.health'] } } })), /never assumed/);
  const bare = { ...example().pack };
  delete bare.appliesWhen;
  assert.match(messages(example({ pack: bare })), /never loads unconditionally/);
});

test('pack.v2 and pack.v3 are the files that were published', () => {
  const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(CORE, 'schemas', f), 'utf8').replace(/\r\n/g, '\n')).digest('hex');
  // Taken from origin/main at 9044a059a, before pack.v5 existed.
  assert.equal(sha('pack.v2.schema.json'), '4c19a5adf7c23dbed5a37bc191f24dad8573577878bff41230f75753a3d3f786');
  assert.equal(sha('pack.v3.schema.json'), 'c4e8f45801beae917eb51568b0abc441ea0abc868d2d050f635f72d6355602fa');
});

test('an industry is a fact of the profile, and an unknown one stays unknown', () => {
  assert.ok(factKnown('sector.robotics', 'pack.v5'));
  assert.ok(factKnown('sector.health', 'pack.v5'));
  assert.equal(factKnown('sector.robotics', 'pack.v2'), false, 'the published formats keep their vocabulary');
  assert.equal(factKnown('sector.farming', 'pack.v5'), false);
  for (const [ns, names] of Object.entries(INDUSTRY_FACTS)) for (const n of names) assert.ok(!V1_FACTS[ns].includes(n), `${ns}.${n} is in both lists`);
  assert.equal(evaluatePredicate({ anyOf: ['sector.robotics'] }, {}, 'pack.v5').value, 'unknown');
  assert.equal(evaluatePredicate({ anyOf: ['sector.robotics'] }, { 'sector.robotics': false }, 'pack.v5').value, false);
});

test('a pointer that points at nothing is named', () => {
  const r = example().records;
  assert.match(messages(example({ references: [{ id: 'dpia', law: 'eu#x', title: 'both' }, { id: 'std', standard: 'iso-x' }] })), /exactly one of/);
  assert.match(messages(example({ references: [{ id: 'dpia', title: 'A page' }, { id: 'std', standard: 'iso-x' }] })), /source and the day/);
  assert.match(messages(example({ pendingStandards: [] })), /not in pendingStandards/);
  assert.match(messages(example({ records: [{ ...r[0], references: ['nope'] }, r[1]] })), /"nope" is not in references/);
  assert.match(messages(example({ records: [{ ...r[0], locate: { globs: ['../secret'] } }, r[1]] })), /inside the project/);
  assert.match(messages(example({ records: [r[0], { ...r[1], locate: { decision: 'd9' } }] })), /"d9" is not in decisions/);
  assert.match(messages(example({ questions: [example().questions[0]] })), /sector.health decides something and no question asks it/);
  const { searched: _, ...unsearched } = example().pendingStandards[0];
  assert.match(messages(example({ pendingStandards: [unsearched] })), /unknown edition/);
});

test('two industry packs load beside the legal ones, and a missing parent is refused', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'example.json'), JSON.stringify(example()));
  fs.writeFileSync(path.join(dir, 'child.json'), JSON.stringify(example({ pack: { ...example().pack, id: 'child', parent: 'example' } })));
  fs.writeFileSync(path.join(dir, 'orphan.json'), JSON.stringify(example({ pack: { ...example().pack, id: 'orphan', parent: 'nobody' } })));
  const loaded = loadPacks({ sources: [{ plugin: 'p', root: dir, packsDir: dir }] });
  assert.deepEqual(loaded.packs.map((p) => p.key).sort(), ['industry/child', 'industry/example']);
  assert.match(loaded.problems.map((p) => p.message).join(), /parent "nobody"/);
});

test('lint follows the law links and prints what it could not resolve', () => {
  const ok = lint([write(example())]);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /1 law rows \(1 resolved\), 1 standards \(1 with an unknown edition\)/);
  assert.match(ok.stdout, /ISO X: edition unknown; searched iso.org: refused/);
  const gone = lint([write(example({ references: [{ id: 'dpia', law: 'eu#eu-no-such-control' }, { id: 'std', standard: 'iso-x' }] }))]);
  assert.equal(gone.status, 0);
  assert.match(gone.stdout, /eu#eu-no-such-control: unresolved/);
});

test('lint fails when a control that asks for a law fact has no row, and names it', () => {
  const r = lint([write(example({ pack: { ...example().pack, lawFacts: ['data.children'] } }))]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /control eu#eu-gdpr-8-children asks for data.children and has no law row/);
  assert.match(r.stdout, /controls that ask for the pack's law facts: \d+; linked: 1/);
});

test('lint does not pass what it did not read', () => {
  assert.equal(lint(['no-such-file.json']).status, 2);
  const text = path.join(tmp(), 'x.json');
  fs.writeFileSync(text, 'not json');
  assert.equal(lint([text]).status, 2);
  assert.equal(lint([path.join(PLUGINS, 'emberdoor-legal', 'packs', 'eu.json')]).status, 2);
  assert.equal(lint([write(example({ lenses: [{ agent: 'nobody-by-that-name', text: 'Read it.' }] }))]).status, 1);
});

test('a lens names an agent that exists, and stays under the limit a person set', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(PLUGINS, 'emberdoor-industry', 'packs', 'media.json'), 'utf8'));
  const [lens] = doc.lenses;
  const unknown = lint([write({ ...doc, lenses: [{ ...lens, agent: 'nobody-here' }] }, 'media.json')]);
  assert.equal(unknown.status, 1, unknown.stdout);
  assert.match(unknown.stdout, /lens for "nobody-here": no installed plugin has that agent/);
  const cwd = tmp();
  fs.mkdirSync(path.join(cwd, '.emberdoor'));
  fs.writeFileSync(path.join(cwd, '.emberdoor', 'config.json'), JSON.stringify({ industry: { lensMaxTokens: 5 } }));
  const long = lint(['media'], cwd);
  assert.equal(long.status, 1, long.stdout + long.stderr);
  assert.match(long.stdout, /lens for "[a-z-]+": about \d+ tokens, more than the 5 of industry\.lensMaxTokens/);
});

test('a term says where its words come from', () => {
  const g = { term: 'Lot', definition: 'What was made together.', notThis: 'A pallet.', checkedOn: '2026-12-31' };
  assert.match(messages(example({ glossary: [g] })), /source/);
  assert.match(messages(example({ glossary: [{ ...g, source: 'nowhere' }] })), /glossary "Lot": source "nowhere"/);
  assert.equal(messages(example({ glossary: [{ ...g, source: 'own-words' }] })), '');
});

test('the asset check refuses a shipped lens for an agent nobody ships, naming the pack and the agent', () => {
  assert.deepEqual(checkPacks(PLUGINS).errors, []);
  const dir = tmp();
  const plugin = path.join(dir, 'emberdoor-industry');
  fs.mkdirSync(path.join(plugin, 'packs'), { recursive: true });
  fs.mkdirSync(path.join(plugin, '.claude-plugin'));
  fs.writeFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'emberdoor-industry', version: '0.1.0' }));
  fs.writeFileSync(path.join(plugin, 'packs', 'example.json'), JSON.stringify(example({ lenses: [{ agent: 'nobody-here', text: 'Look.' }] })));
  assert.match(checkPacks(dir).errors.map((e) => e.message).join('\n'), /pack example: lens for "nobody-here"/);
});
