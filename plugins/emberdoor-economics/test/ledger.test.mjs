/** M23: the ledger against the budget, cut-off and accruals, and the pointer to the late-payment rule. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = path.join(PLUGIN, 'test', 'fixtures', 'january-books');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
/** A copy of the invented books; `rows(id, change)` replaces the rows of one register. */
function books() {
  const root = path.join(tmp, `b${n += 1}`);
  fs.cpSync(FIXTURE, root, { recursive: true });
  const file = (id) => path.join(root, '.emberdoor', 'registers', `${id}.json`);
  const b = {
    root,
    rows(id, change) {
      const doc = JSON.parse(fs.readFileSync(file(id), 'utf8'));
      fs.writeFileSync(file(id), JSON.stringify({ ...doc, rows: change(doc.rows) }));
      return b;
    },
    put: (id, rows) => { fs.writeFileSync(file(id), JSON.stringify({ register: id, rows })); return b; },
    drop: (id) => { fs.rmSync(file(id)); return b; },
    config: (value) => { fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(value)); return b; },
    run(script, ...args) {
      const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', script), '--root', root, '--on', '2026-03-15', ...args, '--json'], { encoding: 'utf8', timeout: 30_000 });
      const report = JSON.parse(r.stdout);
      return { code: r.status, report, rules: report.findings.map((f) => f.rule), said: r.stdout };
    },
  };
  return b;
}
const set = (id, change) => (rows) => rows.map((r) => (r.id === id ? { ...r, ...change } : r));
const reconcile = (b, ...args) => b.run('reconcile-ledger-budget.mjs', ...args);
const cutoff = (b) => b.run('check-cutoff.mjs');

test('a report that shows what the ledger holds: 0, and spending more than planned is news, not a finding', () => {
  const r = reconcile(books(), '--period', '2026-01');
  assert.equal(r.code, 0, r.said);
  assert.match(r.said, /Tools: planned 200\.00 EUR, ledger 220\.50 EUR, 20\.50 EUR more than planned/);
});

test('a line whose ledger total is missing: 2, and never a zero', () => {
  const r = reconcile(books().rows('journal', (rows) => rows.filter((x) => x.entry !== '1')));
  assert.equal(r.code, 2);
  assert.match(r.said, /Rent: the ledger total is missing/);
  assert.equal(reconcile(books().drop('journal')).code, 2);
});

test('a total that is known to be zero can be said', () => {
  const b = books().rows('journal', (rows) => rows.filter((x) => x.entry !== '1')).rows('budget-lines', set('2026-01-rent', { reportedActual: '0.00', nothingBooked: true }));
  assert.equal(reconcile(b).code, 0);
  assert.deepEqual(reconcile(books().rows('budget-lines', set('2026-01-rent', { nothingBooked: true }))).rules, ['something-is-booked']);
});

test('a report that differs from the ledger: at the limit 0, one cent above 1, with no limit 2', () => {
  const cfg = (ledgerBudget) => ({ version: 1, accounting: { currency: 'EUR', decimals: 2 }, finance: { tolerances: { ledgerBudget } } });
  const off = (config) => reconcile(books().config(config).rows('budget-lines', set('2026-01-rent', { reportedActual: '790.00' })));
  assert.equal(off(cfg('10.00')).code, 0);
  assert.deepEqual(off(cfg('9.99')).rules, ['report-differs-from-ledger']);
  assert.equal(off(cfg(undefined)).code, 2);
  assert.equal(off(cfg('ten')).code, 2);
});

test('a cost in no budget line, an account in two, one that does not exist, and two kinds in one line: 1', () => {
  assert.deepEqual(reconcile(books().rows('budget-lines', (rows) => rows.filter((r) => r.line !== 'Rent'))).rules, ['cost-without-a-budget-line']);
  assert.ok(reconcile(books().rows('budget-lines', set('2026-01-rent', { accounts: ['5000', '5100'], reportedActual: '920.50' }))).rules.includes('account-in-two-lines'));
  assert.ok(reconcile(books().rows('budget-lines', set('2026-01-rent', { accounts: ['5999'] }))).rules.includes('account-not-in-chart'));
  assert.ok(reconcile(books().rows('budget-lines', set('2026-01-rent', { accounts: ['5000', '4000'] }))).rules.includes('accounts-of-two-kinds'));
});

test('the closing entry of the year does not bring a cost back to zero', () => {
  const closing = { id: '9-a', entry: '9', date: '2026-01-31', kind: 'closing', account: '5000', credit: '800.00', description: 'Close', document: 'documents/budget.txt', preparedBy: 'Ada Example', approvedBy: 'Bruno Example' };
  assert.equal(reconcile(books().rows('journal', (rows) => [...rows, closing])).code, 0);
});

test('a month nobody planned, no currency, or an unknown option: 2', () => {
  assert.equal(reconcile(books(), '--period', '2026-02').code, 2);
  assert.equal(reconcile(books().config({ version: 1 })).code, 2);
  assert.equal(reconcile(books(), '--perod', '2026-01').code, 2);
});

test('invoices in their months, with an accrual and an amount spread over a quarter: 0', () => {
  const r = cutoff(books());
  assert.equal(r.code, 0, r.said);
});

test('an invoice booked in the wrong month: 1, with both months named', () => {
  const r = cutoff(books().rows('journal', (rows) => rows.map((x) => (x.entry === '1' ? { ...x, date: '2026-02-05' } : x))));
  assert.equal(r.code, 1);
  assert.deepEqual(r.rules, ['wrong-period', 'nothing-in-its-month']);
  assert.match(r.report.findings[0].message, /800\.00 EUR is booked in 2026-02, and it belongs to 2026-01/);
});

test('the same for an invoice we sent', () => {
  const r = cutoff(books().rows('journal', (rows) => rows.map((x) => (x.entry === '3' ? { ...x, date: '2026-02-05' } : x))));
  assert.deepEqual(r.rules, ['wrong-period', 'nothing-in-its-month']);
});

test('work done and no accrual: 1; an accrual reversed in the next month passes', () => {
  assert.deepEqual(cutoff(books().rows('period-costs', set('hosting-01', { entries: [] }))).rules, ['nothing-in-its-month']);
  const line = (id, entry, account, side, date) => ({ id, entry, date, kind: 'manual', account, [side]: '120.50', description: 'Reversal', document: 'documents/hosting.txt', preparedBy: 'Ada Example', approvedBy: 'Bruno Example' });
  const reversed = books()
    .rows('journal', (rows) => [...rows.filter((r) => r.entry !== '6'), line('6-a', '6', '2100', 'debit', '2026-02-01'), line('6-b', '6', '5100', 'credit', '2026-02-01'), line('8-a', '8', '5100', 'debit', '2026-02-03'), line('8-b', '8', '2000', 'credit', '2026-02-03')])
    .rows('period-costs', set('hosting-01', { entries: ['2', '6', '8'] }));
  assert.equal(cutoff(reversed).code, 0);
});

test('an accrual nobody reversed is counted twice: 1', () => {
  const twice = books().rows('journal', (rows) => rows.map((r) => (r.id === '6-a' ? { ...r, account: '5100' } : r)));
  assert.deepEqual(cutoff(twice).rules, ['wrong-period', 'amount-differs']);
});

test('a small amount kept in one month needs a decision, and is shown', () => {
  const one = (more) => books().rows('journal', (rows) => rows.filter((r) => !['5', '7'].includes(r.entry)).map((r) => (r.id === '4-a' ? { ...r, account: '5200' } : r))).rows('period-costs', set('licence-q1', { entries: ['4'], ...more }));
  assert.deepEqual(cutoff(one({})).rules, ['nothing-in-its-month']);
  const r = cutoff(one({ inOneMonth: 'Bruno Example: below the amount we spread' }));
  assert.equal(r.code, 0, r.said);
  assert.match(r.said, /kept in one month by a decision/);
});

test('an entry that is not in the journal: 1; no list, or an empty one: 2', () => {
  assert.deepEqual(cutoff(books().rows('period-costs', set('rent-01', { entries: ['77'] }))).rules, ['entry-not-in-journal']);
  assert.equal(cutoff(books().drop('period-costs')).code, 2);
  assert.equal(cutoff(books().rows('period-costs', () => [])).code, 2);
});

test('late debts are listed with the rule and no rate, and lateness is no finding', () => {
  const debt = { id: 'studio', creditor: 'Example Studio', amount: 900, currency: 'EUR', due: '2026-02-13', document: 'documents/hosting.txt', state: 'open' };
  const r = books().put('creditors', [debt, { ...debt, id: 'later', due: '2026-04-30', document: 'documents/rent.txt' }]).run('late-payment-exposure.mjs');
  assert.equal(r.code, 0, r.said);
  assert.match(r.said, /studio: 900 EUR, due 2026-02-13, 30 days late/);
  assert.match(r.said, /without the necessity of a reminder/);
  assert.match(r.said, /No rate is given here/);
  assert.equal(books().run('late-payment-exposure.mjs').code, 2);
  assert.equal(books().put('creditors', [debt]).run('late-payment-exposure.mjs', '--on', '2028-01-01').code, 2);
});

test('the skill leaves accruals out for itself, and names the check of the plugin', () => {
  const skill = fs.readFileSync(path.join(PLUGIN, 'skills', 'budget-tracking', 'SKILL.md'), 'utf8');
  const out = skill.slice(skill.indexOf('deliberately does not cover'));
  assert.match(out, /Accruals and cut-off, in this skill\.\*\* The plugin does check them: `scripts\/check-cutoff\.mjs`/);
  assert.doesNotMatch(out, /not\s+accruals/);
  for (const [, script] of skill.matchAll(/scripts\/([a-z-]+\.mjs)/g)) assert.ok(fs.existsSync(path.join(PLUGIN, 'scripts', script)), script);
});

test('the cash-flow statement ties to the bank: every formula reads the lines it names', () => {
  const lines = fs.readFileSync(path.join(PLUGIN, 'skills', 'business-plan', 'references', 'templates', 'cash-flow-statement.csv'), 'utf8').split('\n');
  const at = (name) => lines.findIndex((l) => l.startsWith(`${name},`)) + 1;
  const holds = (name, formula) => assert.ok(lines[at(name) - 1].includes(`"=${formula}"`), `${name}: ${formula}`);
  holds('net cash from operating', `SUM(D${at('receipts from customers')}:D${at('other operating')})`);
  holds('net cash from investing', `SUM(D${at('equipment and software bought')}:D${at('assets sold')})`);
  holds('net cash from financing', `SUM(D${at('capital paid in')}:D${at('grants received')})`);
  holds('net change in cash', `D${at('net cash from operating')}+D${at('net cash from investing')}+D${at('net cash from financing')}`);
  holds('closing cash', `D${at('opening cash')}+D${at('net change in cash')}+D${at('effect of exchange rates')}`);
  holds('difference', `D${at('closing cash')}-D${at('closing balance the bank shows')}`);
});

test('12.000 is twelve thousand to some readers and twelve to others: it is refused, never read as 12', () => {
  for (const amount of ['12.000', '800.000']) assert.equal(reconcile(books().rows('budget-lines', set('2026-01-rent', { reportedActual: amount }))).code, 2, amount);
  assert.equal(reconcile(books().rows('journal', (rows) => rows.map((r) => (r.id === '1-a' ? { ...r, debit: '800.000' } : r)))).code, 2);
  for (const amount of ['1.200,00', '800 EUR', '800,00']) assert.notEqual(reconcile(books().rows('budget-lines', set('2026-01-rent', { reportedActual: amount }))).code, 0, amount);
});

test('an invoice whose months have not ended, with nothing booked, was not compared: 2, and beside others a note', () => {
  const later = { serviceFrom: '2027-01-01', serviceTo: '2027-01-31', entries: [] };
  assert.equal(cutoff(books().rows('period-costs', (rows) => [{ ...rows[0], ...later }])).code, 2);
  const r = cutoff(books().rows('period-costs', set('rent-01', later)));
  assert.equal(r.code, 0, r.said);
  assert.match(r.said, /3 invoices compared, 1 not yet/);
});

test('the answers name rows by their id, never a person, a party or a free text', () => {
  const late = { id: 'd1', creditor: 'Secret Creditor', amount: 900, currency: 'EUR', due: '2026-02-13', document: 'documents/hosting.txt', state: 'open' };
  const b = books().rows('period-costs', (rows) => rows.map((r) => ({ ...r, party: 'Secret Party', serviceFrom: '2025-12-01', inOneMonth: 'Secret Person decided' }))).put('creditors', [late]);
  for (const script of ['check-cutoff.mjs', 'late-payment-exposure.mjs']) assert.doesNotMatch(b.run(script).said, /Secret/, script);
});

test('income on an account that no budget line holds is said', () => {
  const r = reconcile(books().rows('budget-lines', (rows) => rows.filter((x) => !x.accounts.includes('4000'))));
  assert.equal(r.code, 0, r.said);
  assert.match(r.said, /2026-01 {2}account 4000: the ledger has income on it, and no budget line holds it/);
  assert.doesNotMatch(reconcile(books()).said, /has income on it/);
});

test('a credit note is entered with a minus sign, and compared', () => {
  const back = (net) => cutoff(books()
    .rows('journal', (rows) => rows.flatMap((x) => (x.entry === '1' ? [x, { ...x, id: `${x.id}-c`, entry: '91', debit: x.credit, credit: x.debit }] : [x])))
    .rows('period-costs', (rows) => [...rows, { ...rows[0], id: 'credit-note', net, entries: ['91'] }]));
  assert.equal(back('-800.00').code, 0, back('-800.00').said);
  assert.deepEqual(back('800.00').rules, ['amount-differs']);
});

test('a debt whose due day is no day is a finding, and is not counted as late', () => {
  const debt = { id: 'studio', creditor: 'Example Studio', amount: 900, currency: 'EUR', due: '13/02/2026', document: 'documents/hosting.txt', state: 'open' };
  const r = books().put('creditors', [debt]).run('late-payment-exposure.mjs');
  assert.equal(r.code, 1);
  assert.doesNotMatch(r.said, /NaN|No open debt in the list is past/);
  assert.match(r.said, /1 row has no usable due day, and was not compared/);
});

test('what was not researched is listed', () => {
  const { notYetResearched } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data', 'late-payment.json'), 'utf8'));
  for (const topic of ['COSO internal control', 'treasury practice']) assert.ok(notYetResearched.includes(topic), topic);
});
