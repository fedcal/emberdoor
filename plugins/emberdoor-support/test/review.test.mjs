// Review of 2026-12-24, M5.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/experience-metrics.mjs', import.meta.url));

function run({ question, lines = ['2027-01-10,s,1', '2027-01-10,s,2'], window = { from: '2027-01-01', to: '2027-01-31' } }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'support-'));
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({ support: { experience: { minResponses: 2 } } }));
  fs.writeFileSync(path.join(dir, 'study.json'), JSON.stringify({ responses: 'a.csv', window, asked: { s: 10 }, questions: { s: question ?? { figure: 'mean', scale: [1, 5] } } }));
  fs.writeFileSync(path.join(dir, 'a.csv'), `date,question,score\n${lines.join('\n')}\n`);
  const r = spawnSync(process.execPath, [SCRIPT, '--study', 'study.json', '--root', dir], { encoding: 'utf8' });
  return { status: r.status, out: r.stdout };
}

test('a threshold that makes the figure 100% or 0% by definition is refused', () => {
  for (const question of [
    { figure: 'share-at-least', scale: [1, 5], satisfiedFrom: 0 },
    { figure: 'share-at-least', scale: [1, 5], satisfiedFrom: 1 },
    { figure: 'share-at-least', scale: [1, 5], satisfiedFrom: 6 },
    { figure: 'top-minus-bottom', scale: [0, 10], promotersFrom: 11, detractorsTo: 6 },
  ]) {
    const r = run({ question });
    assert.equal(r.status, 2, `${JSON.stringify(question)}: ${r.out}`);
    assert.doesNotMatch(r.out, /100%/);
  }
});

test('rows outside the window are counted and said', () => {
  const r = run({ lines: ['2027-01-10,s,1', '2027-01-10,s,2', '2026-12-31,s,5'] });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /1 row\(s\) outside the window/);
});

test('a day that does not exist is not a day', () => {
  assert.equal(run({ lines: ['2027-01-10,s,1', '2027-01-10,s,2', '2027-99-99,s,5'] }).status, 1);
  assert.equal(run({ window: { from: '2027-01-01', to: '2027-02-30' } }).status, 2);
});
