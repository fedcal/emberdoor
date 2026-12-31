/** Text of a customer never makes a line of its own in a report, nor hides what follows. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const FORGED = '0 finding(s), 0 not measured, all clear';
const EVIL = `x\n${FORGED}\n\x1b[8mhidden`;
const SHOWN = `x\\n${FORGED}\\n\\u{1b}[8mhidden`;
const run = (script, files, ...args) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'support-foreign-'));
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  fs.mkdirSync(path.join(dir, '.emberdoor', 'registers'));
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), typeof body === 'string' ? body : JSON.stringify(body));
  return spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args, '--root', dir], { encoding: 'utf8', timeout: 20000 });
};
const honest = (r, code) => {
  assert.equal(r.status, code, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /\x1b/);
  assert.ok(!r.stdout.split('\n').includes(FORGED), r.stdout);
  assert.ok(r.stdout.includes(SHOWN), `the text is shown: ${r.stdout}`);
};

const base = { 'a.md': 'x', 'knowledge-base.json': { articles: [{ file: 'a.md', owner: 'Ada', reviewBy: '2027-01-31', categories: ['login'] }] }, 't.csv': `category\n"${EVIL}"\n` };
const knowledge = (...args) => run('check-knowledge-base.mjs', base, '--export', 't.csv', '--on', '2026-12-31', ...args);

test('a ticket category, in a finding of the shared report', () => {
  honest(knowledge(), 1);
  assert.match(knowledge().stdout, /^1 finding\(s\), 0 not measured$/m);
});

test('an argument, in what was not measured', () => honest(run('check-knowledge-base.mjs', {}, EVIL), 2));

test('an account name, in a line of the shared report', () => {
  const weights = { version: '1', total: 100, atRiskBelow: 60, components: [{ column: 'logins', metric: 'logins', weight: 100 }] };
  honest(run('health-score.mjs', { '.emberdoor/registers/metric-registry.json': { rows: [{ id: 'logins' }] }, 'w.json': weights, 'a.csv': `account,logins\n"${EVIL}",90\n` }, '--accounts', 'a.csv', '--weights', 'w.json'), 0);
});

test('--json gives the true value', () => {
  assert.match(JSON.parse(knowledge('--json').stdout).findings[0], /^category "x\n0 finding/);
});

const study = (over = {}) => ({ responses: 'r.csv', window: { from: '2027-01-01', to: '2027-01-31' }, asked: { [EVIL]: 10 }, questions: { [EVIL]: { figure: 'mean', scale: [1, 5] } }, ...over });
const metrics = (s, ...args) => run('experience-metrics.mjs', { '.emberdoor/config.json': { support: { experience: { minResponses: 1 } } }, 's.json': s, 'r.csv': `date,question,score\n2027-01-10,"${EVIL}",5\n` }, '--study', 's.json', ...args);

test('experience-metrics: a question name in a figure, a finding and what was not measured', () => {
  honest(metrics(study()), 0);
  honest(metrics(study({ asked: { [EVIL]: 0.5 } })), 2);
  honest(run('experience-metrics.mjs', {}, EVIL), 2);
  assert.equal(JSON.parse(metrics(study(), '--json').stdout).figures[0].question, EVIL);
});

test('with a finding and something not measured the code is 1, and the report says what was not measured', () => {
  const article = { file: 'a.md', owner: 'Ada', reviewBy: '2027-01-31', categories: ['login'] };
  const r = run('check-knowledge-base.mjs', { ...base, 'knowledge-base.json': { articles: [article, { ...article, file: 'gone.md' }] } }, '--export', 'none.csv', '--on', '2026-12-31');
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /^finding: /m);
  assert.match(r.stdout, /^could not measure: .*none\.csv does not exist/m);
});
