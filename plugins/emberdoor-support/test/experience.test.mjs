import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'experience-metrics.mjs');
const study = {
  responses: 'answers.csv',
  window: { from: '2027-01-01', to: '2027-01-31' },
  asked: { satisfaction: 10 },
  questions: { satisfaction: { figure: 'share-at-least', scale: [1, 5], satisfiedFrom: 4 } },
};
const answers = (scores, question = 'satisfaction') => `date,question,score\n${scores.map((s) => `2027-01-10,${question},${s}`).join('\n')}\n`;

function run({ scores = [5, 4, 4, 2], csv = answers(scores), s = study, min = 4 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'support-'));
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  if (min !== null) fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({ support: { experience: { minResponses: min } } }));
  fs.writeFileSync(path.join(dir, 'study.json'), JSON.stringify(s));
  if (csv !== null) fs.writeFileSync(path.join(dir, 'answers.csv'), csv);
  const r = spawnSync(process.execPath, [SCRIPT, '--study', 'study.json', '--root', dir, '--json'], { encoding: 'utf8' });
  return { status: r.status, ...JSON.parse(r.stdout) };
}

test('a figure prints n, window and response rate, at exactly the minimum: 0', () => {
  const r = run();
  assert.equal(r.status, 0);
  assert.deepEqual(r.figures.map((f) => [f.value, f.n, f.responseRate, f.window.from]), [[75, 4, 40, '2027-01-01']]);
});

test('one answer under the minimum: no figure, 2', () => {
  const r = run({ scores: [5, 4, 4] });
  assert.equal(r.status, 2);
  assert.deepEqual(r.figures, []);
  assert.match(r.unmeasured[0], /withheld, 3/);
});

test('answers outside the window are not counted', () => {
  const r = run({ csv: `${answers([5, 4, 4, 2])}2026-12-31,satisfaction,1\n` });
  assert.equal(r.figures[0].n, 4);
});

test('recommendation and effort', () => {
  const s = {
    ...study,
    asked: { recommend: 4, effort: 4 },
    questions: { recommend: { figure: 'top-minus-bottom', scale: [0, 10], promotersFrom: 9, detractorsTo: 6 }, effort: { figure: 'mean', scale: [1, 7] } },
  };
  const r = run({ s, csv: `${answers([10, 9, 9, 3], 'recommend')}${answers([1, 2, 3, 4], 'effort').split('\n').slice(1).join('\n')}` });
  assert.equal(r.status, 0, JSON.stringify(r));
  assert.deepEqual(r.figures.map((f) => f.value), [50, 2.5]);
});

test('a typed score, a score off the scale, more answers than asked or an extra column: 1 and no figure', () => {
  const typed = run({ s: { ...study, figures: { satisfaction: 92 } }, csv: null });
  assert.equal(typed.status, 1);
  for (const r of [run({ scores: [5, 4, 4, 9] }), run({ s: { ...study, asked: { satisfaction: 3 } } }), run({ csv: 'date,question,score,email\n2027-01-10,satisfaction,5,a@example.com\n' })]) {
    assert.equal(r.status, 1);
    assert.deepEqual(r.figures, []);
    assert.doesNotMatch(JSON.stringify(r), /a@example\.com/);
  }
});

test('no minimum, no answers file, or nobody counted as asked: 2', () => {
  assert.equal(run({ min: null }).status, 2);
  assert.equal(run({ csv: null }).status, 2);
  assert.equal(run({ s: { ...study, asked: {} } }).status, 2);
});

test('a defect and something not measured in one run: 1, and what was not measured is still printed', () => {
  const effort = { figure: 'mean', scale: [1, 7] };
  const two = { ...study, asked: { satisfaction: 3, effort: 4 }, questions: { ...study.questions, effort } };
  const r = run({ s: two, csv: `${answers([5, 4, 4, 2])}2027-01-10,effort,2\n` });
  assert.equal(r.status, 1, JSON.stringify(r));
  assert.match(r.findings[0], /4 answers from 3 people asked/);
  assert.match(r.unmeasured[0], /effort: withheld/);
});
