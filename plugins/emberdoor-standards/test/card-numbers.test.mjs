/** The search for payment card numbers, through the command a person runs. No number is written whole in this file. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';

import { passesLuhn } from '../lib/card-numbers.mjs';
import { PLUGIN, folder, json } from './search.mjs';

const SCRIPT = path.join(PLUGIN, 'scripts', 'check-card-numbers.mjs');
const start = (root, ...more) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...more], { encoding: 'utf8', timeout: 60_000 });
function check(files, { git = true, more = [] } = {}) {
  const r = start(folder(files, { git }), '--json', ...more);
  const value = json(r);
  assert.equal(value.code, r.status, 'the code printed is the exit code');
  return { ...value, said: `${r.stdout}${r.stderr}` };
}

/** Looks like a card number and passes the check digit. */
const CARD = `4${'1'.repeat(15)}`;
/** 16 random digits that fail it: 15 random ones, then each last digit that is wrong. */
function failing() {
  const body = `4${Array.from({ length: 14 }, () => Math.floor(Math.random() * 10)).join('')}`;
  return Array.from({ length: 10 }, (_, d) => `${body}${d}`).filter((n) => !passesLuhn(n));
}

test('a number like a card number that passes Luhn -> 1, with the file and the line, and never the number', () => {
  assert.ok(passesLuhn(CARD));
  const r = check({ 'src/pay.js': `// test\nconst card = '${CARD}';\n` });
  assert.equal(r.code, 1);
  assert.deepEqual(r.findings, [{ file: 'src/pay.js', line: 2, digits: 16, ending: '1111' }]);
  assert.ok(!r.said.includes(CARD));
});

test('16 random digits that fail Luhn -> 0', () => {
  const numbers = failing();
  assert.equal(numbers.length, 9, 'one last digit of ten is right');
  const r = check({ 'app.log': numbers.map((n) => `order ${n} done\n`).join('') });
  assert.deepEqual([r.code, r.findings, r.unmeasured], [0, [], []]);
});

test('written in groups, in a log line, or 15 digits long: found', () => {
  const amex = `3${'7'.repeat(1)}${'8282246310005'}`;
  assert.ok(passesLuhn(amex));
  for (const text of [CARD.replace(/(.{4})(?=.)/g, '$1 '), CARD.replace(/(.{4})(?=.)/g, '$1-'), `pan=${CARD},ok`, `card_${CARD}`, amex, `${amex.slice(0, 4)} ${amex.slice(4, 10)} ${amex.slice(10)}`]) {
    assert.equal(check({ 'a.log': `x ${text}\n` }).code, 1, text.length);
  }
});

test('part of a longer number, of a word or of a decimal: not a finding', () => {
  for (const text of [`${CARD}${'1'.repeat(8)}`, `a${CARD}`, `${CARD}f0`, `0.${CARD}`, `1${CARD.slice(1)}`]) assert.equal(check({ 'a.txt': text }).code, 0, text.length);
});

test('what was not read is 2, also with a finding', () => {
  assert.equal(check({ 'a.txt': CARD }, { git: false }).code, 2, 'not a git project');
  const both = check({ 'a.txt': CARD, 'b.pdf': '%PDF-1.7\n' });
  assert.deepEqual([both.code, both.findings.length, both.unmeasured.length], [2, 1, 1]);
  const wrong = start(folder({ 'a.txt': 'x' }), '--no-such-option');
  assert.deepEqual([wrong.status, /unknown argument/.test(wrong.stderr)], [2, true]);
});

test('the text output names the boundary', () => {
  const r = start(folder({ 'a.txt': 'nothing here' }));
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Boundary: .*does not show that a project is outside the scope/);
});
