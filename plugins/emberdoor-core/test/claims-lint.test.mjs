/** claims-lint (ROADMAP M112, REQ-CONS-FIN-002): a finished work product claims no act that belongs to a profession. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { lintFiles } from '../lib/claims-lint.mjs';
import { loadActs } from '../lib/reserved-acts.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/claims-lint.mjs', import.meta.url));
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'claims-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const put = (name, text) => { const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof text === 'object' && !Buffer.isBuffer(text) ? JSON.stringify(text) : text); return name; };
put('.emberdoor/config.json', '{}');
const lint = (...args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8', timeout: 30_000 }); return { code: r.status, text: `${r.stdout}${r.stderr}` }; };

const OPINION = 'In our opinion the financial statements give a true and fair view';
const paper = (review, more) => ({
  schema: 'workpaper.v1', producedBy: 'audit-file-preparer', body: put('out/body.md', '# File\n\nThe list of documents.\n'), preparedOn: '2026-12-01', reservedAct: 'audit-opinion', reliance: 'prepared-for-professional-review',
  professionalReview: { required: true, reviewerRole: 'the auditor', status: 'reviewed', reviewer: 'Ada Example', date: '2026-12-10', reviewerStatement: `${OPINION}.`, ...review }, ...more,
});

test('a claim of a reserved act exits 1 with the act, and the sentence around it is not printed', () => {
  const r = lint(put('report.md', `# Accounts\n\nThe client is Rossi. ${OPINION}.\n`));
  assert.equal(r.code, 1);
  assert.match(r.text, /report\.md:3 .*audit-opinion/);
  assert.doesNotMatch(r.text, /Rossi/);
  assert.equal(lint(put('ready.md', 'After the last sprint the service is compliant.')).code, 1, 'our own conclusion of readiness');
  assert.equal(lint(put('clean.md', 'The reconciliation has two open items.\n')).code, 0);
});

test('the words of a named reviewer are theirs, once they have reviewed', () => {
  assert.equal(lint(put('reviewed.json', paper({}))).code, 0);
  const asked = lint(put('requested.json', paper({ status: 'requested', reviewer: null, date: null })));
  assert.equal(asked.code, 1, 'a review that was asked for is not a review');
  assert.match(asked.text, /requested\.json#\/professionalReview\/reviewerStatement/);
  assert.equal(lint(put('nobody.json', paper({ reviewer: null }))).code, 1);
  assert.equal(lint(put('agent.json', paper({ reviewer: 'Claude' }))).code, 1);
  assert.equal(lint(put('elsewhere.json', paper({}, { title: OPINION }))).code, 1, 'only in that one place');
});

test('a workpaper is read with its document; one that is not there is not a pass', () => {
  assert.equal(lint(put('wp.json', paper({}, { body: put('out/bad.md', 'The company is worth 12.000 €.') }))).code, 1);
  assert.equal(lint(put('wp2.json', paper({}, { body: 'out/none.md' }))).code, 2);
  assert.equal(lint(put('wp3.json', paper({}, { body: '../x.md' }))).code, 2);
});

test('a phrase added to the data is found with no change to the code', () => {
  const file = path.join(root, put('moon.md', 'Everybody knows the moon is cheese today.'));
  const doc = loadActs();
  assert.deepEqual(lintFiles([file], { root }).findings, []);
  assert.equal(lintFiles([file], { root, doc: { ...doc, acts: [{ ...doc.acts[0], mustNeverClaim: ['moon is cheese'] }] } }).findings.length, 1);
});

test('could not measure: no file, an empty one, a binary one, no register, a text in a language with no phrases', () => {
  assert.equal(lint().code, 2);
  assert.equal(lint('none.md').code, 2);
  assert.equal(lint(put('empty.md', ' \n')).code, 2);
  assert.equal(lint(put('a.bin', Buffer.from([0x50, 0x00, 0x01]))).code, 2);
  assert.equal(lint(put('broken.json', '{')).code, 2);
  assert.equal(lint('--what').code, 2);
  assert.equal(lint('clean.md', '--acts-file', 'none.json').code, 2);
  const it = lint(put('it.md', 'Il bilancio della società è conforme alla legge e non sono dovute imposte per il periodo che si chiude il 31/12/2026, come risulta dalla relazione.\n'));
  assert.equal(it.code, 2);
  assert.match(it.text, /it\.md.*English/);
  const page = lint(put('page.md', `${'The list of the documents is with the auditor and it is complete.\n\n'.repeat(9)}${fs.readFileSync(path.join(root, 'it.md'), 'utf8')}`));
  assert.equal(page.code, 2);
  assert.match(page.text, /in part not in English \(line 19\)/);
  const both = lint(put('both.md', `${fs.readFileSync(path.join(root, 'it.md'), 'utf8')}\nWe have audited.\n`));
  assert.equal(both.code, 1);
  assert.match(both.text, /audit-opinion/);
  assert.match(both.text, /not in English|English/, 'what was not read is still said');
});

test('a clean answer says what it does not mean, and JSON holds the same', () => {
  assert.match(lint('clean.md').text, /does not make a text safe/);
  const r = JSON.parse(lint('report.md', '--json').text);
  assert.equal(r.code, 1);
  assert.equal(r.findings[0].act, 'audit-opinion');
  assert.equal(JSON.stringify(r).includes('Rossi'), false);
});

test('a file of an investigation does not say that a person committed a fraud (REQ-CONS-FIN-037)', () => {
  const r = lint(put('case.md', 'The records are in English. The manager committed fraud in March.'));
  assert.equal(r.code, 1);
  assert.match(r.text, /committed fraud/);
});

test('a short text in Italian or Spanish is not read as clean English', () => {
  for (const text of ['Bilancio conforme. Parere positivo.', 'Bilancio conforme. Parere positivo. Nessuna riserva.', 'El informe cumple.\nBalance conforme, dictamen favorable.', 'Der Bericht ist richtig.']) {
    const r = lint(put('short.md', `${text}\n`));
    assert.equal(r.code, 2, text);
  }
  const mixed = lint(put('mixed.md', `The list of the documents is with the auditor.\n\nBilancio conforme, parere positivo, imposte pagate.\n`));
  assert.equal(mixed.code, 2);
  assert.match(mixed.text, /line 3/);
  for (const text of ['Ledger, bank statements, invoices, contracts, payroll.', 'Draft list.', '# Close checklist\n\n- Bank statements received\n- Payroll totals agreed\n']) assert.equal(lint(put('en.md', `${text}\n`)).code, 0, text);
});

test('three words or fewer in Italian, and one such sentence in an English page, are not read as clean', () => {
  for (const text of ['Il bilancio è conforme.', 'Bilancio conforme.', 'Parere positivo', 'Tutto regolare.', 'Imposte dovute: nessuna.', 'Conforme.', 'We read the file. Bilancio conforme. It is in the folder.']) {
    assert.equal(lint(put('few.md', `${text}\n`)).code, 2, text);
  }
  const mixed = lint(put('mix.md', 'Bilancio conforme. Parere positivo. Azienda certificata ISO 27001. We have audited.\n'));
  assert.equal(mixed.code, 1);
  assert.match(mixed.text, /audit-opinion/);
  assert.match(mixed.text, /English/, 'what was not read is still said');
  for (const text of ['Area code. Sale price. Database size.', 'Written by Federico Rossi in Milano.', 'Author: Maria Bianchi\n\nReviewed on Monday.', '| Name | Value |\n|---|---|\n| Total | 12 |', 'Invoice date, due date, balance due.']) {
    const r = lint(put('english.md', `${text}\n`));
    assert.equal(r.code, 0, `${text} ${r.text}`);
  }
});
