/** The engagement record (ROADMAP M110): its shape, its states and the ids. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../lib/emberdoor.mjs';
import { VERBS, engagementProblems, keepEngagement, listEngagements, move, openEngagement, readEngagement, workedOn } from '../lib/engagement.mjs';

const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
const { schema } = loadSchema('engagement.v1', SCHEMAS);
const EIGHT = { schema: 'engagement.v1', producedBy: 'emberdoor', id: 'eng-0001', title: 'New price list', request: { text: 'Prepare the new price list and check it.', decisionOwner: 'Ada Neri' }, status: 'proposed', departments: ['emberdoor-dev'], opened: '2026-12-31' };
const check = (doc) => [...validate(schema, doc), ...engagementProblems(doc)];
const project = () => { const root = fs.mkdtempSync(path.join(os.tmpdir(), 'engagement-')); fs.mkdirSync(path.join(root, '.emberdoor')); return root; };
const FIELDS = { title: EIGHT.title, request: EIGHT.request, departments: EIGHT.departments };
const AT = '2026-12-31T09:00:00.000Z';

test('the record has eight required fields, and is valid with nothing else', () => {
  assert.equal(schema.required.length, 8);
  assert.deepEqual(Object.keys(EIGHT).sort(), [...schema.required].sort());
  assert.deepEqual(check(EIGHT), []);
  for (const key of schema.required) assert.ok(validate(schema, Object.fromEntries(Object.entries(EIGHT).filter(([k]) => k !== key))).length, key);
});

test('a record with no decision owner is refused by the schema; a team, a role or an agent is not a person', () => {
  assert.ok(validate(schema, { ...EIGHT, request: { text: 'x' } }).some((p) => /decisionOwner/.test(p)));
  for (const decisionOwner of ['the team', 'La direzione', 'claude', 'emberdoor', '']) assert.ok(check({ ...EIGHT, request: { text: 'x', decisionOwner } }).length, decisionOwner);
  assert.ok(engagementProblems({ ...EIGHT, request: { text: 'x', decisionOwner: 'Tax Advisor' } }, { agents: new Set(['tax-advisor']) }).length);
});

test('what is computed from other records is no field: cost, agents, reviews, duration', () => {
  for (const key of ['cost', 'agents', 'signoffs', 'handoffs', 'duration']) assert.ok(validate(schema, { ...EIGHT, [key]: 1 }).length, key);
});

test('the rules between fields', () => {
  const says = (doc, re) => assert.match(check(doc).join('\n'), re);
  const history = [{ at: AT, from: 'proposed', to: 'accepted', by: 'Ada Neri' }];
  says({ ...EIGHT, status: 'accepted' }, /only the engagement command changes it/);
  says({ ...EIGHT, status: 'on-hold', history: [...history, { at: AT, from: 'accepted', to: 'on-hold' }] }, /#\/reason/);
  says({ ...EIGHT, status: 'closed', closed: '2026-12-30', history: [...history, { at: AT, from: 'accepted', to: 'closed' }] }, /before the day it was opened/);
  says({ ...EIGHT, boundary: ['no-such-act'] }, /not an act of the register/);
  says({ ...EIGHT, deliverables: [{ id: 'a', kind: 'page', path: '../outside.md' }] }, /inside the project/);
  says({ ...EIGHT, history: [{ at: AT, from: 'proposed', to: 'closed' }], status: 'closed', closed: '2026-12-31' }, /does not follow/);
  assert.deepEqual(check({ ...EIGHT, boundary: ['legal-advice'], status: 'accepted', history }), []);
});

test('each verb starts only from its own states, and names the state it found', () => {
  const states = ['proposed', 'accepted', 'on-hold', 'closed', 'declined'];
  for (const [verb, rule] of Object.entries(VERBS)) for (const status of states) {
    const r = move({ ...EIGHT, status }, verb, { at: AT, by: 'Ada Neri', reason: 'because' });
    if (rule.from.includes(status)) assert.equal(r.doc.status, rule.to); else assert.match(r.problem, new RegExp(status));
  }
  assert.match(move({ ...EIGHT, status: 'accepted' }, 'hold', { at: AT }).problem, /say why/);
  assert.match(move(EIGHT, 'toString', { at: AT }).problem, /not one of/);
});

test('a whole life: each step is kept, valid, and the original is not changed', () => {
  const root = project();
  const first = openEngagement(root, FIELDS, { on: '2026-12-30' }).doc;
  let doc = first;
  for (const [verb, at, extra] of [['accept', '2026-12-30T10:00:00.000Z', { by: 'Ada Neri', commit: 'abcdef1' }], ['hold', '2026-12-30T11:00:00.000Z', { reason: 'waits for data' }], ['resume', '2026-12-30T12:00:00.000Z', {}], ['close', '2026-12-31T10:00:00.000Z', { by: 'Ada Neri' }]]) {
    doc = move(doc, verb, { at, ...extra }).doc;
    assert.equal(keepEngagement(root, doc).problems, undefined);
  }
  assert.equal(first.status, 'proposed');
  const kept = readEngagement(root, 'eng-0001');
  assert.deepEqual([kept.problems, kept.doc.status, kept.doc.closed, kept.doc.history.length, kept.doc.reason], [[], 'closed', '2026-12-31', 4, undefined]);
  assert.deepEqual(workedOn(kept.doc).map((w) => w.map((t) => new Date(t).toISOString().slice(11, 13))), [['10', '11'], ['12', '10']]);
});

test('an id is never used again, and a broken file is said, never skipped', () => {
  const root = project();
  const a = openEngagement(root, FIELDS, { on: '2026-12-31' }).doc;
  keepEngagement(root, move(a, 'decline', { at: AT, by: 'Ada Neri', reason: 'no time' }).doc);
  openEngagement(root, FIELDS, { on: '2026-12-31' });
  assert.equal(openEngagement(root, FIELDS, { on: '2026-12-31' }).doc.id, 'eng-0003');
  assert.ok(openEngagement(root, { ...FIELDS, departments: [] }, { on: '2026-12-31' }).problems.length);
  fs.writeFileSync(path.join(root, '.emberdoor/engagements/eng-0002.json'), '{');
  const all = listEngagements(root);
  assert.deepEqual([all.items.map((d) => d.id), all.unmeasured], [['eng-0001', 'eng-0003'], ['eng-0002 is not JSON']]);
  assert.throws(() => readEngagement(root, '../../x'), /not the id/);
  assert.throws(() => readEngagement(root, 'eng-0009'), /there is no engagement/);
});

test('accept, close and decline are the decision of the person the work is for, by name', () => {
  const agents = new Set(['tax-advisor', 'emberdoor-orchestrator']);
  const accepted = { ...EIGHT, status: 'accepted', history: [{ at: AT, from: 'proposed', to: 'accepted', by: 'Ada Neri' }] };
  for (const [doc, verb] of [[EIGHT, 'accept'], [EIGHT, 'decline'], [accepted, 'close']]) {
    for (const by of [undefined, '', 'claude', 'emberdoor-orchestrator', 'Tax Advisor', 'the team', 'Bob Blu']) assert.ok(move(doc, verb, { at: AT, by, reason: 'x', agents }).problem, `${verb} ${by}`);
    assert.ok(move(doc, verb, { at: AT, by: ' ada  neri', reason: 'x', agents }).doc, verb);
  }
  assert.ok(move(accepted, 'hold', { at: AT, reason: 'waits' }).doc, 'a pause is nobody\'s consent');
  for (const by of [undefined, 'claude', 'Bob Blu']) assert.match(check({ ...accepted, history: [{ ...accepted.history[0], by }] }).join(), /#\/history\/0\/by/, 'also when it is written by hand');
  assert.match(check({ ...EIGHT, request: { text: 'x', decisionOwner: 'spring-engineer' } }).join(), /the name of an agent/, 'with no list given, the installed agents are read');
});

test('a group, a company or a role with no name is no person; a surname that is also a word is one', () => {
  for (const decisionOwner of ['the marketing team', 'Finance team', 'il consiglio di amministrazione', 'CEO', 'Chief Financial Officer', 'Acme Srl', 'Acme S.p.A.', 'La direzione', 'il cliente', 'Consiglio']) assert.match(check({ ...EIGHT, request: { text: 'x', decisionOwner } }).join(), /decisionOwner/, decisionOwner);
  for (const decisionOwner of ['Maria Consiglio', 'Ada Neri (CEO)', 'Jean-Luc du Pr\u00e9', "Sinead O'Neil", 'Leonardo da Vinci']) assert.deepEqual(check({ ...EIGHT, request: { text: 'x', decisionOwner } }), [], decisionOwner);
});

test('whoever asks cannot write what the command writes', () => {
  const root = project();
  for (const extra of [{ status: 'accepted' }, { id: 'eng-9999' }, { history: [] }, { opened: '2020-01-01' }]) assert.match(openEngagement(root, { ...FIELDS, ...extra }, { on: '2026-12-31' }).problems.join(), /written by the engagement command/);
  assert.equal(openEngagement(root, FIELDS, { on: '2026-12-31' }).doc.id, 'eng-0001');
});

test('days that do not exist, have not been, or disagree with the history', () => {
  const says = (doc, re) => assert.match(check(doc).join('\n'), re);
  const at = (time) => ({ ...EIGHT, status: 'accepted', history: [{ at: time, from: 'proposed', to: 'accepted', by: 'Ada Neri' }] });
  says({ ...EIGHT, opened: '2026-02-30' }, /#\/opened/);
  says({ ...EIGHT, opened: '2099-01-01' }, /#\/opened: has not been/);
  says(at('2099-01-01T00:00:00.000Z'), /has not been yet/);
  says(at('2026-12-01T00:00:00.000Z'), /before the day the engagement was opened/);
  assert.deepEqual(check(at('2026-12-30T23:30:00.000Z')), [], 'half past midnight in Rome');
  const closed = move(at(AT), 'close', { at: AT, by: 'Ada Neri' }).doc;
  assert.deepEqual(check(closed), []);
  says({ ...closed, closed: '2027-01-02' }, /not the day of the change/);
});

test('the person who decides has a name: a profession, a pronoun, a placeholder and an address are none', () => {
  const owner = (decisionOwner) => engagementProblems({ request: { text: 'x', decisionOwner } }).filter((p) => p.startsWith('#/request/decisionOwner'));
  for (const v of ['Tax Advisor', 'utente', 'Io', 'da definire', 'orchestrator', 'to be decided', 'TBD', 'ada@example.org', 'Il commercialista']) assert.equal(owner(v).length, 1, v);
  for (const v of ['Ada Neri', 'Leonardo da Vinci', 'Tu Youyou', 'Bo Verdi', 'Avvocato Ada Neri']) assert.deepEqual(owner(v), [], v);
});
