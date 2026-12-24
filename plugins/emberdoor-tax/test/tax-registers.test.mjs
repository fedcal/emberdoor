/** REQ-CONS-FIN-023, criteria 1, 2 and 5: tax dates on the one calendar, and the position register. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let repo = HERE; // found by walking up, so that the file works before and after it moves into a plugin
while (!fs.existsSync(path.join(repo, 'plugins', 'emberdoor-core'))) {
  assert.notEqual(path.dirname(repo), repo, 'the repository was not found');
  repo = path.dirname(repo);
}
const core = (name) => import(pathToFileURL(path.join(repo, 'plugins', 'emberdoor-core', 'lib', name)));
const { checkExample, checkRows } = await core('registers.mjs');
const { descriptionProblems } = await core('register-description.mjs');
const { actIds, findClaims, loadActs } = await core('reserved-acts.mjs');
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const positions = json(path.join(HERE, '..', 'registers', 'tax-positions.json'));
const calendar = json(path.join(repo, 'plugins', 'emberdoor-core', 'registers', 'obligations.json'));
const ON = '2026-12-24';
const source = { title: 'Example authority, calendar', url: 'https://example.com/calendar', checkedOn: ON };
const row = { ...positions.example[0], facts: ['https://example.com/contract'] };
const without = (o, key) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
const rules = (r) => r.findings.map((f) => `${f.rule} ${f.field}`);

test('the description is one the engine accepts, and its example keeps the rules', () => {
  assert.deepEqual(descriptionProblems(positions, { acts: actIds() }), []);
  assert.deepEqual(checkExample(positions), []);
  assert.equal(checkRows(positions, [row], { on: ON }).code, 0);
  assert.equal(checkRows(positions, [], { on: ON }).code, 2, 'no rows is not a clean register');
});

test('AC1: a tax date with no source, or with a source nobody dated: exit 1', () => {
  const due = { id: 'vat-q4', obligation: 'Example quarterly return', department: 'tax', period: '2026-Q4', due: '2027-02-28', source, owner: 'Ada Example', state: 'to-confirm' };
  assert.equal(checkRows(calendar, [due], { on: ON }).code, 0);
  assert.deepEqual(rules(checkRows(calendar, [without(due, 'source')], { on: ON })), ['missing-field source']);
  assert.deepEqual(rules(checkRows(calendar, [{ ...due, source: without(source, 'checkedOn') }], { on: ON })), ['source-undated source']);
});

test('AC2: past its day with no evidence of filing: exit 1; on the day itself: 0', () => {
  const due = { id: 'vat-q3', obligation: 'Example quarterly return', department: 'tax', period: '2026-Q3', due: ON, source, owner: 'Ada Example', state: 'open' };
  assert.equal(checkRows(calendar, [due], { on: ON }).code, 0);
  assert.deepEqual(rules(checkRows(calendar, [{ ...due, due: '2026-12-23' }], { on: ON })), ['past-due due']);
  assert.deepEqual(rules(checkRows(calendar, [{ ...due, state: 'done' }], { on: ON })), ['done-without-evidence evidence']);
});

test('AC5: a position with no adviser question, no facts or no dated text: exit 1', () => {
  for (const [key, rule] of [['question', 'missing-field question'], ['facts', 'missing-field facts'], ['authority', 'missing-field authority'], ['uncertainty', 'missing-field uncertainty']]) {
    const r = checkRows(positions, [without(row, key)], { on: ON });
    assert.equal(r.code, 1);
    assert.ok(rules(r).includes(rule), `${key}: ${rules(r)}`);
  }
});

test('a judgement or an answer needs the person who gave it', () => {
  assert.deepEqual(rules(checkRows(positions, [{ ...row, uncertainty: 'low' }], { on: ON })), ['uncertainty-judged-by-nobody assessedBy']);
  assert.deepEqual(rules(checkRows(positions, [{ ...row, uncertainty: 'low', assessedBy: 'Claude' }], { on: ON })).length, 1, 'a model cannot judge it');
  assert.deepEqual(rules(checkRows(positions, [{ ...row, state: 'answered', adviser: 'Ada Example' }], { on: ON })), ['answered-without-answer answer', 'answered-without-answer answeredOn']);
});

test('the skill makes none of the claims it forbids', () => {
  const text = fs.readFileSync(path.join(HERE, '..', 'skills', 'prepare-tax-questions', 'SKILL.md'), 'utf8');
  const acts = loadActs().acts.filter((a) => a.id.startsWith('tax-'));
  assert.equal(acts.length, 2);
  assert.deepEqual(findClaims(text, acts), []);
});
