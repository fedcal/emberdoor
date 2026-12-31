/**
 * A task that was ready to merge and whose checks changed afterwards. The record is written step by step, as `reconcile`
 * writes it, and compared with what somebody who reads the platform for the first time gets. Every order of the changes is
 * tried: no network and no git, the rules and the adapter's reading of GitHub only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { checksOf } from '../lib/adapters/github-history.mjs';
import { settle } from '../lib/settle.mjs';
import { at, sha } from './fixtures/history.mjs';
import { history, run, status, suite, workflowsOf } from './fixtures/github-history.mjs';

const COMMIT = sha('two');
const TENANT = {
  schema: 'tenant.v2', tenant: 'orders', components: [{ id: 'api', path: 'backend', stack: 'maven' }], oneEnvironment: true,
  forge: { provider: 'github', repository: 'example/orders' },
  environments: [{ schema: 'environment.v1', id: 'production', role: 'production', order: 1 }],
};

/** The facts of a task whose change is open on the commit, as the adapter would hand them over for this data. */
function factsOf(data) {
  const given = { runs: data.runs.two, suites: data.suites.two, statuses: data.statuses.two, workflows: workflowsOf(data, 'two').map((w) => ({ ...w, earlier: Array.from({ length: w.run.run_attempt - 1 }, (_, i) => w.earlier(i + 1)) })) };
  const read = checksOf(given, COMMIT);
  assert.ok(read, 'the data is read');
  const built = { commit: COMMIT, tree: sha('tree'), digests: [] };
  return {
    id: '70', project: 'example/orders', deployments: [], observations: [],
    items: [{ at: at(0), ref: 'item/70', state: 'ready', assignee: null }, { at: at(5), ref: 'item/70', state: 'ready', assignee: { provider: 'github', accountId: '2001' } }],
    branches: [{ at: at(20), ref: 'branch/feature/70' }],
    changes: [{ at: at(20), ref: 'change/318', heads: [{ commit: COMMIT, at: at(20) }], bases: [], merged: null, closed: null }],
    candidates: read.history.map(({ at: when, receipt, unsettled }) => (receipt ? { ...built, at: when, ref: `commit/${COMMIT}`, receipt } : { ...built, at: when, ref: `unsettled/${unsettled}` })),
    tests: read.tests,
  };
}

const settled = (data, steps) => {
  const out = settle({ kind: 'task', id: '70', tenant: TENANT, actor: { kind: 'engine', tenantFileCommit: sha('one') }, fileOf: () => ({ status: 'ok', tenant: TENANT, place: 1 }), facts: factsOf(data), steps });
  assert.equal(out.outcome, 'ok', `${out.reason} after ${JSON.stringify(steps.map((s) => s.to))}`);
  return out.steps;
};

/**
 * What can happen to a commit after the task was ready, each at its own time. `lint` is made again (green, red, cancelled, or
 * still running), another service posts a status, and another workflow begins and ends.
 */
const EVENTS = ['green', 'red', 'cancelled', 'running', 'pending', 'status-pass', 'status-red', 'other-begins', 'other-ends', 'never-starts', 'app-begins', 'app-ends'];

function world() {
  // Another app has said its yes before the task was ready, and may look again.
  const app = { check_suite: { id: 902 }, app: { id: 7, slug: 'some-app' } };
  const data = history((d) => { d.suites.two.push(suite(902, 41, { app: app.app })); d.runs.two.push(run(9, 'licence', 'success', 42, 45, app)); });
  let [minute, id] = [60, 100];
  const [, build] = data.runs.two;
  const green = { lint: true, status: true, other: true, started: true, app: true };
  let attempt = 1;
  let open = null;
  const happen = (event) => {
    minute += 10;
    id += 1;
    if (['green', 'red', 'cancelled', 'running'].includes(event)) {
      const conclusion = { green: 'success', red: 'failure', cancelled: 'cancelled', running: null }[event];
      if (open) {
        // The attempt that runs ends: there is no second one beside it.
        if (event === 'running') return false;
        Object.assign(open, { status: 'completed', conclusion, completed_at: at(minute) });
      } else {
        attempt += 1;
        const made = run(id, 'lint', conclusion, minute, conclusion === null ? null : minute + 5, { attempt });
        data.runs.two.unshift(made, { ...build, id: id + 1000, attempt });
        open = made;
      }
      green.lint = event === 'green';
      const isRunning = event === 'running';
      Object.assign(data.suites.two[0], { status: isRunning ? 'in_progress' : 'completed', conclusion: isRunning ? null : conclusion });
      if (!isRunning) open = null;
    } else if (event === 'pending' || event.startsWith('status-')) {
      const state = { pending: 'pending', 'status-pass': 'success', 'status-red': 'failure' }[event];
      data.statuses.two.unshift(status(id, 'ci/other', null, minute, state));
      green.status = state === 'success';
    } else if (event === 'app-begins' || event === 'app-ends') {
      const running = data.runs.two.find((r) => r.check_suite.id === 902 && r.status !== 'completed');
      const mine = data.suites.two.find((s) => s.id === 902);
      if (event === 'app-begins') {
        if (running) return false;
        data.runs.two.push(run(id, 'licence', null, minute, null, app));
        Object.assign(mine, { status: 'in_progress', conclusion: null });
        green.app = false;
      } else {
        if (!running) return false;
        Object.assign(running, { status: 'completed', conclusion: 'success', completed_at: at(minute) });
        Object.assign(mine, { status: 'completed', conclusion: 'success', updated_at: at(minute) });
        green.app = true;
      }
    } else if (event === 'never-starts') {
      if (!green.started) return false;
      data.suites.two.push(suite(904, minute, { conclusion: 'startup_failure', latest_check_runs_count: 0 }));
      green.started = false;
    } else {
      const mine = data.suites.two.find((s) => s.id === 903);
      const running = data.runs.two.find((r) => r.check_suite.id === 903 && r.status !== 'completed');
      if (event === 'other-begins') {
        if (mine) return false;
        data.suites.two.push(suite(903, minute, { status: 'in_progress', conclusion: null }));
        data.runs.two.push(run(id, 'other', null, minute, null, { check_suite: { id: 903 } }));
        green.other = false;
      } else {
        if (!running) return false;
        Object.assign(running, { status: 'completed', conclusion: 'success', completed_at: at(minute) });
        Object.assign(mine, { status: 'completed', conclusion: 'success', updated_at: at(minute) });
        green.other = true;
      }
    }
    return true;
  };
  return { data, happen, isGreen: () => Object.values(green).every(Boolean) };
}

/** Every order of at most `length` events, each event as often as it can happen. */
function* orders(length, before = []) {
  if (before.length) yield before;
  if (before.length < length) for (const event of EVENTS) yield* orders(length, [...before, event]);
}

test('whatever happens after a task is ready, in any order and however often it is looked at, the record says what a first reading says', () => {
  let tried = 0;
  for (const events of orders(4)) {
    const often = world();
    const once = world();
    let steps = settled(often.data, []);
    assert.equal(steps.at(-1).to, 'mergeable');
    const atFirst = settled(once.data, []);
    let possible = true;
    for (const event of events) {
      possible = often.happen(event) && once.happen(event);
      if (!possible) break;
      steps = settled(often.data, steps);
      assert.equal(steps.at(-1).to === 'mergeable', often.isGreen(), `${events.join(' ')}: ${steps.at(-1).to} after ${event}`);
    }
    if (!possible) continue;
    tried += 1;
    const fresh = settled(once.data, []).at(-1).to;
    assert.equal(steps.at(-1).to, fresh, `${events.join(' ')}: looked at every time`);
    assert.equal(settled(once.data, atFirst).at(-1).to, fresh, `${events.join(' ')}: looked at twice`);
  }
  assert.ok(tried > 3000, `${tried} orders`);
});
