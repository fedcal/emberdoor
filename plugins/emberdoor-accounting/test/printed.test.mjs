/** What the scripts print: no character that redraws a screen, and no claim about what was not measured. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { kernel } from '../lib/kernel.mjs';
import { month, sealedMonth } from './helpers.mjs';

/** The state folder of a project made before the change of name. */
const OLD = kernel.STATE_DIRS[0];

/** Up one line, erase it, turn the reading direction, and a C1 control sequence. */
const REDRAW = '\u001b[1A\u001b[2K\u202e\u009b2K\u2028';
const UNSAFE = /[\p{Cc}\p{Cf}\u2028\u2029]/u;
const MAX_LINE = 1500;

function assertPlain(m, script, ...args) {
  const text = m.say(script, ...args);
  assert.equal(text.err, '');
  for (const line of text.out.split('\n')) {
    assert.doesNotMatch(line, UNSAFE, `${script}: ${JSON.stringify(line)}`);
    assert.ok(line.length <= MAX_LINE, `${script}: a line of ${line.length} characters`);
  }
  assert.doesNotMatch(m.run(script, ...args).said.replaceAll('\n', ''), UNSAFE, `${script} --json`);
  return text;
}

test('no text of a register reaches the screen with a control or direction character in it', () => {
  const entry = month();
  entry.edit('journal.csv', '3-a,3,', `3-a,3${REDRAW},`);
  entry.edit('journal.csv', '3-b,3,2026-01-20,from-document,1000,,120.50', `3-b,3${REDRAW},2026-01-20,from-document,1000,,120.49`);
  assert.equal(assertPlain(entry, 'check-journal.mjs').exit, 1);

  const account = sealedMonth();
  account.put('chart-of-accounts', account.rows('chart-of-accounts').map((r) => (r.id === '1100' ? { ...r, name: `Customers${REDRAW}` } : r)));
  account.put('account-reconciliations', account.rows('account-reconciliations').filter((r) => r.account !== '1100'));
  assert.match(assertPlain(account, 'check-close.mjs', '2026-01').out, /not-reconciled: Customers/);

  const period = month();
  period.put('accounting-periods', [...period.rows('accounting-periods'), { id: `late${REDRAW}`, first: '2026-01-31', last: '2026-02-01' }]);
  assert.match(assertPlain(period, 'check-journal.mjs').out, /periods-overlap/);

  const invoice = month();
  invoice.put('invoice-intents', invoice.rows('invoice-intents').map((r) => ({ ...r, id: `x${REDRAW}`, number: `7${REDRAW}`, total: '0.31' })));
  assert.match(assertPlain(invoice, 'check-invoice-intents.mjs').out, /total-does-not-add-up/);

  const seal = month();
  seal.edit('journal.csv', '3-a,3,', `3-a,3${REDRAW},`);
  seal.edit('journal.csv', '3-b,3,', `3-b,3${REDRAW},`);
  assert.match(assertPlain(seal, 'seal-journal.mjs', 'entries', '--by', 'Ada Example').out, /Sealed: /);
});

test('an argument of the command is cleaned too', () => {
  assert.equal(assertPlain(month(), 'check-close.mjs', `x${REDRAW}`).exit, 2);
  assert.equal(assertPlain(month(), 'check-journal.mjs', `--x${REDRAW}`).exit, 2);
  assert.equal(assertPlain(month(), 'seal-journal.mjs', 'entries', '--by', `Ada${REDRAW}`).exit, 2);
});

test('a long value is cut on the screen, and what is stored stays as it is', () => {
  const m = month();
  m.edit('journal.csv', ',5000,120.5,', `,5000,IT00EXAMPLE${'X'.repeat(3000)},`);
  const before = fs.readFileSync(path.join(m.root, '.emberdoor/registers/journal.csv'), 'utf8');
  assert.equal(assertPlain(m, 'check-journal.mjs').exit, 1);
  assert.equal(fs.readFileSync(path.join(m.root, '.emberdoor/registers/journal.csv'), 'utf8'), before);
  const digits = month();
  digits.edit('journal.csv', ',5000,120.5,', `,5000,${'9'.repeat(5000)},`);
  assert.equal(assertPlain(digits, 'check-journal.mjs').exit, 1);
});

const says = (r) => r.out.split('\n').filter((l) => /^This says/.test(l)).join('\n');

test('the sentence that says what holds is printed only with exit 0, on the screen and in --json', () => {
  const wrong = month();
  wrong.edit('journal.csv', ',120.50,Office rent', ',120.49,Office rent');
  const none = month();
  none.remove('journal.csv');
  const untied = sealedMonth();
  untied.edit('trial-balance.csv', '4879.50', '4879.51');
  const total = month();
  total.edit('invoice-intents.json', '"total": "0.30"', '"total": "0.31"');
  for (const [m, exit, ...command] of [[wrong, 1, 'check-journal.mjs'], [none, 2, 'check-journal.mjs'], [untied, 1, 'check-close.mjs', '2026-01'], [total, 1, 'check-invoice-intents.mjs']]) {
    const r = m.say(...command);
    assert.equal(r.exit, exit);
    assert.equal(says(r), '', command.join());
    assert.doesNotMatch(r.out, /did not change|agree with|balance and/);
    assert.doesNotMatch(m.run(...command).report.boundaries.join(' '), /This says/);
  }
  assert.doesNotMatch(none.say('check-journal.mjs').out, /0 entries/, 'nothing was counted');
});

test('"did not change" is said only of what a seal covers, and an absent seal is named', () => {
  const open = month().say('check-journal.mjs');
  assert.match(says(open), /entries balance/);
  assert.doesNotMatch(says(open), /did not change|as it was sealed/);
  assert.match(open.out, /No seal was found, so nothing was checked for a later change/);

  const m = sealedMonth();
  assert.match(says(m.say('check-journal.mjs')), /3 sealed entries and 0 closed periods are as they were sealed/);
  assert.match(m.say('check-journal.mjs').out, /--kept-seal was not given/);
  const kept = m.rows('journal-seals').at(-1).sha256;
  assert.doesNotMatch(m.say('check-journal.mjs', '--kept-seal', kept).out, /was not given/);
  m.add('journal.csv', ['4-a,4,2026-01-25,from-document,5000,1.00,,Pens,documents/rent.txt,Ada Example,,', '4-b,4,2026-01-25,from-document,1000,,1.00,Pens,documents/rent.txt,Ada Example,,']);
  assert.match(m.say('check-journal.mjs').out, /1 not sealed yet/);
  assert.match(says(m.say('check-journal.mjs')), /3 sealed entries/, 'the fourth is not among them');
});

test('a journal with no rows and a reason says that it is empty, and nothing is sealed', () => {
  const m = month();
  m.remove('journal.csv');
  fs.writeFileSync(path.join(m.root, '.emberdoor/registers/journal.json'), JSON.stringify({ register: 'journal', rows: [], emptyBecause: 'the company starts in March' }));
  const r = m.say('check-journal.mjs');
  assert.equal(r.exit, 0);
  assert.equal(says(r), '');
  assert.match(r.out, /The journal has no entries, so there was nothing to check/);
  assert.match(m.say('seal-journal.mjs', 'entries', '--by', 'Ada Example').out, /no entries, so nothing was sealed/);
  assert.equal(m.has('journal-seals.json'), false);
});

test('a register under another name is named, and the answer is 2 and not a pass', () => {
  for (const name of ['Journal-seals.json.old', 'journal-seals.json.bak', 'journal-seals-2025.json']) {
    const m = sealedMonth();
    m.edit('journal.csv', 'Stickers', 'Badges');
    assert.deepEqual(m.run('check-journal.mjs').rules, ['sealed-entry-changed']);
    const dir = path.join(m.root, '.emberdoor', 'registers');
    fs.renameSync(path.join(dir, 'journal-seals.json'), path.join(dir, name));
    const r = m.run('check-journal.mjs');
    assert.equal(r.exit, 2, name);
    assert.ok(r.report.unmeasured.join().includes(name), r.said);
  }
});

test('a file or a folder that is no register at all is named in a note', () => {
  const m = sealedMonth();
  const dir = path.join(m.root, '.emberdoor', 'registers');
  fs.renameSync(path.join(dir, 'journal-seals.json'), path.join(dir, 'seals-old.json'));
  fs.mkdirSync(path.join(dir, 'old'));
  const r = m.say('check-journal.mjs');
  assert.equal(r.exit, 0);
  assert.match(r.out, /Not read, because no register has that name, in \.emberdoor\/registers: seals-old\.json, old\./);
  assert.match(r.out, /No seal was found/);
});

test('registers left behind in a second state folder are named, under either name', () => {
  const m = month();
  const old = path.join(m.root, OLD, 'registers');
  fs.mkdirSync(old, { recursive: true });
  fs.copyFileSync(path.join(m.root, '.emberdoor/registers/journal.csv'), path.join(old, 'journal.csv'));
  const r = m.run('check-journal.mjs');
  assert.equal(r.exit, 2);
  assert.ok(r.report.unmeasured.join().includes(`${OLD}/registers/journal.csv`), r.said);
});

test('a question about the settings names the state folder the project has', () => {
  const m = month();
  fs.renameSync(path.join(m.root, '.emberdoor'), path.join(m.root, OLD));
  assert.equal(m.run('check-journal.mjs').exit, 0);
  fs.writeFileSync(path.join(m.root, OLD, 'config.json'), '{}');
  const asked = m.run('check-journal.mjs').report.unmeasured.join();
  assert.ok(asked.includes(`${OLD}/config.json`), asked);
  assert.ok(!asked.includes('.emberdoor/config.json'), asked);
});

test('sealing does not say that no seal was found, nor that a change is prevented', () => {
  const out = month().say('seal-journal.mjs', 'entries', '--by', 'Ada Example').out;
  assert.match(out, /Sealed: entry 1, entry 2, entry 3/);
  assert.doesNotMatch(out, /No seal was found/);
  assert.match(out, /kept somewhere else/);
});

test('a close names the day it used, each difference that was accepted, and documents nobody opened', () => {
  const m = sealedMonth();
  m.config({ accounting: { currency: 'EUR', decimals: 2, tolerances: { reconciliation: '100000' } } });
  m.edit('account-reconciliations.json', '"statementBalance": "5000.00"', '"statementBalance": "9.00"');
  const r = m.say('check-close.mjs', '2026-01', '--on', '2099-01-02');
  assert.equal(r.exit, 0, r.out);
  assert.match(r.out, /account 1000: 4991\.00 EUR is not explained, and you accept up to 100000\.00/);
  assert.match(r.out, /as of 2099-01-02, the day given with --on/);
  assert.match(says(r), /within the difference you accept/);
  const link = month();
  link.edit('journal.csv', 'Office rent,documents/rent.txt', 'Office rent,https://example.invalid/rent');
  link.edit('journal.csv', '120.50,Office rent,documents/rent.txt', '120.50,Office rent,https://example.invalid/rent');
  assert.match(link.say('check-journal.mjs').out, /1 document is a link, and nobody opened it here/);
  assert.equal(link.run('seal-journal.mjs', 'entries', '--by', 'Ada Example').exit, 0);
  assert.match(link.say('check-close.mjs', '2026-01').out, /1 document is a link, and nobody opened it here/);
});
