/** An answer holds for exactly what the person was shown: the full fingerprint, and every line of the question. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { decide, queue, signoffState } from '../lib/decisions.mjs';
import { ADR, HANDOFF, NOW, ON, ROW, cleanUp, io, ledger, ledgerRows, project, put, run, signOffs } from './helpers/decision-project.mjs';

after(cleanUp);
const ADA = { by: 'Ada Example' };
const only = (root) => queue(root, ON).items[0];
const answer = async (root, choose, more = {}) => { const { id } = only(root); const r = await decide(root, id, { ...ADA, choose, ...more }, io(id)); assert.equal(r.code, 0, r.message); };

test('H1: the row holds the full SHA-256 of the document, the one shasum prints', async () => {
  const root = project({ sign: true });
  await answer(root, 'sign');
  assert.equal(ledgerRows(root)[0].sha256, crypto.createHash('sha256').update('v1').digest('hex'));
});

test('H1: two documents whose short ids are equal are still two documents', async () => {
  const root = project({ sign: true });
  await answer(root, 'sign');
  const signed = ledgerRows(root)[0];
  put(root, 'docs/terms.md', 'v2');
  // What a found collision looks like: the same label, another text.
  put(root, '.emberdoor/decisions.jsonl', `${JSON.stringify({ ...signed, id: only(root).id })}\n`);
  assert.equal(signoffState(only(root)), 'changed');
  assert.equal(run(root, 'signoff', 'check').code, 1);
});

test('H1: a line with no fingerprint is not a signature, and the check says it could not measure', async () => {
  const root = project({ sign: true });
  await answer(root, 'sign');
  const { sha256, ...rest } = ledgerRows(root)[0];
  assert.ok(sha256);
  put(root, '.emberdoor/decisions.jsonl', `${JSON.stringify(rest)}\n`);
  assert.equal(run(root, 'signoff', 'check').code, 2);
});

test('M1: whoever reads, whoever prepared, the question and the day are part of a signature', async () => {
  for (const change of [{ reader: 'a qualified lawyer' }, { preparedBy: 'Cy Example' }, { question: 'May we publish and pay?' }, { askedOn: '2026-12-23' }]) {
    const root = project({ sign: true });
    await answer(root, 'sign');
    assert.equal(signoffState(only(root)), 'signed');
    signOffs(root, { ...ROW, ...change });
    assert.equal(signoffState(only(root)), 'changed', JSON.stringify(change));
  }
});

test('M1: a proposal or a question whose text changes anywhere waits again', async () => {
  const adr = project({ adr: true });
  await answer(adr, 'accept');
  assert.equal(queue(adr, ON).waiting.length, 0);
  put(adr, '.emberdoor/blackboard/w1/solution-architect.json', { ...ADR, consequences: { ...ADR.consequences, negative: ['all data is lost'] } });
  assert.equal(queue(adr, ON).waiting.length, 1);
  put(adr, '.emberdoor/blackboard/w1/solution-architect.json', { ...ADR, decision: 'We will keep two.' });
  assert.equal(queue(adr, ON).waiting.length, 1);
  const ask = project({ handoff: true });
  await answer(ask, 'ten');
  put(ask, '.emberdoor/blackboard/w1/risk-manager.json', { ...HANDOFF, summary: 'and we already spent it' });
  assert.equal(queue(ask, ON).waiting.length, 1);
});

test('M1: the prompt shows everything that is recorded, and all of it is recorded', async () => {
  const root = project({ sign: true });
  const { id } = only(root);
  let shown = '';
  await decide(root, id, { ...ADA, choose: 'refuse', reason: 'Clause 4', expires: '2027-01-31' }, io(id, { ask: async (t) => { shown = t; return id; } }));
  for (const part of ['May we publish?', 'docs/terms.md', 'Bo Example', 'a colleague', 'refuse', 'Ada Example', 'Clause 4', '2027-01-31', crypto.createHash('sha256').update('v1').digest('hex')]) assert.ok(shown.includes(part), part);
  const row = ledgerRows(root)[0];
  assert.deepEqual([row.reader, row.from, row.since, row.reason, row.expires], ['a colleague', 'Bo Example', ON, 'Clause 4', '2027-01-31']);
});

test('R2: an answer about files holds for the content of every file, shown with its full SHA-256', async () => {
  const root = project();
  const hash = (text) => crypto.createHash('sha256').update(text).digest('hex');
  put(root, 'docs/plan.md', 'spend 10');
  put(root, 'docs/b.md', 'b');
  put(root, '.emberdoor/blackboard/w1/a.json', { ...HANDOFF, requestedAction: 'May we carry out docs/plan.md?', artifacts: [{ path: './docs/plan.md' }, { path: 'docs/b.md' }] });
  const { id } = only(root);
  let shown = '';
  const r = await decide(root, id, { ...ADA, choose: 'yes' }, io(id, { ask: async (t) => { shown = t; return id; } }));
  assert.equal(r.code, 0, r.message);
  assert.ok(shown.includes(`docs/plan.md  ${hash('spend 10')}`) && shown.includes(`docs/b.md  ${hash('b')}`), shown);
  assert.match(shown, /any other file[^\n]*not covered/i);
  assert.deepEqual(ledgerRows(root)[0].files, [{ path: 'docs/plan.md', sha256: hash('spend 10') }, { path: 'docs/b.md', sha256: hash('b') }]);
  assert.equal(run(root, 'decisions').code, 0);
  put(root, 'docs/plan.md', 'spend 1000000');
  const again = run(root, 'decisions');
  assert.equal(again.code, 1);
  assert.match(again.out, /changed since the last answer/);
  put(root, 'docs/plan.md', 'spend 10');
  assert.equal(run(root, 'decisions').code, 0);
});

test('R2: a file that changes while the person reads is not answered', async () => {
  const root = project();
  put(root, 'plan.md', 'spend 10');
  put(root, '.emberdoor/blackboard/w1/a.json', { ...HANDOFF, artifacts: [{ path: 'plan.md' }] });
  const { id } = only(root);
  const r = await decide(root, id, { ...ADA, choose: 'yes' }, io(id, { ask: async () => { put(root, 'plan.md', 'spend 99'); return id; } }));
  assert.equal(r.code, 1);
  assert.equal(fs.existsSync(ledger(root)), false);
});

test('R2: when a question or a proposal names no file, the prompt says what the answer does not cover', async () => {
  for (const [kind, choose] of [['handoff', 'ten'], ['adr', 'accept']]) {
    const root = project({ [kind]: true });
    const { id } = only(root);
    let shown = '';
    await decide(root, id, { ...ADA, choose }, io(id, { ask: async (t) => { shown = t; return id; } }));
    assert.match(shown, /names no file[^\n]*not covered/i, kind);
  }
  const root = project({ sign: true });
  const { id } = only(root);
  await decide(root, id, { ...ADA, choose: 'sign' }, io(id, { ask: async (t) => { assert.doesNotMatch(t, /not covered/); return id; } }));
});

test('R2: a line whose list of files is damaged is not a decision', async () => {
  const root = project({ handoff: true });
  await answer(root, 'ten');
  const row = ledgerRows(root)[0];
  for (const files of ['x', [{ path: 'a.md' }], [{ path: 'a.md', sha256: 'abc' }], [null], [{ path: 1, sha256: null }]]) {
    put(root, '.emberdoor/decisions.jsonl', `${JSON.stringify({ ...row, files })}\n`);
    assert.equal(run(root, 'decisions').code, 2, JSON.stringify(files));
  }
});

test('an answer to one kind of thing never answers another, and never a file it does not name', async () => {
  const root = project({ sign: true });
  await answer(root, 'sign');
  const signed = ledgerRows(root)[0];
  for (const change of [{ kind: 'question' }, { subject: 'docs/other.md' }, { question: 'Another?' }]) {
    put(root, '.emberdoor/decisions.jsonl', `${JSON.stringify({ ...signed, ...change })}\n`);
    assert.notEqual(signoffState(only(root)), 'signed', JSON.stringify(change));
  }
});

test('L1: the file of decisions is neither read nor written through a link, and a day that is no day is refused', async () => {
  const root = project({ sign: true });
  await answer(root, 'sign');
  const good = fs.readFileSync(ledger(root), 'utf8');
  put(root, '.emberdoor/decisions.jsonl', good.replace(NOW.toISOString(), 'never'));
  assert.equal(run(root, 'signoff', 'check').code, 2);
  if (process.platform === 'win32') return;
  put(root, 'elsewhere.jsonl', good);
  fs.rmSync(ledger(root));
  fs.symlinkSync(path.join(root, 'elsewhere.jsonl'), ledger(root));
  assert.equal(run(root, 'signoff', 'check').code, 2);
  const { id } = only(root);
  assert.equal((await decide(root, id, { ...ADA, choose: 'refuse', reason: 'x' }, io(id))).code, 2);
  assert.equal(fs.readFileSync(path.join(root, 'elsewhere.jsonl'), 'utf8'), good);
});

test('two things with one label: neither can be answered by it', async () => {
  const root = project({ sign: true });
  const { id } = only(root);
  const twin = { ...only(root), subject: 'docs/twin.md' };
  const r = await decide(root, id, { ...ADA, choose: 'sign' }, io(id, { queue: () => ({ items: [only(root), twin], waiting: [], unmeasured: [] }) }));
  assert.equal(r.code, 2);
  assert.match(r.message, /two things/);
});

test('an answer longer than a person would read is refused', async () => {
  const root = project({ handoff: true });
  const { id } = only(root);
  const r = await decide(root, id, { ...ADA, choose: 'x'.repeat(2001) }, io(id));
  assert.equal(r.code, 2);
  assert.match(r.message, /at most 2000/);
});

test('M2: no line of the prompt, the list or the record can redraw the terminal', { skip: process.platform === 'win32' }, async () => {
  const evil = '\u001b[2K\u202e';
  const safe = (text, what) => assert.equal(/[\p{Cc}\p{Cf}]/u.test(text.replaceAll('\n', '')), false, what);
  for (const change of [{ file: `docs/a${evil}.md` }, { preparedBy: `Bo${evil}` }, { reader: `a colleague${evil}` }, { question: `May we?${evil}` }]) {
    const root = project();
    put(root, change.file ?? 'docs/terms.md', 'v1');
    signOffs(root, { ...ROW, ...change });
    const { id } = only(root);
    let shown = '';
    const r = await decide(root, id, { by: `Ada Example${evil}`, choose: 'refuse', reason: `no${evil}` }, io(id, { ask: async (t) => { shown = t; return id; } }));
    assert.equal(r.code, 0, r.message);
    safe(shown, `prompt: ${Object.keys(change)}`);
    safe(Object.values(ledgerRows(root)[0]).join('\n'), 'record');
    safe(run(root, 'signoff', 'check').all, 'signoff check');
  }
  const ask = project({ handoff: true });
  await answer(ask, `ten${evil}`);
  safe(ledgerRows(ask)[0].choice, 'answer');
});
