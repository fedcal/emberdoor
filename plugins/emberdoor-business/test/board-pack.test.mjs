/** M32: the lint of a board pack exits 1 on a pack with a fault, 0 on a clean one and 2 with no file. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { MOST, cost, growth } from '../../emberdoor-core/test/growth.mjs';
import { dayOf, links, placeOf, plain, readHead, readPack, sheetOf, stated, unanswered } from '../lib/board-pack.mjs';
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
function fault(from, to, rule, at, says = /./, below = 0) {
  const text = CLEAN.replace(from, to);
  assert.notEqual(text, CLEAN, `nothing replaced: ${from}`);
  const r = run(text);
  assert.equal(r.code, 1, JSON.stringify(r));
  assert.deepEqual(r.findings.map((f) => f.rule), [rule], JSON.stringify(r.findings));
  assert.match(r.findings[0].message, says);
  const where = at === null ? 'board/pack.md ' : `board/pack.md:${lineOf(text, at) + below} `;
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

const rules = (text, more = {}) => { const r = project({ files: { ...files(text), ...more } }).script('board-pack-lint.mjs', 'board/pack.md'); return [r.code, r.findings.map((f) => f.rule)]; };
const change = (from, to) => { const text = CLEAN.replace(from, to); assert.notEqual(text, CLEAN, `nothing replaced: ${from}`); return text; };

const between = (head, unit, tail) => (n) => head + unit.repeat(Math.floor(n / unit.length)) + tail;

test('reading takes time in proportion to the text, whatever it holds', () => {
  const pack = (line) => `# P\n\n## Figures\n\n- Sales: 12\n  - Source: ${line}\n  - On: 2026-12-31\n`;
  const all = (text) => { const s = readPack(text); readHead(s); for (const x of s) for (const e of x.entries) for (const p of e.pieces) { links(p.text); dayOf(p.text); plain(p.text); unanswered(p.text); stated(p.text); } };
  const lines = [['', '](', 'x'], ['', '](<', ''], ['', '](a b', ''], ['[x](', '(', ''], ['', '[a](b', ''], ['', '`', 'x'], ['', '*', 'x'], ['', '<<', ''], ['', '<<a>', ''], ['', '1,1', 'a'], ['', 'mar ', ''], ['a', ' ', 'b'], ['none', '-', '\u2028']];
  for (const [head, unit, tail] of lines) {
    const g = growth((t) => all(pack(t)), unit, 60_000, MOST, between(head, unit, tail));
    assert.ok(g < MOST, `${JSON.stringify(head + unit)} under a label: ${g.toFixed(0)}`);
  }
  for (const [head, unit, tail] of [['a', ' ', 'b'], ['## a', ' ', 'b'], ['## a', '#', 'b'], ['## ', '*', 'x'], ['- a', ' ', 'b'], ['', '```\n', ''], ['', '<!-- ', ''], ['- ', '\u2028', 'x']]) {
    const g = growth(all, unit, 60_000, MOST, between(head, unit, tail));
    assert.ok(g < MOST, `${JSON.stringify(head + unit)}: ${g.toFixed(0)}`);
  }
});

test('the four texts that held the lint end at once, and a line or a pack too long is 2', () => {
  for (const line of [`  - Source: ${']('.repeat(4_500)}`, `  - a${' '.repeat(9_000)}b`, `## a${' '.repeat(9_000)}b`, `  - On: ${'*'.repeat(9_000)}x`]) {
    const p = project({ files: files(change('  - Source: bank statement of December', line)) });
    const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts/board-pack-lint.mjs'), 'board/pack.md'], { cwd: p.root, encoding: 'utf8', timeout: 30_000 });
    assert.equal(r.status, 1, `${line.slice(0, 20)}: ${r.signal ?? r.stdout.slice(0, 300)}`);
  }
  const long = run(change('bank statement', 'b'.repeat(10_001)));
  assert.equal(long.code, 2);
  assert.match(long.unmeasured[0], /^board\/pack\.md:\d+ has \d+ characters, more than 10000/);
  assert.equal(run(`${CLEAN}\n${'Some words.\n'.repeat(200_000)}`).code, 2);
});

test('many figures are looked up without comparing each with all', () => {
  const many = (n) => `# P\n\n- Meeting: 2027-01-20\n- Last meeting: none\n\n## Figures\n\n${Array.from({ length: n }, (_, i) => `- Sales: ${i * 7 + 3000}`).join('\n')}\n\n## Risks\n\n${Array.from({ length: n }, (_, i) => `We may lose ${i * 7 + 3000}.`).join('\n')}\n`;
  const work = (n) => { const s = sheetOf(readPack(many(n)).filter((x) => x.part?.sourced).flatMap((x) => x.entries.flatMap((e) => e.pieces)).flatMap((p) => stated(p.text))); return () => { for (let i = 0; i < n; i += 1) assert.ok(s(stated(`lose ${i * 7 + 3000}`)[0])); }; };
  const [small, large] = [work(500), work(10_000)];
  assert.ok(cost(large) / cost(small) < MOST);
});

test('a source outside the project is refused on its text, with the rules of Windows and of the others', () => {
  const outside = ['/etc/hosts', '../../etc/hosts', '../../../../etc/hosts', '..%2F..%2Fetc/hosts', '%2Fetc%2Fhosts', '\\\\host\\share\\f', '/\\host/share/f', '//host/share/f', '\\etc\\f', 'C:\\f.csv', 'c:/f.csv', 'C:f.csv', '..\\..\\f.csv', 'exports\\..\\..\\..\\f.csv', 'file:///etc/hosts', 'file://host/share/f', '.../f', '.. /.. /f'];
  for (const target of outside) {
    for (const link of [`[x](${target})`, `[x](<${target}>)`]) fault('bank statement of December', () => link, 'source-outside', 'Cash in the bank: EUR 180,000', /outside the project/, 1);
    assert.equal(placeOf(decodeURIComponent(target), 'board'), null, target);
  }
});

test('a link on the disk that leads out of the project is refused too', { skip: process.platform === 'win32' }, () => {
  const p = project({ files: files(change('bank statement of December', '[x](../exports/out.csv)')) });
  fs.symlinkSync('/etc/hosts', path.join(p.root, 'exports/out.csv'));
  const r = p.script('board-pack-lint.mjs', 'board/pack.md');
  assert.deepEqual(r.findings.map((f) => f.rule), ['source-outside']);
});

test('a good link is found, however it is written', () => {
  const there = { 'exports/my file.csv': 'a', 'exports/sales(1).csv': 'a', 'board/near.csv': 'a' };
  for (const link of ['<exports/my file.csv>', 'exports/my file.csv', 'exports/my%20file.csv', 'exports/sales(1).csv', 'exports/sales\\(1\\).csv', '../exports/billing.csv', './near.csv', 'near.csv "the export (new)"', 'exports/billing.csv#total', 'exports\\billing.csv', 'https://example.org/a_(b)?c=1', 'mailto:ada@example.org', '#figures', 'exports']) {
    assert.deepEqual(rules(change('bank statement of December', () => `[x](${link})`), there), [0, []], link);
  }
  for (const link of ['<exports/no file.csv>', 'exports/sales(2).csv', '', 'exports/a%00b.csv']) assert.equal(rules(change('bank statement of December', () => `[x](${link})`), there)[0], 1, link);
});

test('a label with a word that answers nothing is not answered', () => {
  for (const said of ['**TBC**', 'TBD.', 'to be decided.', 'To be confirmed with Bo', 'TODO', 'TODO: ask Bo', 'unknown', 'Unknown!', '\u2026', '____', '[name]', '**[name]**', 'n/a', '`tbc`', '?', 'da decidere', '_sconosciuto_', 'non ancora deciso', '[x]()']) {
    assert.deepEqual(rules(change('- Response: a call every month, and no new discount\n  - Owner: Bo Chen', () => `- Response: a call\n  - **Owner:** ${said}`)), [1, ['entry-lacks']], said);
  }
  for (const said of ['Toby Chen', 'Dario Da Re', '[Bo Chen](https://example.org)', 'Unknown Pleasures Ltd', '**Bo Chen**']) assert.deepEqual(rules(change('- Response: a call every month, and no new discount\n  - Owner: Bo Chen', () => `- Response: a call\n  - Owner: ${said}`)), [0, []], said);
  assert.deepEqual(rules(change('hire; use a contractor; carry on as today', 'hire; TBC')), [1, ['one-option']]);
  assert.deepEqual(rules(change('The largest customer may leave', 'TBC')), [1, ['entry-says-nothing']]);
  assert.deepEqual(rules(change('The price went up on 2026-11-01, as decided on 2026-10-21. 412 customers stayed.', '\u2026')), [1, ['entry-says-nothing']]);
});

test('a figure on a line with no label is read, wherever the line stands', () => {
  const after = [['  - Proposed by: Ada Rossi', '  - We would lose 35% of sales'], ['hire; use a contractor; carry on as today', '  - We would lose 35% of sales'], ['  - Source: bank statement of December', '  - We lost 35% of sales'],
    ['  - Source: bank statement of December', '  We lost 35% of sales'], ['  - Owner: Bo Chen', '  - We would lose 35% of sales'], ['  - Owner: Bo Chen', '    We would lose 35% of sales'], ['  - Owner: Bo Chen', '    - 35% of sales'], ['  - Owner: Ada Rossi', '  - and 35% more']];
  for (const [line, more] of after) assert.deepEqual(rules(change(line, `${line}\n${more}`)), [1, ['figure-without-source']], `${line} / ${more}`);
  assert.deepEqual(rules(change('Options: hire; use a contractor; carry on as today', 'Options:\n    - hire at EUR 48,000\n    - carry on as today')), [0, []]);
  assert.deepEqual(rules(change('Paying customers: 412\n', 'Paying customers: 412\n  - up from 380\n')), [0, []]);
});

test('a figure is read in the title, in a heading, above the title and after "None"', () => {
  for (const [from, to] of [['# Board pack of Example Ltd', 'Sales grew by 40%.\n\n# Board pack'], ['# Board pack of Example Ltd', '# Board pack: sales up 40%'], ['## Risks', '## Risks: 35% of sales at stake'], ['## Dissent', '## Sales grew by 40%\n\n## Dissent'], ['## Dissent', '## 3.5% growth\n\n## Dissent'], ['- Paying', '### Sales up 40%\n\n- Paying']]) assert.deepEqual(rules(change(from, to)), [1, ['figure-without-source']], to);
  for (const title of ['Decisions asked', 'Objectives', 'Risks', 'Dissent', 'Since the last meeting']) {
    const [code, found] = rules(CLEAN.replace(new RegExp(`## ${title}\\n[^#]*`), `## ${title}\n\n- None: sales fell 30%\n\n`));
    assert.deepEqual([code, found.includes('figure-without-source')], [1, true], title);
  }
  for (const title of ['# Board pack no. 12, Q1 2027', '# Board meeting 47 of 20 January 2027', '---\nversion: 12\nlayout: page\n---\n\n# Board pack']) assert.deepEqual(rules(change('# Board pack of Example Ltd', title)), [0, []], title);
});

test('a month followed by a share or a large number is no day', () => {
  for (const said of ['In December 35% of customers left.', 'In March 12% left.', 'A dicembre 35% dei clienti se ne va.', 'In March 12 per cent left.', 'In March 12.5% left.', 'In December 12,000 customers left.', 'In December 45 customers left.', 'On 12 March 4500 people came.']) {
    assert.deepEqual(rules(change('412 customers stayed.', `412 customers stayed. ${said}`)), [1, ['figure-without-source']], said);
  }
  assert.deepEqual(rules(change('412 customers stayed.', '412 customers stayed. On March 12, 2027 and 3 April we meet; in December 2026 too.')), [0, []]);
});

test('a heading in bold is a heading, and a pack with no title has its days', () => {
  assert.deepEqual(rules(CLEAN.replace(/^## (.*)$/gm, '## **$1**')), [0, []]);
  assert.deepEqual(rules(CLEAN.replace(/^# .*\n\n/, '')), [0, []]);
  const under = run(CLEAN.replace(/^## (.*)$/gm, '$1\n-----'));
  assert.equal(under.code, 2);
  assert.match(under.unmeasured[0], /"## Figures"/);
});

test('a comment and a block of code hold no part and no figure, and a row of a table is not under an entry', () => {
  assert.deepEqual(rules(change('## Dissent', '<!-- sales fell 30%\n\n## Notes -->\n\n```\nlost 77%\n```\n\n## Dissent')), [0, []]);
  const hidden = run(change(/## Dissent[^]*$/, (t) => `<!--\n${t}-->\n`));
  assert.deepEqual(hidden.findings.map((f) => f.rule), ['part-missing']);
  assert.ok(rules(change('EUR 180,000\n', 'EUR 180,000\n  | Lost | 35% |\n'))[1].includes('figure-without-source'));
  const table = run(change(/- Paying[^#]*/, '| Customers | 412 |\n\n'));
  assert.ok(table.findings.some((f) => f.rule === 'part-empty' && /table/.test(f.message)));
});

test('"None" with labels under it is an entry, and a heading for each decision is one too', () => {
  assert.deepEqual(rules(change('The largest customer may leave', 'None: all is well')), [0, []]);
  const [code, found] = rules(change(/- The largest customer may leave\n {2}- Response: .*\n/, '- None: all is well\n'));
  assert.deepEqual([code, found], [1, ['entry-lacks']]);
  assert.deepEqual(rules(CLEAN.replace('- Hire a second support engineer at EUR 48,000 a year', '### Hire a second support engineer at EUR 48,000 a year\n').replace(/^ {2}- (Options|Why|Expected|Review on: 2027-07|Proposed)/gm, '- $1')), [0, []]);
});

test('accents written as two characters, and the same day for both meetings', () => {
  assert.deepEqual(rules(ITALIAN.replace('- Nessuna: non serve decidere nulla', '- Assumere\n  - Opzioni: sì; no\n  - Perché: serve\n  - Risultato atteso: risposte prima\n  - Verifica il: 2027-07-20\n  - Proposta da: Ada').normalize('NFD')), [0, []]);
  assert.deepEqual(rules(change('Last meeting: 2026-10-21', 'Last meeting: 2027-01-20')), [1, ['day-after-meeting']]);
});

test('an amount right after a date is named with its currency, and the date is not', () => {
  const r = run(change('412 customers stayed.', '412 customers stayed. Paid on 12 March 2026 EUR 48,000.'));
  assert.deepEqual([r.code, r.findings.length], [1, 1], JSON.stringify(r.findings));
  assert.match(r.findings[0].message, / says EUR 48,000, /);
  assert.deepEqual(rules(change('412 customers stayed.', '412 customers stayed. Paid on 12 March 2026 EUR 180,000.')), [0, []]);
});

test('a title may say what is to be decided, and nobody is no owner', () => {
  for (const title of ['To be decided: the new office', 'Da decidere: nuova sede']) assert.deepEqual(rules(change('Hire a second support engineer at EUR 48,000 a year', title)), [0, []], title);
  for (const title of ['To be decided', 'Da decidere:', 'TBC: TBC']) assert.deepEqual(rules(change('Hire a second support engineer at EUR 48,000 a year', title)), [1, ['entry-says-nothing']], title);
  for (const said of ['none', 'Nessuno', '**Nobody**', 'da verificare', 'to be checked']) {
    assert.deepEqual(rules(change('Owner: Bo Chen', `Owner: ${said}`)), [1, ['entry-lacks']], said);
    assert.deepEqual(rules(change('Proposed by: Ada Rossi', `Proposed by: ${said}`)), [1, ['entry-lacks']], said);
  }
  assert.deepEqual(rules(change('Response: a call every month, and no new discount', 'Response: none')), [0, []], 'to accept a risk is an answer');
  assert.deepEqual(rules(change('Last meeting: 2026-10-21', 'Last meeting: none')), [0, []]);
});
