// M153 · a red run after a pass, on the same digests and of a kind that the environment names, takes the
// pass away: nothing goes on to production on it, in whatever order things happened.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';

import { replay } from '../lib/advance.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { renderReconcile } from '../lib/render.mjs';
import { problemsAfterPass } from '../lib/release-rules.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { PASSING, at, digestsOf, person, releaseFacts, taskFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const T = tenant((t) => { t.environments[1].approval = 'platform'; });
const run = (n, status, more = {}) => ({ kind: 'functional', status, ran: 3, skipped: 0, environment: 'acceptance', digests: digestsOf('r7'), at: at(n), ref: `run/${1000 + n}`, ...more });
const yes = (n, kind, environment, account) => ({ kind, environment, enforcement: 'enforced', by: person(account), at: at(n), ref: `approval/${n}` });
const states = (edit, seams = PASSING, t = T) => replay({ kind: 'release', id: 'r-7', tenant: t, facts: releaseFacts(edit), seams }).map((s) => s.to);
const last = (...given) => states(...given).at(-1);
/** The end of the story again, later: a deployment, what is seen there, and its checks. */
const again = (f) => {
  f.deployments.push({ ...f.deployments[1], at: at(250), ref: 'deployment/650' });
  f.observations.push({ ...f.observations[1], at: at(251), ref: 'run/1251' });
  f.tests.push(run(290, 'pass', { kind: 'verify', environment: 'production' }));
};

const manual = tenant((t) => { t.environments[1].approval = 'platform'; t.environments[2].approval = 'manual'; });
const expired = (f) => {
  f.decisions[1] = yes(140, 'expired', 'production', '1002');
  f.decisions.push(yes(150, 'requested', 'production', '1002'));
  f.tests = f.tests.slice(0, 2);
};
/** The promotion rule answers only from 130 on, so the release is `accepted` for a while. */
const slow = { ...PASSING, promotion: (r) => (r.tests.some((t) => t.at >= at(130)) ? { status: 'pass', ref: 'promotion/r-7', at: at(130) } : { status: 'could-not-measure' }) };

// The tests end at 105, the acceptance is at 120, the approval of production at 140, live at 185.
describe('a red run ends a release that is not in production yet, with a step that names it', () => {
  const orders = [
    ['before the acceptance', 112, 'in_acceptance', () => {}],
    ['in the second of the acceptance', 120, 'in_acceptance', () => {}],
    ['before it was promoted', 125, 'accepted', () => {}, slow],
    ['between the acceptance and the approval of production', 125, 'awaiting_approval', () => {}],
    ['in the second of the approval', 140, 'awaiting_approval', () => {}],
    ['after the approval expired', 145, 'approval_expired', expired],
    ['before somebody deployed by hand', 125, 'awaiting_approval', (f) => { f.decisions.pop(); }, PASSING, manual],
  ];
  for (const [when, n, from, edit, seams, t] of orders) {
    test(when, () => {
      assert.notEqual(last(edit, seams, t), 'rejected', 'without the red run');
      for (const kind of ['functional', 'verify']) {
        const steps = replay({ kind: 'release', id: 'r-7', tenant: t ?? T, seams: seams ?? PASSING, facts: releaseFacts((f) => { edit(f); f.tests.push(run(n, 'fail', { kind })); }) });
        assert.deepEqual([steps.at(-1).from, steps.at(-1).to, steps.at(-1).cause], [from, 'rejected', { kind: 'test', ref: `run/${1000 + n}` }], kind);
      }
    });
  }

  test('a new pass does not bring it back: that takes a new release', () => {
    assert.equal(last((f) => { f.tests.push(run(125, 'fail'), run(126, 'pass')); }), 'rejected');
  });

  test('a red run of other digests, of another environment, or of a kind that nobody named takes nothing away', () => {
    for (const more of [{ digests: digestsOf('other') }, { environment: 'development' }, { kind: 'lint' }]) {
      assert.equal(last((f) => { f.tests.push(run(125, 'fail', more)); }), 'live', JSON.stringify(more));
    }
  });

  test('once it was seen, deleting the red run does not bring the old pass back', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(run(125, 'fail')); }) } });
    const root = p.clone();
    assert.equal((await reconcile(p.ctx(root), { release: 'r-7' })).subjects[0].state, 'rejected');
    const before = p.record();
    p.state.releases['r-7'] = releaseFacts();
    const r = await reconcile(p.ctx(root), { release: 'r-7' });
    assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].added], [2, 'rejected', []]);
    assert.match(r.subjects[0].reason, /run\/1125/);
    assert.deepEqual(p.record(), before);
  });
});

describe('a release that is being checked in production does not go on to live while the last run is red', () => {
  test('it waits, and a new pass lets it go on', () => {
    assert.equal(last((f) => { f.tests.push(run(160, 'fail')); }), 'verifying');
    assert.equal(last((f) => { f.tests.push(run(160, 'fail'), run(170, 'pass')); }), 'live');
  });
});

describe('a last result that proves nothing, such as one with a skipped test', () => {
  const nothing = (n) => run(n, 'pass', { skipped: 1 });

  test('makes the release wait where it is', () => {
    assert.equal(last((f) => { f.tests.push(nothing(112)); }), 'in_acceptance');
    assert.equal(last((f) => { f.tests.push(nothing(125), run(130, 'could-not-measure', { kind: 'verify' })); }, slow), 'accepted');
    assert.equal(last((f) => { f.tests.push(nothing(125)); }), 'awaiting_approval');
    assert.equal(last((f) => { f.decisions.pop(); f.tests.push(nothing(125)); }, PASSING, manual), 'awaiting_approval', 'done by hand');
    assert.equal(last((f) => { expired(f); f.tests.push(nothing(145)); }), 'approval_expired');
    assert.equal(last((f) => { f.tests.push(nothing(160)); }), 'verifying');
  });

  test('after a new pass, the words given before it have to be said again', () => {
    const green = (f) => { f.tests.push(nothing(125), run(200, 'pass')); again(f); };
    assert.equal(last(green), 'awaiting_approval');
    const accepted = (f) => { green(f); f.decisions.push(yes(210, 'accepted', 'acceptance', '1001')); };
    assert.equal(last(accepted), 'awaiting_approval', 'the approval was given while nothing was proven');
    assert.equal(last((f) => { accepted(f); f.decisions.push(yes(220, 'approved', 'production', '1002')); }), 'live');
  });

  test('an acceptance between it and the new pass is about tests that proved nothing', () => {
    const facts = (n) => (f) => { f.decisions[0] = yes(n, 'accepted', 'acceptance', '1001'); f.tests.push(nothing(112), run(130, 'pass')); };
    assert.equal(last(facts(120)), 'in_acceptance');
    assert.equal(last(facts(131)), 'live');
  });

  test('a deployment by hand before the new acceptance does not count', () => {
    const facts = (f) => { f.decisions.pop(); f.tests.push(nothing(125), run(155, 'pass')); f.decisions.push(yes(160, 'accepted', 'acceptance', '1001')); };
    assert.equal(last(facts, PASSING, manual), 'awaiting_approval');
    assert.equal(last((f) => { facts(f); again(f); }, PASSING, manual), 'live');
  });

  test('a second pass with nothing between them changes nothing', () => {
    assert.equal(last((f) => { f.tests.push(run(130, 'pass')); }), 'live');
  });
});

describe('it is shown as a problem', () => {
  const release = { release: 'r-7' };
  const about = (edit) => problemsAfterPass(releaseFacts(edit), T, at(90));

  test('which test, where and when; none when the last run is good, or when nothing had passed before', () => {
    const problem = { code: 'red-after-pass', environment: 'acceptance', test: 'functional', ref: 'run/1200', at: at(200) };
    assert.deepEqual(about((f) => { f.tests.push(run(200, 'fail')); }), [problem]);
    assert.deepEqual(about((f) => { f.tests.push(run(200, 'fail', { kind: 'verify', environment: 'production' })); }), [{ ...problem, environment: 'production', test: 'verify' }]);
    assert.deepEqual(about((f) => { f.tests.push(run(200, 'fail'), run(201, 'pass')); }), []);
    assert.deepEqual(about((f) => { f.tests.push(run(200, 'pass', { skipped: 1 })); }), [{ ...problem, code: 'unproven-after-pass' }]);
    assert.deepEqual(about((f) => { f.tests.push(run(200, 'could-not-measure')); }), [{ ...problem, code: 'unproven-after-pass' }]);
    assert.deepEqual(about((f) => { f.tests[1].status = 'fail'; }), []);
    assert.deepEqual(about(() => {}), []);
  });

  test('a release that is live stays live in the record, and every later run says so with exit 1', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    assert.equal((await reconcile(p.ctx(root), release)).exitCode, 0);
    p.state.releases['r-7'] = releaseFacts((f) => { f.tests.push(run(200, 'fail')); });
    // Also when nobody names it: the last live release is what runs in production.
    for (const options of [release, {}]) {
      const r = await reconcile(p.ctx(root), options);
      assert.deepEqual([r.verdict, r.exitCode, r.subjects[0].state, r.subjects[0].outcome, r.subjects[0].added], ['findings', 1, 'live', 'ok', []]);
      assert.deepEqual(r.subjects[0].problems.map((x) => x.ref), ['run/1200']);
      assert.match(renderReconcile(r), /problem.*functional.*acceptance.*run\/1200/);
    }
  });

  test('a release that waits says why, and one that has ended says nothing more', async () => {
    for (const [test1, expected] of [[run(125, 'could-not-measure'), [1, 'awaiting_approval', 1]], [run(160, 'fail'), [1, 'verifying', 1]], [run(125, 'fail'), [0, 'rejected', 0]]]) {
      p = await platform({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(test1); }) } });
      const r = await reconcile(p.ctx(p.clone()), release);
      assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].problems.length], expected);
      await p.close();
    }
  });
});

describe('a task that can be merged', () => {
  const task = (edit) => replay({ kind: 'task', id: 'ORD-142', tenant: T, facts: taskFacts(edit), seams: PASSING }).map((s) => s.to);
  const red = (f) => ({ ...f.tests[2], status: 'fail', at: at(75), ref: 'run/1075' });

  test('goes back when its tests run again and fail, and the merge does not make it merged', () => {
    assert.deepEqual(task((f) => { f.tests.push(red(f)); }).slice(-3), ['mergeable', 'in_verification', 'in_development']);
  });

  test('a new pass brings it on again', () => {
    assert.equal(task((f) => { f.tests.push(red(f), { ...f.tests[2], at: at(90), ref: 'run/1090' }); }).at(-1), 'merged');
  });
});
