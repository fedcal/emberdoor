// Review of 2026-12-24, H3 and L8.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { report } from '../scripts/report-survey.mjs';

function survey(rows, text, extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'survey-'));
  fs.mkdirSync(path.join(root, '.emberdoor'));
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify({ research: { survey: { minBase: 5 } } }));
  fs.writeFileSync(path.join(root, 'study.json'), JSON.stringify({ sampling: { method: 'all', probability: false }, questions: [{ id: 'q', options: ['yes', 'no'] }], responses: 'r.csv', ...extra }));
  fs.writeFileSync(path.join(root, 'r.csv'), `origin,q${extra.by ? ',role' : ''}\n${rows.join('\n')}\n`);
  if (text !== undefined) fs.writeFileSync(path.join(root, 'report.md'), text);
  return report({ root, study: 'study.json', ...(text === undefined ? {} : { check: 'report.md' }) });
}
const answers = (yes, no) => [...Array(yes).fill('human,yes'), ...Array(no).fill('human,no')];

test('H3: a percentage is rounded once, from the counts', () => {
  assert.equal(survey(answers(5, 6), '45% said yes, 45.5% to be exact, 45.45%.\n').code, 0);
  assert.equal(survey(answers(5, 6), '46% said yes.\n').code, 1);
  assert.equal(survey(answers(5, 6), '45.4% said yes.\n').code, 1);
});

test('H3: an exact half may be written either way', () => {
  assert.equal(survey(answers(1, 7), '12% or 13% said yes.\n').code, 0);
  assert.equal(survey(answers(1, 7), '14% said yes.\n').code, 1);
});

test('L8: a table withheld for a small base answers 2, as the other checks do', () => {
  const rows = [...Array(6).fill('human,yes,dev'), 'human,no,ops'];
  const out = survey(rows, undefined, { questions: [{ id: 'q', options: ['yes', 'no'] }, { id: 'role', options: ['dev', 'ops'] }], by: ['role'] });
  assert.equal(out.code, 2);
});
