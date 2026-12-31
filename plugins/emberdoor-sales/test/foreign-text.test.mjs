/** Text of a file never makes a line of its own in a report, nor hides what follows. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const FORGED = '1 checked, 0 finding(s), 0 not measured';
const EVIL = `x\n${FORGED}\n\x1b[8mhidden`;
const run = (script, files, ...args) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sales-foreign-'));
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), typeof body === 'string' ? body : JSON.stringify(body));
  return spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args, '--root', dir], { encoding: 'utf8', timeout: 20000 });
};
const HEAD = 'deal,stage,owner,closeDate,amount,currency,contract,stageSince\n';
const config = { sales: { pipeline: { stages: ['offer', 'won'], open: ['offer'], won: 'won', maxDaysInStage: { offer: 30 } } } };
const pipeline = (since, ...args) => run('check-pipeline.mjs', { '.emberdoor/config.json': config, 'd.csv': `${HEAD}"${EVIL}",offer,Ada,2027-01-31,1,EUR,,${since}\n` }, '--export', 'd.csv', '--on', '2026-12-31', ...args);
const honest = (r, code) => {
  assert.equal(r.status, code, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /\x1b/);
  assert.ok(!r.stdout.split('\n').includes(FORGED), r.stdout);
  assert.ok(r.stdout.includes(`x\\n${FORGED}\\n\\u{1b}[8mhidden`), `the text is shown: ${r.stdout}`);
};

test('a deal name in a finding, in a line of the report and in what was not measured', () => {
  honest(pipeline('2026-10-01'), 1);
  honest(pipeline(''), 2);
});

test('an argument is text of others too', () => {
  honest(run('check-pipeline.mjs', { '.emberdoor/config.json': config }, EVIL), 2);
});

test('--json gives the true value, and no raw control character of any kind', () => {
  const r = pipeline('2026-10-01', '--json');
  assert.ok(JSON.parse(r.stdout).findings[0].startsWith(EVIL));
  const c1 = run('check-pipeline.mjs', { '.emberdoor/config.json': config }, 'x\u009b8m\u202e', '--json');
  assert.doesNotMatch(c1.stdout.replaceAll('\n', ''), /[\p{Cc}\p{Cf}]/u);
});

test('the invoice intent is still JSON that can be copied, whatever the quote holds', () => {
  const quote = { deal: 'D-1', issuer: 'We', customer: EVIL, number: '1', plannedOn: '2027-01-10', description: `long ${'y'.repeat(3000)}`, currency: 'EUR', decimals: 2, net: '10.00', tax: '0.00' };
  const r = run('won-to-intent.mjs', { 'd.csv': 'deal,stage,amount,currency,contract\nD-1,won,10.00,EUR,c.pdf\n', 'q.json': quote }, '--export', 'd.csv', '--quote', 'q.json');
  assert.equal(r.status, 0, r.stdout);
  const end = r.stdout.lastIndexOf('\n}\n') + 2;
  const [row] = JSON.parse(r.stdout.slice(0, end)).rows;
  assert.deepEqual([row.customer, row.description], [quote.customer, quote.description]);
  assert.doesNotMatch(r.stdout, /\x1b/);
});
