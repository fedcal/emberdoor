// M152 · the one HTTP client and the one retry policy: REQ-DELIV-012, -057 and the limits of ADR-0009.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';

import { createClient, createRun, LIMITS } from '../lib/http.mjs';
import { recordingServer, fakeTime } from './fixtures/server.mjs';

const OPS = new Map([
  ['thing.read', { id: 'thing.read', tier: 'read', timeoutMs: 1000, writes: null }],
  ['slow.read', { id: 'slow.read', tier: 'read', timeoutMs: 40, writes: null }],
  ['check.write', { id: 'check.write', tier: 'outward', timeoutMs: 1000, writes: 'check' }],
]);
const servers = [];
after(async () => { for (const s of servers) await s.close(); });

async function setup(routes, { run, ...more } = {}) {
  const server = await recordingServer(routes);
  servers.push(server);
  const time = fakeTime();
  const theRun = run ?? createRun({ now: time.now });
  const client = createClient({
    provider: 'Example', baseUrl: server.url, headers: { authorization: 'Bearer SECRET-VALUE' }, operations: OPS,
    run: theRun, now: time.now, sleep: time.sleep, random: () => 0.5, ...more,
  });
  return { server, client, time, run: theRun };
}

describe('what is retried', () => {
  for (const status of [408, 429, 502, 503, 504]) {
    test(`${status} on a read is tried again`, async () => {
      const { client, server } = await setup({ 'GET /x': [{ status }, { json: { ok: 1 } }] });
      assert.deepEqual(await client.request('thing.read', '/x'), { status: 'ok', data: { ok: 1 } });
      assert.equal(server.calls.length, 2);
    });
  }
  for (const status of [400, 401, 403, 404, 422, 500]) {
    test(`${status} is not tried again`, async () => {
      const { client, server } = await setup({ 'GET /x': { status, json: {} } });
      const r = await client.request('thing.read', '/x');
      assert.equal(r.status, status === 404 ? 'not-found' : 'could-not-measure');
      assert.equal(server.calls.length, 1);
    });
  }
  test('a time-out on a read is tried again, at most 3 attempts', async () => {
    const { client } = await setup({ 'GET /x': { hang: true } });
    const r = await client.request('slow.read', '/x');
    assert.equal(r.status, 'could-not-measure');
    assert.match(r.reason.text, /did not answer/);
    // Counted by the client: on a busy machine a request can be given up before the server sees it.
    assert.equal(client.log()[0].attempts, 3);
  });
  test('a write is never retried: the next run computes it again', async () => {
    const { client, server } = await setup({ 'POST /c': { status: 503 } });
    assert.equal((await client.request('check.write', '/c', { method: 'POST', body: { a: 1 } })).status, 'could-not-measure');
    assert.equal(server.calls.length, 1);
  });
});

describe('how long it waits', () => {
  test('Retry-After is obeyed: the wait is at least that long', async () => {
    const { client, time } = await setup({ 'GET /x': [{ status: 429, headers: { 'retry-after': '7' } }, { json: 1 }] });
    assert.equal((await client.request('thing.read', '/x')).status, 'ok');
    assert.deepEqual(time.slept, [7000]);
  });
  test('Retry-After as a date is obeyed too', async () => {
    const when = new Date(Date.parse('2026-12-24T10:00:09Z')).toUTCString();
    const { client, time } = await setup({ 'GET /x': [{ status: 503, headers: { 'retry-after': when } }, { json: 1 }] });
    await client.request('thing.read', '/x');
    assert.deepEqual(time.slept, [9000]);
  });
  test('a Retry-After past the end of the run stops at once', async () => {
    const { client, time, server } = await setup({ 'GET /x': { status: 429, headers: { 'retry-after': '3600' } } });
    const r = await client.request('thing.read', '/x');
    assert.equal(r.status, 'could-not-measure');
    assert.match(r.reason.text, /asked to wait/);
    assert.deepEqual([time.slept, server.calls.length], [[], 1]);
  });
  test('without it, full jitter: random(0, min(20 s, 1 s x 2^attempt))', async () => {
    const { client, time } = await setup({ 'GET /x': { status: 503 } });
    await client.request('thing.read', '/x');
    assert.deepEqual(time.slept, [500, 1000]);
  });
});

describe('the limits of one run', () => {
  test('a dead platform: at most 3 attempts a call, 3 retries in all, then left alone', async () => {
    const { client, server } = await setup({ 'GET /x': { status: 503 } });
    const perCall = [];
    for (let i = 0; i < 6; i += 1) {
      const before = server.calls.length;
      const r = await client.request('thing.read', '/x');
      assert.equal(r.status, 'could-not-measure');
      perCall.push(server.calls.length - before);
    }
    assert.ok(Math.max(...perCall) <= LIMITS.attempts, perCall.join());
    assert.equal(server.calls.length - 3, 3, 'three calls, three retries, then nothing');
    assert.deepEqual(perCall.slice(3), [0, 0, 0]);
    assert.match((await client.request('thing.read', '/x')).reason.text, /left alone/);
  });
  test('the 101st call is not made', async () => {
    const { client, server } = await setup({ 'GET /x': { json: 1 } });
    for (let i = 0; i < LIMITS.calls; i += 1) assert.equal((await client.request('thing.read', '/x')).status, 'ok');
    assert.equal((await client.request('thing.read', '/x')).status, 'could-not-measure');
    assert.equal(server.calls.length, LIMITS.calls);
  });
  test('nothing starts after five minutes', async () => {
    const { client, server, time } = await setup({ 'GET /x': { json: 1 } });
    time.advance(LIMITS.totalMs + 1);
    assert.match((await client.request('thing.read', '/x')).reason.text, /time limit/);
    assert.equal(server.calls.length, 0);
  });
});

describe('what it refuses', () => {
  test('an operation that is not in the table, and a write through a read', async () => {
    const { client, server } = await setup();
    await assert.rejects(client.request('thing.delete', '/x'), /not in the operation table/);
    await assert.rejects(client.request('thing.read', '/x', { method: 'POST' }), /read/);
    assert.equal(server.calls.length, 0);
  });
  test('a path that leads to another host', async () => {
    const { client, server } = await setup();
    for (const p of ['//evil.example/x', 'https://evil.example/x', '/\\evil.example/x', 'x']) {
      await assert.rejects(client.request('thing.read', p), /path/, p);
    }
    assert.equal(server.calls.length, 0);
  });
  test('a base address without TLS that is not this machine', () => {
    assert.throws(() => createClient({ provider: 'E', baseUrl: 'http://example.com', headers: {}, operations: OPS }), /https/);
  });
  test('a redirect is not followed, so the token stays with the platform', async () => {
    const other = await recordingServer({ 'GET /y': { json: 1 } });
    servers.push(other);
    const { client } = await setup({ 'GET /x': { status: 301, headers: { location: `${other.url}/y` } } });
    const r = await client.request('thing.read', '/x');
    assert.match(r.reason.text, /redirect/);
    assert.equal(other.calls.length, 0);
  });
  test('an answer that is not JSON, or too large, is could-not-measure and is not echoed', async () => {
    const { client } = await setup({ 'GET /a': { text: '<html>MARKER' }, 'GET /b': { text: `"${'M'.repeat(LIMITS.bytes)}"` } });
    for (const p of ['/a', '/b']) {
      const r = await client.request('thing.read', p);
      assert.equal(r.status, 'could-not-measure');
      assert.ok(!r.reason.text.includes('MARKER') && r.reason.text.length < 300, r.reason.text);
    }
  });
});

test('the log and the reasons never hold the credential', async () => {
  const { client } = await setup({ 'GET /x': { status: 401, json: {} } });
  const r = await client.request('thing.read', '/x');
  assert.match(r.reason.text, /credential was refused/);
  assert.ok(!JSON.stringify([r, client.log()]).includes('SECRET-VALUE'));
  assert.deepEqual(
    client.log().map(({ operation, method, path, outcome, attempts }) => ({ operation, method, path, outcome, attempts })),
    [{ operation: 'thing.read', method: 'GET', path: '/x', outcome: 'could-not-measure', attempts: 1 }],
  );
});

describe('a client for reading only', () => {
  test('nothing but GET leaves it, even for an operation that may write', async () => {
    const { client, server } = await setup({ 'GET /x': { json: 1 } }, { readOnly: true });
    assert.equal((await client.request('thing.read', '/x')).status, 'ok');
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) await assert.rejects(client.request('check.write', '/c', { method }), /only reads/);
    await assert.rejects(client.request('thing.read', '/x', { body: {} }), /only reads/);
    assert.equal(server.calls.length, 1);
  });

  test('a used-up rate limit is final: no retry, no further call, and it says when it starts again', async () => {
    for (const status of [403, 429]) {
      const headers = { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1798110000' };
      const { client, server } = await setup({ 'GET /x': { status, headers, json: {} }, 'GET /y': { json: 1 } });
      const [x, y] = [await client.request('thing.read', '/x'), await client.request('thing.read', '/y')];
      assert.match(x.reason.text, /rate limit of Example was reached; it starts again at 2026-12-24T/);
      assert.deepEqual(y.reason, x.reason);
      assert.equal(server.calls.length, 1);
    }
  });
});
