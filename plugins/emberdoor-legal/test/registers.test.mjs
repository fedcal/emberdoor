/** emberdoor-legal registers against REQ-CONS-FIN-026, through the same command a person runs. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { description, project } from './helpers.mjs';

const [entity] = description('legal-entities').example;
const [date] = description('obligations', 'emberdoor-core').example;
const accounts = { ...date, id: 'accounts-2026', obligation: 'Example S.r.l.: deposit the yearly accounts', department: 'emberdoor-legal' };
const books = (over = {}, due = {}) => project({ rows: { 'legal-entities': [{ ...entity, statutoryDates: ['accounts-2026'], ...over }], obligations: [{ ...accounts, ...due }] } });

test('criterion 1: an entity with no registration number -> 1, and the entity is named', () => {
  const r = books({ registrationId: undefined }).check('legal-entities');
  assert.equal(r.code, 1);
  assert.deepEqual(r.findings.map((f) => [f.id, f.field, f.rule]), [['example-srl', 'registrationId', 'missing-field']]);
});

test('criterion 2: a statutory date with no source -> 1', () => {
  const r = books({}, { source: undefined }).check('obligations');
  assert.deepEqual([r.code, r.findings.map((f) => [f.id, f.field])], [1, [['accounts-2026', 'source']]]);
});

test('criterion 4: the smallest register, one entity with every field -> 0', () => {
  assert.equal(books().check('legal-entities').code, 0);
  assert.equal(books().check('obligations').code, 0);
});

test('an entity whose dates nobody recorded is a finding, unless it was dissolved', () => {
  assert.deepEqual(books({ statutoryDates: undefined }).check('legal-entities').findings.map((f) => f.rule), ['no-statutory-dates']);
  assert.equal(books({ statutoryDates: undefined, state: 'dissolved' }).check('legal-entities').code, 0);
});

test('a date that is not in the calendar is a finding; no calendar at all -> 2', () => {
  assert.deepEqual(books({ statutoryDates: ['nowhere'] }).check('legal-entities').findings.map((f) => f.rule), ['unknown-reference']);
  assert.equal(project({ rows: { 'legal-entities': [entity] } }).check('legal-entities').code, 2);
});

test('two entities with the same filing do not collide when the entity is named first', () => {
  const other = { ...accounts, id: 'accounts-2026-b', obligation: 'Example Ltd: deposit the yearly accounts', due: '2099-06-30' };
  assert.equal(project({ rows: { obligations: [accounts, other] } }).check('obligations').code, 0);
  const same = { ...other, obligation: accounts.obligation };
  assert.deepEqual(project({ rows: { obligations: [accounts, same] } }).check('obligations').findings.map((f) => f.rule), ['two-dates']);
});

test('no register -> 2, and a clean one carries the legal and the officer notices', () => {
  assert.equal(project({}).check('legal-entities').code, 2);
  assert.match(books().check('legal-entities').notices.join(' '), /Not legal advice.*Nothing here has been signed or filed/);
});
