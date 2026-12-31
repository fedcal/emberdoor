/** The calendar of what falls due (ROADMAP M114, REQ-CONS-FIN-044 and -003): a date with no dated source is no deadline. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { checkRows } from '../lib/registers.mjs';

const d = JSON.parse(fs.readFileSync(new URL('../registers/obligations.json', import.meta.url), 'utf8'));
const check = (more) => checkRows(d, [{ ...d.example[0], due: '2026-01-15', ...more }], { on: '2026-12-31', files: false });
const rules = (more) => check(more).findings.map((f) => f.rule);
const SOURCE = d.example[0].source;

test('a date that passed is past due when its source is dated', () => {
  assert.deepEqual(rules({}), ['past-due']);
});

test('an entry with no source, or with one nobody dated, is reported and not swept as a deadline', () => {
  for (const source of [undefined, null, { title: SOURCE.title, url: SOURCE.url }, { ...SOURCE, checkedOn: 'last week' }]) {
    const r = check({ source });
    assert.equal(r.code, 1, 'it is said');
    assert.ok(r.findings.every((f) => f.field === 'source'), JSON.stringify(r.findings));
    assert.ok(!r.findings.some((f) => f.rule === 'past-due'));
  }
});

test('the other rules of the entry still hold with no source', () => {
  assert.ok(rules({ source: null, state: 'done' }).includes('done-without-evidence'));
});
