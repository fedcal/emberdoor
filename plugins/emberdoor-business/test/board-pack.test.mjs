/** M32: the lint of a board pack exits 1 on a pack with a fault, 0 on a clean one and 2 with no file. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { project } from './helpers.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = fs.readFileSync(path.join(PLUGIN, 'skills/prepare-board-pack/templates/board-pack.md'), 'utf8');

const CLEAN = `# Board pack of Example Ltd

- Meeting: 2027-01-20
- Last meeting: 2026-10-21

## Since the last meeting

- The price went up on 2026-11-01, as decided on 2026-10-21. 412 customers stayed.

## Decisions asked

- Hire a second support engineer at EUR 48,000 a year
  - Options: hire; use a contractor; carry on as today
  - Why: customers wait, and some leave
  - Expected result: first reply under 8 hours
  - Review on: 2027-07-20
  - Proposed by: Ada Rossi

## Figures

- Paying customers: 412
  - Source: [billing export](exports/billing.csv)
  - On: 2026-12-31
- Cash in the bank: EUR 180,000
  - Source: bank statement of December
  - On: 2026-12-31

## Objectives

- Customers get a first reply the same day
  - From: 40 hours
  - Target: 8 hours
  - Now: 31 hours
  - Due: 2027-06-30
  - Owner: Ada Rossi
  - Source: helpdesk export
  - On: 2027-01-10

## Risks

- The largest customer may leave
  - Response: a call every month, and no new discount
  - Owner: Bo Chen
  - Review on: 2027-03-01

## Dissent

- Bo Chen would wait until summer to hire
  - Reason: 3 of the last 20 weeks were busy
`;

const ITALIAN = `# Fascicolo per il consiglio

Riunione: 2027-01-20
Riunione precedente: nessuna

## 1. Dall’ultima riunione

- Nessuna: è la prima riunione

## 2. Decisioni richieste

- Nessuna: non serve decidere nulla

## 3. Cifre

- Clienti paganti: 1.412
  - **Fonte:** esportazione della fatturazione
  - **Misurata il:** 2026-12-31

## 4. Obiettivi

- Rispondere in giornata
  - Da: 40 ore
  - Traguardo: 8 ore
  - Ora: non ancora misurato
  - Entro il: 2027-06-30
  - Responsabile: Ada Rossi
  - Fonte: esportazione dell'assistenza

## 5. Rischi

- Uno dei 1.412 clienti può andarsene
  - Risposta: una telefonata al mese
  - Responsabile: Bo Chen
  - Verifica il: 2027-03-01

## 6. Dissenso

- Nessuno: erano tutti d'accordo
`;

const files = (text) => ({ 'board/pack.md': text, 'exports/billing.csv': 'a\n1\n' });
const run = (text) => project({ files: files(text) }).script('board-pack-lint.mjs', 'board/pack.md');
const lineOf = (text, part) => text.split(/\r?\n/).findIndex((l) => l.includes(part)) + 1;
/** The clean pack with one change: exactly one finding, of this rule, at the line that holds `at`. */
function fault(from, to, rule, at, says = /./) {
  const text = CLEAN.replace(from, to);
  assert.notEqual(text, CLEAN, `nothing replaced: ${from}`);
  const r = run(text);
  assert.equal(r.code, 1, JSON.stringify(r));
  assert.deepEqual(r.findings.map((f) => f.rule), [rule], JSON.stringify(r.findings));
  assert.match(r.findings[0].message, says);
  const where = at === null ? 'board/pack.md ' : `board/pack.md:${lineOf(text, at)} `;
  assert.ok(r.findings[0].message.startsWith(where), `${where}<> ${r.findings[0].message}`);
}

test('a clean pack exits 0, in English and in Italian', () => {
  for (const text of [CLEAN, ITALIAN]) {
    const r = run(text);
    assert.deepEqual([r.code, r.findings, r.unmeasured], [0, [], []]);
  }
});

test('Windows line ends, a byte order mark and tabs change nothing', () => {
  const windows = (t) => `\uFEFF${t.replaceAll('\n', '\r\n')}`;
  assert.deepEqual(run(windows(CLEAN)).findings, []);
  assert.equal(run(windows(CLEAN)).code, 0);
  assert.equal(run(CLEAN.replaceAll('\n  - ', '\n\t- ')).code, 0);
  const broken = windows(CLEAN.replace('  - On: 2026-12-31\n- Cash', '- Cash'));
  const r = run(broken);
  assert.equal(r.code, 1);
  assert.equal(r.findings[0].message.split(' ')[0], `board/pack.md:${lineOf(broken, 'Paying customers')}`);
});

test('each part that is missing, or empty, is a fault', () => {
  for (const title of ['Since the last meeting', 'Decisions asked', 'Figures', 'Objectives', 'Risks', 'Dissent']) {
    const section = new RegExp(`## ${title}\\n[^#]*`);
    const named = new RegExp(`"${title}"`);
    const missing = run(CLEAN.replace(section, ''));
    assert.equal(missing.code, 1);
    assert.ok(missing.findings.some((f) => f.rule === 'part-missing' && named.test(f.message)), title);
    const text = CLEAN.replace(section, `## ${title}\n\n`);
    const empty = run(text);
    assert.equal(empty.code, 1);
    assert.ok(empty.findings.some((f) => f.rule === 'part-empty' && f.message.startsWith(`board/pack.md:${lineOf(text, `## ${title}`)} `)), title);
  }
});

test('a decision asked needs options, a reason, a result, a day to look again and a name', () => {
  for (const label of ['Options', 'Why', 'Expected result', 'Review on', 'Proposed by']) fault(new RegExp(`  - ${label}: .*\\n`), '', 'entry-lacks', 'Hire a second', new RegExp(`lacks ${label}:`));
  fault('hire; use a contractor; carry on as today', 'hire', 'one-option', 'Options:');
  fault('Review on: 2027-07-20', 'Review on: 2027-01-20', 'day-not-after-meeting', 'Review on: 2027-01-20');
});

test('a figure needs a number, a source and the day it was measured', () => {
  fault('  - Source: bank statement of December\n', '', 'entry-lacks', 'Cash in the bank', /lacks Source:/);
  fault('bank statement of December', 'TBC', 'entry-lacks', 'Cash in the bank', /lacks Source:/);
  fault('Cash in the bank: EUR 180,000', 'Cash in the bank: enough', 'no-figure', 'Cash in the bank');
  assert.ok(run(CLEAN.replace('Paying customers: 412', 'Paying customers in 2026: many')).findings.some((f) => f.rule === 'no-figure'));
  assert.ok(!run(CLEAN.replace('Paying customers: 412', 'Paying customers: 2000')).findings.some((f) => f.rule === 'no-figure'));
  fault('exports/billing.csv', 'exports/gone.csv', 'source-not-found', 'gone.csv', /exports\/gone\.csv/);
  fault('of December\n  - On: 2026-12-31', 'of December\n  - On: 2026-02-30', 'not-a-day', '2026-02-30');
  fault('of December\n  - On: 2026-12-31', 'of December\n  - On: 2027-01-21', 'day-after-meeting', '2027-01-21');
});

test('a figure said elsewhere with no source is a fault; a day, a year, a small count and code are not', () => {
  fault('412 customers stayed', '430 customers stayed', 'figure-without-source', '430', /says 430/);
  fault('customers wait, and some leave', 'churn is 12%', 'figure-without-source', '12%');
  fault('The largest customer may leave', 'The largest customer (35% of sales) may leave', 'figure-without-source', '35%');
  fault('## Figures\n', '## Figures\n\nSales grew by 18% in the quarter.\n', 'figure-without-source', '18%');
  fault('## Dissent', '## A word from the founder\n\n| Sales | EUR 90,000 |\n\n## Dissent', 'figure-without-source', '90,000');
  const fine = run(CLEAN.replace('412 customers stayed.', '412 customers stayed, 3 left, in 2026, a reply takes 31 hours, see `ticket 5531` and https://example.org/99.'));
  assert.deepEqual(fine.findings, []);
});

test('an objective needs three numbers, two days, an owner and a source', () => {
  for (const label of ['From', 'Target', 'Now', 'Due', 'Owner', 'Source', 'On']) {
    const part = CLEAN.slice(CLEAN.indexOf('## Objectives'), CLEAN.indexOf('## Risks'));
    fault(part, part.replace(new RegExp(`  - ${label}: .*\\n`), ''), 'entry-lacks', 'Customers get a first reply', new RegExp(`lacks ${label}:`));
  }
  fault('Target: 8 hours', 'Target: much faster', 'no-figure', 'much faster');
});

test('a risk needs a response, an owner and a day; a dissent keeps its reason', () => {
  fault(/ {2}- Response: .*\n/, '', 'entry-lacks', 'The largest customer', /lacks Response:/);
  fault('  - Owner: Bo Chen\n', '', 'entry-lacks', 'The largest customer', /lacks Owner:/);
  fault('  - Review on: 2027-03-01\n', '', 'entry-lacks', 'The largest customer', /lacks Review on:/);
  fault(/ {2}- Reason: .*\n/, '', 'entry-lacks', 'Bo Chen would wait', /lacks Reason:/);
});

test('the day of the meeting, and the one before', () => {
  fault('- Meeting: 2027-01-20\n', '', 'no-meeting-day', null);
  fault('Meeting: 2027-01-20', 'Meeting: 20 January', 'not-a-day', 'Meeting: 20 January');
  fault('- Last meeting: 2026-10-21\n', '', 'no-last-meeting', null);
  fault('Last meeting: 2026-10-21', 'Last meeting: 2027-02-21', 'day-after-meeting', 'Last meeting:');
});

test('"None" is an answer only with its reason, and a pack with no figure is a fault', () => {
  const none = (title, said) => CLEAN.replace(new RegExp(`## ${title}\\n[^#]*`), `## ${title}\n\n- ${said}\n\n`);
  assert.equal(run(none('Dissent', 'None: nobody disagreed')).code, 0);
  assert.deepEqual(run(none('Dissent', 'None')).findings.map((f) => f.rule), ['none-without-reason']);
  assert.equal(run(none('Risks', 'None: the board saw\n  them all in December')).code, 0);
  assert.ok(run(none('Risks', 'Nothing works without Bo Chen')).findings.some((f) => f.rule === 'entry-lacks'));
  assert.ok(run(none('Figures', 'None: nobody measured')).findings.some((f) => f.rule === 'part-empty'));
});

test('the shipped template is refused until it is filled in, and has every part', () => {
  const r = run(TEMPLATE);
  assert.equal(r.code, 1);
  assert.deepEqual([...new Set(r.findings.map((f) => f.rule))], ['not-filled-in'], JSON.stringify(r.findings));
});

test('no file, a folder, an empty file, a text that is no board pack: 2, never 0', () => {
  const p = project({ files: { ...files(CLEAN), 'empty.md': '\n', 'plain.txt': 'hello', 'README.md': '# A project\n\nText.\n' } });
  for (const argv of [[], ['none.md'], ['board'], ['empty.md'], ['plain.txt'], ['README.md'], ['../outside.md'], ['board/pack.md', '--no-such-option']]) {
    const r = p.script('board-pack-lint.mjs', ...argv);
    assert.deepEqual([r.code, r.unmeasured.length, r.findings.length], [2, 1, 0], argv.join(' '));
  }
});

test('a file that cannot be read is 2', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const p = project({ files: files(CLEAN) });
  fs.chmodSync(path.join(p.root, 'board/pack.md'), 0o000);
  const r = p.script('board-pack-lint.mjs', 'board/pack.md');
  assert.equal(r.code, 2);
  assert.match(r.unmeasured[0], /board\/pack\.md cannot be read/);
});

test('what a person reads: file, line, what to do, and the result last', () => {
  const p = project({ files: files(CLEAN.replace(/ {2}- Reason: .*\n/, '')) });
  const out = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts/board-pack-lint.mjs'), 'board/pack.md'], { cwd: p.root, encoding: 'utf8' });
  assert.equal(out.status, 1);
  assert.match(out.stdout, /^FOUND {2}entry-lacks: board\/pack\.md:\d+ lacks Reason: write it on its own line under the entry$/m);
  assert.match(out.stdout.trim().split('\n').at(-1), /^result 1: 1 found, 0 not measured\./);
});
