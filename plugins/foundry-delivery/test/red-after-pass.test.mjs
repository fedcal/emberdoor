// M153 · a red run after a pass, on the same digests and of a kind that the environment names, takes the
// pass away: nothing goes on to production on it, in whatever order things happened.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';

import { replay } from '../lib/advance.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { renderReconcile } from '../lib/render.mjs';
import { redAfterPass } from '../lib/release-rules.mjs';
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

describe('a release waits where it is while the last run of a named kind is red', () => {
  // The tests end at 105, the acceptance is at 120, the approval of production at 140, live at 185.
  const orders = [
    ['before the acceptance', 112, 'in_acceptance'],
    ['between the acceptance and the approval of production', 125, 'awaiting_approval'],
    ['in the second of the approval', 140, 'awaiting_approval'],
    ['while production is being checked', 160, 'verifying'],
  ];
  for (const [when, n, state] of orders) {
    test(when, () => {
      assert.equal(last((f) => { f.tests.push(run(n, 'fail')); }), state);
      assert.equal(last((f) => { f.tests.push(run(n, 'fail', { kind: 'verify' })); }), state, 'the other named kind');
    });
  }

  test('before it was promoted, and after the approval expired', () => {
    const waiting = { ...PASSING, promotion: (r) => (r.tests.some((t) => t.at >= at(130)) ? { status: 'pass', ref: 'promotion/r-7', at: at(130) } : { status: 'could-not-measure' }) };
    assert.equal(last((f) => { f.tests.push(run(125, 'fail'), run(130, 'pass', { kind: 'verify' })); }, waiting), 'accepted');
    const expired = (f) => { f.decisions[1] = yes(140, 'expired', 'production', '1002'); f.decisions.push(yes(150, 'requested', 'production', '1002')); };
    assert.equal(last((f) => { expired(f); f.tests = f.tests.slice(0, 2); }), 'awaiting_approval');
    assert.equal(last((f) => { expired(f); f.tests = f.tests.slice(0, 2); f.tests.push(run(145, 'fail')); }), 'approval_expired');
  });

  test('done by hand, it does not count as deployed either', () => {
    const manual = tenant((t) => { t.environments[1].approval = 'platform'; t.environments[2].approval = 'manual'; });
    assert.equal(last((f) => { f.decisions.pop(); f.tests.push(run(125, 'fail')); }, PASSING, manual), 'awaiting_approval');
  });

  test('a red run of other digests, of another environment, or of a kind that nobody named takes nothing away', () => {
    for (const more of [{ digests: digestsOf('other') }, { environment: 'development' }, { kind: 'lint' }]) {
      assert.equal(last((f) => { f.tests.push(run(125, 'fail', more)); }), 'live', JSON.stringify(more));
    }
  });

  test('a result that is not a pass, such as a skipped test, takes it away too', () => {
    assert.equal(last((f) => { f.tests.push(run(112, 'pass', { skipped: 1 })); }), 'in_acceptance');
  });
});

describe('a new pass after the red run', () => {
  test('counts, and the words given before it do not: they have to be said again', () => {
    const green = (f) => { f.tests.push(run(125, 'fail'), run(200, 'pass')); again(f); };
    assert.equal(last(green), 'awaiting_approval');
    const accepted = (f) => { green(f); f.decisions.push(yes(210, 'accepted', 'acceptance', '1001')); };
    assert.equal(last(accepted), 'awaiting_approval', 'the approval was given while the tests were red');
    const both = (f) => { accepted(f); f.decisions.push(yes(220, 'approved', 'production', '1002')); };
    assert.equal(last(both), 'live');
    assert.equal(last((f) => { both(f); f.tests.push(run(230, 'fail')); }), 'verifying');
  });

  test('an acceptance between the red run and the new pass is about tests that were red', () => {
    const facts = (n) => (f) => { f.decisions[0] = yes(n, 'accepted', 'acceptance', '1001'); f.tests.push(run(112, 'fail'), run(130, 'pass')); };
    assert.equal(last(facts(120)), 'in_acceptance');
    assert.equal(last(facts(131)), 'live');
  });

  test('a second pass with no red run between them changes nothing', () => {
    assert.equal(last((f) => { f.tests.push(run(130, 'pass')); }), 'live');
  });
});

describe('it is shown as a problem', () => {
  const release = { release: 'r-7' };
  const about = (edit) => redAfterPass(releaseFacts(edit), T, at(90));

  test('which test, where and when; none when the last run is good, or when nothing had passed before', () => {
    const problem = { code: 'red-after-pass', environment: 'acceptance', test: 'functional', ref: 'run/1200', at: at(200) };
    assert.deepEqual(about((f) => { f.tests.push(run(200, 'fail')); }), [problem]);
    assert.deepEqual(about((f) => { f.tests.push(run(200, 'fail', { kind: 'verify', environment: 'production' })); }), [{ ...problem, environment: 'production', test: 'verify' }]);
    assert.deepEqual(about((f) => { f.tests.push(run(200, 'fail'), run(201, 'pass')); }), []);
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

  test('a release on its way says it too, and waits', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts((f) => { f.tests.push(run(125, 'fail')); }) } });
    const r = await reconcile(p.ctx(p.clone()), release);
    assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].problems.length], [1, 'awaiting_approval', 1]);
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
