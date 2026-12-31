import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'report-survey.mjs');
const study = {
  responses: 'r.csv',
  sampling: { method: 'open link', probability: false },
  questions: [{ id: 'uses', options: ['yes', 'no'] }, { id: 'role', options: ['dev', 'other'] }],
  by: ['role'],
};
const lines = (n, row) => Array.from({ length: n }, () => row);
const csv = (...groups) => `origin,uses,role\n${groups.flat().join('\n')}\n`;

function run({ rows, s = study, min = 30, text, extra = [] }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'survey-'));
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  if (min !== null) fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({ research: { survey: { minBase: min } } }));
  fs.writeFileSync(path.join(dir, 'study.json'), JSON.stringify(s));
  fs.writeFileSync(path.join(dir, 'r.csv'), rows);
  if (text !== undefined) fs.writeFileSync(path.join(dir, 'report.md'), text);
  const args = ['--study', 'study.json', '--root', dir, ...(text === undefined ? [] : ['--check', 'report.md']), ...extra];
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  return { status: r.status, out: r.stdout };
}
const sample = csv(lines(90, 'human,yes,dev'), lines(30, 'human,no,other'));

test('120 human answers: each percentage prints n and base, 0', () => {
  const r = run({ rows: sample });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /uses \[all\] yes: 75% \(n=90, base=120\)/);
  assert.match(r.out, /not the population/);
});

test('synthetic rows are excluded from every figure and counted', () => {
  const r = run({ rows: csv(lines(100, 'human,yes,dev'), lines(50, 'synthetic,no,dev')) });
  assert.match(r.out, /yes: 100% \(n=100, base=100\)/);
  assert.match(r.out, /50 synthetic rows excluded/);
});

test('no origin column: refused, no figure, 2', () => {
  const r = run({ rows: 'uses,role\nyes,dev\n' });
  assert.equal(r.status, 2);
  assert.doesNotMatch(r.out, /%/);
});

test('a subgroup one under the minimum is suppressed, one at the minimum is printed', () => {
  const at = run({ rows: csv(lines(30, 'human,yes,dev'), lines(29, 'human,no,other')) });
  assert.match(at.out, /uses \[role = dev\] yes: 100% \(n=30, base=30\)/);
  assert.match(at.out, /uses \[role = other\]: suppressed, base 29/);
});

test('a report may quote only computed percentages: 1 for a typed one', () => {
  assert.equal(run({ rows: sample, text: 'Three in four (75%) said yes, 25,0 % said no.\n' }).status, 0);
  const bad = run({ rows: sample, text: 'fine\nAbout 80% said yes.\n' });
  assert.equal(bad.status, 1);
  assert.match(bad.out, /report\.md:2 says 80%/);
});

test('an unlisted answer or an extra column: 1, no figure, and the cell is not repeated', () => {
  const r = run({ rows: csv('human,write to me at a@example.com,dev') });
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.out, /example\.com|%/);
  assert.equal(run({ rows: 'origin,uses,role,name\nhuman,yes,dev,Ada\n' }).status, 1);
});

test('no minimum, all bases too small, weighting, or no human answer: 2', () => {
  assert.equal(run({ rows: sample, min: null }).status, 2);
  assert.equal(run({ rows: csv('human,yes,dev') }).status, 2);
  assert.equal(run({ rows: sample, s: { ...study, weighting: {} } }).status, 2);
  assert.equal(run({ rows: csv(lines(40, 'synthetic,yes,dev')) }).status, 2);
});
