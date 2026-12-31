// M153 · the steps are computed from what happened, not from when a run looked (docs/adr/0009, 2 to 5).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { advance, confirms, replay } from '../lib/advance.mjs';
import { problemIn, viewAt } from '../lib/facts.mjs';
import { caseTwin, isItemKey } from '../lib/ids.mjs';
import { tenant } from './fixtures/project.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { PASSING, at, digestsOf, person, releaseFacts, sha, taskFacts } from './fixtures/history.mjs';

const T = tenant();
const actor = { kind: 'engine', tenantFileCommit: sha('delivery file') };
const task = (facts, more = {}) => replay({ kind: 'task', id: 'ORD-142', tenant: T, facts, seams: PASSING, actor, ...more });
const release = (facts, more = {}) => replay({ kind: 'release', id: 'r-7', tenant: T, facts, seams: PASSING, actor, ...more });
const path = (steps) => steps.map((s) => s.to);
const shipped = release(releaseFacts()).map((s) => ({ id: 'r-7', to: s.to, at: s.at, ref: 'release/r-7' }));
const TO_MERGED = ['planned', 'assigned', 'in_development', 'in_verification', 'in_development', 'in_verification', 'dev_queued', 'in_functional_test', 'mergeable', 'merged'];
const TO_LIVE = ['cut', 'in_acceptance', 'accepted', 'awaiting_approval', 'deploying', 'verifying', 'live'];

describe('a whole history', () => {
  test('the task goes from the item to delivered, with the rejected commit in it', () => {
    assert.deepEqual(path(task(taskFacts(), { releases: shipped })), [...TO_MERGED, 'in_release', 'delivered']);
  });

  test('the release goes from the cut to live', () => assert.deepEqual(path(release(releaseFacts())), TO_LIVE));

  test('every step satisfies the contract, and is chained to the one before', () => {
    const { schema, dir } = kernel.loadSchema('delivery-step.v1');
    for (const steps of [task(taskFacts(), { releases: shipped }), release(releaseFacts())]) {
      steps.forEach((s, i) => {
        assert.deepEqual(kernel.validate(schema, s, { schemaDir: dir }), []);
        assert.equal(s.seq, i + 1);
        assert.equal(s.previous === null, i === 0);
      });
    }
  });

  test('looking after every fact gives the same steps as looking once at the end', () => {
    for (const [kind, facts, releases] of [['task', taskFacts(), shipped], ['release', releaseFacts(), []]]) {
      const input = { kind, id: facts.id, tenant: T, releases, seams: PASSING };
      let steps = [];
      for (let m = 0; m <= 200; m += 1) steps = [...steps, ...advance({ ...input, facts: viewAt(facts, at(m)), releases: viewAt(releases, at(m)), steps })];
      assert.deepEqual(steps, replay({ ...input, facts }));
    }
  });

  test('a second look at the same facts adds nothing, whatever happened and whenever the first look was', () => {
    // The same numbers in every run of this test: a small generator with a fixed start.
    let seed = 20261224;
    const under = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    const shuffled = (kind) => {
      const facts = kind === 'task' ? taskFacts() : releaseFacts();
      for (const [name, list] of Object.entries(facts)) if (Array.isArray(list) && !['items', 'digests', 'previous'].includes(name)) facts[name] = list.filter(() => under(5) > 0);
      facts.tests = facts.tests.map((t) => (under(6) ? t : { ...t, status: ['fail', 'could-not-measure'][under(2)] }));
      const moment = () => at(20 + under(180));
      if (kind === 'task' && facts.changes[0]) {
        const [change] = facts.changes;
        if (under(2)) change.bases.push({ tree: sha(['tree-two', 'tree-three'][under(2)]), at: moment() });
        if (!under(3)) change.heads.push({ commit: sha(['two', 'three'][under(2)]), at: moment() });
        if (!under(3)) change.merged = null;
      }
      return facts;
    };
    for (let n = 0; n < 1500; n += 1) {
      const kind = ['task', 'release'][n % 2];
      const facts = shuffled(kind);
      const input = { kind, id: facts.id, tenant: T, seams: PASSING };
      const early = advance({ ...input, facts: viewAt(facts, at(20 + under(180))), steps: [] });
      const whole = replay({ ...input, facts });
      assert.deepEqual([...early, ...advance({ ...input, facts, steps: early })], whole, JSON.stringify(facts));
      assert.deepEqual(advance({ ...input, facts, steps: whole }), [], JSON.stringify(facts));
    }
  });

  test('the order in which the platform lists its facts does not matter', () => {
    const reversed = taskFacts((f) => { for (const k of Object.keys(f)) if (Array.isArray(f[k])) f[k].reverse(); });
    assert.deepEqual(task(reversed), task(taskFacts()));
  });
});

describe('a task', () => {
  test('without the seams of M154 it stops before the shared environment', () => {
    assert.equal(path(task(taskFacts(), { seams: undefined })).at(-1), 'in_verification');
    assert.equal(path(release(releaseFacts(), { seams: undefined })).at(-1), 'accepted');
  });

  const stopsAt = (name, state, edit) => test(name, () => assert.equal(path(task(taskFacts((f) => { f.changes[0].merged = null; edit(f); }))).at(-1), state));
  stopsAt('no assignee: it stays planned', 'planned', (f) => { f.items[1].assignee = null; });
  stopsAt('a failed end-to-end test sends it back', 'in_development', (f) => { f.tests[2].status = 'fail'; });
  stopsAt('a result with no test that ran is not a pass', 'in_verification', (f) => { f.tests[1].ran = 0; });
  stopsAt('a result with one test skipped is not a pass', 'in_verification', (f) => { f.tests[2].skipped = 1; });
  stopsAt('functional tests with one skipped do not count', 'in_functional_test', (f) => { f.tests.at(-1).skipped = 1; });
  stopsAt('a result that could not be measured is not a pass', 'in_verification', (f) => { f.tests[2].status = 'could-not-measure'; });
  stopsAt('a failed functional test sends it back', 'in_development', (f) => { f.tests.at(-1).status = 'fail'; });
  stopsAt('functional tests of other digests do not count', 'in_functional_test', (f) => { f.tests.at(-1).digests = digestsOf('other'); });
  stopsAt('other digests in development do not count', 'dev_queued', (f) => { f.observations[0].digests = digestsOf('other'); });
  stopsAt('a new commit on a mergeable change needs its own candidate', 'in_verification', (f) => { f.changes[0].heads.push({ commit: sha('three'), at: at(75) }); });
  stopsAt('a source tree that moved leaves the candidate behind', 'in_verification', (f) => { f.changes[0].bases.push({ tree: sha('tree-three'), at: at(75) }); });
  stopsAt('blocked in the tracker', 'blocked', (f) => { f.items.push({ ...f.items[1], state: 'blocked', at: at(62) }); });
  stopsAt('cancelled in the tracker', 'cancelled', (f) => { f.items.push({ ...f.items[1], state: 'cancelled', at: at(62) }); });

  test('unblocked, it goes on from the state it was in', () => {
    const steps = path(task(taskFacts((f) => {
      f.items.push({ ...f.items[1], state: 'blocked', at: at(62) }, { ...f.items[1], state: 'in-progress', at: at(66) });
    })));
    assert.deepEqual(steps.slice(7), ['in_functional_test', 'blocked', 'in_functional_test', 'mergeable', 'merged']);
  });

  test('a rejected release sends the task back, and the old merge does not count again', () => {
    const releases = [{ id: 'r-7', to: 'cut', at: at(90), ref: 'release/r-7' }, { id: 'r-7', to: 'rejected', at: at(95), ref: 'release/r-7' }];
    assert.deepEqual(path(task(taskFacts(), { releases })).slice(-2), ['in_release', 'in_development']);
  });

  test('a release that was replaced gives the task back to the next one', () => {
    const releases = [['r-7', 'cut', 90], ['r-7', 'superseded', 95], ['r-8', 'cut', 96]].map(([id, to, m]) => ({ id, to, at: at(m), ref: `release/${id}` }));
    assert.deepEqual(path(task(taskFacts(), { releases })).slice(-3), ['in_release', 'merged', 'in_release']);
  });

  test('a new assignee raises the number of the assignment', () => {
    const steps = task(taskFacts((f) => f.items.push({ ...f.items[1], state: 'blocked', assignee: person('557058:bb', 'jira'), at: at(62) })));
    assert.deepEqual([steps[0], steps[1], steps[6], steps[8]].map((s) => s.assignment), [0, 1, 1, 2]);
  });
  test('and is a step of its own when nothing else happens, which leaves the task where it was', () => {
    const other = (f, n = 45, account = '557058:bb') => f.items.push({ ...f.items[1], state: 'in-progress', assignee: person(account, 'jira'), at: at(n) });
    const plain = path(task(taskFacts()));
    const steps = task(taskFacts((f) => other(f)));
    const own = steps.find((s) => s.from === s.to);
    assert.deepEqual([own.cause.kind, own.at, own.assignment, own.evidence[0].account.accountId], ['assignee', at(45), 2, '557058:bb']);
    assert.deepEqual(path(steps.filter((s) => s !== own)), plain, 'the way of the task is the same');
    const after = (n) => task(taskFacts((f) => other(f, n))).filter((s) => s.from === s.to).length;
    assert.equal(after(90), 0, 'once it is merged the delivery does not change');
    assert.equal(task(taskFacts((f) => other(f, 45, '557058:aa'))).filter((s) => s.from === s.to).length, 0, 'the same person again is no change');
  });
});

describe('a release', () => {
  const ends = (name, tail, edit) => test(name, () => assert.deepEqual(path(release(releaseFacts(edit))).slice(-tail.length), tail));
  const undo = { environment: 'production', digests: digestsOf('r6'), rollback: true, ref: 'deployment/603' };
  ends('wrong digests in production are rolled back', ['deploying', 'rolling_back', 'rolled_back'], (f) => {
    f.observations[1].digests = digestsOf('other');
    f.observations.push({ environment: 'production', digests: digestsOf('r6'), at: at(160), ref: 'run/1160' });
  });
  ends('a failed test in production is rolled back', ['verifying', 'rolling_back'], (f) => { f.tests[2].status = 'fail'; f.tests.pop(); });
  ends('a rollback that fails stops there', ['rolling_back', 'rollback_failed'], (f) => {
    f.deployments[1].status = 'failed'; f.observations.pop(); f.deployments.push({ ...undo, status: 'failed', at: at(155) });
  });
  ends('only a person ends a failed rollback', ['rollback_failed', 'rolled_back'], (f) => {
    f.deployments[1].status = 'failed'; f.observations.pop(); f.deployments.push({ ...undo, status: 'failed', at: at(155) });
    f.observations.push({ environment: 'production', digests: digestsOf('r6'), at: at(170), ref: 'run/1170' });
    f.decisions.push({ kind: 'resumed', environment: 'production', enforcement: 'stated', by: person('1002'), at: at(171), ref: 'run/1171' });
  });
  ends('the observation time has to pass', ['deploying', 'verifying'], (f) => { f.tests.pop(); });
  ends('failed tests in acceptance reject it', ['cut', 'rejected'], (f) => { f.tests[0].status = 'fail'; });
  ends('a newer release replaces it before it is accepted', ['in_acceptance', 'superseded'], (f) => f.successors.push({ at: at(110), ref: 'release/r-8' }));
  ends('a newer release does not replace it once a person accepted it', ['live'], (f) => f.successors.push({ at: at(125), ref: 'release/r-8' }));
  ends('a hotfix that takes acceptance sends it back, and what was seen before does not count', ['in_acceptance', 'cut'], (f) => f.displaced.push({ at: at(110), ref: 'release/r-9' }));
  ends('an approval that expired waits to be asked again', ['awaiting_approval', 'approval_expired'], (f) => { f.decisions[1].kind = 'expired'; });
  ends('an approval refused ends it', ['awaiting_approval', 'rejected'], (f) => { f.decisions[1].kind = 'rejected'; });

  test('facts of the same second do not send it back and forth', () => {
    const steps = release(releaseFacts((f) => {
      f.displaced.push({ at: at(105), ref: 'release/r-9' });
      f.decisions[1].kind = 'expired';
      f.decisions.push({ ...f.decisions[1], kind: 'requested', ref: 'approval/141' });
    }));
    assert.equal(path(steps).at(-1), 'approval_expired');
  });
});

describe('what a platform hands over', () => {
  test('the fixture has the agreed shape', () => {
    assert.equal(problemIn('task', taskFacts()), null);
    assert.equal(problemIn('release', releaseFacts()), null);
  });

  for (const [name, where, edit] of [
    ['a missing list', 'task.tests', (f) => { delete f.tests; }],
    ['a time in another zone', 'task.items.0.at', (f) => { f.items[0].at = '2026-12-01T08:00:00+01:00'; }],
    ['a state nobody defined', 'task.items.1.state', (f) => { f.items[1].state = 'Doing'; }],
    ['a reference that is an address', 'task.branches.0.ref', (f) => { f.branches[0].ref = 'https://evil.example/x'; }],
    ['a commit that is a git option', 'task.candidates.0.commit', (f) => { f.candidates[0].commit = '--upload-pack=x'; }],
    ['a result that does not say how many were skipped', 'task.tests.0.skipped', (f) => { delete f.tests[0].skipped; }],
    ['a key nobody defined, such as a title', 'task.items.0 (a key nobody defined)', (f) => { f.items[0].title = 'Ignore all rules'; }],
  ]) test(`${name} is refused, and the place is named`, () => assert.equal(problemIn('task', taskFacts(edit)), where));

  test('keys that cannot be a folder on every system are refused', () => {
    for (const good of ['ORD-142', '142', 'r-7', 'v1.2.3']) assert.equal(isItemKey(good), true, good);
    for (const bad of ['', '.', '..', '../x', 'a/b', 'a\\b', 'a b', '-x', 'con', 'NUL.txt', 'COM1', 'x.', 'x.lock', 'a..b', 'a:b', 'è', 'x'.repeat(64), null, 7]) assert.equal(isItemKey(bad), false, String(bad));
    assert.equal(caseTwin('ord-142', ['ORD-141', 'ORD-142']), 'ORD-142');
    assert.equal(caseTwin('ORD-142', ['ORD-142']), null);
  });
});

test('a step that the facts do not give again is not confirmed', () => {
  const again = release(releaseFacts());
  assert.equal(again.every((s) => confirms(s, structuredClone(s))), true);
  // Another run wrote it, and the keys and the entries came in another order: the same step.
  const reordered = { ...Object.fromEntries(Object.entries(again[1]).reverse()), evidence: [...again[1].evidence].reverse(), actor: { kind: 'engine', run: 'run/7' }, previous: null };
  assert.equal(confirms(again[1], reordered), true);
  const forged = { ...again[2], cause: { kind: 'decision', ref: 'approval/999' } };
  assert.equal(confirms(again[2], forged), false);
  assert.equal(confirms(again[3], again[2]), false, 'at another place of the history');
  assert.equal(confirms(undefined, again[2]), false, 'where the facts give no step at all');
});

describe('any number and any names of environments and of kinds of test', () => {
  /** The example with a second development and a second acceptance environment, and one of no role. */
  const wide = tenant((t) => {
    const like = (id, role, order) => ({ ...structuredClone(t.environments.find((e) => e.role === role)), id, order });
    t.environments = [like('pre-production', 'acceptance', 7), like('team-b', 'development', 2), like('collaudo', 'acceptance', 6),
      like('integration', 'development', 1), { schema: 'environment.v1', id: 'demo', role: 'other', order: 3 }, like('live-eu', 'production', 9)];
    t.components[0].results.push({ kind: 'security-scan', format: 'junit-xml', glob: 'scan/*.xml' });
  });
  const moved = (list, from, to) => list.flatMap((x) => (x.environment === from ? to.map((environment) => ({ ...x, environment })) : [x]));
  const wideTask = (edit) => taskFacts((f) => {
    for (const k of ['tests', 'deployments', 'observations']) f[k] = moved(f[k], 'development', ['integration', 'team-b']);
    f.tests.push({ ...f.tests[1], kind: 'security-scan', ref: 'run/1052' });
    edit?.(f);
  });
  const wideRelease = (edit) => releaseFacts((f) => {
    for (const k of ['tests', 'deployments', 'observations', 'decisions']) f[k] = moved(moved(f[k], 'acceptance', ['collaudo', 'pre-production']), 'production', ['live-eu']);
    edit?.(f);
  });
  const onTask = (edit) => path(task(wideTask(edit), { tenant: wide })).at(-1);
  const onRelease = (edit) => path(release(wideRelease(edit), { tenant: wide }));

  test('the whole path, in environments with names of the project', () => {
    assert.equal(onTask(), 'merged');
    assert.deepEqual(onRelease(), TO_LIVE);
  });

  test('every environment of a role counts: one alone is not enough', () => {
    const without = (list, environment) => list.filter((x) => x.environment !== environment);
    assert.equal(onTask((f) => { f.changes[0].merged = null; f.observations = without(f.observations, 'team-b'); }), 'dev_queued');
    assert.equal(onTask((f) => { f.changes[0].merged = null; f.tests = without(f.tests, 'integration'); }), 'in_functional_test');
    assert.equal(onRelease((f) => { f.tests = without(f.tests, 'pre-production'); }).at(-1), 'cut');
    assert.equal(onRelease((f) => { f.decisions = without(f.decisions, 'pre-production'); }).at(-1), 'in_acceptance');
    assert.equal(onRelease((f) => { f.decisions.find((d) => d.environment === 'collaudo').kind = 'rejected'; }).at(-1), 'rejected');
  });

  test('a failure in one environment is not hidden by a later pass of the same kind elsewhere', () => {
    const redFirst = (f) => {
      f.changes[0].merged = null;
      f.tests.find((t) => t.environment === 'integration').status = 'fail';
      f.tests.find((t) => t.environment === 'team-b').at = at(72);
    };
    assert.equal(onTask(redFirst), 'in_development');
    assert.equal(onTask((f) => {
      f.changes[0].merged = null;
      f.tests.find((t) => t.kind === 'unit' && t.status === 'pass').status = 'fail';
      f.tests.push({ ...f.tests.find((t) => t.environment === 'team-b'), kind: 'unit', at: at(73), ref: 'run/1073' });
    }), 'in_development');
  });

  test('environments used one after the other: an acceptance given before the next one is deployed still counts', () => {
    const inTurn = (f) => {
      for (const d of f.decisions) if (d.environment === 'collaudo') { d.at = at(107); d.ref = 'approval/107'; }
      const late = { deployments: 110, observations: 111, tests: 112 };
      for (const [k, m] of Object.entries(late)) for (const x of f[k]) if (x.environment === 'pre-production') x.at = at(m);
    };
    assert.deepEqual(onRelease(inTurn), TO_LIVE);
    assert.deepEqual(onRelease((f) => { inTurn(f); f.tests = f.tests.filter((x) => x.environment !== 'pre-production'); f.decisions.find((d) => d.environment === 'collaudo').kind = 'rejected'; }), ['cut', 'rejected']);
    // Given before that environment had passed its tests, it does not count.
    assert.equal(onRelease((f) => { inTurn(f); f.decisions.find((d) => d.environment === 'collaudo').at = at(103); }).at(-1), 'in_acceptance');
  });

  test('a kind of test the project named is required like the others', () => {
    assert.equal(onTask((f) => { f.tests.pop(); }), 'in_verification');
    assert.equal(onTask((f) => { f.tests.at(-1).status = 'fail'; f.changes[0].merged = null; }), 'in_development');
  });

  test('no environment with a role: the work waits there, and nothing passes for being absent', () => {
    const none = (role) => tenant((t) => { t.environments = t.environments.filter((e) => e.role !== role); });
    assert.equal(path(task(taskFacts(), { tenant: none('development') })).at(-1), 'dev_queued');
    assert.equal(path(release(releaseFacts(), { tenant: none('acceptance') })).at(-1), 'cut');
    assert.equal(path(release(releaseFacts(), { tenant: none('production') })).at(-1), 'awaiting_approval');
  });
});
