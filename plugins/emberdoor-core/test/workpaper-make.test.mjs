/** A department's figures become a workpaper that the shipped verifier accepts (ROADMAP M122, M123). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { makeWorkpaper } from '../lib/workpaper-make.mjs';

const VERIFY = fileURLToPath(new URL('../scripts/workpaper-verify.mjs', import.meta.url));
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
function project() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'paper-')));
  made.push(root);
  fs.mkdirSync(path.join(root, '.emberdoor'));
  fs.writeFileSync(path.join(root, 'bank.csv'), 'day,amount\n2026-11-30,10\n');
  return root;
}
const spec = (more) => ({ id: 'bank-2026-11', department: 'emberdoor-accounting', producedBy: 'ledger-preparer', title: 'Bank, November', period: '2026-11', text: '# Bank\n\nOne item is open.\n', inputs: ['bank.csv'], ...more });
const verify = (root, paper) => { const r = spawnSync(process.execPath, [VERIFY, paper], { cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root } }); return { code: r.status, text: r.stdout + r.stderr }; };
const read = (root, file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

test('work with no reserved act is internal, verifies, and is seen as old when its input changes', () => {
  const root = project();
  const r = makeWorkpaper(root, spec({ computed: [{ label: 'open items', figure: '1', formula: 'items with no entry', input: 'bank.csv' }] }));
  assert.equal(r.code, 0, JSON.stringify(r));
  const doc = read(root, r.paper);
  assert.deepEqual([doc.reliance, doc.professionalReview.required, doc.computed[0].inputSha256], ['internal-use-only', false, doc.inputs[0].sha256]);
  assert.equal(verify(root, r.paper).code, 0);
  fs.appendFileSync(path.join(root, 'bank.csv'), '2026-12-01,1\n');
  const old = verify(root, r.paper);
  assert.equal(old.code, 1);
  assert.match(old.text, /bank\.csv changed/);
});

test('work near a reserved act carries its notice and asks for that professional, and names no reviewer', () => {
  const root = project();
  const r = makeWorkpaper(root, spec({ reservedAct: 'tax-return-filing' }));
  const doc = read(root, r.paper);
  assert.equal(doc.reliance, 'prepared-for-professional-review');
  assert.deepEqual([doc.professionalReview.required, doc.professionalReview.status, doc.professionalReview.reviewer], [true, 'not-requested', null]);
  assert.ok(doc.professionalReview.reviewerRole);
  assert.match(fs.readFileSync(path.join(root, r.body), 'utf8'), /Notice/);
  assert.equal(verify(root, r.paper).code, 0);
});

test('a sentence that only a professional may say stops the work, and nothing is written', () => {
  const root = project();
  const r = makeWorkpaper(root, spec({ text: '# Cash\n\nThe company is insolvent.\n' }));
  assert.equal(r.code, 1);
  assert.match(r.findings[0], /insolvency-appointment/);
  assert.deepEqual(fs.readdirSync(path.join(root, '.emberdoor')), []);
});

test('an input that is not there is 2, and an outside reader with no profession named is 1', () => {
  const root = project();
  assert.equal(makeWorkpaper(root, spec({ inputs: ['bank.csv', 'gone.csv'] })).code, 2);
  const r = makeWorkpaper(root, spec({ intendedUsers: ['authority'] }));
  assert.equal(r.code, 1);
  assert.match(r.findings.join(), /reviewerRole/);
  assert.deepEqual(fs.readdirSync(path.join(root, '.emberdoor')), []);
});

test('the same work twice is one workpaper; other work gets the next id and changes nothing kept', () => {
  const root = project();
  const first = makeWorkpaper(root, spec());
  assert.equal(makeWorkpaper(root, spec()).id, first.id);
  const before = fs.readFileSync(path.join(root, first.paper), 'utf8');
  const second = makeWorkpaper(root, spec({ text: '# Bank\n\nNothing is open.\n' }));
  assert.equal(second.id, 'bank-2026-11-2');
  assert.equal(fs.readFileSync(path.join(root, first.paper), 'utf8'), before);
  assert.equal(verify(root, second.paper).code, 0);
});
