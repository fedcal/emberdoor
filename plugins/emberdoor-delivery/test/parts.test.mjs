/**
 * A tracker, a code platform and a pipeline from three vendors: each has its own adapter, its own credential and its own
 * address, and none of the three modules below shares a line with another (REQ-DELIV-010, -012, -023).
 */
import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, describe, test } from 'node:test';

import { openAdapter } from '../lib/adapters/index.mjs';
import { promote } from '../lib/promote.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at } from './fixtures/history.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';
import { recordingServer } from './fixtures/server.mjs';

after(cleanTemps);
const ITEM = 'ORD-142';
const three = tenant((t) => {
  t.schema = 'tenant.v2';
  t.ci = { provider: 'jenkins', credentials: { token: 'PIPELINE_READ_TOKEN' } };
});

/** Three modules, written apart. Each one knows its own server and the words of that server only. */
const modulesFor = (tracker, forge, ci) => ({
  tracker: { jira: {
    BASE_URL: tracker, PUBLIC_HOST: 'example.atlassian.net', isCredential: (v) => v.startsWith('tracker-'), headers: (token, user) => ({ authorization: `Basic ${user}:${token}` }),
    create: ({ client }) => ({ readItems: async (id) => { const r = await client.request('task.read', `/issue/${id}`); return r.status === 'ok' ? { status: 'ok', id: r.data.id, project: r.data.project, items: r.data.items } : r; } }),
  } },
  forge: { github: {
    BASE_URL: forge, PUBLIC_HOST: 'github.com', isCredential: (v) => v.startsWith('forge-'), headers: (token) => ({ authorization: `Bearer ${token}` }),
    create: ({ client }) => ({
      async readChanges(id) { const r = await client.request('task.read', `/pulls/${id}`); return r.status === 'ok' ? { status: 'ok', ...r.data } : r; },
      async readRelease(id) { const r = await client.request('release.read', `/tags/${id}`); return r.status === 'ok' ? { status: 'ok', facts: r.data } : r; },
      readCheck: async () => ({ status: 'ok', check: null }),
      writeCheck: async () => ({ status: 'ok' }),
      readReview: async () => ({ status: 'ok', review: { required: true, bypass: false, reviewers: [] } }),
    }),
  } },
  ci: { jenkins: {
    BASE_URL: ci, PUBLIC_HOST: 'ci.example.org', isCredential: (v) => v.startsWith('pipeline-'), headers: (token) => ({ 'x-token': token }),
    create({ client }) {
      const get = async (operation, at) => { const r = await client.request(operation, at); return r.status === 'ok' ? { status: 'ok', ...r.data } : r; };
      return {
        readTaskRuns: (id) => get('task.read', `/runs/${id}`),
        readReleaseRuns: (id) => get('release.read', `/builds/${id}`),
        async readArtifact({ name, digest }) { const r = await client.request('artifact.read', `/images/${encodeURIComponent(name)}/${digest}`); return r.status === 'ok' ? { status: 'ok', artifact: r.data } : r; },
        async readEnvironment(id) { const { status, reason, ...facts } = await get('environment.read', `/targets/${id}`); return status === 'ok' ? { status, facts } : { status, reason }; },
      };
    },
  } },
});

const CREDENTIALS = { JIRA_EMAIL: 'reader@example.org', JIRA_READ_TOKEN: 'tracker-1', FORGE_READ_TOKEN: 'forge-1', PIPELINE_READ_TOKEN: 'pipeline-1' };

let c = { close() {} };
let servers = {};
let down;
beforeEach(async () => {
  c = await cycle({ tenant: three });
  down = new Set();
  const { state } = c.p;
  const answer = (name, find) => recordingServer((key) => {
    if (down.has(name)) return { status: 503, json: {} };
    const [, , id, last] = key.split(' ')[1].split('/');
    const found = find(key.split('/')[1], id, last);
    return found ? { json: found } : { status: 404, json: {} };
  });
  servers = {
    tracker: await answer('tracker', (kind, id) => state.tasks[id]),
    forge: await answer('forge', (kind, id) => (kind === 'pulls' ? state.tasks[id] : state.releases[id])),
    ci: await answer('ci', (kind, id, last) => (kind === 'images' ? { name: decodeURIComponent(id), digest: last, provenance: { status: 'unavailable' } } : kind === 'runs' ? state.tasks[id] : kind === 'builds' ? state.releases[id] : state.environments[id] ?? { id, runs: id === 'acceptance' ? [state.rehearsed()] : [] })),
  };
});
afterEach(async () => { await c.close(); await Promise.all(Object.values(servers).map((s) => s.close())); });

const http = (more = {}) => ({ ...c.p.ctx(c.root).http, adapters: { facts: { ...modulesFor(servers.tracker.url, servers.forge.url, servers.ci.url), ...more } } });
const ctx = (more = {}) => ({ env: { ...c.p.ctx(c.root).env, ...CREDENTIALS }, http: http(), ...more });
const run = (options, more) => reconcile(c.ctx(more), options);

describe('three vendors', () => {
  test('one history comes out of the three, and each credential goes to its own platform only', async () => {
    c.upTo(200);
    const r = await run({ release: 'r-7' }, ctx());
    assert.equal(r.exitCode, 0, JSON.stringify(r.subjects ?? r));
    const t = await run({ task: ITEM }, ctx());
    assert.equal(t.exitCode, 0, JSON.stringify(t.subjects));
    const sent = (s, name) => new Set(s.calls.map((x) => x.headers?.[name] ?? x.authorization));
    assert.deepEqual([...sent(servers.tracker, 'authorization')], ['Basic reader@example.org:tracker-1']);
    assert.deepEqual([...sent(servers.forge, 'authorization')], ['Bearer forge-1']);
    for (const [name, others] of [['tracker', /forge-1|pipeline-1/], ['forge', /tracker-1|pipeline-1/], ['ci', /tracker-1|forge-1/]]) assert.doesNotMatch(JSON.stringify(servers[name].calls), others, name);
    assert.deepEqual(c.p.server.calls, [], 'the common server of the other tests is not used');
  });

  test('a part nobody can read is named by its own platform', () => {
    const open = (more, env = {}) => openAdapter('facts', three, { ...ctx(), http: http(more), env: { ...ctx().env, ...env } });
    const says = (o) => [o.adapter, o.status, o.reason.text ?? o.reason];
    assert.match(JSON.stringify(says(open({ forge: {} }))), /unsupported.*GitHub/);
    assert.match(JSON.stringify(says(open({ ci: {} }))), /unsupported.*Jenkins/);
    assert.match(JSON.stringify(says(open({}, { PIPELINE_READ_TOKEN: '' }))), /could-not-measure.*PIPELINE_READ_TOKEN/);
    assert.match(JSON.stringify(says(open({}, { PIPELINE_READ_TOKEN: 'forge-1' }))), /could-not-measure.*PIPELINE_READ_TOKEN/);
  });

  test('a pipeline of another vendor with no credential of its own never gets the one of the code platform', async () => {
    const without = tenant((t) => { t.ci = { provider: 'jenkins' }; });
    const o = openAdapter('facts', without, ctx());
    assert.deepEqual([o.adapter, o.status, o.reason.text], [null, 'could-not-measure', 'ci.credentials.token names no variable']);
  });
});

describe('a part that does not answer', () => {
  test('without the tracker the release goes on, and the task changes no state and says why (-023)', async () => {
    c.upTo(200);
    down.add('tracker');
    const r = await run({ release: 'r-7' }, ctx());
    assert.deepEqual([r.exitCode, r.subjects.find((s) => s.kind === 'release').outcome], [0, 'ok'], JSON.stringify(r.subjects));
    const before = Object.keys(c.p.record()).length;
    const t = await run({ task: ITEM }, ctx());
    assert.deepEqual([t.exitCode, t.subjects[0].added], [2, []]);
    assert.match(t.subjects[0].reason, /^tracker: could-not-measure/);
    assert.equal(Object.keys(c.p.record()).filter((f) => f.startsWith(`tasks/${ITEM}/`)).length, 0);
    assert.ok(Object.keys(c.p.record()).length >= before);
    const p = await promote(c.ctx({ ...ctx(), now: () => Date.parse(at(600)) }), { check: 'production', release: 'r-7' });
    assert.match(p.reason ?? '', /who had every task, is not known, so nobody can say whether an author approved/);
    down.clear();
    const again = await run({ task: ITEM }, ctx());
    assert.equal(again.exitCode, 0, JSON.stringify(again.subjects));
    assert.ok(again.subjects.find((s) => s.kind === 'task').added.length > 5, 'what was missing is read and recorded');
  });

  test('a part that answers about another subject, or does not say which, is not measured (-012)', async () => {
    c.upTo(200);
    const wrong = { tracker: ['jira', 'readItems'], forge: ['github', 'readChanges'], ci: ['jenkins', 'readTaskRuns', 'readReleaseRuns'] };
    for (const [part, [provider, ...reads]] of Object.entries(wrong)) {
      for (const read of reads) {
        for (const [id, words] of [['ORD-1', /answered about another/], [undefined, /did not say which/]]) {
          const own = modulesFor(servers.tracker.url, servers.forge.url, servers.ci.url)[part][provider];
          const module = { ...own, create: (x) => { const a = own.create(x); return { ...a, [read]: async (...args) => ({ ...(await a[read](...args)), id }) }; } };
          const r = await run(read === 'readReleaseRuns' ? { release: 'r-7' } : { task: ITEM }, { ...ctx(), http: http({ [part]: { [provider]: module } }) });
          assert.deepEqual([r.exitCode, r.subjects[0].added], [2, []], `${read} ${id}`);
          assert.match(r.subjects[0].reason, words);
        }
      }
    }
    assert.deepEqual(Object.keys(c.p.record()).filter((f) => /^(tasks|releases)\//.test(f)), [], 'and nothing is recorded of either');
  });

  test('without the code platform or the pipeline nothing is judged', async () => {
    c.upTo(145);
    for (const name of ['forge', 'ci']) {
      down = new Set([name]);
      const r = await run({ release: 'r-7' }, ctx());
      assert.equal(r.exitCode, 2, name);
      assert.deepEqual(r.subjects[0].added, []);
    }
  });
});
