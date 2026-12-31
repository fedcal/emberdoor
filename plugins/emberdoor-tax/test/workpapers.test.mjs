/** REQ-CONS-FIN-024: tax figures from the closed books, the check of a tax workpaper, and the records of a year (ROADMAP M123). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (plugin, ...parts) => path.join(PLUGIN, '..', plugin, ...parts);
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tax-papers-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
function project(from) {
  const root = path.join(tmp, `t${n += 1}`);
  fs.cpSync(from, root, { recursive: true });
  const node = (file, args) => { const r = spawnSync(process.execPath, [file, ...args], { cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root } }); return { code: r.status, all: r.stdout + r.stderr }; };
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  return {
    root, read,
    write: (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); },
    run: (script, ...args) => node(path.join(PLUGIN, 'scripts', script), [...args, '--root', root]),
    books: (script, ...args) => node(at('emberdoor-accounting', 'scripts', script), [...args, '--root', root]),
    core: (script, ...args) => node(at('emberdoor-core', 'scripts', script), args),
    rows(id, rows) { this.write(`.emberdoor/registers/${id}.json`, JSON.stringify({ register: id, rows })); },
    kept: () => (fs.existsSync(path.join(root, '.emberdoor/workpapers')) ? fs.readdirSync(path.join(root, '.emberdoor/workpapers')) : []),
  };
}
const paperIn = (r) => { const p = /workpaper: (\S+\.json)/.exec(r.all)?.[1]; assert.ok(p, r.all); return p; };

const source = { title: 'Example authority, rates', url: 'https://example.org/rates', checkedOn: '2026-02-01', expires: '2099-12-31' };
const FIGURES = [
  { id: 'sales', line: 'Sales', country: 'XX', period: '2026', accounts: ['4000'], closedPeriod: '2026-01', needsRate: true, rate: '10', rateSource: source, question: 'Is a sale to another country part of this?' },
  { id: 'costs', line: 'Rent and customers', country: 'XX', period: '2026', accounts: ['5000', '1100'], closedPeriod: '2026-01', needsRate: false },
  { id: 'paid', line: 'Paid in advance', country: 'XX', period: '2026', amount: '40.00', currency: 'EUR', document: 'documents/rent.txt', needsRate: false },
];
/** The invented month of the accounting plugin, sealed and closed. */
function closed(figures = FIGURES) {
  const p = project(at('emberdoor-accounting', 'test', 'fixtures', 'january'));
  assert.equal(p.books('seal-journal.mjs', 'entries', '--by', 'Ada Example').code, 0);
  const r = p.books('check-close.mjs', '2026-01', '--workpaper');
  assert.equal(r.code, 0, r.all);
  p.rows('tax-figures', figures);
  return p;
}
const edit = (list, id, more) => list.map((f) => (f.id === id ? { ...f, ...more } : f));

test('024.4: the figures come from the closed balance, and the workpaper asks for a professional review', () => {
  const p = closed();
  const r = p.run('tax-figures.mjs', '2026', '--workpaper', '--by', 'tax-compliance-preparer');
  assert.equal(r.code, 0, r.all);
  const doc = JSON.parse(p.read(paperIn(r)));
  assert.deepEqual([doc.professionalReview.required, doc.reliance, doc.professionalReview.reviewer], [true, 'prepared-for-professional-review', null]);
  const body = p.read(doc.body);
  assert.match(body, /\| Sales \| accounts 4000, closed 2026-01 \| -0\.30 \[computed:[0-9a-f]{12}\] \| 10 \[src:rate-sales\] \|/);
  assert.match(body, /\| Rent and customers \| accounts 5000, 1100, closed 2026-01 \| 120\.80 /);
  assert.match(body, /not tax advice; nothing here has been filed/i);
  for (const [script, ...more] of [['workpaper-verify.mjs'], ['claims-lint.mjs'], ['dated-values-check.mjs', '--on', '2026-12-31']]) { const c = p.core(script, paperIn(r), ...more); assert.equal(c.code, 0, `${script}: ${c.all}`); }
  const c = p.run('tax-workpaper-check.mjs', paperIn(r));
  assert.equal(c.code, 0, c.all);
});

test('an account named twice in one figure is a finding, and its balance is not counted twice', () => {
  const p = closed(edit(FIGURES, 'costs', { accounts: ['5000', '1100', ' 5000 '] }));
  const r = p.run('tax-figures.mjs', '2026', '--workpaper');
  assert.equal(r.code, 1, r.all);
  assert.match(r.all, /account-named-twice: it names .*5000/);
  assert.equal(p.kept().length, 1, 'only the close file');
});

test('an amount of a document in another currency, or in none, is asked about and never written as one of the books', () => {
  const other = closed(edit(FIGURES, 'paid', { amount: '1500.00', currency: 'USD' })).run('tax-figures.mjs', '2026', '--workpaper');
  assert.equal(other.code, 2, other.all);
  assert.match(other.all, /is in USD and the books are in EUR: nothing was converted/);
  const none = closed(edit(FIGURES, 'paid', { currency: undefined })).run('tax-figures.mjs', '2026', '--workpaper');
  assert.equal(none.code, 2, none.all);
  assert.match(none.all, /in which currency is the amount of "Paid in advance"/);
  assert.equal(closed(edit(FIGURES, 'paid', { amount: '40.005' })).run('tax-figures.mjs', '2026').code, 1);
});

test('after the closing entries of the year a balance of nothing is not the figure of the year', () => {
  const p = project(at('emberdoor-accounting', 'test', 'fixtures', 'january'));
  const reg = (name) => `.emberdoor/registers/${name}`;
  const line = (id, account, debit, credit) => `${id},4,2026-01-31,closing,${account},${debit},${credit},Close the year,documents/deed.txt,Ada Example,Bruno Example,\n`;
  p.write(reg('journal.csv'), `${p.read(reg('journal.csv')).trimEnd()}\n${line('4-a', '4000', '0.30', '')}${line('4-b', '5000', '', '120.50')}${line('4-c', '3000', '120.20', '')}`);
  p.write(reg('trial-balance.csv'), p.read(reg('trial-balance.csv')).replace('3000,,5000.00', '3000,,4879.80').replace('4000,,0.30', '4000,,0').replace('5000,120.50,', '5000,0,'));
  p.write(reg('account-reconciliations.json'), p.read(reg('account-reconciliations.json')).replace('"-5000.00"', '"-4879.80"'));
  assert.equal(p.books('seal-journal.mjs', 'entries', '--by', 'Ada Example').code, 0);
  const close = p.books('check-close.mjs', '2026-01', '--workpaper');
  assert.equal(close.code, 0, close.all);
  p.rows('tax-figures', FIGURES);
  const r = p.run('tax-figures.mjs', '2026', '--workpaper');
  assert.equal(r.code, 2, r.all);
  assert.match(r.all, /"Sales" would be the balance left after the closing entry 4, which emptied 4000/);
  assert.match(r.all, /"Rent and customers"/);
  p.rows('tax-figures', [{ ...FIGURES[1], accounts: ['1100'] }, FIGURES[2]]);
  assert.equal(p.run('tax-figures.mjs', '2026').code, 0, 'an account that no closing entry touched');
});

test('024.2: a figure from another trial balance than the closed one: 1', () => {
  const p = closed();
  const paper = paperIn(p.run('tax-figures.mjs', '2026', '--workpaper'));
  const doc = JSON.parse(p.read(paper));
  const old = doc.inputs.find((x) => x.path.endsWith('trial-balance.csv')).sha256;
  p.write(paper, p.read(paper).replaceAll(old, 'a'.repeat(64)));
  const r = p.run('tax-workpaper-check.mjs', paper);
  assert.equal(r.code, 1, r.all);
  assert.match(r.all, /not-the-closed-balance/);
});

test('024.2: a trial balance changed after the close is found before and after the workpaper', () => {
  const p = closed();
  const paper = paperIn(p.run('tax-figures.mjs', '2026', '--workpaper'));
  p.write('.emberdoor/registers/trial-balance.csv', p.read('.emberdoor/registers/trial-balance.csv').replace('4879.50', '4879.60'));
  assert.equal(p.run('tax-workpaper-check.mjs', paper).code, 1);
  const again = p.run('tax-figures.mjs', '2026', '--workpaper');
  assert.equal(again.code, 1);
  assert.match(again.all, /close-file-out-of-date/);
  assert.equal(p.kept().filter((f) => f.startsWith('tax-')).length, 1);
});

test('024.3: an empty rate with no table is 2, never 0; with a table for that country it is 1', () => {
  const p = closed(edit(FIGURES, 'sales', { rate: undefined, rateSource: undefined }));
  const none = p.run('tax-figures.mjs', '2026', '--workpaper');
  assert.equal(none.code, 2, none.all);
  assert.match(none.all, /which rate stands beside "Sales"/);
  assert.equal(p.kept().length, 1, 'only the close file');
  const rate = { id: 'xx', jurisdiction: 'xx', appliesTo: 'Sales', taxRate: '10', validFrom: '2026-01-01', source };
  p.rows('tax-rates', [rate]);
  assert.equal(p.run('tax-figures.mjs', '2026').code, 1);
  p.rows('tax-rates', [{ ...rate, jurisdiction: 'yy' }]);
  assert.equal(p.run('tax-figures.mjs', '2026').code, 2, 'the rate of another country is no answer');
});

test('024.3: the same in a workpaper somebody else wrote', () => {
  const p = closed();
  const paper = paperIn(p.run('tax-figures.mjs', '2026', '--workpaper'));
  const { body } = JSON.parse(p.read(paper));
  const whole = p.read(body);
  for (const cell of ['', '-', 'TBC', '?']) {
    p.write(body, whole.replace('10 [src:rate-sales]', cell));
    const r = p.run('tax-workpaper-check.mjs', paper);
    assert.equal(r.code, 2, `"${cell}": ${r.all}`);
  }
  p.write(body, `${whole}\nThis expense is deductible.\n`);
  assert.equal(p.run('tax-workpaper-check.mjs', paper).code, 1);
  p.write(body, whole);
  p.write(paper, p.read(paper).replace('prepared-for-professional-review', 'internal-use-only'));
  assert.equal(p.run('tax-workpaper-check.mjs', paper).code, 1);
  p.write('notes.json', '{"a": 1}');
  assert.equal(p.run('tax-workpaper-check.mjs', 'notes.json').code, 2);
});

test('024.3: an empty rate is never 0, whatever the heading over it is called', () => {
  const p = closed();
  const paper = paperIn(p.run('tax-figures.mjs', '2026', '--workpaper'));
  const { body } = JSON.parse(p.read(paper));
  const whole = p.read(body);
  for (const head of ['Rate %', 'Tax rate', 'VAT rate %', 'Applicable rate', '**Rate**', 'Aliquota %', 'Aliquota IVA', 'Taux', 'Steuersatz', 'Tipo impositivo', '%']) {
    const table = (cell) => `\n| Country | Figure | ${head} |\n|---|---|---|\n| XX | Sales | ${cell} |\n`;
    for (const cell of ['', '-', '\u2014', 'n/a', '...']) {
      p.write(body, whole + table(cell));
      const r = p.run('tax-workpaper-check.mjs', paper);
      assert.equal(r.code, 2, `"${head}" "${cell}": ${r.all}`);
    }
    p.write(body, whole + table('10'));
    assert.equal(p.run('tax-workpaper-check.mjs', paper).code, 0, head);
  }
  p.write(body, `${whole}\nFigure | Rate\n--- | ---\nSales |\n`);
  assert.equal(p.run('tax-workpaper-check.mjs', paper).code, 2, 'a table with no line at its sides');
  p.write(body, `${whole}\n| Figure | Reduced rate | Full rate |\n|---|---|---|\n| Sales | 10 | |\n`);
  assert.equal(p.run('tax-workpaper-check.mjs', paper).code, 2, 'the second of two rates');
});

test('no close file: 2; an account the balance does not have: 1; no figure for the year: 2', () => {
  const open = project(at('emberdoor-accounting', 'test', 'fixtures', 'january'));
  open.rows('tax-figures', FIGURES);
  const r = open.run('tax-figures.mjs', '2026');
  assert.equal(r.code, 2);
  assert.match(r.all, /no close file for 2026-01/);
  assert.equal(closed(edit(FIGURES, 'sales', { accounts: ['4100'] })).run('tax-figures.mjs', '2026').code, 1);
  assert.equal(closed().run('tax-figures.mjs', '2025').code, 2);
  assert.equal(closed(edit(FIGURES, 'paid', { document: undefined })).run('tax-figures.mjs', '2026').code, 1, 'an amount with no document');
});

const NEED = ['--folder', 'records', '--need', 'income,expenses,bank'];
const YEAR = path.join(PLUGIN, 'test', 'fixtures', 'sole-trader-year');
test('024.5: the index of a year lists every record with its hash, and no amount of tax', () => {
  const p = project(YEAR);
  const r = p.run('records-index.mjs', '2026', ...NEED, '--workpaper');
  assert.equal(r.code, 0, r.all);
  const doc = JSON.parse(p.read(paperIn(r)));
  const body = p.read(doc.body);
  const files = fs.readdirSync(path.join(p.root, 'records'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  assert.equal(doc.inputs.length, files.length);
  for (const { path: file, sha256 } of doc.inputs) assert.ok(body.includes(`| ${file} | ${sha256} |`), file);
  assert.equal(p.core('claims-lint.mjs', paperIn(r)).code, 0);
  assert.equal(p.run('tax-workpaper-check.mjs', paperIn(r)).code, 0);
  assert.doesNotMatch(body, /\d+[.,]\d{2}\b|tax due|to pay/i);
  p.write('records/income/invoice-3.txt', 'new');
  assert.match(paperIn(p.run('records-index.mjs', '2026', ...NEED, '--workpaper')), /records-2026-2\.json$/, 'a later record makes a new list');
});

test('a needed folder with nothing, or an empty file: 1; no folder, no file, a folder outside: 2', () => {
  const p = project(YEAR);
  assert.match(p.run('records-index.mjs', '2026', '--folder', 'records', '--need', 'income,insurance').all, /insurance {2}nothing-there/);
  p.write('records/bank/march.csv', '');
  assert.equal(p.run('records-index.mjs', '2026', ...NEED).code, 1);
  fs.mkdirSync(path.join(p.root, 'empty'));
  for (const folder of ['none', 'empty', '..', '.']) assert.equal(p.run('records-index.mjs', '2026', '--folder', folder).code, 2, folder);
  assert.equal(p.run('records-index.mjs', '2026').code, 2);
});

test('the loader of the kernel is one file, the same as in emberdoor-economics', () => {
  const at = (plugin) => fs.readFileSync(new URL(`../../${plugin}/lib/kernel-live.mjs`, import.meta.url), 'utf8');
  assert.equal(at('emberdoor-tax'), at('emberdoor-economics'));
});
