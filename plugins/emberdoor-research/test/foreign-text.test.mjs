/** Text of a study never makes a line of its own in a report, nor hides what follows. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const FORGED = 'q [all] yes: 100% (n=900, base=900)';
const EVIL = `x\n${FORGED}\n\x1b[8mhidden`;
const SHOWN = `x\\n${FORGED}\\n\\u{1b}[8mhidden`;
const survey = (over, ...args) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'survey-foreign-'));
  const study = { responses: 'r.csv', sampling: { method: 'open link', probability: false }, questions: [{ id: 'q', options: ['yes', 'no'] }], ...over };
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({ research: { survey: { minBase: 1 } } }));
  fs.writeFileSync(path.join(dir, 's.json'), JSON.stringify(study));
  fs.writeFileSync(path.join(dir, 'r.csv'), 'origin,q\nhuman,no\n');
  return spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/report-survey.mjs', import.meta.url)), '--root', dir, '--study', 's.json', ...args], { encoding: 'utf8', timeout: 20000 });
};
const honest = (r, code) => {
  assert.equal(r.status, code, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /\x1b/);
  assert.ok(!r.stdout.split('\n').includes(FORGED), r.stdout);
  assert.ok(r.stdout.includes(SHOWN), `the text is shown: ${r.stdout}`);
};

test('an option in a figure, the sampling method in a note, a question id and an argument', () => {
  honest(survey({ questions: [{ id: 'q', options: [EVIL, 'no'] }] }), 0);
  honest(survey({ sampling: { method: EVIL, probability: false } }), 0);
  honest(survey({ questions: [{ id: EVIL, options: ['a', 'b'] }] }), 2);
  honest(survey({}, EVIL), 2);
});

test('--json gives the true value', () => {
  assert.equal(JSON.parse(survey({ sampling: { method: EVIL, probability: false } }, '--json').stdout).sampling.method, EVIL);
});
