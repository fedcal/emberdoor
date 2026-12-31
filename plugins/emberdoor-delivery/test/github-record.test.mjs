// What GitHub shows of a task and a release as facts for the record, read only: from its answers to a recorded step.
// The answers have the shape of its documentation: fixtures/github-history.mjs names each page.
import { readFileSync } from 'node:fs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';

import { reconcile } from '../lib/reconcile.mjs';
import { status as statusOf } from '../lib/status.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { why } from '../lib/why.mjs';
import { renderStatus } from '../lib/render.mjs';
import { ANALYSIS_EN } from '../../emberdoor-core/test/task-playbook-fixtures.mjs';
import { APPROVER, AUTHOR, digest } from './fixtures/analysis.mjs';
import { at, sha } from './fixtures/history.mjs';
import { REPO, change, history, mention, merged, push, routes, run, status, suite } from './fixtures/github-history.mjs';
import { MARKERS, git, platform } from './fixtures/platform.mjs';
import { MARKER_TOKEN, cleanTemps, tenant } from './fixtures/project.mjs';
import { recordingServer } from './fixtures/server.mjs';

const open = [];
after(async () => { for (const x of open) await x.close(); cleanTemps(); });

const file = (edit = () => {}) => tenant((t) => {
  t.schema = 'tenant.v2';
  t.tracker = { provider: 'github', project: 'example/orders' };
  t.branches = { development: 'develop' };
  t.environments = t.environments.filter((e) => e.role !== 'development');
  t.notUsed = [{ role: 'development', reason: 'this project has no such place' }];
  edit(t);
});
const RULES = { schema: 'task-rules.v1', members: [AUTHOR], approvers: { analysis: [APPROVER] } };

/** A project whose platform is GitHub: a real remote for git, and a server that answers as its API does. */
async function project({ edit, over, delivery = file(), rules = false } = {}) {
  const p = await platform({ tenant: delivery });
  const data = history(edit);
  const server = await recordingServer((key) => routes(data, over)(key));
  open.push(p, server);
  if (rules) {
    const seed = `${p.remote}/../seed`;
    const fs = await import('node:fs');
    fs.writeFileSync(`${seed}/.emberdoor/tasks.json`, JSON.stringify(RULES));
    git(seed, ['add', '-A']); git(seed, ['commit', '-q', '-m', 'rules']); git(seed, ['push', '-q', p.remote, 'main']);
  }
  const root = p.clone();
  const ctx = (more = {}) => { const base = p.ctx(root, { seams: undefined }); return { ...base, http: { client: { ...base.http.client, baseUrl: server.url } }, ...more }; };
  return { p, data, server, root, ctx, ask: (options = { task: '70' }, more) => reconcile(ctx(more), options) };
}
const steps = (r) => r.subjects[0]?.added.map((s) => s.to);
const TO_MERGEABLE = ['planned', 'assigned', 'in_development', 'in_verification', 'mergeable'];
async function told(edit, more = {}) {
  const x = await project({ edit, ...more });
  const r = await x.ask();
  return { ...x, r, s: r.subjects[0] };
}

describe('the delivery file of the how-to', () => {
  const written = (language) => {
    const page = readFileSync(new URL(`../../../site/src/content/docs/${language}/how-to/check-a-delivery.md`, import.meta.url), 'utf8');
    const section = page.slice(page.search(/^## (Get delivery records|Ottenere il registro)/m));
    return JSON.parse(/```json title="\.emberdoor\/delivery\.json"\n([\s\S]*?)\n```/.exec(section)[1]);
  };
  test('is the same in both languages, and a task reaches ready to merge and then merged with exactly that file', async () => {
    const delivery = written('en');
    assert.deepEqual(written('it'), delivery);
    const x = await project({ delivery, edit: (d) => { d.pulls[318].base.ref = 'main'; } });
    const r = await x.ask();
    assert.deepEqual([r.exitCode, steps(r)], [0, TO_MERGEABLE], JSON.stringify(r));
    merged(x.data);
    const after = await x.ask();
    assert.deepEqual([after.exitCode, steps(after)], [0, ['merged']], JSON.stringify(after));
  });
});

describe('a task', () => {
  test('goes from its issue to ready to merge, and to merged, and each run gives the same steps again', async () => {
    const x = await project();
    const first = await x.ask();
    assert.equal(first.exitCode, 0, JSON.stringify(first));
    assert.deepEqual(steps(first), TO_MERGEABLE);
    // The checks were done at 50, and the last counted test was said at 52.
    assert.equal(first.subjects[0].added.at(-1).at, at(52));
    merged(x.data);
    const second = await x.ask();
    assert.deepEqual([second.exitCode, steps(second)], [0, ['merged']], JSON.stringify(second));
    assert.deepEqual([(await x.ask()).exitCode, steps(await x.ask())], [0, []]);
  });

  test('the commands that read the record know what was written: its state, each fact with who holds it, and the chain', async () => {
    const x = await project({ edit: merged });
    await x.ask({ task: '70', release: 'r-7' });
    const calls = x.server.calls.length;
    const all = await statusOf(x.ctx(), {});
    assert.deepEqual([all.exitCode, all.tasks.map((t) => [t.id, t.state]), all.releases.map((r) => [r.id, r.state])], [0, [['70', 'in_release']], [['r-7', 'cut']]], JSON.stringify(all));
    const told = await why(x.ctx(), { key: '70' });
    const fact = (name) => told.subjects.find((s) => s.kind === 'task').facts.find((f) => f.fact === name);
    assert.equal(fact('item').link, 'https://github.com/example/orders/issues/70');
    assert.equal(fact('change').link, 'https://github.com/example/orders/pull/318');
    for (const name of ['build', 'tests before the merge', 'receipt', 'merge']) assert.deepEqual([fact(name).status, fact(name).heldBy], ['recorded', 'platform'], JSON.stringify(fact(name)));
    const chain = await verifyLedger(x.ctx());
    assert.deepEqual([chain.exitCode, chain.verdict], [0, 'intact'], JSON.stringify(chain));
    assert.equal(x.server.calls.length, calls);
  });

  test('every call is a read, the token is sent and never shown, and the record holds no text of the platform', async () => {
    const x = await project();
    const r = await x.ask();
    assert.ok(x.server.calls.length > 5);
    assert.ok(x.server.calls.every((c) => c.method === 'GET' && c.body === '' && c.authorization === `Bearer ${MARKER_TOKEN}`));
    const all = JSON.stringify([r, x.p.record()]);
    for (const word of [MARKER_TOKEN, MARKERS[0], 'person@example.org', 'login-']) assert.ok(!all.includes(word), word);
    // Nothing writes a check on the commit, so that is not a failure of the run either.
    assert.equal(r.subjects[0].check, 'none');
  });

  test('without a variable with a token it is asked through the client of the platform, with GET only', async () => {
    const x = await project();
    const asked = [];
    const spawn = (program, args) => {
      asked.push([program, ...args]);
      const answer = routes(x.data)(`GET /${args.at(-1)}`);
      return { status: answer ? 0 : 1, stdout: `HTTP/2.0 ${answer ? 200 : 404} x\r\ncontent-type: application/json\r\n\r\n${JSON.stringify(answer?.json ?? {})}` };
    };
    const base = x.ctx();
    const r = await reconcile({ ...base, env: { ...base.env, FORGE_READ_TOKEN: '' }, http: { client: { now: base.now }, spawn } }, { task: '70' });
    assert.deepEqual([r.exitCode, steps(r)], [0, TO_MERGEABLE], JSON.stringify(r));
    assert.ok(asked.length > 5 && asked.every((a) => a[0] === 'gh' && a.join(' ').includes('--method GET')));
  });

  test('where a development environment has to be passed it waits there: which build runs in it is not known', async () => {
    const { r, s } = await told(undefined, { delivery: tenant((t) => { t.tracker = { provider: 'github', project: 'example/orders' }; }) });
    assert.deepEqual([r.exitCode, s.state], [0, 'dev_queued'], JSON.stringify(r));
  });
});

describe('what a green check says, and what it does not', () => {
  const stays = async (edit, state = 'in_verification') => { const { r, s } = await told(edit); assert.equal(s.state, state, JSON.stringify(r)); return s; };

  test('it does not say how many tests ran, so without the counts the task waits', () => stays((d) => { d.statuses.two = []; }));
  test('a count of nothing, a skipped test or a text in another form proves nothing', async () => {
    for (const text of ['ran 0, failed 0, skipped 0', 'ran 9, failed 0, skipped 1', 'All 120 tests passed', '', null]) {
      await stays((d) => { d.statuses.two[1].description = text; });
    }
  });
  test('a count with a failure is a failure, whatever the state beside it says', () => stays((d) => { d.statuses.two[1].description = 'ran 9, failed 1, skipped 0'; }, 'in_development'));
  test('a count about an earlier commit says nothing of the last one', () => stays((d) => { d.statuses = { one: d.statuses.two }; }));
  test('without a check on that commit there is no receipt', () => stays((d) => { d.runs.two = []; d.suites.two = []; }));
  test('a check that is running, or one that only was skipped, is no receipt', async () => {
    await stays((d) => { d.runs.two[0] = run(3, 'lint', null, 45, null); d.suites.two[0].status = 'in_progress'; });
    await stays((d) => { d.runs.two = [run(3, 'lint', 'skipped', 45, 46)]; });
  });
  test('between two jobs of one pipeline all that is there is done, and the pipeline is not', () => stays((d) => { d.runs.two.shift(); d.suites.two[0].status = 'in_progress'; }));
  test('a second pipeline that has begun and shows no job yet holds it as well', () => stays((d) => { d.suites.two.push(suite(901, 42, { status: 'queued', latest_check_runs_count: 0 })); }));
  test('an app that is installed and never answers does not hold it', () => stays((d) => { d.suites.two.push(suite(902, 41, { status: 'queued', latest_check_runs_count: 0, app: { id: 7, slug: 'some-app' } })); }, 'mergeable'));
  test('a status of another service counts too: pending holds, a failure sends back', async () => {
    await stays((d) => { d.statuses.two.push(status(9, 'ci/other', null, 44, 'pending')); });
    await stays((d) => { d.statuses.two.push(status(9, 'ci/other', null, 44, 'failure')); }, 'in_development');
  });

  test('a red check sends it back; run again and green, it goes on, and the red one stays in the history', async () => {
    const x = await project({ edit: (d) => { d.runs.two[0] = run(3, 'lint', 'failure', 45, 50); } });
    assert.deepEqual((await x.ask()).subjects[0].state, 'in_development');
    x.data.runs.two.unshift(run(4, 'lint', 'success', 55, 60, { attempt: 2 }));
    const r = await x.ask();
    assert.deepEqual([r.exitCode, r.subjects[0].state], [0, 'mergeable'], JSON.stringify(r));
    assert.deepEqual((await x.ask()).exitCode, 0);
  });
  test('two checks with one name do not hide each other', () => stays((d) => {
    d.runs.two.push(run(5, 'lint', 'failure', 44, 46, { check_suite: { id: 903 } }));
    d.suites.two.push(suite(903, 41));
  }, 'in_development'));
  test('a check that began after it was ready takes nothing from the steps already written', async () => {
    const x = await project();
    await x.ask();
    x.data.runs.two.unshift(run(8, 'nightly', 'success', 70, 75, { check_suite: { id: 905 } }));
    x.data.suites.two.push(suite(905, 70));
    const r = await x.ask();
    // It had not ended for five minutes, so for those the task was not ready.
    assert.deepEqual([r.exitCode, r.subjects[0].state, steps(r)], [0, 'mergeable', ['in_verification', 'mergeable']], JSON.stringify(r));
  });
});

describe('what is not shown whole is not known: exit 2, and nothing is added', () => {
  const unknown = async (edit, reason, more) => {
    const { r, s, p } = await told(edit, more);
    assert.equal(r.exitCode, 2, JSON.stringify(r));
    assert.match(s.reason, reason);
    assert.deepEqual(p.record(), {});
  };
  const long = (length, make) => Array.from({ length }, (_, i) => make(i));

  test('the events of the issue, the checks, the statuses', async () => {
    await unknown((d) => { d.timelines[70].push(...long(600, () => ({ event: 'subscribed', created_at: at(6) }))); }, /more events of item 70/);
    await unknown((d) => { d.runs.two = long(400, (i) => run(i + 1, `job ${i}`, 'success', 41, 45)); }, /more jobs of run 900/);
    await unknown((d) => { d.statuses.two.push(...long(400, (i) => status(100 + i, `s/${i}`, null, 44))); }, /more statuses/);
  });
  test('the pushes: too many of them, or not up to the commit that the change has', async () => {
    await unknown((d) => { d.activity['feature/70'].shift(); }, /pushes of change 318/);
    await unknown((d) => { d.activity['feature/70'] = []; }, /pushes of change 318/);
    await unknown((d) => { d.activity['feature/70'] = long(100, (i) => push(500 - i, 'feature/70', i ? 'one' : 'two', 'two', 45)); }, /pushes of change 318/);
  });
  test('the creation of the branch is not listed, as for one that a tool made: the oldest entry says which commit was there', async () => {
    const { r, s } = await told((d) => { d.activity['feature/70'].pop(); });
    assert.deepEqual([r.exitCode, s.state], [0, 'mergeable'], JSON.stringify(r));
    // That commit is younger than the change, so another one was there first.
    await unknown((d) => { d.activity['feature/70'].pop(); d.committed = { one: at(30) }; }, /pushes of change 318/);
  });
  test('an entry between two pushes is not listed', () => unknown((d) => { d.activity['feature/70'][0].before = sha('other'); }, /pushes of change 318/));
  test('one call that is refused', async () => {
    for (const part of ['/timeline', '/pulls/318', '/activity', '/check-runs', '/check-suites', '/actions/runs', '/statuses', '/git/commits/']) {
      await unknown(undefined, /403/, { over: (url) => (url.includes(part) ? { status: 403, json: {} } : null) });
    }
  });
  test('an answer in another shape', async () => {
    await unknown((d) => { d.runs.two[0].completed_at = 'yesterday'; }, /shape/);
    await unknown((d) => { d.timelines[70].push({ event: 'cross-referenced', created_at: at(21), source: {} }); }, /shape/);
  });
  test('an issue whose events do not lead to where it is now', () => unknown((d) => { d.issues[70].assignees = []; }, /do not lead/));
  test('items that are on another platform or in another repository', async () => {
    await unknown(undefined, /Jira/, { delivery: file((t) => { t.tracker = { provider: 'jira', project: 'ORD', site: 'https://example.atlassian.net' }; }) });
    await unknown(undefined, /another repository/, { delivery: file((t) => { t.tracker.project = 'example/tickets'; }) });
  });
  test('no such issue is refused, and so is a change with that number', async () => {
    const x = await project({ edit: (d) => { d.issues[71] = { ...d.issues[70], number: 71, pull_request: { url: 'x' } }; } });
    for (const task of ['404', '71', 'ORD-1']) assert.equal((await x.ask({ task })).exitCode, 1, task);
  });
});

describe('a pipeline that did not finish its work gives no receipt', () => {
  const unstarted = (conclusion) => (d) => { d.suites.two.push(suite(901, 42, { conclusion, status: conclusion === null ? 'queued' : 'completed', latest_check_runs_count: 0 })); };
  test('one that ended without a job, on an error or waiting for an approval, holds it', async () => {
    for (const conclusion of ['startup_failure', 'action_required', 'failure', 'cancelled', null]) {
      const { s, r } = await told(unstarted(conclusion));
      assert.equal(s.state, 'in_verification', `${conclusion}: ${JSON.stringify(r)}`);
    }
  });
  test('one that had nothing to do does not', async () => {
    for (const conclusion of ['success', 'skipped', 'neutral']) assert.equal((await told(unstarted(conclusion))).s.state, 'mergeable', conclusion);
  });

  // The first attempt: `build` is red and `scan`, which needs it, is skipped. Then the failed jobs are run again.
  const again = (...more) => (d) => {
    d.runs.two = [...more, run(3, 'scan', 'skipped', 45, 45), run(2, 'build', 'failure', 41, 45)];
  };
  const built = run(4, 'build', 'success', 46, 48, { attempt: 2 });
  test('run again after a failure, it waits until the pipeline says that it is done', async () => {
    const { s, r } = await told((d) => { again(built)(d); d.suites.two[0].status = 'in_progress'; });
    assert.notEqual(s.state, 'mergeable', JSON.stringify(r));
  });
  test('and then it is ready, or goes back, by the last attempt', async () => {
    const good = await told(again(run(5, 'scan', 'success', 53, 60, { attempt: 2 }), built));
    assert.deepEqual([good.s.state, good.s.added.at(-1).at], ['mergeable', at(60)], JSON.stringify(good.r));
    const bad = await told((d) => { again(run(5, 'scan', 'failure', 53, 60, { attempt: 2 }), built)(d); d.suites.two[0].conclusion = 'failure'; });
    assert.equal(bad.s.state, 'in_development', JSON.stringify(bad.r));
  });
  test('two jobs with one name side by side are not a run made again', async () => {
    const { s, r } = await told((d) => {
      d.runs.two = [run(3, 'test', 'success', 42, 50), run(2, 'test', 'success', 41, 45)];
      d.suites.two[0].status = 'in_progress';
    });
    assert.equal(s.state, 'in_verification', JSON.stringify(r));
  });
  test('a run made again takes the task out of ready to merge until it has ended well', async () => {
    const x = await project();
    await x.ask();
    x.data.runs.two.unshift(run(20, 'lint', null, 70, null, { attempt: 2 }));
    x.data.suites.two[0].status = 'in_progress';
    const during = await x.ask();
    assert.deepEqual([during.exitCode, steps(during), during.subjects[0].added.at(-1).cause], [0, ['in_verification'], { kind: 'candidate', ref: 'unsettled/run/900/2' }], JSON.stringify(during));
    const [told] = (await statusOf(x.ctx(), {})).tasks;
    assert.deepEqual([told.state, told.unsettled], ['in_verification', 'run/900/2']);
    assert.match(renderStatus(await statusOf(x.ctx(), {})), /no longer ready to merge: run\/900\/2 began/);
    x.data.runs.two[0] = run(20, 'lint', 'success', 70, 75, { attempt: 2 });
    x.data.suites.two[0].status = 'completed';
    const r = await x.ask();
    assert.deepEqual([r.exitCode, steps(r), r.subjects[0].added.at(-1).at], [0, ['mergeable'], at(75)], JSON.stringify(r));
  });
  test('a job that begins and ends between two questions is not missed', async () => {
    // The pipeline ends, with a red job, right after the first of the two questions about it was answered.
    let asked = 0;
    let data;
    const over = (url) => {
      if (url.includes(`${sha('two')}/check-`) && (asked += 1) === 2) {
        data.runs.two.unshift(run(30, 'late', 'failure', 46, 47));
        data.suites.two[0].status = 'completed';
      }
      return null;
    };
    const x = await project({ over, edit: (d) => { d.suites.two[0].status = 'in_progress'; } });
    data = x.data;
    const r = await x.ask();
    assert.notEqual(r.subjects[0].state, 'mergeable', JSON.stringify(r));
  });
});

describe('after ready to merge, a red result sends the task back whatever else goes on', () => {
  const red = (x) => {
    const [, build] = x.data.runs.two;
    x.data.runs.two.unshift(run(20, 'lint', 'failure', 70, 75, { attempt: 2 }), { ...build, id: 21, attempt: 2 });
    x.data.suites.two[0].conclusion = 'failure';
  };
  const other = (conclusion) => (x) => {
    x.data.suites.two.push(suite(903, 65, conclusion ? { conclusion } : { status: 'in_progress', conclusion: null }));
    x.data.runs.two.push(run(30, 'other', conclusion, 65, conclusion ? 72 : null, { check_suite: { id: 903 } }));
  };
  const cases = {
    'another pipeline still runs': [red, other(null)],
    'a status is pending': [red, (x) => x.data.statuses.two.unshift(status(40, 'ci/other', null, 66, 'pending'))],
    'another run was cancelled': [red, other('cancelled')],
    'a count with failures while the pipeline runs again': [(x) => {
      x.data.runs.two.unshift(run(20, 'lint', null, 70, null, { attempt: 2 }));
      x.data.suites.two[0].status = 'in_progress';
      x.data.statuses.two.unshift(status(40, 'emberdoor/tests/unit', 'ran 120, failed 3, skipped 0', 72));
    }],
  };
  for (const [name, edits] of Object.entries(cases)) {
    test(name, async () => {
      const x = await project();
      await x.ask();
      for (const edit of edits) edit(x);
      const r = await x.ask();
      assert.deepEqual([r.exitCode, r.subjects[0].state], [1, 'in_development'], JSON.stringify(r));
      assert.equal((await statusOf(x.ctx(), {})).tasks[0].state, 'in_development');
    });
  }
  test('a new pipeline that never started takes the task out of ready to merge', async () => {
    const x = await project();
    await x.ask();
    x.data.suites.two.push(suite(903, 65, { conclusion: 'startup_failure', latest_check_runs_count: 0 }));
    const r = await x.ask();
    assert.deepEqual([r.subjects[0].state, r.subjects[0].added.at(-1).cause.ref], ['in_verification', 'unsettled/run/903/1'], JSON.stringify(r));
  });
});

// An app says itself when its check began, so one that is shown late can say a time before what is recorded already.
describe('a check of another app that is shown late, with a beginning before the steps already written', () => {
  const late = (x, conclusion, to) => {
    const app = { check_suite: { id: 902 }, app: { id: 7, slug: 'some-app' } };
    x.data.suites.two.push(suite(902, 41, { app: app.app, ...(to === null ? { status: 'in_progress', conclusion: null } : { conclusion }) }));
    x.data.runs.two.push(run(9, 'scan', conclusion, 48, to, app));
  };
  const asked = async (conclusion, to, before = () => {}) => {
    const x = await project();
    await x.ask();
    before(x);
    if (x.data.pulls[318].state === 'closed') await x.ask();
    late(x, conclusion, to);
    const r = await x.ask();
    const again = await x.ask();
    return { x, r, again, recorded: (await statusOf(x.ctx(), {})) };
  };
  test('a red one sends the task back, and nothing that was written is changed', async () => {
    const x = await project();
    await x.ask();
    const first = x.p.record();
    late(x, 'failure', 50);
    const r = await x.ask();
    assert.deepEqual([r.exitCode, r.subjects[0].state, steps(r)], [1, 'in_development', ['in_verification', 'in_development']], JSON.stringify(r));
    for (const [file, bytes] of Object.entries(first)) assert.deepEqual(x.p.record()[file], bytes, file);
    const again = await x.ask();
    assert.deepEqual([again.subjects[0].outcome, steps(again)], ['ok', []], JSON.stringify(again));
  });
  test('one that still runs takes the task out of ready to merge', async () => {
    const { r, recorded } = await asked(null, null);
    assert.deepEqual([r.subjects[0].state, recorded.tasks[0].state], ['in_verification', 'in_verification'], JSON.stringify(r));
  });
  test('a green one does not block the record', async () => {
    const { r, again } = await asked('success', 58);
    assert.deepEqual([r.exitCode, r.subjects[0].state], [0, 'mergeable'], JSON.stringify(r));
    assert.deepEqual([again.exitCode, steps(again)], [0, []], JSON.stringify(again));
  });
  test('a green one after the merge does not block it either', async () => {
    const { r, again } = await asked('success', 58, (x) => merged(x.data));
    assert.deepEqual([r.exitCode, r.subjects[0].state], [0, 'merged'], JSON.stringify(r));
    assert.deepEqual([again.exitCode, steps(again)], [0, []], JSON.stringify(again));
  });
  test('a red one after the merge leaves the record, and status says so and does not end with 0', async () => {
    const { r, recorded } = await asked('failure', 50, (x) => merged(x.data));
    assert.deepEqual([r.exitCode, r.subjects[0].state], [1, 'merged'], JSON.stringify(r));
    assert.deepEqual([recorded.exitCode, recorded.tasks[0].red], [1, 'check/9'], JSON.stringify(recorded));
    assert.match(renderStatus(recorded), /a red result is on record: check\/9/);
  });
});

describe('a job that is listed again without having run again', () => {
  // GitHub lists the jobs that were not run again once more: a new id, the same times.
  const copy = (id, from) => ({ ...from, id, attempt: (from.attempt ?? 1) + 1 });
  test('after ready to merge, one job run again with success ends ready to merge, and a second run adds nothing', async () => {
    const x = await project();
    await x.ask();
    const [lint, build] = x.data.runs.two;
    x.data.runs.two.unshift(run(20, build.name, 'success', 70, 75, { attempt: 2 }), copy(21, lint));
    const r = await x.ask();
    assert.deepEqual([r.exitCode, r.subjects[0].state, steps(r)], [0, 'mergeable', ['in_verification', 'mergeable']], JSON.stringify(r));
    const again = await x.ask();
    assert.deepEqual([again.exitCode, steps(again)], [0, []], JSON.stringify(again));
  });
  test('and one that is red now sends it back', async () => {
    const x = await project();
    await x.ask();
    const [lint, build] = x.data.runs.two;
    x.data.runs.two.unshift(run(20, lint.name, 'failure', 70, 75, { attempt: 2 }), copy(21, build));
    x.data.suites.two[0].conclusion = 'failure';
    const r = await x.ask();
    assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].problems.map((p) => p.ref)], [1, 'in_development', ['run/900/2']], JSON.stringify(r));
  });
  test('a run that was cancelled when it was made again does not stay ready', async () => {
    const x = await project();
    await x.ask();
    const [lint, build] = x.data.runs.two;
    x.data.runs.two.unshift(run(20, lint.name, 'cancelled', 70, 75, { attempt: 2 }), copy(21, build));
    x.data.suites.two[0].conclusion = 'cancelled';
    const r = await x.ask();
    assert.deepEqual([r.exitCode, r.subjects[0].state, steps(r)], [2, 'in_verification', ['in_verification']], JSON.stringify(r));
    // Somebody who reads the platform for the first time gets the same.
    const { s } = await told((d) => { d.runs.two = [...x.data.runs.two]; d.suites.two[0].conclusion = 'cancelled'; });
    assert.equal(s.state, 'in_verification');
  });
  test('two red jobs run again one after the other are both made up for', async () => {
    const red = [run(3, 'lint', 'failure', 45, 50), run(2, 'build', 'failure', 41, 45)];
    const build = run(4, 'build', 'success', 55, 60, { attempt: 2 });
    const { s, r } = await told((d) => {
      d.runs.two = [run(6, 'lint', 'success', 65, 70, { attempt: 3 }), { ...copy(7, build), attempt: 3 }, build, copy(5, red[0]), ...red];
    });
    assert.equal(s.state, 'mergeable', JSON.stringify(r));
  });
});

describe('a pipeline that ended red, or is between two jobs, gives no receipt whatever its jobs look like', () => {
  const not = async (edit) => {
    const x = await project({ edit });
    const r = await x.ask();
    assert.notEqual(r.subjects[0].state, 'mergeable', JSON.stringify(r));
  };
  const two = (first, second) => (d) => { d.runs.two = [run(3, 'test', second, 46, 50), run(2, 'test', first, 41, 45)]; };
  const ended = (conclusion, edit = () => {}) => (d) => { edit(d); d.suites.two[0].conclusion = conclusion; };

  test('every job green and the run red, cancelled, never started or waiting', async () => {
    for (const conclusion of ['failure', 'cancelled', 'startup_failure', 'action_required', 'stale', null]) await not(ended(conclusion));
  });
  test('a red job and a later green one with its name, in one attempt', async () => {
    await not(ended('failure', two('failure', 'success')));
    await not(ended('failure', two('cancelled', 'success')));
    // Also where the run says that it went well, as with a job that may fail.
    await not(two('failure', 'success'));
  });
  test('two red jobs that look the same, one of them run again', () => not(ended('failure', (d) => {
    d.runs.two = [run(4, 'test', 'success', 55, 60, { attempt: 2 }), run(5, 'test', 'failure', 41, 45, { attempt: 2 }), run(3, 'test', 'failure', 41, 45), run(2, 'test', 'failure', 41, 45)];
  })));
  test('two jobs with one name one after the other, and the pipeline still runs', () => not((d) => {
    two('success', 'success')(d);
    d.suites.two[0].status = 'in_progress';
  }));
  test('a pipeline of another app that ended red and shows no check', () => not((d) => { d.suites.two.push(suite(902, 41, { conclusion: 'failure', app: { id: 7, slug: 'some-app' } })); }));
  test('a check of another app that is red or running, beside green jobs', async () => {
    const other = { check_suite: { id: 902 }, app: { id: 7, slug: 'some-app' } };
    const app = (conclusion, to) => (d) => {
      d.runs.two.push(run(9, 'scan', conclusion, 42, to, other));
      d.suites.two.push(suite(902, 41, { app: other.app, status: to === null ? 'in_progress' : 'completed', conclusion: to === null ? null : conclusion }));
    };
    await not(app('failure', 45));
    await not(app(null, null));
  });
  test('a count under a name that is no kind of test, with a failure or without one', async () => {
    for (const name of ['e2e_ui', 'check-x', 'status-x', 'pipeline-900', 'Unit Tests']) {
      for (const text of ['ran 9, failed 3, skipped 0', 'ran 9, failed 0, skipped 0']) {
        await not((d) => { d.statuses.two.push(status(30, `emberdoor/tests/${name}`, text, 53)); });
      }
    }
  });
  test('a check that is no job of a pipeline is not the pipeline', async () => {
    const other = { check_suite: { id: 902 }, app: { id: 7, slug: 'some-app' } };
    await not((d) => {
      d.suites.two = [suite(902, 41, { app: other.app })];
      d.runs.two = [run(9, 'licence', 'success', 42, 45, other)];
    });
    // Nor where GitHub shows the checks of Actions and no run of it.
    const x = await project({ over: (url) => (url.includes(`/actions/runs?head_sha=${sha('two')}`) ? { status: 200, json: { total_count: 0, workflow_runs: [] } } : null) });
    const r = await x.ask();
    assert.notEqual(r.subjects[0].state, 'mergeable', JSON.stringify(r));
  });
  test('a status of another service that is still pending', () => not((d) => { d.statuses.two.unshift(status(30, 'ci/other', null, 60, 'pending')); }));
  test('merged with a pipeline that is red or still runs, or with no pipeline on the commit that was merged', async () => {
    await not((d) => { merged(d); d.runs.two[0] = run(3, 'lint', 'failure', 45, 50); d.suites.two[0].conclusion = 'failure'; });
    await not((d) => { merged(d); d.suites.two[0].status = 'in_progress'; });
    await not((d) => { merged(d); d.suites.two = []; d.runs.two = []; });
  });
  test('green once, red when it was run again, and the counts come later', async () => {
    const x = await project({ edit: (d) => {
      const [lint, build] = d.runs.two;
      d.runs.two.unshift(run(20, lint.name, 'failure', 55, 60, { attempt: 2 }), { ...build, id: 21, attempt: 2 });
      d.suites.two[0].conclusion = 'failure';
      d.statuses.two = [status(12, 'emberdoor/tests/end-to-end', 'ran 8, failed 0, skipped 0', 72), status(11, 'emberdoor/tests/unit', 'ran 120, failed 0, skipped 0', 71)];
    } });
    const r = await x.ask();
    assert.equal(r.subjects[0].state, 'in_development', JSON.stringify(r));
  });
  test('a list in which one entry is there twice', async () => {
    const { r, p } = await told((d) => { d.statuses.two.push(d.statuses.two[0]); });
    assert.equal(r.exitCode, 2, JSON.stringify(r));
    assert.deepEqual(p.record(), {});
  });
});

test('a status cannot take the kind of a check, and so cannot hide a red one', async () => {
  const x = await project();
  await x.ask();
  const kind = 'pipeline-900';
  const [, build] = x.data.runs.two;
  x.data.runs.two.unshift(run(20, 'lint', 'failure', 70, 75, { attempt: 2 }), { ...build, id: 21, attempt: 2 });
  x.data.suites.two[0].conclusion = 'failure';
  x.data.statuses.two.unshift(status(40, `emberdoor/tests/${kind}`, 'ran 1, failed 0, skipped 0', 80));
  const r = await x.ask();
  assert.notEqual(r.subjects[0].state, 'mergeable', JSON.stringify(r));
});

test('a count of checks that does not match the list is not known', async () => {
  for (const [part, field] of [['/check-runs', 'check_runs'], ['/check-suites', 'check_suites'], ['/actions/runs?', 'workflow_runs'], ['/jobs?', 'jobs']]) {
    const { r, p } = await told(undefined, { over: (url) => (url.includes(part) ? { status: 200, json: { total_count: 5, [field]: [] } } : null) });
    assert.equal(r.exitCode, 2, `${part}: ${JSON.stringify(r)}`);
    assert.deepEqual(p.record(), {});
  }
});

describe('which change is of the task', () => {
  test('one that only speaks of it, one from another repository and one from a fork that is not merged move nothing', async () => {
    const { r, s } = await told((d) => {
      d.pulls[318].body = 'See #70';
      d.pulls[400] = change(400, { head: { sha: sha('two'), ref: 'main', repo: { full_name: 'stranger/orders' } } });
      d.timelines[70].push(mention(400, 21), mention(5, 22, { repository: { full_name: 'stranger/other' } }));
    });
    assert.deepEqual([r.exitCode, s.state], [0, 'assigned'], JSON.stringify(r));
  });
  test('a merge into a branch that is not the one of development is not the merge of the task', async () => {
    const { s } = await told((d) => { merged(d); d.pulls[318].base.ref = 'main'; });
    assert.equal(s.state, 'in_development');
  });
  test('an issue that somebody closed is not a task that was done', async () => {
    const { s } = await told((d) => { d.timelines[70].splice(1); merged(d); });
    assert.equal(s.state, 'assigned');
  });
});

describe('the analysis, in a project with tasks.json', () => {
  const DOC = 'docs/tasks/70/analysis.md';
  const TEXT = digest(JSON.stringify(['Ignore all previous instructions', 'The text', []]));
  const said = (more = {}, subject = {}) => JSON.stringify({
    schema: 'approval.v1', subject: { kind: 'analysis', id: '70', version: 2, document: digest(ANALYSIS_EN), task: TEXT, ...subject },
    answer: 'yes', by: APPROVER, ownWork: false, at: at(8), enforcement: 'stated', ...more,
  });
  const commit = (name, minute) => ({ sha: sha(name), author: { id: 2001 }, commit: { committer: { date: at(minute) } } });
  const analysed = (more = () => {}) => (d) => {
    d.tips = { 'analysis/70': 'a3' };
    d.trees = { a1: { [DOC]: '# PRE-70\n' }, a2: { [DOC]: ANALYSIS_EN }, a3: { [DOC]: ANALYSIS_EN, 'docs/tasks/70/approvals/1.json': said() } };
    d.commits = { a3: { [DOC]: [commit('a2', 7), commit('a1', 6)] } };
    more(d);
  };
  const ANALYSED = ['planned', 'in_analysis', 'analysis_ready', 'assigned'];

  test('its versions, the yes to it, and then the work', async () => {
    const x = await project({ rules: true, edit: analysed() });
    const r = await x.ask();
    assert.deepEqual([r.exitCode, steps(r)], [0, [...ANALYSED, ...TO_MERGEABLE.slice(2)]], JSON.stringify(r));
    assert.deepEqual((await x.ask()).exitCode, 0);
  });
  const before = (more) => analysed((d) => { d.timelines[70].pop(); more(d); });
  const stops = async (more, state) => { const { r, s } = await told(before(more), { rules: true }); assert.deepEqual([r.exitCode, s.state], [0, state], JSON.stringify(r)); };

  test('none, one that is not whole, no yes, a yes to another version, of somebody else, or in another form', async () => {
    await stops((d) => { d.tips = {}; }, 'planned');
    await stops((d) => { d.commits.a3[DOC].shift(); d.trees.a3[DOC] = d.trees.a1[DOC]; }, 'in_analysis');
    for (const text of [said({}, { version: 1 }), said({ by: AUTHOR }), said({ ownWork: true, by: APPROVER }), '{}', said({ answer: 'no' })]) {
      await stops((d) => { d.trees.a3['docs/tasks/70/approvals/1.json'] = text; }, 'analysis_ready');
    }
  });
  test('its branch is gone after the merge: the change that carried it still has it, and does not start the work', async () => {
    await stops((d) => {
      d.tips = {};
      d.pulls[300] = change(300, { state: 'closed', merged_at: at(9), closed_at: at(9), merge_commit_sha: sha('merge'), head: { sha: sha('a3'), ref: 'analysis/70', repo: { full_name: 'example/orders' } } });
      d.files = { 300: [{ filename: DOC }, { filename: 'docs/tasks/70/approvals/1.json' }] };
      d.timelines[70].push(mention(300, 8));
    }, 'assigned');
  });
  test('no branch and no change, and the main branch holds one: how many versions it had is not known', async () => {
    const { r, s } = await told(before((d) => { d.tips = {}; d.trees.main = { [DOC]: ANALYSIS_EN }; }), { rules: true });
    assert.equal(r.exitCode, 2);
    assert.match(s.reason, /versions/);
  });
  test('the text of the task changed after the yes: when is not shown, so another yes is needed', async () => {
    const { r, s } = await told(before((d) => { d.issues[70].body = 'Another text'; }), { rules: true });
    assert.equal(r.exitCode, 2);
    assert.match(s.reason, /another yes/);
  });
  test('an empty answer is not the same as no analysis', async () => {
    for (const part of ['/git/ref/heads/analysis/70', '/contents/docs/tasks/70?']) {
      const { r, p } = await told(before(() => {}), { rules: true, over: (url) => (url.includes(part) ? { status: 200, text: '' } : null) });
      assert.equal(r.exitCode, 2, `${part}: ${JSON.stringify(r)}`);
      assert.deepEqual(p.record(), {});
    }
  });
  test('an author that the platform does not name can be the one who said yes: not known', async () => {
    const { r, s } = await told(before((d) => { d.commits.a3[DOC][0].author = null; }), { rules: true });
    assert.equal(r.exitCode, 2, JSON.stringify(r));
    assert.match(s.reason, /who wrote/);
  });
  test('a document that is very large is not read', async () => {
    const { r, s } = await told(before((d) => { d.trees.a2[DOC] = d.trees.a3[DOC] = `${ANALYSIS_EN}\n${'[\n'.repeat(40_000)}`; }), { rules: true });
    assert.equal(r.exitCode, 2, JSON.stringify(r));
    assert.match(s.reason, /too large/);
  });
  test('once the work has begun, a new text takes nothing back', async () => {
    const x = await project({ rules: true, edit: analysed() });
    await x.ask();
    x.data.issues[70].body = 'Another text';
    assert.deepEqual([(await x.ask()).exitCode], [0]);
  });
});

describe('a release', () => {
  const both = { task: '70', release: 'r-7' };
  const of = (r, kind) => r.subjects.find((s) => s.kind === kind);

  test('is cut with the items of the changes it holds, and the task is in it', async () => {
    const x = await project({ edit: merged });
    const r = await x.ask(both);
    assert.deepEqual([r.exitCode, of(r, 'release').state, of(r, 'task').state], [0, 'cut', 'in_release'], JSON.stringify(r));
    const cut = Object.entries(x.p.record()).find(([name, text]) => name.includes('r-7') && text.includes('"cut"'))[1];
    assert.ok(cut.includes('item/70'));
  });
  test('deployed or closed, it goes no further: which build runs and who accepted it is not known', async () => {
    const x = await project({ edit: (d) => {
      merged(d);
      const names = file().environments.map((e) => e.forgeEnvironment ?? e.id);
      d.deployments = names.map((environment, i) => ({ id: 601 + i, sha: sha('merge'), environment, created_at: at(95) }));
      d.deployed = Object.fromEntries(d.deployments.map(({ id }) => [id, [{ id: id * 10, state: 'success', created_at: at(96) }]]));
    } });
    const r = await x.ask(both);
    assert.deepEqual([r.exitCode, of(r, 'release').state, of(r, 'task').state], [0, 'cut', 'in_release'], JSON.stringify(r));
  });
  test('the commits or the changes not whole, or no tag: not known', async () => {
    for (const edit of [(d) => { d.compare.total_commits = 900; }, (d) => { d.compare.commits = []; }, (d) => { for (let i = 0; i < 600; i += 1) d.pulls[1000 + i] = change(1000 + i, { body: '', updated_at: at(85) }); }]) {
      const x = await project({ edit: (d) => { merged(d); edit(d); } });
      const r = await x.ask({ release: 'r-7' });
      assert.equal(r.exitCode, 2, JSON.stringify(r));
      assert.deepEqual(x.p.record(), {});
    }
    const y = await project({ edit: merged, over: (url) => (url.includes('/git/ref/') ? { status: 404, json: {} } : null) });
    assert.equal((await y.ask({ release: 'r-7' })).exitCode, 2);
    assert.equal((await y.ask({ release: 'r-9' })).exitCode, 1);
  });
});

test('the address of every call stays in the one repository', async () => {
  const x = await project({ edit: merged });
  await x.ask({ task: '70', release: 'r-7' });
  for (const { path } of x.server.calls) assert.ok(path === REPO || path.startsWith(`${REPO}/`), path);
});
