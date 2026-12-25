// M153 · a fact that arrives after later steps were recorded: the record stops, and goes on only when a
// named person asks for it, with a step that keeps the old ones and computes the state again.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';

import { bytesOf, hashOf } from '../lib/advance.mjs';
import { fileOf, readLedger } from '../lib/ledger.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { renderReconcile, renderStatus } from '../lib/render.mjs';
import { settle } from '../lib/settle.mjs';
import { status } from '../lib/status.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { why } from '../lib/why.mjs';
import { cleanTemps, files, tenant as example } from './fixtures/project.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { platform } from './fixtures/platform.mjs';
import { PASSING, at, digestsOf, person, releaseFacts, sha, taskFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const about = { release: 'r-7', task: 'ORD-142' };
const tenant = example();
const given = (kind, facts, steps, t = tenant) => settle({ kind, id: about[kind], facts, steps, seams: PASSING, ...files(t) });
const states = (steps) => steps.map((s) => s.to);

/** The delivery file with the request of a person, from what the refusal printed. */
const request = (kind, asked, edit = () => {}) => {
  const r = { subject: { kind, id: about[kind] }, late: asked.late, upTo: asked.upTo, by: person('1002'), at: at(300), reason: 'The result was written an hour late' };
  edit(r);
  return r;
};
const asking = (...given2) => ({ ...tenant, reconciliations: [request(...given2)] });

const red = (n, more = {}) => ({ kind: 'functional', status: 'fail', ran: 3, skipped: 0, environment: 'acceptance', digests: digestsOf('r7'), at: at(n), ref: `run/${1000 + n}`, ...more });
const rejection = (n) => ({ kind: 'rejected', environment: 'acceptance', enforcement: 'stated', by: person('1001'), at: at(n), ref: `comment/${n}` });
const withRed = releaseFacts((f) => { f.tests.push(red(104)); });
const recorded = given('release', releaseFacts(), []).steps;

describe('a fact that arrives late', () => {
  test('stops the record, and the refusal says which fact it is and what a person can ask for', () => {
    const r = given('release', withRed, recorded);
    assert.deepEqual([r.outcome, r.added], ['refused', []]);
    assert.deepEqual(r.canReconcile, { late: [{ ref: 'run/1104', at: at(104) }], upTo: hashOf(bytesOf(recorded.at(-1))), keeps: { seq: 1, state: 'cut' } });
  });

  test('asked by a person: the old steps stay, one step names the fact and the person, and the state is computed again', () => {
    const t = asking('release', given('release', withRed, recorded).canReconcile);
    const r = given('release', withRed, recorded, t);
    assert.equal(r.outcome, 'ok', r.reason);
    assert.deepEqual(r.steps.slice(0, recorded.length), recorded);
    const [again, ...rest] = r.added;
    assert.deepEqual([again.from, again.to, again.cause], ['live', 'cut', { kind: 'reconciled', ref: 'run/1104' }]);
    assert.deepEqual(again.evidence.find((e) => e.kind === 'reconciled'), { kind: 'reconciled', ref: 'step/1', status: 'stated', account: person('1002') });
    const named = again.evidence.find((e) => e.ref === 'run/1104');
    assert.deepEqual([named.kind, named.status, named.at, named.environment], ['test', 'fail', at(104), 'acceptance']);
    assert.deepEqual(states(rest), ['rejected']);
    assert.deepEqual(r.added.map((s) => s.previous), [hashOf(bytesOf(recorded.at(-1))), hashOf(bytesOf(again))]);
    // Again: the same answer, and nothing new.
    const later = given('release', withRed, r.steps, t);
    assert.deepEqual([later.outcome, later.added], ['ok', []]);
  });

  test('the state is the one that all the facts give from nothing, whatever arrived late', () => {
    const cases = [
      ['release', (f) => { f.decisions.push(rejection(110)); }],
      ['release', (f) => { f.tests.push(red(104), red(103, { kind: 'verify', ref: 'run/2103' })); }],
      ['release', (f) => { f.deployments.unshift({ ...f.deployments[0], status: 'failed', at: at(95), ref: 'deployment/595' }); }],
      ['task', (f) => { f.tests.push({ ...f.tests[1], status: 'fail', at: at(52), ref: 'run/1052' }); }],
      ['task', (f) => { f.changes[0].heads.push({ commit: sha('three'), at: at(66) }); }],
      ['task', (f) => { f.items.push({ state: 'blocked', assignee: null, at: at(45), ref: 'item/ORD-142' }, { state: 'ready', assignee: person('557058:aa', 'jira'), at: at(47), ref: 'item/ORD-142' }); }],
    ];
    for (const [kind, edit] of cases) {
      const make = kind === 'task' ? taskFacts : releaseFacts;
      const before = given(kind, make(), []).steps;
      const facts = make(edit);
      const stopped = given(kind, facts, before);
      assert.equal(stopped.outcome, 'refused', String(edit));
      assert.ok(stopped.canReconcile, String(edit));
      const r = given(kind, facts, before, asking(kind, stopped.canReconcile));
      assert.equal(r.outcome, 'ok', `${edit} ${r.reason}`);
      const fresh = given(kind, facts, []).steps;
      assert.deepEqual([r.steps.at(-1).to, r.steps.at(-1).at, r.steps.at(-1).evidence], [fresh.at(-1).to, fresh.at(-1).at, fresh.at(-1).evidence], String(edit));
    }
  });

  test('a second late fact is asked for by itself, on top of the first', () => {
    const first = given('release', withRed, recorded, asking('release', given('release', withRed, recorded).canReconcile)).steps;
    const both = releaseFacts((f) => { f.tests.push(red(104), red(102, { ref: 'run/1102' })); });
    const t = asking('release', given('release', withRed, recorded).canReconcile);
    const stopped = given('release', both, first, t);
    assert.deepEqual([stopped.outcome, stopped.canReconcile?.late], ['refused', [{ ref: 'run/1102', at: at(102) }]]);
    const two = { ...t, reconciliations: [...t.reconciliations, request('release', stopped.canReconcile)] };
    const r = given('release', both, first, two);
    assert.deepEqual([r.outcome, r.steps.at(-1).to, r.steps.at(-1).cause.ref], ['ok', 'rejected', 'run/1102']);
    assert.deepEqual(given('release', both, r.steps, two).added, []);
  });

  test('it goes on afterwards with what happens next', () => {
    const task = given('task', taskFacts((f) => { f.changes[0].merged = null; }), []).steps;
    const late = (more) => taskFacts((f) => { f.changes[0].merged = null; f.tests.push({ ...f.tests[1], status: 'fail', at: at(52), ref: 'run/1052' }); more?.(f); });
    const t = asking('task', given('task', late(), task).canReconcile);
    const r = given('task', late(), task, t);
    assert.equal(r.steps.at(-1).to, 'in_development');
    const next = given('task', late((f) => { f.tests.push({ ...f.tests[1], at: at(90), ref: 'run/1090' }); }), r.steps, t);
    assert.deepEqual([next.outcome, next.steps.at(-1).to], ['ok', 'mergeable'], next.reason);
  });
});

describe('what a request cannot do', () => {
  const asked = given('release', withRed, recorded).canReconcile;

  test('nothing is computed again unless the request names this subject, this record and the late facts', () => {
    const cases = {
      'another release': (r) => { r.subject.id = 'r-8'; },
      'another last step': (r) => { r.upTo = `sha256:${'0'.repeat(64)}`; },
      'another fact': (r) => { r.late = [{ ref: 'run/1105', at: at(105) }]; },
      'the right fact at another time': (r) => { r.late = [{ ref: 'run/1104', at: at(105) }]; },
      'a fact that nobody gives': (r) => { r.late = [{ ref: 'run/9', at: at(104) }]; },
    };
    for (const [name, edit] of Object.entries(cases)) {
      const r = given('release', withRed, recorded, asking('release', asked, edit));
      assert.deepEqual([r.outcome, r.added], ['refused', []], name);
    }
  });

  test('it does not cover a forged step: without the late fact, the record has to be true', () => {
    const forged = recorded.map((s) => (s.to === 'accepted' ? { ...s, evidence: s.evidence.map((e) => ({ ...e, account: person('9999') })) } : s));
    const chained = forged.reduce((out, s) => [...out, { ...s, previous: out.length ? hashOf(bytesOf(out.at(-1))) : null }], []);
    const r = given('release', withRed, chained, asking('release', { ...asked, upTo: hashOf(bytesOf(chained.at(-1))) }));
    assert.deepEqual([r.outcome, r.added, r.canReconcile], ['refused', [], null]);
  });

  test('a step of the record that no request of its delivery file asked for is refused', () => {
    const { steps } = given('release', withRed, recorded, asking('release', asked));
    const r = given('release', withRed, steps);
    assert.deepEqual([r.outcome, r.added], ['refused', []]);
  });

  test('a step whose content is not what was asked is refused', () => {
    const t = asking('release', asked);
    const { steps } = given('release', withRed, recorded, t);
    const i = recorded.length;
    for (const edit of [(s) => { s.evidence.find((e) => e.kind === 'reconciled').account = person('9999'); }, (s) => { s.evidence.find((e) => e.kind === 'test').status = 'pass'; }, (s) => { s.at = at(200); }]) {
      const copy = structuredClone(steps);
      edit(copy[i]);
      copy[i + 1].previous = hashOf(bytesOf(copy[i]));
      assert.deepEqual([given('release', withRed, copy, t).outcome, given('release', withRed, copy, t).added], ['refused', []], String(edit));
    }
  });

  test('a red run that the platform deleted cannot be left behind by calling something else late', () => {
    const rejected = given('release', withRed, []).steps;
    assert.equal(rejected.at(-1).to, 'rejected');
    for (const late of [{ ref: 'run/1103', at: at(103) }, { ref: 'run/1104', at: at(104) }, { ref: 'run/1105', at: at(105) }]) {
      const r = given('release', releaseFacts(), rejected, asking('release', { late: [late], upTo: hashOf(bytesOf(rejected.at(-1))) }));
      assert.deepEqual([r.outcome, r.added, r.canReconcile], ['could-not-measure', [], null], late.ref);
    }
  });

  test('nor by deleting it after the step: every fact that the kept steps name is asked for again', () => {
    const t = asking('release', asked);
    const { steps } = given('release', withRed, recorded, t);
    const r = given('release', releaseFacts(), steps, t);
    assert.deepEqual([r.outcome, r.added], ['could-not-measure', []]);
    assert.match(r.reason, /run\/1104/);
    const older = given('release', releaseFacts((f) => { f.tests.push(red(104)); f.decisions.shift(); }), steps, t);
    assert.deepEqual([older.outcome, older.added], ['could-not-measure', []], 'a fact of a step that no longer counts');
  });

  test('a step that starts again from one that does not count, or that is not there, is a problem of the record', () => {
    const t = asking('release', asked);
    const { steps } = given('release', withRed, recorded, t);
    const check = (list) => readLedger(new Map(list.map(fileOf).map((f) => [f.path, { mode: '100644', bytes: f.bytes }])), { tenant: tenant.tenant, kernel }).problems;
    assert.deepEqual(check(steps), []);
    const again = (keeps, to) => { const s = structuredClone(steps[7]); s.evidence.at(-1).ref = `step/${keeps}`; return { ...s, seq: 10, previous: hashOf(bytesOf(steps[8])), from: steps[8].to, to }; };
    assert.deepEqual(check([...steps, again(9, 'rejected')]), []);
    for (const [name, step] of Object.entries({ 'left behind': again(3, 'accepted'), 'not there': again(10, 'rejected'), 'another state than it had': again(1, 'live') })) {
      assert.match(check([...steps, step]).map((x) => x.message).join(), /does not start again from an earlier step that counts/, name);
    }
  });

  test('the first step of a record cannot be computed again', () => {
    const task = given('task', taskFacts(), []).steps;
    const r = given('task', taskFacts((f) => { f.items.unshift({ state: 'planned', assignee: null, at: '2026-12-01T07:00:00Z', ref: 'item/ORD-142' }); }), task);
    assert.deepEqual([r.outcome, r.added, r.canReconcile], ['refused', [], null]);
  });
});

describe('through the command', () => {
  const release = { release: 'r-7' };
  const task = { task: 'ORD-142' };
  const ask = (kind, asked) => p.changeTenant((t) => { t.schema = 'tenant.v2'; t.reconciliations =[...(t.reconciliations ?? []), request(kind, asked)]; });

  test('the release is computed again when it was asked for, and every report says who asked and why', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    assert.equal((await reconcile(p.ctx(root), release)).subjects[0].state, 'live');
    p.state.releases['r-7'] = withRed;
    const before = p.record();
    const stopped = await reconcile(p.ctx(root), release);
    assert.deepEqual([stopped.exitCode, stopped.subjects[0].added], [1, []]);
    assert.match(renderReconcile(stopped), /run\/1104.*reconciliations/s);
    const more = Object.entries(p.record()).filter(([file, text]) => before[file] !== text);
    assert.deepEqual(more.map(([, text]) => JSON.parse(text).ref), ['run/1104'], 'no step, but the result that arrived late');

    ask('release', stopped.subjects[0].canReconcile);
    const r = await reconcile(p.ctx(root), release);
    assert.deepEqual([r.exitCode, r.subjects[0].state], [0, 'rejected'], JSON.stringify(r.subjects));
    for (const [file, text] of Object.entries(before)) assert.equal(p.record()[file], text, file);
    assert.equal(verifyLedger(p.ctx(root)).verdict, 'intact', JSON.stringify(verifyLedger(p.ctx(root)).problems));

    const shown = status(p.ctx(root));
    assert.deepEqual(shown.releases[0].reconciled, [{ step: 8, keeps: 1, late: ['run/1104'], account: person('1002') }]);
    assert.deepEqual(shown.releases[0].decisions, [], 'the words of the steps that no longer count are not shown as valid');
    // Nobody proved who wrote the request, so the account is what the file says.
    assert.match(renderStatus(shown), /computed again.*run\/1104.*said by github 1002, not verified/);
    const facts = why(p.ctx(root), { key: 'r-7' }).subjects[0].facts;
    assert.equal(facts.find((f) => f.fact.startsWith('acceptance in')).status, 'missing');
    assert.deepEqual((await reconcile(p.ctx(root), release)).subjects[0].added, []);
  });

  test('a task that a release carried is asked for by itself', async () => {
    p = await platform({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    await reconcile(p.ctx(root), release);
    assert.equal((await reconcile(p.ctx(root), task)).subjects.find((s) => s.kind === 'task').state, 'delivered');
    p.state.releases['r-7'] = withRed;
    ask('release', (await reconcile(p.ctx(root), release)).subjects[0].canReconcile);
    assert.equal((await reconcile(p.ctx(root), release)).subjects[0].state, 'rejected');
    const stopped = (await reconcile(p.ctx(root), task)).subjects.find((s) => s.kind === 'task');
    assert.deepEqual([stopped.outcome, stopped.canReconcile?.late.map((l) => l.ref)], ['refused', ['release/r-7']], JSON.stringify(stopped));
    ask('task', stopped.canReconcile);
    const r = (await reconcile(p.ctx(root), task)).subjects.find((s) => s.kind === 'task');
    assert.deepEqual([r.outcome, r.state], ['ok', 'in_development'], JSON.stringify(r));
    assert.deepEqual((await reconcile(p.ctx(root), task)).subjects.find((s) => s.kind === 'task').added, []);
  });
});
