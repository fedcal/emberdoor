// The reader of a real platform, read only: REQ-DELIV-012, -013, -057.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { run } from '../lib/cli.mjs';
import { read } from '../lib/read.mjs';
import { STATES } from '../lib/states.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { MARKER_TOKEN, cleanTemps, project, tenant } from './fixtures/project.mjs';
import { fakeTime, recordingServer } from './fixtures/server.mjs';
import { REPO, check, github, issue, pull, sha, time } from './fixtures/github.mjs';

const servers = [];
after(async () => { for (const s of servers) await s.close(); cleanTemps(); });

const mine = (edit = () => {}) => tenant((t) => {
  t.tracker = { provider: 'github', project: 'acme/shop' };
  t.forge = { ...t.forge, provider: 'github', repository: 'acme/shop', credentials: { token: 'SHOP_TOKEN' } };
  t.environments = t.environments.slice(0, 1).flatMap((e) => [
    { schema: 'environment.v1', id: 'acceptance', role: 'acceptance', order: 2, forgeEnvironment: 'staging', label: 'Collaudo' },
    { schema: 'environment.v1', id: 'production', role: 'production', order: 3, forgeEnvironment: 'live' }]);
  edit(t);
});

/** Everything `read` needs, against the recorded answers. */
async function setup({ edit, over, file = mine(), env = { SHOP_TOKEN: MARKER_TOKEN }, client = {} } = {}) {
  const server = await recordingServer(github(edit, over));
  servers.push(server);
  const clock = fakeTime();
  const root = project(file);
  const ctx = { root, kernel, env, now: clock.now, http: { client: { baseUrl: server.url, now: clock.now, sleep: clock.sleep, random: () => 0, ...client } } };
  return { server, ctx, root };
}
const get = async (options, more) => { const s = await setup(more); return { ...s, r: await read(s.ctx, options) }; };
const task = (r, id) => r.tasks.find((t) => t.id === id);
const fact = (x, name) => x.facts.find((f) => f.fact === name);

describe('tasks', () => {
  test('an open item with nobody on it is planned, and says what it waits for', async () => {
    const { r } = await get();
    assert.equal(r.exitCode, 0, JSON.stringify(r.gaps));
    const t = task(r, '11');
    assert.deepEqual([t.state, t.since, t.waitsFor.actor], ['planned', time(1), 'tracker']);
    assert.equal(fact(t, 'assignee').status, 'none');
    assert.equal(fact(t, 'change').status, 'none');
  });

  test('a failed check sends an assigned task back to development; a skipped check is not a passed one', async () => {
    const { r } = await get();
    const t = task(r, '12');
    assert.equal(t.state, 'in_development');
    assert.deepEqual(fact(t, 'checks').detail, { passed: 1, failed: 1, skipped: 1, running: 0, other: 0 });
    assert.deepEqual(fact(t, 'assignee').detail, { provider: 'github', accountId: '902' });
  });

  test('a change from the branch of the analysis does not start development', async () => {
    const { r } = await get({}, { edit: (d) => { for (const p of d.pulls) if (/#12\b/.test(p.body)) p.head.ref = 'analysis/12'; } });
    assert.deepEqual([task(r, '12').state, task(r, '12').reached], [null, 'assigned']);
  });

  test('with a development branch, a change into another one is not followed', async () => {
    const file = (development) => mine((t) => { t.schema = 'tenant.v2'; t.branches = { development }; t.forge.defaultBranch = 'trunk'; });
    assert.equal(task((await get({}, { file: file('main') })).r, '12').state, 'in_development');
    assert.equal(task((await get({}, { file: file('develop') })).r, '12').reached, 'in_development');
  });

  test('where the group has rules for its tasks, a planned one is not known: its analysis is not read', async () => {
    const s = await setup();
    fs.writeFileSync(path.join(s.root, '.emberdoor', 'tasks.json'), '{');
    const t = task(await read(s.ctx, {}), '12');
    assert.deepEqual([t.state, t.reached], [null, 'planned']);
    assert.match(t.reason, /goes through an analysis/);
  });

  test('all checks passed does not mean tested: how many tests ran and what was built are not known', async () => {
    const { r } = await get({}, { edit: (d) => { d.checks['head-21'] = [check(1, 'success')]; } });
    const t = task(r, '12');
    assert.equal(t.state, 'in_verification');
    for (const name of ['tests', 'build']) assert.equal(fact(t, name).status, 'not-known', name);
  });

  test('merged and closed is not delivered: the state is not known, and it says why and how far it got', async () => {
    const { r } = await get();
    const t = task(r, '13');
    assert.equal(t.state, null);
    assert.equal(t.reached, 'in_verification');
    assert.match(t.reason, /merged/);
    assert.equal(fact(t, 'change').value, 'merged');
    // The time beside `closed` is when it was closed, not when it was opened.
    assert.deepEqual([fact(t, 'item').value, fact(t, 'item').at], ['closed as completed', time(6)]);
    assert.equal(fact(t, 'release').value, 'v2');
    assert.ok(r.tasks.every((x) => !['delivered', 'merged'].includes(x.state)));
  });

  test('closed as completed with no change that shows it is not known, never done', async () => {
    const { r } = await get({}, { edit: (d) => { d.pulls = []; } });
    assert.equal(task(r, '13').state, null);
    assert.match(task(r, '13').reason, /closed/);
  });

  test('closed as not planned is cancelled', async () => {
    assert.equal(task((await get()).r, '14').state, 'cancelled');
  });

  test('a stranger\'s fork that says it closes an item does not move it', async () => {
    const { r } = await get();
    assert.equal(task(r, '15').state, 'planned');
    assert.match(fact(task(r, '15'), 'change').reason, /fork/);
  });

  test('an open change on an item nobody took is not known, and not planned', async () => {
    const { r } = await get({}, { edit: (d) => { d.issues.find((i) => i.number === 12).assignees = []; d.timelines[12] = []; } });
    assert.deepEqual([task(r, '12').state, task(r, '12').reached], [null, 'planned']);
  });

  test('no check given is not known: it may be that none ran, or that the platform deleted them', async () => {
    const { r } = await get({}, { edit: (d) => { d.checks = {}; } });
    assert.equal(fact(task(r, '13'), 'checks').status, 'not-known');
    assert.match(fact(task(r, '13'), 'checks').reason, /no longer keeps/);
  });

  test('several items closed by one change: each address is asked once', async () => {
    const edit = (d) => { d.pulls[1].body = 'Closes #13, closes #12, closes #11'; };
    const { r, server } = await get({}, { edit });
    assert.ok(['11', '12', '13'].every((id) => fact(task(r, id), 'change').ref));
    const paths = server.calls.map((c) => c.path);
    assert.deepEqual(paths.filter((x, i) => paths.indexOf(x) !== i), []);
  });

  test('one item only: nothing else is in the answer; one that is not there exits 1', async () => {
    const one = (await get({ key: '12' })).r;
    assert.deepEqual([one.tasks.map((t) => t.id), one.releases], [['12'], []]);
    const none = (await get({ key: '999' })).r;
    assert.deepEqual([none.verdict, none.exitCode], ['unknown', 1]);
    const change = (await get({ key: '21' })).r;
    assert.equal(change.exitCode, 1);
  });
});

describe('releases and environments', () => {
  test('the newest release is cut, and says what it carries; an older one is not known', async () => {
    const { r } = await get({}, { edit: (d) => { d.deployments = []; } });
    const [v2, v1] = r.releases;
    assert.deepEqual([v2.id, v2.state, v2.since], ['v2', 'cut', time(7)]);
    assert.deepEqual(fact(v2, 'items').detail, ['13']);
    assert.equal(fact(v2, 'build').status, 'not-known');
    assert.deepEqual([v1.id, v1.state], ['v1', null]);
  });

  test('a deployment that succeeded does not say what was accepted, approved or is running', async () => {
    const { r } = await get();
    const v2 = r.releases[0];
    assert.equal(v2.state, null);
    assert.equal(fact(v2, 'deployments').detail[0].environment, 'staging');
    assert.equal(fact(v2, 'approval').status, 'not-known');
    const [staging, live] = r.environments;
    assert.deepEqual([staging.id, staging.role, staging.label, staging.deployment.status, staging.deployment.release], ['acceptance', 'acceptance', 'Collaudo', 'succeeded', 'v2']);
    assert.deepEqual([live.role, live.approval.enforced, live.deployment.status], ['production', true, 'replaced']);
    assert.equal(staging.running, 'not-known');
  });

  test('a repository with no environment says so', async () => {
    const { r } = await get({}, { edit: (d) => { d.environments = []; d.deployments = []; } });
    assert.deepEqual([r.environments, r.exitCode], [[], 0]);
    assert.ok(r.gaps.some((g) => g.what === 'environments' && /no environment/.test(g.reason)));
  });
});

describe('limits', () => {
  test('pages: reads several, and says when there are more', async () => {
    const many = (n) => Array.from({ length: n }, (_, i) => issue(1000 + i));
    const two = (await get({}, { edit: (d) => { d.issues = many(60); } })).r;
    assert.equal(two.tasks.length, 60);
    const more = (await get({}, { edit: (d) => { d.issues = many(500); } })).r;
    assert.equal(more.tasks.length, 200);
    assert.ok(more.gaps.some((g) => g.what === 'tasks' && /200/.test(g.reason) && g.failed === false));
    assert.equal(more.exitCode, 0);
  });

  test('a task that was not looked at closely says so and has no state', async () => {
    const edit = (d) => {
      d.issues = Array.from({ length: 30 }, (_, i) => issue(100 + i, { assignees: [{ id: 5 }] }));
      for (const i of d.issues) d.timelines[i.number] = [{ event: 'assigned', created_at: time(2), assignee: { id: 5 } }];
    };
    const { r } = await get({}, { edit });
    const far = r.tasks.filter((t) => t.state === null);
    assert.ok(far.length > 0 && far.length < 30, `${far.length}`);
    assert.match(far[0].reason, /not looked at closely/);
  });

  test('a busy repository stays inside the calls of a run: fewer items are followed, and nothing is lost', async () => {
    const edit = (d) => {
      const ids = Array.from({ length: 50 }, (_, i) => 100 + i);
      d.issues = ids.map((n) => issue(n, { assignees: [{ id: 5 }] }));
      d.pulls = ids.map((n) => pull(1000 + n, { body: `Closes #${n}`, state: 'closed', merged_at: time(6), closed_at: time(6), merge_commit_sha: sha(`m-${n}`) }));
      for (const n of ids) d.timelines[n] = [{ event: 'assigned', created_at: time(2), assignee: { id: 5 } }];
      d.releases = Array.from({ length: 30 }, (_, i) => ({ ...d.releases[0], id: i + 1, tag_name: i % 2 ? `v2-${i}` : `v1-${i}`, published_at: time(28 - (i % 28)) }));
      d.environments = Array.from({ length: 14 }, (_, i) => ({ name: `env-${i}`, protection_rules: [] }));
      d.deployments = Array.from({ length: 90 }, (_, i) => ({ id: i + 1, environment: `env-${i % 14}`, sha: sha('tag-v2'), ref: 'main', created_at: time(8), updated_at: time(8) }));
      for (const x of d.deployments) d.statuses[x.id] = [{ id: 1, state: 'success', created_at: time(8) }];
    };
    const { r, server } = await get({}, { edit });
    assert.equal(r.exitCode, 0, JSON.stringify(r.gaps));
    assert.ok(server.calls.length <= 80, `${server.calls.length} calls`);
    const followed = r.tasks.filter((t) => fact(t, 'checks').status !== 'not-known' || !/closely/.test(fact(t, 'checks').reason));
    assert.ok(followed.length >= 5 && followed.length < 50, `${followed.length} followed`);
    assert.equal(r.environments.length, 10);
    assert.ok(r.gaps.every((g) => !g.failed));
  });

  test('the rate limit: stops at once, keeps what was read, exits 2 and says when it ends', async () => {
    const limit = { status: 403, json: { message: 'secret text' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Date.parse('2026-12-24T11:00:00Z') / 1000) } };
    const { r, server } = await get({}, { over: (url) => (url.startsWith(`${REPO}/pulls`) ? limit : null) });
    assert.equal(r.exitCode, 2);
    assert.match(JSON.stringify(r.gaps), /2026-12-24T11:00:00Z/);
    assert.ok(server.calls.at(-1).path.startsWith(`${REPO}/pulls`), 'nothing is asked after the limit');
    assert.equal(r.tasks.length, 5);
    assert.ok(r.tasks.every((t) => fact(t, 'change').status === 'not-known'));
    assert.ok(r.tasks.every((t) => t.state === null), 'without the changes no state is known');
    assert.doesNotMatch(JSON.stringify(r), /secret text/);
  });

  test('no network, no rights, an unknown repository and an answer in another shape: exit 2, nothing invented', async () => {
    const cases = {
      rights: { over: () => ({ status: 401, json: {} }) },
      absent: { over: () => ({ status: 404, json: {} }) },
      shape: { over: () => ({ status: 200, json: ['x'] }) },
      renamed: { edit: (d) => { d.repo.full_name = 'acme/other'; } },
    };
    for (const [name, more] of Object.entries(cases)) {
      const { r } = await get({}, more);
      assert.deepEqual([r.exitCode, r.verdict, r.tasks, r.releases], [2, 'could-not-measure', [], []], name);
      assert.ok(r.reason, name);
    }
    const { ctx } = await setup();
    ctx.http.client.baseUrl = 'http://127.0.0.1:1';
    assert.equal((await read(ctx)).exitCode, 2);
  });

  test('no right to one part only: the rest is shown, that part is not known, exit 2', async () => {
    const { r } = await get({}, { over: (url) => (/environments|deployments/.test(url) ? { status: 403, json: {} } : null) });
    assert.equal(r.exitCode, 2);
    assert.equal(task(r, '11').state, 'planned');
    assert.equal(r.releases[0].state, null);
    assert.equal(fact(r.releases[0], 'deployments').status, 'not-known');
    assert.ok(r.gaps.some((g) => g.what === 'environments' && g.failed));
  });

  test('hostile text: a title cannot move the cursor, an odd tag is left out and said', async () => {
    const edit = (d) => { d.issues[0].title = '\u001b[2J\u202eevil'; d.releases.push({ ...d.releases[0], tag_name: '../../x', id: 99 }); };
    const { r, ctx } = await get({}, { edit });
    const said = [];
    await run(['read'], { ...ctx, out: (s) => said.push(s), errOut: (s) => said.push(s) });
    assert.doesNotMatch(said.join(''), /\u001b|\u202e/);
    assert.ok(r.releases.every((x) => !x.id.includes('/')));
    assert.ok(r.gaps.some((g) => g.what === 'releases'));
  });
});

describe('read only', () => {
  const tree = (dir) => fs.readdirSync(dir, { recursive: true }).sort().map((f) => { const p = path.join(dir, String(f)); return [String(f), fs.statSync(p).isFile() ? fs.readFileSync(p, 'utf8') : null]; });

  test('a complete run makes GET requests only, starts no program and leaves the project as it was', async () => {
    const { server, ctx, root } = await setup();
    const before = tree(root);
    const r = await read({ ...ctx, spawn: () => { throw new Error('a program was started'); } });
    assert.equal(r.exitCode, 0);
    assert.ok(server.calls.length > 10);
    assert.deepEqual([...new Set(server.calls.map((c) => c.method))], ['GET']);
    assert.ok(server.calls.every((c) => c.body === ''));
    assert.deepEqual(tree(root), before);
    assert.ok(r.calls.every((c) => c.method === 'GET'));
  });

  test('the credential, names and addresses are in no output', async () => {
    const { ctx } = await setup();
    for (const args of [['read'], ['read', '--json']]) {
      const said = [];
      assert.equal(await run(args, { ...ctx, out: (s) => said.push(s), errOut: (s) => said.push(s) }), 0);
      for (const marker of [MARKER_TOKEN, 'login-902', 'person@example.org', 'A Person']) assert.ok(!said.join('').includes(marker), marker);
      if (args[1]) JSON.parse(said.join(''));
    }
  });

  test('the reader and the adapter that fills the record are two, and neither can write to the platform', async () => {
    const { ADAPTERS } = await import('../lib/adapters/index.mjs');
    assert.deepEqual([Object.keys(ADAPTERS.facts), Object.keys(ADAPTERS.reader)], [['github'], ['github']]);
    assert.notEqual(ADAPTERS.facts.github, ADAPTERS.reader.github);
    assert.equal(ADAPTERS.facts.github.READ_ONLY, true);
    for (const { github: module } of [ADAPTERS.facts, ADAPTERS.reader]) assert.equal(module.writeCheck, undefined);
  });
});

describe('without a delivery file', () => {
  test('neither a file nor --repository: exit 2, and it says what to give; a wrong name is refused before any call', async () => {
    const { r } = await get({}, { file: null });
    assert.equal(r.exitCode, 2);
    const s = await setup({ file: null });
    fs.rmSync(path.join(s.root, '.emberdoor'), { recursive: true });
    const none = await read(s.ctx);
    assert.match(none.reason, /--repository/);
    for (const bad of ['acme', 'a/b/c', '../x', 'a/..', 'a/b?x=1']) assert.equal((await read(s.ctx, { repository: bad })).exitCode, 2, bad);
    assert.equal(s.server.calls.length, 0);
  });
});

test('labels: a project\'s own names are shown beside the state, never in its place', async () => {
  const labelled = (label = 'Da fare', state = 'planned', schema = 'tenant.v1') => mine((t) => { t.schema = schema; t.stateLabels = [{ kind: 'task', state, label }]; });
  const { r } = await get({}, { file: labelled() });
  assert.deepEqual([task(r, '11').state, task(r, '11').stateLabel], ['planned', 'Da fare']);
  assert.equal(task(r, '12').stateLabel, null);
  assert.ok(STATES.task.includes('planned'));
  // The released first version took any name, so a file of it stays valid; the second one refuses it.
  assert.equal((await get({}, { file: labelled('x', 'invented') })).r.exitCode, 0);
  assert.equal((await get({}, { file: labelled('x', 'invented', 'tenant.v2') })).r.exitCode, 2);
});
