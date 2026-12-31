/**
 * A task that was ready to merge and whose checks changed afterwards. The record is written step by step, as `reconcile`
 * writes it, and compared with what somebody who reads the platform for the first time gets. Every order of the changes is
 * tried: no network and no git, the rules and the adapter's reading of GitHub only. What the record has to say is also held
 * against a model of the few things that happen here, which shares no code with the product.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { checksOf } from '../lib/adapters/github-history.mjs';
import { counting } from '../lib/history.mjs';
import { settle } from '../lib/settle.mjs';
import { PASSING, at, digestsOf, sha } from './fixtures/history.mjs';
import { history, run, status, suite, workflowsOf } from './fixtures/github-history.mjs';

const COMMIT = sha('two');
const TENANT = {
  schema: 'tenant.v2', tenant: 'orders', components: [{ id: 'api', path: 'backend', stack: 'maven' }],
  forge: { provider: 'github', repository: 'example/orders' },
  environments: [{ schema: 'environment.v1', id: 'development', role: 'development', order: 1 }, { schema: 'environment.v1', id: 'production', role: 'production', order: 2 }],
};
/** The build of the commit and what happened to it in development, which the adapter cannot say yet: here the engine is looked at. */
const DIGESTS = digestsOf('two');
const THERE = { environment: 'development', digests: DIGESTS };

/** The facts of a task whose change is open on the commit, as the adapter would hand them over for this data. */
function factsOf(data) {
  const given = { runs: data.runs.two, suites: data.suites.two, statuses: data.statuses.two, workflows: workflowsOf(data, 'two').map((w) => ({ ...w, earlier: Array.from({ length: w.run.run_attempt - 1 }, (_, i) => w.earlier(i + 1)) })) };
  const read = checksOf(given, COMMIT);
  assert.ok(read, 'the data is read');
  const built = { commit: COMMIT, tree: sha('tree'), digests: DIGESTS };
  return {
    id: '70', project: 'example/orders', deployments: [], observations: [{ ...THERE, at: at(54), ref: 'run/1054' }],
    items: [{ at: at(0), ref: 'item/70', state: 'ready', assignee: null }, { at: at(5), ref: 'item/70', state: 'ready', assignee: { provider: 'github', accountId: '2001' } }],
    branches: [{ at: at(20), ref: 'branch/feature/70' }],
    changes: [{ at: at(20), ref: 'change/318', heads: [{ commit: COMMIT, at: at(20) }], bases: [], merged: data.merged ? { commit: sha('merge'), at: data.merged } : null, closed: null }],
    candidates: read.history.map(({ at: when, unsettled }) => (unsettled ? { ...built, at: when, ref: `unsettled/${unsettled}`, unsettled: true } : { ...built, at: when, ref: `commit/${COMMIT}` })),
    tests: [...read.tests, { ...THERE, kind: 'functional', status: 'pass', ran: 3, skipped: 0, commit: COMMIT, at: at(55), ref: 'run/1055' }],
  };
}

const BEYOND = ['merged', 'in_release'];
/** One reading of the platform, at the minute `seen`. A refusal is given back only where `mayRefuse` says one is right. */
const reading = (data, steps, seen = 59, mayRefuse = false) => {
  const out = settle({ kind: 'task', id: '70', tenant: TENANT, actor: { kind: 'engine', tenantFileCommit: sha('one') }, fileOf: () => ({ status: 'ok', tenant: TENANT, place: 1 }), facts: factsOf(data), steps, seams: PASSING, observed: at(seen) });
  if (!mayRefuse) assert.equal(out.outcome, 'ok', `${out.reason} after ${JSON.stringify(steps.map((s) => s.to))}`);
  return out;
};
const settled = (...given) => reading(...given).steps;
/** The state of the record: the steps that a later `reconciled` one left behind do not count. */
const stateOf = (steps) => counting(steps).at(-1).to;

/**
 * What can happen to a commit after the task was ready. `lint` is made again (green, red, cancelled, or still running), another
 * service posts a status, another workflow or app begins and ends, and the change is merged.
 */
const EVENTS = ['green', 'red', 'cancelled', 'running', 'pending', 'status-pass', 'status-red', 'other-begins', 'other-ends', 'never-starts', 'app-begins', 'app-ends'];
/** And what is shown late, with times that are older than the record, what happens in the second of the event before, and the merge. */
const MORE = ['late-green', 'late-red', 'late-running', 'merge', 'same-second'];

function world() {
  // Another app has said its yes before the task was ready, and may look again.
  const app = { check_suite: { id: 902 }, app: { id: 7, slug: 'some-app' } };
  const data = history((d) => { d.suites.two.push(suite(902, 41, { app: app.app })); d.runs.two.push(run(9, 'licence', 'success', 42, 45, app)); });
  let [minute, id, still] = [60, 100, false];
  const [, build] = data.runs.two;
  const green = { lint: true, status: true, other: true, started: true, app: true, late: true };
  // What is red now: a failed run of `lint` until one of it ends otherwise, a failed status until it is said again, a red check for good.
  const red = { lint: false, status: false, late: false };
  let attempt = 1;
  let open = null;
  let late = false;
  let merged = null;
  const isGreen = () => Object.values(green).every(Boolean);
  const happen = (event) => {
    if (event === 'same-second') { still = true; return true; }
    // Two attempts of a run do not begin and end in one second.
    if (!still || ['green', 'red', 'cancelled', 'running', 'merge'].includes(event)) minute += 10;
    still = false;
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
      if (!isRunning) red.lint = event === 'red';
      Object.assign(data.suites.two[0], { status: isRunning ? 'in_progress' : 'completed', conclusion: isRunning ? null : conclusion });
      if (!isRunning) open = null;
    } else if (event === 'pending' || event.startsWith('status-')) {
      const state = { pending: 'pending', 'status-pass': 'success', 'status-red': 'failure' }[event];
      data.statuses.two.unshift(status(id, 'ci/other', null, minute, state));
      green.status = state === 'success';
      if (state !== 'pending') red.status = state === 'failure';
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
    } else if (event.startsWith('late-')) {
      // Once: a check of one more app, which says that it began before the task was ready.
      if (late) return false;
      late = true;
      const conclusion = { 'late-green': 'success', 'late-red': 'failure', 'late-running': null }[event];
      const of = { check_suite: { id: 905 }, app: { id: 8, slug: 'late-app' } };
      data.suites.two.push(suite(905, 41, { app: of.app, ...(conclusion ? { conclusion } : { status: 'in_progress', conclusion: null }) }));
      data.runs.two.push(run(id, 'scan', conclusion, 48, conclusion ? 49 : null, of));
      green.late = conclusion === 'success';
      red.late = conclusion === 'failure';
    } else if (event === 'merge') {
      if (merged) return false;
      merged = at(minute);
      data.merged = merged;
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
  return { data, happen, isGreen, isRed: () => Object.values(red).some(Boolean), now: () => minute + 9, isMerged: () => Boolean(merged) };
}

/** Every order of at most `length` of these events. */
function* orders(events, length, before = []) {
  if (before.length) yield before;
  if (before.length < length) for (const event of events) yield* orders(events, length, [...before, event]);
}

/**
 * The record written one reading after each event, held at each of them against the model: merged once it was merged while all
 * was green, and from then on for good; else `mergeable` exactly when all is green, and `in_development` only with something red.
 */
function follow(events) {
  const w = world();
  let steps = settled(w.data, []);
  assert.equal(stateOf(steps), 'mergeable');
  let done = false;
  for (const event of events) {
    if (!w.happen(event)) return null;
    // After the merge a red or unfinished check cannot take it back: the record stays, and `status` says what is red.
    const mayRefuse = done && !w.isGreen();
    // Two things in one second can leave the record saying less than the platforms do. It then says so, and never more.
    const out = reading(w.data, steps, w.now(), mayRefuse || events.includes('same-second'));
    steps = out.steps;
    if (!done && !mayRefuse && out.outcome !== 'ok') {
      assert.ok(!BEYOND.includes(stateOf(steps)) && (stateOf(steps) !== 'mergeable' || w.isGreen()), `${events.join(' ')}: ${stateOf(steps)} after ${event}`);
      return null;
    }
    done ||= w.isMerged() && w.isGreen();
    const state = stateOf(steps);
    const about = `${events.join(' ')}: ${state} after ${event}`;
    assert.equal(BEYOND.includes(state), done, about);
    if (done) continue;
    assert.equal(state === 'mergeable', w.isGreen(), about);
    if (state === 'in_development') assert.ok(w.isRed(), about);
  }
  return { w, steps };
}

test('whatever happens after a task is ready, in any order, the record says what a model of it says', () => {
  let tried = 0;
  for (const events of orders(EVENTS, 4)) tried += follow(events) ? 1 : 0;
  for (const events of orders([...EVENTS, ...MORE], 3)) tried += follow(events) ? 1 : 0;
  assert.ok(tried > 8000, `${tried} orders`);
});

test('and however often it is looked at, when nothing is shown late, it says what a first reading says', () => {
  for (const events of orders(EVENTS, 3)) {
    const often = follow(events);
    if (!often) continue;
    const once = world();
    const atFirst = settled(once.data, []);
    for (const event of events) once.happen(event);
    const fresh = stateOf(settled(once.data, [], once.now()));
    assert.equal(stateOf(often.steps), fresh, `${events.join(' ')}: looked at every time`);
    assert.equal(stateOf(settled(once.data, atFirst, once.now())), fresh, `${events.join(' ')}: looked at twice`);
  }
});
