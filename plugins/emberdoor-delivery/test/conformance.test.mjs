// M157 · every tracker answers the same questions in the same way, on recorded answers: REQ-DELIV-011.
import { test, describe, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ADAPTERS } from '../lib/adapters/index.mjs';
import * as jira from '../lib/adapters/jira-tracker.mjs';
import { loadOperations, loadPlatforms } from '../lib/data.mjs';
import { problemIn } from '../lib/facts.mjs';
import { createClient } from '../lib/http.mjs';
import { sentenceOf } from '../lib/messages.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { renderReconcile } from '../lib/render.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at } from './fixtures/history.mjs';
import { PLUGIN, cleanTemps, tenant } from './fixtures/project.mjs';
import { fakeTime, recordingServer } from './fixtures/server.mjs';

const KEY = 'ORD-142';
const FOLDER = path.join(PLUGIN, 'test', 'fixtures', 'trackers');
const recordings = fs.readdirSync(FOLDER).filter((f) => f.endsWith('.mjs')).map((f) => f.replace(/\.mjs$/, '')).sort();
const all = Object.fromEntries(await Promise.all(recordings.map(async (name) => [name, await import(`./fixtures/trackers/${name}.mjs`)])));

let server;
let client;
let c;
afterEach(async () => { await server?.close(); await c?.close(); server = null; c = null; });
after(cleanTemps);

test('every tracker that is shipped has its recorded answers here, and the fixture has them too', () => {
  assert.deepEqual(recordings, ['fixture', ...Object.keys(ADAPTERS.facts.tracker)].sort());
});

/** The adapter alone, on a server that gives these answers. An answer has a fifth of a second: nobody waits for the ten of a real call. */
async function reader(tracker, moment, { stateMap = { [tracker.STATES.ready]: 'ready', [tracker.STATES.moved]: 'in-progress' }, ...more } = {}) {
  await server?.close();
  server = await recordingServer(tracker.answers(moment, { stateMap, ...more }));
  const time = fakeTime();
  const module = tracker.MODULE(server.url);
  const operations = new Map([...loadOperations()].map(([id, o]) => [id, { ...o, timeoutMs: 200 }]));
  const t = tenant((x) => { x.tracker = { ...tracker.TRACKER, stateMap }; });
  client = createClient({ provider: 'the tracker', baseUrl: server.url, headers: {}, operations, now: time.now, sleep: time.sleep, random: () => 0.5, readOnly: true });
  return module.create({ tenant: t, client });
}
const problem = (r) => problemIn('task', { id: r.id, project: r.project, items: r.items, branches: [], changes: [], candidates: [], tests: [], deployments: [], observations: [] });
const notMeasured = (r, words) => assert.deepEqual([r.status, words.test(sentenceOf(r.reason)), r.items], ['could-not-measure', true, undefined], JSON.stringify(r));

for (const [name, tracker] of Object.entries(all)) {
  describe(`the tracker "${name}" (-011)`, () => {
    test('found: the item, its project, who has it and its state, with its whole history in neutral words', async () => {
      const r = await (await reader(tracker, 'after')).readItems(KEY);
      assert.deepEqual([r.status, r.id, r.project], ['ok', KEY, 'ORD'], JSON.stringify(r));
      assert.equal(problem(r), null);
      assert.ok(r.items.length >= 3, 'not only the present');
      const last = r.items.at(-1);
      assert.deepEqual([last.state, last.assignee.provider, last.ref, Object.hasOwn(last, 'native')], ['in-progress', 'jira', `item/${KEY}`, false]);
      assert.deepEqual(r.items.map((x) => x.at), r.items.map((x) => x.at).sort());
      assert.ok(server.calls.every((x) => x.method === 'GET'));
    });

    test('not found', async () => {
      assert.deepEqual(await (await reader(tracker, 'after')).readItems(tracker.MISSING), { status: 'not-found' });
    });

    test('a time-out: asked again within its limit, then not measured', async () => {
      notMeasured(await (await reader(tracker, 'after', { hang: true })).readItems(KEY), /did not answer in 200 ms/);
      // Counted by the client: on a busy machine a request can be given up before the server sees it.
      assert.equal(client.log()[0].attempts, 3);
    });

    test('a rate limit: not measured, and not asked again in this run', async () => {
      const read = await reader(tracker, 'after', { limited: true });
      notMeasured(await read.readItems(KEY), /limit.*2026-01-01T01:01:01Z/);
      notMeasured(await read.readItems(KEY), /limit/);
      assert.equal(server.calls.length, 1);
    });

    test('an unknown value: a state that is not mapped keeps its own word, and an answer in another form is none', async () => {
      const r = await (await reader(tracker, 'after', { stateMap: { [tracker.STATES.ready]: 'ready' } })).readItems(KEY);
      assert.equal(problem(r), null);
      assert.deepEqual([r.items.at(-1).state, r.items.at(-1).native], ['unmapped', tracker.STATES.moved]);
      const broken = await (await reader(tracker, 'after', { broken: true })).readItems(KEY);
      assert.ok(broken.status === 'could-not-measure' || problem(broken) !== null, JSON.stringify(broken));
    });

    test('changed since the last read: what was said before is still said, and the change is added', async () => {
      const before = await (await reader(tracker, 'before')).readItems(KEY);
      const now = await (await reader(tracker, 'after')).readItems(KEY);
      assert.deepEqual(now.items.slice(0, before.items.length), before.items);
      assert.equal(now.items.length, before.items.length + 1);
      const between = await (await reader(tracker, 'before', { half: 'after' })).readItems(KEY);
      assert.deepEqual([between.status, between.items], ['could-not-measure', undefined], 'it changed between the two calls of one read');
    });

    test('in the cycle: the task does not move for a state that is not mapped, its word is shown, and the record does not hold it', async () => {
      const [ready, moved] = [tracker.STATES.ready, tracker.STATES.moved];
      const state = async (moment, stateMap) => {
        await server?.close(); await c?.close();
        server = await recordingServer(tracker.answers(moment, { stateMap }));
        c = await cycle({ tenant: tenant((x) => { x.tracker = { ...tracker.TRACKER, stateMap }; }) });
        c.upTo(56);
        const base = c.ctx({ now: () => Date.parse(at(56)) });
        const env = { ...base.env, JIRA_READ_TOKEN: base.env.FORGE_READ_TOKEN };
        const module = { ...tracker.MODULE(server.url), isCredential: () => true };
        const r = await reconcile({ ...base, env, http: { ...base.http, adapters: { facts: { ...base.http.adapters.facts, tracker: { [tracker.TRACKER.provider]: module } } } } }, { task: KEY });
        assert.equal(r.exitCode, 0, JSON.stringify(r.subjects));
        return r;
      };
      const before = await state('before', { [ready]: 'ready' });
      assert.equal(before.subjects[0].notMapped, null);
      const now = await state('after', { [ready]: 'ready' });
      assert.deepEqual([now.subjects[0].state, now.subjects[0].notMapped], [before.subjects[0].state, moved]);
      assert.match(renderReconcile(now), /"Waiting for review", which tracker\.stateMap of the delivery file maps to nothing/);
      assert.doesNotMatch(JSON.stringify(c.p.record()), /Waiting for review/);
    });
  });
}

describe('Jira, beside what every tracker does', () => {
  test('the credential goes to an address of Atlassian and to no other', () => {
    for (const site of ['https://example.atlassian.net', 'https://example.atlassian.net/', 'https://api.atlassian.com/ex/jira/00000000-0000-4000-8000-000000000000']) assert.equal(jira.baseFor(site), new URL(site).origin, site);
    for (const site of ['http://example.atlassian.net', 'https://atlassian.net', 'https://example.atlassian.net.evil.example', 'https://a.b.atlassian.net', 'https://example.atlassian.net:8443', 'https://example.atlassian.net/jira', 'https://u:p@example.atlassian.net',
      'https://jira.example.org', 'https://api.atlassian.com', 'https://api.atlassian.com/ex/confluence/00000000-0000-4000-8000-000000000000', undefined, '']) assert.equal(jira.baseFor(site), null, String(site));
    for (const other of [`ghp_${'a'.repeat(36)}`, 'short', 'two words that are long enough', `-----BEGIN ${'x'.repeat(20)}`]) assert.equal(jira.isCredential(other), false);
    assert.equal(jira.headers('t', 'a@example.org').authorization, `Basic ${Buffer.from('a@example.org:t').toString('base64')}`);
    assert.equal(jira.headers('t', null).authorization, 'Bearer t');
  });

  const entry = (id, day, items) => ({ id, created: `2026-12-0${day}T10:00:00.000+0100`, items });
  const status = (from, to, names) => ({ field: 'status', fieldId: 'status', from, to, fromString: names[0], toString: names[1] });
  /** Read one item with this changelog, in pages of the size that the server likes. */
  async function read({ now = { id: '3', name: 'Done' }, key = KEY, values = [], assignee = null, size = 100, stateMap = { New: 'planned', Doing: 'in-progress', Done: 'done' }, total = values.length } = {}) {
    await server?.close();
    server = await recordingServer((k) => {
      const start = Number(/startAt=(\d+)/.exec(k)?.[1] ?? 0);
      if (!k.includes('/changelog')) return { json: { key, fields: { status: now, assignee, created: '2026-12-01T09:00:00.000+0100', project: { key: 'ORD' }, summary: 'x', components: [{ name: 'api' }], description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'One' }, { type: 'hardBreak' }, { type: 'text', text: 'two' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'three' }] }] } } } };
      return { json: { startAt: start, maxResults: size, total, isLast: start + size >= values.length, values: values.slice(start, start + size) } };
    });
    client = createClient({ provider: 'Jira', baseUrl: server.url, headers: {}, operations: loadOperations(), readOnly: true });
    return jira.create({ tenant: { tracker: { site: 'https://example.atlassian.net', stateMap } }, client });
  }
  const two = [entry('1', 2, [status('1', '2', ['New', 'Doing'])]), entry('2', 3, [status('2', '3', ['Doing', 'Done'])])];

  test('several pages, times in UTC, a state that was renamed, and a field that has the same name', async () => {
    const own = { field: 'status', fieldId: 'customfield_10010', from: '8', to: '9', fromString: 'x', toString: 'y' };
    const r = await (await read({ values: [two[0], entry('9', 2, [own]), { ...two[1], items: [status('2', '3', ['Doing', 'Finished'])] }], size: 1 })).readItems(KEY);
    assert.deepEqual(r.items?.map((x) => [x.state, x.at]), [['planned', '2026-12-01T08:00:00Z'], ['in-progress', '2026-12-02T09:00:00Z'], ['done', '2026-12-03T09:00:00Z']], JSON.stringify(r));
    assert.equal(server.calls.length, 4);
  });

  test('a history that does not lead to where the item is, that is cut, or that is of another item, says nothing', async () => {
    const wrong = {
      'the last state is another': { values: [two[0]] }, 'a change between two others is missing': { values: [entry('1', 2, [status('1', '2', ['New', 'Doing'])]), entry('2', 3, [status('4', '3', ['Test', 'Done'])])] },
      'the order is another': { values: [entry('1', 3, [status('1', '2', ['New', 'Doing'])]), entry('2', 2, [status('2', '3', ['Doing', 'Done'])])] }, 'fewer entries than it says': { values: two, total: 3 },
      'more pages than are read': { values: Array.from({ length: 6 }, (_, i) => entry(String(i), 2, [])), size: 1 },
      'a person whose account is lost': { values: two, assignee: { accountId: 'unknown' } }, 'nobody took it, and now somebody has it': { values: [...two, entry('3', 4, [{ field: 'assignee', fieldId: 'assignee', from: 'a1', to: null }])], assignee: { accountId: 'a1' } },
    };
    for (const [name, given] of Object.entries(wrong)) assert.equal((await (await read(given)).readItems(KEY)).status, 'could-not-measure', name);
    const moved = await (await read({ values: two, key: 'NEW-7' })).readItems(KEY);
    assert.equal(moved.id, 'NEW-7', 'an item that was moved says which one it is now, and joinParts refuses it');
  });

  test('a key of another form is never put in an address', async () => {
    const r = await read();
    for (const key of ['10142', 'ord-142', 'ORD-142/../..', 'ORD-0', '../x']) assert.deepEqual(await r.readItems(key), { status: 'not-found' }, key);
    assert.deepEqual(server.calls, []);
  });

  test('the brief: the title, the words of the description and the components', async () => {
    assert.deepEqual(await (await read()).readItem(KEY), { status: 'ok', item: { title: 'x', text: 'One\ntwo\nthree', requirement: null, criteria: [], components: ['api'] } });
  });
});

describe('a tracker that no adapter reads (-011)', () => {
  const others = Object.keys(loadPlatforms().tracker).filter((p) => !Object.hasOwn(ADAPTERS.facts.tracker, p));
  for (const provider of others) {
    test(`"${provider}" is said not to be read, exit 2: no state is guessed for its items, and none is recorded`, async () => {
      c = await cycle({ tenant: tenant((t) => { t.tracker.provider = provider; delete t.tracker.site; }) });
      c.upTo(60);
      const ctx = c.ctx();
      const facts = { ...ctx.http.adapters.facts, tracker: ADAPTERS.facts.tracker };
      const r = await reconcile({ ...ctx, http: { ...ctx.http, adapters: { facts } } }, { task: KEY });
      assert.equal(r.exitCode, 2, JSON.stringify(r));
      assert.match(renderReconcile(r), new RegExp(`cannot read tasks and releases from ${loadPlatforms().tracker[provider].name}`));
      assert.deepEqual([r.subjects[0].state ?? null, r.subjects[0].added], [null, []]);
    });
  }
  test('GitHub is one of them in this version', () => assert.ok(others.includes('github')));
});
