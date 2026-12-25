// An answer that a person gave in the app: a file of the record that the engine reads as a fact (docs/adr/0013, sections 3 and 4).
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';

import { replay } from '../lib/advance.mjs';
import { approvalFrom, trialsOf } from '../lib/answers.mjs';
import { readLedger } from '../lib/ledger.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { PASSING, at, person, releaseFacts, sha } from './fixtures/history.mjs';
import { analysed, digest } from './fixtures/analysis.mjs';

const MANUAL = tenant((t) => { t.environments[1].approval = 'manual'; });
const trial = (more = {}, subject = {}) => ({
  schema: 'approval.v1', subject: { kind: 'trial', id: 'r-7', version: 1, commit: sha('merge'), ...subject },
  answer: 'yes', by: person('1001'), ownWork: false, at: at(120), enforcement: 'stated', ...more,
});
const file = (value) => ({ mode: '100644', bytes: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)) });
const readAll = (entries) => readLedger(new Map(entries.map(([name, v]) => [name, file(v)])), { tenant: 'orders', kernel });
const facts = (keep = () => false) => releaseFacts((f) => { f.decisions = f.decisions.filter(keep); });
const run = (answers, { base = facts(), t = MANUAL, now = at(600) } = {}) => {
  const read = readAll(answers.map((a, i) => [`decisions/r-7/${i + 1}.json`, a]));
  const found = trialsOf(read.answers.get('r-7'), { facts: base, tenant: t, now });
  const seen = { ...base, decisions: [...base.decisions, ...found.decisions] };
  return { path: replay({ kind: 'release', id: 'r-7', tenant: t, facts: seen, seams: PASSING }), notCounted: found.notCounted };
};
const last = (r) => r.path.at(-1).to;

describe('the answer of a trial', () => {
  test('is a place of the record, and a file there that is no answer is no problem of the record', () => {
    const read = readAll([['decisions/r-7/1.json', trial()], ['decisions/r-7/2.json', 'not JSON'], ['decisions/r-7/3.json', trial({ enforcement: 'enforced' })], ['decisions/r-7/4.json', trial({}, { commit: undefined })]]);
    assert.deepEqual(read.problems, []);
    assert.deepEqual(read.answers.get('r-7').map((a) => Boolean(a.approval)), [true, false, false, false]);
    assert.equal(readAll([['decisions/r-7/deep/1.json', trial()]]).problems.length, 1);
  });

  test('a yes of a listed person accepts the release, stated', () => {
    const r = run([trial()]);
    const accepted = r.path.find((s) => s.to === 'accepted');
    assert.deepEqual(accepted.evidence, [{ kind: 'decision', ref: 'decision/r-7/1', status: 'accepted', environment: 'acceptance', enforcement: 'stated', account: person('1001') }]);
    assert.deepEqual(r.notCounted, []);
  });

  test('never opens production, whoever gives it and however often', () => {
    const everybody = tenant((t) => { for (const e of t.environments) Object.assign(e, { approval: 'manual', approvers: [person('1001'), person('1002')] }); });
    const base = facts();
    base.deployments = base.deployments.filter((d) => d.environment !== 'production');
    const many = [trial(), trial({ by: person('1002'), at: at(121) }), trial({ by: person('1002'), at: at(145) }, { version: 2 })];
    assert.equal(last(run(many, { base, t: everybody })), 'awaiting_approval', 'also with a promotion rule that passes');
    assert.equal(last(run(many, { base })), 'awaiting_approval');
    assert.equal(last(run(many, { base: facts((d) => d.kind === 'approved') })), 'live', 'the approval of the platform is what opens it');
  });

  const waits = (name, code, answer, options) => test(name, () => {
    const r = run([answer], options);
    assert.deepEqual([last(r), r.notCounted.map((n) => n.code)], ['in_acceptance', [code]]);
  });
  waits('of somebody who is not listed does not count', 'not-listed', trial({ by: person('1009') }));
  waits('does not count where the platform holds the acceptance', 'held-by-platform', trial(), { t: tenant() });
  waits('about another commit does not count', 'another-version', trial({}, { commit: sha('else') }));
  waits('about another release does not count', 'not-an-answer', trial({}, { id: 'r-8' }));
  waits('about an analysis does not count', 'not-an-answer', trial({}, { kind: 'analysis', document: digest('a'), task: digest('b'), commit: undefined }));
  waits('dated ahead of the clock does not count yet', 'not-yet', trial({ at: at(620) }));

  test('a yes that was taken back does not count, and another person can still give one', () => {
    const back = trial({ answer: 'withdrawn', at: at(121) });
    const two = tenant((t) => { Object.assign(t.environments[1], { approval: 'manual', approvers: [person('1001'), person('1003')] }); });
    const r = run([trial(), back]);
    assert.deepEqual([last(r), r.path.map((s) => s.to).includes('awaiting_approval')], ['awaiting_approval', true], 'what was recorded in between stays');
    const base = facts((d) => d.kind === 'approved');
    assert.equal(last(run([trial(), back], { base })), 'awaiting_approval', 'and production does not open on it');
    assert.equal(last(run([trial(), back, trial({ by: person('1003'), at: at(122) })], { base, t: two })), 'live');
  });

  test('a no closes the version, whoever gives it, also after a yes and dated before the cut', () => {
    for (const no of [trial({ answer: 'no', by: person('1009') }), trial({ answer: 'no', at: at(130) }), trial({ answer: 'no', at: at(1) })]) assert.equal(last(run([trial({ at: at(125) }), no])), 'rejected');
  });

  test('with several environments of acceptance nobody can say which one was tried, so only a no counts', () => {
    const two = tenant((t) => { t.environments[1].approval = 'manual'; t.environments.push({ ...t.environments[1], id: 'acceptance-two', order: 4 }); });
    assert.deepEqual(run([trial()], { t: two }).notCounted.map((n) => n.code), ['place-not-known']);
    assert.equal(last(run([trial({ answer: 'no' })], { t: two })), 'rejected');
  });
});

describe('the answer to an analysis, for an adapter', () => {
  const given = { schema: 'approval.v1', subject: { kind: 'analysis', id: 'ORD-142', version: 2, document: digest('v2'), task: digest('text') }, answer: 'yes', by: person('2002'), ownWork: false, at: at(7), enforcement: 'stated' };
  const from = (value, more = {}) => approvalFrom({ number: 1, text: JSON.stringify(value), task: 'ORD-142', kernel, now: at(600), ...more });
  test('becomes the fact that the rules read', () => assert.deepEqual(from(given).fact, analysed().approvals[0]));
  test('is none when the file is not an approval of this task', () => {
    for (const wrong of [{ ...given, extra: 1 }, { ...given, subject: { ...given.subject, id: 'ORD-1' } }, { ...given, by: person('a-login') }, { ...given, enforcement: 'enforced' }]) assert.equal(from(wrong).fact, null);
    assert.equal(from({ ...given, at: at(620) }).fact, null, 'a yes from the future waits for its time');
    assert.equal(from({ ...given, at: at(620), answer: 'no' }).fact.answer, 'no');
    assert.equal(approvalFrom({ number: 1, text: '{', task: 'ORD-142', kernel }).fact, null);
  });
});

describe('a whole run', () => {
  after(cleanTemps);
  test('reconcile reads the answers from the record, keeps them, and says which do not count', async () => {
    const p = await platform({ tenant: MANUAL, releases: { 'r-7': facts() } });
    try {
      const root = p.clone();
      assert.equal((await reconcile(p.ctx(root), { release: 'r-7' })).subjects[0].state, 'in_acceptance');
      const app = p.clone();
      git(app, ['fetch', '-q', 'origin', 'emberdoor/delivery']);
      git(app, ['switch', '-q', '-c', 'record', 'FETCH_HEAD']);
      const { default: fs } = await import('node:fs');
      fs.mkdirSync(`${app}/decisions/r-7`, { recursive: true });
      fs.writeFileSync(`${app}/decisions/r-7/1.json`, JSON.stringify(trial({ reason: 'it does what we asked' })));
      fs.writeFileSync(`${app}/decisions/r-7/2.json`, JSON.stringify(trial({ by: person('1009') })));
      git(app, ['add', '-A']);
      git(app, ['commit', '-q', '-m', 'answer']);
      git(app, ['push', '-q', p.remote, 'record:emberdoor/delivery']);
      const r = await reconcile(p.ctx(root), { release: 'r-7' });
      const [release] = r.subjects;
      assert.deepEqual([r.exitCode, release.state, release.enforcement], [0, 'awaiting_approval', 'stated'], JSON.stringify(r));
      assert.deepEqual(release.answersNotCounted, [{ ref: 'decision/r-7/2', code: 'not-listed' }]);
      assert.ok(Object.hasOwn(p.record(), 'decisions/r-7/1.json'));
      assert.ok(!Object.entries(p.record()).some(([f, t]) => f.startsWith('releases/') && t.includes('it does what we asked')));
      assert.deepEqual([(await reconcile(p.ctx(root), { release: 'r-7' })).subjects[0].added, verifyLedger(p.ctx(root)).exitCode], [[], 0]);
    } finally { await p.close(); }
  });
});
