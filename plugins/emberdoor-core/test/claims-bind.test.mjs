/** claims-bind (ROADMAP M113, REQ-CONS-STRAT-003): a number in a deliverable is tied to a graded claim. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/claims-bind.mjs', import.meta.url));
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bind-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const item = (kind, more) => ({ kind, ref: 'notes/a.md', date: '2026-11-01', excerpt: 'x', ...more });
const claim = (id, evidence, more) => ({ id, claim: 'x', evidence, ...more });
function check(text, claims, { on = '2026-12-31', name = 'deck.md' } = {}) {
  const dir = path.join(tmp, `case-${n += 1}`);
  fs.mkdirSync(path.join(dir, 'deliverables'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'notes'));
  fs.writeFileSync(path.join(dir, 'notes/a.md'), 'What we saw.\n');
  fs.writeFileSync(path.join(dir, 'notes/empty.md'), ' \n');
  if (text !== null) fs.writeFileSync(path.join(dir, 'deliverables', name), text);
  if (text !== null) fs.writeFileSync(path.join(dir, 'notes/copy.md'), text);
  if (claims) fs.writeFileSync(path.join(dir, 'claims.json'), typeof claims === 'string' ? claims : JSON.stringify({ claims }));
  const r = spawnSync(process.execPath, [SCRIPT, dir, '--on', on], { cwd: tmp, encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}

test('each number with a marker to a claim that was observed, told or intended is 0', () => {
  const r = check('Abandonment is 38% [[claim:C-1]].\n\n| Year | Users |\n|---|---|\n| 2026 | 4,310 users [[claim:C-2]] |\n', [claim('C-1', [item('observed')]), claim('C-2', [item('intent')])]);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /review/);
});

test('a number with no marker exits 1 with its file, its line and UNBOUND_NUMBER', () => {
  for (const text of ['# Market\n\nThe market is worth 4 billion.\n', '# Market\n\nIl mercato vale 4 miliardi.\n', '# Market\n\nIt costs 12.000 € a year.\n', '# Market\n\nWe have 300 customers.\n']) {
    const r = check(text, [claim('C-1', [item('observed')])]);
    assert.equal(r.code, 1, text);
    assert.match(r.text, /deliverables\/deck\.md:3 .*UNBOUND_NUMBER/);
  }
});

test('evidence made by a model, opinion, a day that has passed and a claim nobody wrote do not back a number', () => {
  const text = 'Growth is 12% [[claim:C-1]].';
  assert.match(check(text, [claim('C-1', [item('synthetic')])]).text, /SYNTHETIC_EVIDENCE/);
  assert.match(check(text, [claim('C-1', [item('observed')], { synthetic: true })]).text, /SYNTHETIC_EVIDENCE/);
  assert.match(check(text, [claim('C-1', [item('opinion')])]).text, /WEAK_EVIDENCE/);
  assert.match(check(text, [claim('C-1', [item('observed', { date: undefined })])]).text, /WEAK_EVIDENCE/, 'evidence with no day is not graded');
  assert.match(check(text, [claim('C-9', [item('observed')])]).text, /UNKNOWN_CLAIM/);
  const dated = [claim('C-1', [item('observed')], { expires: '2026-12-31' })];
  assert.equal(check(text, dated).code, 0, 'the last day still counts');
  const late = check(text, dated, { on: '2027-01-01' });
  assert.equal(late.code, 1);
  assert.match(late.text, /EVIDENCE_EXPIRED/);
});

test('with no number there is nothing to tie, and what cannot be read is 2', () => {
  assert.equal(check('Nothing here is counted.', null).code, 0);
  assert.equal(check('## 4.4 People\n\nText.\n', null).code, 0, 'the number of a chapter');
  assert.equal(check('## 300 customers in a year\n', null).code, 1);
  assert.equal(check('Growth is 12%.', null).code, 1, 'a number with no claims.json has no evidence');
  assert.equal(check(null, []).code, 2, 'no document');
  assert.equal(check('Growth is 12%.', '{').code, 2);
  assert.equal(check('Growth is 12%.', '{"claims":{}}').code, 2);
  assert.equal(check('x', null, { name: 'deck.pdf' }).code, 2, 'a file it cannot read is not a clean file');
  const none = spawnSync(process.execPath, [SCRIPT, path.join(tmp, 'nothing')], { encoding: 'utf8', timeout: 30_000 });
  assert.equal(none.status, 2);
});

test('a benchmark somebody remembered is not evidence, whatever is recorded beside it', () => {
  const text = 'The sector median is 12% [[claim:C-1]].';
  for (const source of ['recalled', 'From memory', { title: 'recalled' }]) {
    const r = check(text, [claim('C-1', [item('observed')], { source })]);
    assert.equal(r.code, 1);
    assert.match(r.text, /NO_SOURCE/);
  }
  assert.equal(check(text, [claim('C-1', [item('observed')], { source: { title: 'Memory prices 2026', url: 'https://example.com/m' } })]).code, 0);
});

test('the record of the evidence is a file that is there: a memory, a model, an address or nothing is not', () => {
  const text = 'The sector median is 12% [[claim:C-1]].';
  const go = (more) => check(text, [claim('C-1', [item('observed', more)])]);
  for (const ref of ['recalled', undefined, '', 'persona simulation, model output', 'https://example.com/report', 'sqlite3 a.db "select 1"', '../../secret.md', 'notes', 'notes/b.md', 3]) {
    const r = go({ ref });
    assert.equal(r.code, 1, String(ref));
    assert.match(r.text, /NO_SOURCE/);
  }
  for (const more of [{}, { ref: 'notes/a.md:3' }, { ref: 'notes/a.md#costs' }, { ref: 'https://example.com/report', record: 'notes/a.md' }]) assert.equal(go(more).code, 0, JSON.stringify(more));
  assert.match(go({ date: '2027-06-01' }).text, /WEAK_EVIDENCE/, 'a day that has not been');
  assert.match(check(text, [claim('C-1', [item('observed', { ref: 'recalled' }), item('opinion')])]).text, /NO_SOURCE/, 'the record of an opinion does not back the observation');
});

test('amounts in any currency need a claim, and a number of no known unit is never a clean answer', () => {
  for (const text of ['The market is AUD 4.000.000.', 'It costs 300 CAD.', 'Rates rose 50 basis points.']) assert.equal(check(text, []).code, 1, text);
  const r = check('We counted 412 vans.', []);
  assert.equal(r.code, 2);
  assert.match(r.text, /deck\.md:1: 412/);
});

test('an empty file, the list of claims and the document that states the number are no record of it', () => {
  const text = 'The sector median is 12% [[claim:C-1]].';
  const go = (ref) => check(text, [claim('C-1', [item('observed', { ref })])]);
  for (const ref of ['claims.json', 'deliverables/deck.md', './deliverables/../claims.json']) assert.match(go(ref).text, /NO_SOURCE/, ref);
  assert.equal(go('notes/a.md').code, 0);
  assert.match(go('notes/copy.md').text, /NO_SOURCE/, 'the deliverable under another name says nothing of its own');
  assert.match(go('notes/empty.md').text, /NO_SOURCE/);
});

test('a mark after the full stop belongs to the sentence before it', () => {
  assert.equal(check('The sector median is 12%. [[claim:C-1]] It grew.', [claim('C-1', [item('observed', { ref: 'notes/a.md' })])]).code, 0);
});
