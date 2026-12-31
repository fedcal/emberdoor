/** workpaper.v1 (ROADMAP M113, REQ-CONS-FIN-004): prepared work, its files by fingerprint, and who reviewed it. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../lib/emberdoor.mjs';
import { noticesFor } from '../lib/reserved-acts.mjs';
import { fingerprint, keepWorkpaper, verifyWorkpaper, workpaperProblems } from '../lib/workpaper.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'workpaper-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const sha = (text) => createHash('sha256').update(text).digest('hex');
const put = (name, text) => { const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); return name; };
put('.emberdoor/config.json', '{}');
put('books/bank.csv', 'day,amount\n2026-11-30,100.00\n');
put('out/note.md', '# Note\n');

const SMALLEST = {
  schema: 'workpaper.v1', producedBy: 'ledger-preparer', id: 'bank-2026-11', engagement: null, department: 'emberdoor-accounting',
  title: 'Bank account, November 2026', period: '2026-11', preparedOn: '2026-12-02', intendedUsers: ['self'],
  inputs: [{ path: 'books/bank.csv', sha256: sha('day,amount\n2026-11-30,100.00\n') }],
  sources: [], body: 'out/note.md', computed: [], limitations: ['Only one account was read.'], reservedAct: null, reliance: 'internal-use-only',
  professionalReview: { required: false, reviewerRole: null, status: 'not-requested', reviewer: null, date: null, reviewerStatement: null },
};
const review = (more) => ({ ...SMALLEST.professionalReview, required: true, reviewerRole: 'a tax practitioner', ...more });
const problems = (doc) => [...validate(loadSchema('workpaper.v1', path.join(CORE, 'schemas')).schema, doc), ...workpaperProblems(doc)];
const wrong = (more, re) => assert.match(problems({ ...SMALLEST, ...more }).join('\n'), re);

test('one valid workpaper for each state of the professional review', () => {
  assert.deepEqual(problems(SMALLEST), [], 'the smallest one');
  const states = {
    'not-requested': review({}),
    requested: review({ status: 'requested' }),
    reviewed: review({ status: 'reviewed', reviewer: 'Ada Example', date: '2026-12-10', reviewerStatement: 'Checked against the bank statement.' }),
    rejected: review({ status: 'rejected', reviewer: 'Ada Example', date: '2026-12-10' }),
  };
  for (const [state, professionalReview] of Object.entries(states)) {
    const reliance = state === 'reviewed' ? 'reviewed-by-named-professional' : 'prepared-for-professional-review';
    assert.deepEqual(problems({ ...SMALLEST, reservedAct: 'tax-return-filing', reliance, professionalReview }), [], state);
  }
});

test('a reserved act, or a reader outside the project, needs a professional review', () => {
  wrong({ reservedAct: 'tax-return-filing' }, /professionalReview\/required: must be true.*tax-return-filing/);
  for (const who of ['counterparty', 'authority', 'public']) wrong({ intendedUsers: [who], reliance: 'prepared-for-professional-review' }, new RegExp(`required: must be true.*${who}`));
  wrong({ intendedUsers: ['authority'], professionalReview: review({}) }, /reliance: .*internal-use-only.*authority/);
  wrong({ reservedAct: 'something-else', professionalReview: review({}) }, /reservedAct: .*not an act of the register/);
  assert.deepEqual(problems({ ...SMALLEST, intendedUsers: ['professional-adviser'] }), []);
});

test('a review says who and when, and the words belong to somebody who has reviewed', () => {
  const says = (more, re, rest) => wrong({ ...rest, professionalReview: review(more) }, re);
  says({ status: 'reviewed', date: '2026-12-10' }, /reviewer: .*names no reviewer/);
  says({ status: 'reviewed', reviewer: 'Ada Example' }, /date: .*no day/);
  says({ status: 'rejected', date: '2026-12-10' }, /reviewer: .*names no reviewer/);
  says({ status: 'reviewed', reviewer: 'Claude', date: '2026-12-10' }, /reviewer: .*not the name of a person/);
  says({ status: 'reviewed', reviewer: 'Ledger Preparer', date: '2026-12-10' }, /reviewer: .*prepared this work/);
  says({ status: 'reviewed', reviewer: 'Ada Example', date: '2026-12-01' }, /date: .*before/);
  says({ status: 'requested', reviewerStatement: 'All good.' }, /reviewerStatement: .*nobody has reviewed/);
  says({ status: 'requested' }, /reliance: .*reviewed/, { reliance: 'reviewed-by-named-professional' });
  says({ reviewerRole: ' ' }, /reviewerRole: /);
});

test('a workpaper can be done again: inputs, paths inside the project, figures tied to an input', () => {
  wrong({ inputs: [] }, /inputs: needs at least 1/);
  wrong({ inputs: [{ path: '../secret.csv', sha256: 'a'.repeat(64) }] }, /inputs\/0\/path: .*inside the project/);
  wrong({ inputs: [SMALLEST.inputs[0], SMALLEST.inputs[0]] }, /inputs\/1\/path: .*twice/);
  wrong({ body: '/etc/passwd' }, /body: .*inside the project/);
  wrong({ computed: [{ label: 'Total', figure: '100.00', formula: 'sum of amount', inputSha256: 'b'.repeat(64) }] }, /computed\/0\/inputSha256: .*no input/);
  const source = { id: 's1', publisher: 'Agency', title: 'Rates', url: 'https://example.com/rates', retrieved: '2026-12-01', expires: '2027-12-01' };
  assert.deepEqual(problems({ ...SMALLEST, sources: [source] }), []);
  wrong({ sources: [source, source] }, /sources\/1\/id: .*twice/);
  wrong({ sources: [{ ...source, expires: '2026-11-01' }] }, /sources\/0\/expires: .*before/);
  wrong({ sources: [{ ...source, url: 'example' }] }, /sources\/0\/url/);
});

const verify = (...args) => {
  const r = spawnSync(process.execPath, [path.join(CORE, 'scripts', 'workpaper-verify.mjs'), ...args], { cwd: root, encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
};
const paper = (more, name = 'wp.json') => put(name, JSON.stringify({ ...SMALLEST, ...more }));

test('verify: 0 as prepared, 1 when a file changed or is gone, 2 when nothing could be read', () => {
  assert.equal(verify(paper({})).code, 0);
  put('books/other.csv', 'a');
  const changed = verify(paper({ inputs: [...SMALLEST.inputs, { path: 'books/other.csv', sha256: sha('b') }] }));
  assert.equal(changed.code, 1);
  assert.match(changed.text, /books\/other\.csv.*changed/);
  assert.doesNotMatch(changed.text, /bank\.csv/);
  assert.match(verify(paper({ inputs: [{ path: 'books/gone.csv', sha256: sha('b') }] })).text, /gone\.csv.*not there/);
  assert.equal(verify(paper({ body: 'out/none.md' })).code, 1);
  assert.equal(verify('none.json').code, 2);
  assert.equal(verify(put('bad.json', '{')).code, 2);
  assert.equal(verify(put('other.json', '{"schema":"risk.v1"}')).code, 2);
  assert.equal(verify().code, 2);
  assert.equal(verify('--nothing').code, 2);
});

test('verify: work that touches a reserved act carries the notice of that act, and no private word is printed', () => {
  const doc = { reservedAct: 'tax-return-filing', reliance: 'prepared-for-professional-review', professionalReview: review({ status: 'rejected', reviewer: 'Ada Example', date: '2026-12-10', reviewerStatement: 'The client owes 7,000.' }) };
  const bare = verify(paper(doc));
  assert.equal(bare.code, 1);
  assert.match(bare.text, /note\.md.*notice/);
  assert.doesNotMatch(bare.text, /Ada|7,000/);
  put('out/ok.md', `> **Notice.** ${noticesFor(['tax-return-filing'])[0]}\n\n# Note\n`);
  assert.equal(verify(paper({ ...doc, body: 'out/ok.md' })).code, 0);
  const future = verify(paper({ ...doc, body: 'out/ok.md', professionalReview: { ...doc.professionalReview, date: '2099-01-01' } }), '--on', '2026-12-31');
  assert.equal(future.code, 1);
  assert.match(future.text, /in the future/);
});

test('verify through a link out of the project does not read the file', { skip: process.platform === 'win32' }, () => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-out-'));
  fs.writeFileSync(path.join(outside, 'x.csv'), 'x');
  fs.symlinkSync(path.join(outside, 'x.csv'), path.join(root, 'books', 'link.csv'));
  const r = verify(paper({ inputs: [{ path: 'books/link.csv', sha256: sha('x') }] }));
  fs.rmSync(outside, { recursive: true, force: true });
  assert.equal(r.code, 1);
  assert.match(r.text, /link\.csv.*outside the project/);
});

test('keep: a good workpaper goes to a folder git keeps; a bad one, or a second one with that id, does not', () => {
  const kept = path.join(root, '.emberdoor', 'workpapers', 'bank-2026-11.json');
  assert.equal(verify(paper({ inputs: [] }), '--keep').code, 1);
  assert.equal(fs.existsSync(kept), false);
  assert.equal(verify(paper({}), '--keep').code, 0);
  assert.equal(JSON.parse(fs.readFileSync(kept, 'utf8')).id, 'bank-2026-11');
  assert.equal(verify(paper({}), '--keep').code, 0, 'the same one again changes nothing');
  const other = verify(paper({ title: 'Another' }), '--keep');
  assert.equal(other.code, 1);
  assert.match(other.text, /already/);
  assert.equal(JSON.parse(fs.readFileSync(kept, 'utf8')).title, SMALLEST.title);
  const fresh = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-git-'));
  const git = (...a) => spawnSync('git', a, { cwd: fresh, encoding: 'utf8' });
  git('init', '-q');
  spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'init'], { cwd: fresh, encoding: 'utf8' });
  assert.equal(git('check-ignore', '.emberdoor/workpapers/x.json').status, 1, 'not ignored');
  assert.equal(git('check-ignore', '.emberdoor/blackboard/x.json').status, 0, 'the question is asked right');
  fs.rmSync(fresh, { recursive: true, force: true });
});

test('inputs: prints the fingerprints to put in a workpaper', () => {
  const r = verify('--inputs', 'books/bank.csv');
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.text), SMALLEST.inputs);
  assert.equal(verify('--inputs', 'books/none.csv').code, 2);
});

test('work for an authority is not kept without a professional review, whatever the workpaper says of its readers', () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wp-eng-')));
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.emberdoor', 'engagements'), { recursive: true });
  const record = (intendedUsers) => fs.writeFileSync(path.join(root, '.emberdoor', 'engagements', 'eng-0001.json'), JSON.stringify({ schema: 'engagement.v1', producedBy: 'emberdoor', id: 'eng-0001', title: 'VAT', request: { text: 'x', decisionOwner: 'Ada Neri' }, status: 'proposed', departments: ['emberdoor-tax'], opened: '2026-12-01', intendedUsers }));
  fs.writeFileSync(path.join(root, 'in.csv'), 'a\n');
  fs.writeFileSync(path.join(root, 'body.md'), '# Body\n');
  const inputs = [{ path: 'in.csv', sha256: fingerprint(root, 'in.csv').sha256 }];
  const doc = { ...SMALLEST, engagement: 'eng-0001', inputs, body: 'body.md', intendedUsers: ['self'], reliance: 'internal-use-only' };
  const verify = (d) => verifyWorkpaper(d, { root, on: '2026-12-31' });
  record(['authority']);
  assert.match(verify(doc).findings.join(), /eng-0001 is for authority/);
  assert.throws(() => keepWorkpaper(root, doc), /eng-0001 is for authority/);
  record(['self']);
  assert.deepEqual(verify(doc), { findings: [], unmeasured: [] });
  assert.ok(keepWorkpaper(root, doc).file);
  assert.match(verify({ ...doc, engagement: 'eng-0009' }).unmeasured.join(), /eng-0009/);
});
