// The program that holds the Jira key, against a stand-in server on this computer only. The bodies follow Atlassian's
// published API description (swagger-v3.v3.json, read on 2026-12-25); none was recorded on a real site. Every key is
// invented here. The real key store and the person's real login shell are never started.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runTask } from '../scripts/jira-task.mjs';
import {
  EMAIL, KEY, PAIR, SITE, ME, NOW, ID, WRITE, doc, base, change, write, MOVE, TAKE, SAY, MAKE, ago, stand, withJira, reply, silent, cut, applied, drop,
} from './jira-stand-in.mjs';
import { readKey } from '../scripts/lib/jira-key.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'jira-task.mjs');

test('a task is read as the record of interface 1.1, and what it does not hold is named', withJira({}, async ({ jira, run }) => {
  jira.comments.push({ id: '10010', author: { accountId: ME }, created: '2026-12-22T10:10:00.000+0100', body: doc('Needed soon') });
  const { state, at, value } = await run({ ...base, do: 'read', id: ID });
  assert.deepEqual([state, at], ['ok', '2026-12-25T10:00:00Z']);
  assert.deepEqual(value, {
    id: ID, key: 'PRE-70',
    source: { provider: 'jira', place: `${SITE}/PRE`, sourceId: 'PRE-70', projectItem: null, url: `https://${SITE}/browse/PRE-70` },
    fields: { title: { read: 'Export' }, text: { read: 'By hand.' }, state: { read: 'To Do' }, assignees: { read: [] }, priority: { read: 'High' }, labels: { read: ['desk'] } },
    comments: [{ id: '10010', author: ME, at: '2026-12-22T09:10:00Z', text: 'Needed soon' }],
    unread: ['attachment: layout.png'], readAt: '2026-12-25T10:00:00Z',
  });
}));

test('text keeps what a person would read, and names a part that is not text', withJira({}, async ({ jira, run }) => {
  const t = (text, marks) => ({ type: 'text', text, marks });
  jira.faults['GET /issue/PRE-70'] = (res, answer) => {
    const body = answer()[1];
    const content = [{ type: 'paragraph', content: [{ type: 'mention', attrs: { text: '@Mia' } }, t(' see '), t('here', [{ type: 'link', attrs: { href: 'https://a.example' } }])] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [t('one')] }] }] }, { type: 'mediaSingle', content: [{ type: 'media', attrs: {} }] }];
    reply(200, { ...body, fields: { ...body.fields, attachment: [], description: { type: 'doc', content } } })(res);
  };
  const { value } = await run({ ...base, do: 'read', id: ID });
  assert.deepEqual([value.fields.text.read, value.unread], ['@Mia see here (https://a.example)\n\n- one', ['text: media']]);
}));

test('places, kinds of task and rights are read, and a field nobody asked for is dropped', withJira({}, async ({ run }) => {
  assert.deepEqual((await run({ ...base, do: 'places' })).value, [{ id: `${SITE}/PRE`, name: 'Bookings' }]);
  assert.deepEqual((await run({ ...base, do: 'types', place: `${SITE}/PRE` })).value, [{ id: '10001', name: 'Task' }]);
  const { value } = await run({ ...base, do: 'abilities', place: `${SITE}/PRE` });
  assert.deepEqual([value.account, value.can.state, value.can.assignee, value.can.comment, value.can.merge], [{ provider: 'jira', accountId: ME }, true, false, 'not-known', false]);
}));

test('the transitions offered are those of Jira, and one that Jira did not offer is never sent', withJira({}, async ({ jira, run, writes }) => {
  const read = () => run({ ...base, do: 'transitions', id: ID });
  assert.deepEqual((await read()).value, { now: 'To Do', offered: [{ id: '21', name: 'Start', to: 'In Progress', needs: [] }, { id: '31', name: 'Close', to: 'Done', needs: ['Resolution'] }] });
  for (const [withWhat, reason, detail] of [
    [{ transition: '99', from: 'To Do', to: 'Done' }, 'not-allowed', 'not-offered'],
    [{ transition: '21', from: 'To Do', to: 'Done' }, 'changed', 'leads-elsewhere'],
    [{ transition: '31', from: 'To Do', to: 'Done' }, 'not-allowed', 'needs-fields'],
  ]) {
    const r = await run(write('state', withWhat));
    assert.deepEqual([r.call.outcome, r.call.reason, r.detail], ['refused', reason, detail]);
  }
  jira.transitions = [];
  assert.deepEqual((await read()).value.offered, []);
  assert.equal((await run(MOVE)).detail, 'not-offered');
  assert.equal(writes(), 0);
}));

const READS = [{ do: 'places' }, { do: 'read', id: ID }, { do: 'transitions', id: ID }, ...['abilities', 'types', 'list'].map((what) => ({ do: what, place: `${SITE}/PRE` }))].map((r) => ({ ...base, ...r }));
const BROKEN = [
  ['no answer in time', silent, 'no-network', 'time-limit'], ['too many requests', reply(429, {}, { 'Retry-After': '17' }), 'too-many-requests', 'http-429'],
  ['cut', cut, 'unexpected-answer', 'cut-answer'], ['malformed', reply(200, '{"accountId":'), 'unexpected-answer', 'malformed'],
  ['a page instead of data', reply(200, '<html>Sign in</html>'), 'unexpected-answer', 'malformed'], ['another shape', reply(200, []), 'unexpected-answer', 'malformed'],
  ['key refused', reply(401, {}), 'not-signed-in', 'key-refused'], ['no right', reply(403, {}), 'no-right', 'http-403'],
  ['not found', reply(404, {}), 'not-found-or-no-right', 'http-404'], ['server error', reply(500, {}), 'unexpected-answer', 'http-500'],
  ['connection lost', drop, 'no-network', 'no-answer'], ['too large', (res) => { res.writeHead(200); res.end(Buffer.alloc(17 * 1024 * 1024, 32)); }, 'too-large', 'answer-too-large'],
];
for (const [name, fault, reason, detail] of BROKEN) {
  test(`reading, ${name}: its own reason, never a result`, withJira({}, async ({ jira, run }) => {
    const last = { places: '/project/search', read: '/issue/PRE-70', transitions: '/issue/PRE-70/transitions', abilities: '/mypermissions', types: '/issue/createmeta/PRE/issuetypes', list: '/search/jql' };
    for (const input of READS) {
      jira.faults = { [`GET ${last[input.do]}`]: fault };
      const r = await run(input, fault === silent ? { limits: { callMs: 400, totalMs: 5000 } } : {});
      assert.deepEqual([r.state, r.reason, r.detail, 'value' in r], ['not-read', reason, detail, false], input.do);
      if (reason === 'too-many-requests') assert.equal(r.retryAfter, 17);
    }
  }));
}

test('who answered is said also when the account does not see the project, and only then', withJira({ 'GET /mypermissions': reply(404, {}) }, async ({ run }) => {
  const input = { ...base, do: 'abilities', place: `${SITE}/PRE` };
  const { state, reason, account, accountName } = await run(input);
  assert.deepEqual([state, reason, account, accountName], ['not-read', 'not-found-or-no-right', { provider: 'jira', accountId: ME }, 'Mia']);
  assert.equal('accountName' in await run({ ...base, do: 'types', place: `${SITE}/NONE` }), false);
}));

test('a refused key is found out first, although Jira answers a search with 200 and nothing', withJira({ 'GET /myself': reply(401, {}) }, async ({ run, jira }) => {
  for (const input of READS) assert.deepEqual(await run(input).then((r) => [r.state, r.detail]), ['not-read', 'key-refused']);
  assert.ok(jira.seen.every((r) => r.what === 'GET /myself'));
}));

test('a list: pages are joined, a cut one says how far it got and goes on from there, empty is empty', withJira({}, async ({ jira, run }) => {
  const list = { ...base, do: 'list', place: `${SITE}/PRE`, filter: { open: true, days: 90 } };
  assert.deepEqual(await run(list).then((r) => [r.state, r.value, r.next]), ['ok', [], null]);
  assert.match(new URL(jira.seen.at(-1).url, 'http://x').searchParams.get('jql'), /^project = "PRE" AND statusCategory != Done AND updated >= "-90d" ORDER BY/);
  const page = (n, more) => ({ issues: [{ key: `PRE-${n}`, fields: { summary: `T${n}`, status: { name: 'To Do' }, description: null, assignee: null } }], ...more });
  let broken = true;
  jira.faults['GET /search/jql'] = (res, answer, req, url) => {
    const at = url.searchParams.get('nextPageToken');
    if (at && broken) return drop(res);
    return reply(200, at ? page(2, { isLast: true }) : page(1, { nextPageToken: 'two' }))(res);
  };
  const first = await run(list);
  assert.deepEqual([first.state, first.reason, first.next, first.value.map((t) => t.key)], ['partial', 'no-network', 'two', ['PRE-1']]);
  assert.ok(first.value[0].unread.includes('comments'));
  broken = false;
  assert.deepEqual(await run({ ...list, next: 'two' }).then((r) => [r.state, r.next, r.value.map((t) => t.key)]), ['ok', null, ['PRE-2']]);
  assert.deepEqual(await run({ ...list, pages: 1 }).then((r) => [r.state, r.reason, r.next]), ['partial', 'too-large', 'two']);
  jira.faults['GET /search/jql'] = reply(200, { issues: [] });
  assert.equal((await run(list)).state, 'not-read', 'neither a next page nor "this is the last"');
}));

test('each write is sent once and is done only when read back', withJira({}, async ({ jira, run, writes }) => {
  for (const [input, before, after] of [[MOVE, 'To Do', 'In Progress'], [TAKE, null, ME], [SAY, null, SAY.change.with.text], [MAKE, null, MAKE.change.with.title]]) {
    const sent = writes();
    const r = await run(input);
    assert.deepEqual(r.call, { what: input.change.kind, before, after, readBack: after, outcome: 'done' });
    assert.deepEqual([r.account.accountId, writes() - sent], [ME, 1]);
  }
  assert.equal(jira.made[0].key, 'PRE-71');
}));

test('a 2xx that cannot be read back, or that shows something else, is not done', withJira({}, async ({ jira, run }) => {
  jira.faults = { 'PUT /issue/PRE-70/assignee': (res) => { res.writeHead(204); res.end(); } };
  assert.deepEqual(await run(TAKE).then((r) => [r.call.outcome, r.call.readBack, r.detail]), ['unknown', null, 'read-back-differs']);
  jira.faults = { 'POST /issue/PRE-70/comment': (res, answer) => { jira.faults['GET /issue/PRE-70/comment/10010'] = reply(500, {}); reply(...answer())(res); } };
  const r = await run(SAY);
  assert.deepEqual([r.call.outcome, 'readBack' in r.call, r.made], ['unknown', false, '10010']);
}));

const POSTS = { state: ['POST /issue/PRE-70/transitions', MOVE], assignee: ['PUT /issue/PRE-70/assignee', TAKE], comment: ['POST /issue/PRE-70/comment', SAY], create: ['POST /issue', MAKE] };
for (const [name, fault, outcome, reason] of [
  ['no answer in time', silent, 'unknown', 'no-network'], ['connection lost', drop, 'unknown', 'no-network'], ['server error', reply(503, {}, { 'Retry-After': '5' }), 'unknown', 'unexpected-answer'],
  ['a redirect', reply(302, '', { Location: '/x' }), 'unknown', 'unexpected-answer'], ['cut', cut, 'unknown', 'unexpected-answer'],
  ['too many requests', reply(429, {}, { 'Retry-After': '9' }), 'refused', 'too-many-requests'], ['no right', reply(403, {}), 'refused', 'no-right'],
  ['refused', reply(400, { errors: { duedate: `no ${KEY}` } }), 'refused', 'not-allowed'], ['another change at the same time', reply(409, {}), 'refused', 'changed'],
]) {
  test(`writing, ${name}: ${outcome}, sent once and not again`, withJira({}, async ({ jira, run, writes }) => {
    for (const [what, input] of Object.values(POSTS)) {
      const sent = writes();
      jira.faults = { [what]: fault };
      // The calls before the write have this limit too, so it is one that they never reach.
      const r = await run(input, fault === silent ? { limits: { callMs: 1500, totalMs: 20_000 } } : {});
      assert.deepEqual([r.call.outcome, r.call.reason, writes() - sent], [outcome, reason, 1], what);
      if (name === 'refused') assert.deepEqual([r.fields, JSON.stringify(r).includes(KEY)], [['duedate'], false]);
    }
  }));
}

test('nothing was sent when the network is not there, and that is said', withJira({}, async ({ jira, run, deps, writes }) => {
  const unreachable = async (url, init) => (init.method === 'GET' ? deps.fetchImpl(url, init) : fetch('http://127.0.0.1:1/', init).catch(() => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); }));
  assert.deepEqual(await run(SAY, { fetchImpl: unreachable }).then((r) => [r.call.outcome, r.call.reason]), ['not-sent', 'no-network']);
  jira.faults = { 'GET /issue/PRE-70/comment': reply(500, {}) };
  assert.equal((await run(SAY)).call.outcome, 'not-sent');
  assert.equal(writes(), 0);
}));

test('a repeated write after a lost answer does not do it twice', withJira({}, async ({ jira, run }) => {
  for (const [what, input] of Object.values(POSTS)) {
    jira.faults = { [what]: applied(drop) };
    assert.equal((await run(input)).call.outcome, 'unknown', what);
    jira.faults = {};
    assert.equal((await run({ ...input, do: 'look', sentAt: ago(0) })).call.outcome, 'done', what);
    assert.equal((await run({ ...input, sentAt: ago(0) })).call.outcome, 'done', what);
    await run(input); // even as if it were the first time
    assert.equal(jira.seen.filter((r) => r.what === what).length, 1, what);
  }
  assert.deepEqual([jira.comments.length, jira.made.length], [1, 1]);
}));

test('a new item that the search does not show yet: "cannot know", and nothing is sent', withJira({}, async ({ jira, run, writes }) => {
  jira.lags = true;
  jira.faults = { 'POST /issue': applied(drop) };
  await run(MAKE);
  for (const again of [{ do: 'look' }, { do: 'write' }]) {
    const r = await run({ ...MAKE, ...again, sentAt: ago(600) });
    assert.deepEqual([r.call.outcome, r.detail], ['unknown', 'search-may-lag']);
  }
  assert.equal(writes(), 1);
  jira.lags = false;
  assert.deepEqual(await run({ ...MAKE, do: 'look', sentAt: ago(600) }).then((r) => [r.call.outcome, r.made]), ['done', 'PRE-71']);
}));

test('what did not happen is said only once the request cannot arrive any more, and may then be sent', withJira({}, async ({ jira, run, writes }) => {
  for (const input of [MOVE, TAKE]) {
    const sent = writes();
    assert.deepEqual(await run({ ...input, sentAt: ago(1) }).then((r) => [r.call.outcome, r.detail]), ['unknown', 'too-early']);
    assert.deepEqual(await run({ ...input, do: 'look', sentAt: ago(6) }).then((r) => [r.call.outcome, r.detail]), ['not-sent', 'did-not-happen']);
    assert.equal(writes(), sent);
    assert.equal((await run({ ...input, sentAt: ago(6) })).call.outcome, 'done');
    assert.equal(writes(), sent + 1);
  }
  jira.faults = { 'GET /myself': reply(429, {}) };
  assert.equal((await run({ ...SAY, do: 'look', sentAt: ago(5) })).call.outcome, 'unknown', 'a look that could not read never says "not sent"');
}));

test('nothing is sent when somebody was faster, or when the account is another one', withJira({}, async ({ jira, run, writes }) => {
  jira.status = 'In Progress';
  assert.deepEqual(await run(MOVE).then((r) => [r.call.outcome, r.call.reason]), ['refused', 'already-so']);
  jira.status = 'Blocked';
  jira.assignee = 'somebody-else';
  for (const input of [MOVE, TAKE]) assert.deepEqual(await run(input).then((r) => [r.call.outcome, r.call.reason]), ['refused', 'changed']);
  assert.deepEqual(await run({ ...SAY, accountId: 'somebody-else' }).then((r) => [r.call.outcome, r.detail]), ['refused', 'other-account']);
  assert.equal(writes(), 0);
}));

test('another site, plain http and a wrong input are refused before the key is read, and never repeated in the answer', async () => {
  const never = { readKey: () => assert.fail('the key was read'), fetchImpl: () => assert.fail('a call was made'), now: () => NOW, env: {} };
  const sites = ['http://example.atlassian.net', 'https://example.atlassian.net', 'evil.example', 'example.atlassian.net.evil.example', 'evil.example/.atlassian.net', 'a@example.atlassian.net', 'example.atlassian.net:8443', '127.0.0.1', 'EXAMPLE.atlassian.net', 'a.b.atlassian.net'];
  const read = { ...base, do: 'read', id: ID };
  const wrong = [...sites.map((site) => [{ ...read, site }, 'site']), [{ ...read, id: 'jira:other.atlassian.net/PRE#PRE-70' }, 'id'], [{ ...read, id: `jira:${SITE}/PRE#OTHER-70` }, 'id'],
    [{ ...read, id: `jira:${SITE}/PRE#PRE-70/../../x` }, 'id'], [{ ...read, key: KEY }, 'key'], [{ ...read, key: 'env:A;rm' }, 'key'], [{ ...read, key: 'store:-w' }, 'key'], [{ ...read, cloudId: '../x' }, 'cloudId'],
    [{ ...read, email: 'a:b@example.com' }, 'email'], [{ ...read, email: '-w@example.com' }, 'email'], [{ ...read, password: KEY }, 'an unknown field'], [{ ...read, do: 'delete' }, 'do'], [{ ...base, do: 'list', place: 'other.atlassian.net/PRE' }, 'place'],
    [{ ...SAY, sentAt: undefined }, 'sentAt'], [{ ...SAY, sentAt: ago(1).last }, 'sentAt'], [{ ...SAY, sentAt: ago(1, 5) }, 'sentAt'], [{ ...SAY, writeId: 'w-0007' }, 'writeId'], [{ ...SAY, change: { ...SAY.change, with: { text: 'a', html: 'b' } } }, 'change'],
    [{ ...SAY, change: { ...SAY.change, kind: 'close' } }, 'change'], [{ ...MOVE, change: { ...MOVE.change, target: 'jira:other.atlassian.net/PRE#PRE-70' } }, 'change'], [null, 'the input'], ['x', 'the input']];
  for (const [input, field] of wrong) {
    const r = await runTask(input, never);
    assert.deepEqual([r.state, r.reason, r.detail, r.field], ['not-read', 'not-allowed', 'bad-input', field], JSON.stringify(input));
    assert.equal(JSON.stringify(r).includes(KEY), false);
  }
  assert.equal((await runTask(read, { ...never, env: { NODE_TLS_REJECT_UNAUTHORIZED: '0' } })).detail, 'tls-off');
});

test('a redirect is not followed: the other address gets no request, for reading and for writing', async () => {
  const [first, other] = [await stand(), await stand()];
  try {
    const away = reply(302, '', { Location: `http://127.0.0.1:${other.port}/rest/api/3/myself` });
    first.jira.faults = { '*': away };
    assert.deepEqual(await first.run({ ...base, do: 'read', id: ID }).then((r) => [r.reason, r.detail]), ['unexpected-answer', 'redirect']);
    first.jira.faults = { 'POST /issue/PRE-70/comment': away };
    assert.equal((await first.run(SAY)).call.outcome, 'unknown');
    assert.equal(other.jira.seen.length, 0);
  } finally { first.close(); other.close(); }
});

test('a key with scopes goes to the address of Atlassian for one site, once that site has said its name', withJira({}, async ({ jira, port, run }) => {
  const cloudId = '11111111-2222-3333-4444-555555555555';
  const asked = [];
  const fetchImpl = (url, init) => { asked.push(url); return fetch(url.replace(`https://api.atlassian.com/ex/jira/${cloudId}`, `http://127.0.0.1:${port}`), init); };
  assert.equal((await run({ ...base, cloudId, do: 'read', id: ID }, { fetchImpl })).state, 'ok');
  assert.ok(asked.every((url) => url.startsWith(`https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/`)));
  jira.faults = { 'GET /serverInfo': reply(200, { baseUrl: 'https://other.atlassian.net' }) };
  assert.equal((await run({ ...base, cloudId, do: 'read', id: ID }, { fetchImpl })).detail, 'other-site');
}));

test('the key: from the store by its name, from a variable, and three different ways of not being there', async () => {
  const calls = [];
  const says = (answer) => async (file, args) => { calls.push([file, ...args]); return answer; };
  const read = (name, platform, answer, env = {}) => readKey(name, { email: EMAIL, platform, env, run: says(answer) });
  assert.deepEqual(await read('store:jira', 'darwin', { code: 0, stdout: `${KEY}\n` }), { ok: true, value: KEY });
  assert.deepEqual(await read('store:jira', 'linux', { code: 0, stdout: KEY }), { ok: true, value: KEY });
  assert.deepEqual(calls, [['/usr/bin/security', 'find-generic-password', '-a', EMAIL, '-s', 'jira', '-w'], ['/usr/bin/secret-tool', 'lookup', 'service', 'jira', 'account', EMAIL]]);
  for (const [platform, answer, reason, detail] of [['darwin', { code: 44, stdout: '' }, 'not-signed-in', 'key-not-found'], ['darwin', { code: 51, stdout: '' }, 'not-signed-in', 'store-refused'], ['darwin', { code: null, stdout: '' }, 'not-signed-in', 'store-no-answer'],
    ['linux', { code: null, missing: true, stdout: '' }, 'program-missing', 'store-tool-missing'], ['darwin', { code: 0, stdout: 'two words here\n' }, 'not-signed-in', 'key-malformed']]) {
    assert.deepEqual(await read('store:jira', platform, answer), { ok: false, reason, detail });
  }
  calls.length = 0;
  assert.equal((await read('store:jira', 'win32', {})).detail, 'store-not-supported');
  assert.equal((await read('env:T_KEY', 'win32', {}, { T_KEY: KEY })).value, KEY);
  assert.equal((await read('env:T_KEY', 'win32', {})).detail, 'key-not-found');
  assert.equal((await read('env:T_KEY', 'darwin', {}, { T_KEY: KEY })).value, KEY);
  assert.equal(calls.length, 0);
});

/** Starts the real program. Its calls to the site are led to the stand-in by a module that only this test loads. */
async function start(input, { port, folder, env, args = [] }) {
  const lead = path.join(folder, 'lead.mjs');
  fs.writeFileSync(lead, `const real = globalThis.fetch; globalThis.fetch = (url, init) => { if (!url.startsWith('https://${SITE}/')) throw new Error('another host'); return real(url.replace('https://${SITE}', 'http://127.0.0.1:${port}'), init); };`);
  const child = spawn(process.execPath, ['--import', `file://${lead.replaceAll('\\', '/').replace(/^(?=[A-Za-z]:)/, '/')}`, SCRIPT, ...args], { cwd: folder, env: { SystemRoot: process.env.SystemRoot, HOME: folder, TMPDIR: folder, TEMP: folder, TMP: folder, ...env } });
  const out = { stdout: '', stderr: '' };
  for (const name of ['stdout', 'stderr']) child[name].on('data', (d) => { out[name] += d; });
  child.stdin.end(typeof input === 'string' ? input : JSON.stringify(input));
  const code = await new Promise((done) => child.on('close', done));
  return { code, ...out, args: child.spawnargs };
}
const holdsKey = (text) => [KEY, PAIR, Buffer.from(KEY).toString('base64')].some((s) => text.includes(s));

test('the key is in no argument, output, error or file, even when Jira sends it back', withJira({}, async ({ jira, port }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-task-'));
  jira.now = Date.now(); // the real program has the real clock
  const echo = (status) => (res, answer, req) => reply(status, { errorMessages: [req.headers.authorization, KEY], errors: { [KEY]: KEY } })(res);
  try {
    const env = { TEST_JIRA_KEY: KEY };
    const runs = [];
    for (const input of [...READS, MOVE, TAKE, SAY, MAKE]) runs.push(await start(input, { port, folder, env }));
    assert.deepEqual(runs.map((r) => r.code), runs.map(() => 0));
    jira.faults = { 'GET /issue/PRE-70': (res, answer, req) => { const b = answer()[1]; reply(200, { ...b, fields: { ...b.fields, summary: `${KEY} ${req.headers.authorization}` } })(res); } };
    const echoed = await start({ ...base, do: 'read', id: ID }, { port, folder, env });
    assert.equal(JSON.parse(echoed.stdout).value.fields.title.read, '[key removed] Basic [key removed]');
    jira.faults = { 'POST /issue/PRE-70/comment': echo(400), 'GET /project/search': echo(500) };
    runs.push(echoed, await start({ ...SAY, writeId: `${WRITE}-b` }, { port, folder, env }), await start({ ...base, do: 'places' }, { port, folder, env }));
    runs.push(await start(`{"key":"${KEY}"`, { port, folder, env }), await start(base, { port, folder, env, args: ['--help'] }));
    assert.deepEqual(runs.slice(-4).map((r) => r.code), [2, 2, 2, 2]);
    for (const r of runs) {
      assert.equal(holdsKey(r.stdout + r.stderr + r.args.join(' ')), false);
      assert.equal(r.stdout.trimEnd().split('\n').length, 1);
      JSON.parse(r.stdout);
    }
    assert.ok(jira.seen.every((r) => r.auth === `Basic ${PAIR}` && !holdsKey(r.url + r.body)), 'the key travels in one header only');
    assert.deepEqual(fs.readdirSync(folder), ['lead.mjs'], 'the program leaves no file');
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}));

test('a variable that only the login shell has is asked of it, and its value is in no argument there', { skip: process.platform === 'win32' }, withJira({}, async ({ port }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-shell-'));
  const shell = path.join(folder, 'shell');
  fs.writeFileSync(shell, `#!/bin/sh\nprintf '%s\\n' "$@" > '${folder}/arguments'\necho 'Welcome, a greeting of the profile'\nTEST_JIRA_KEY=${KEY}; export TEST_JIRA_KEY\nexec /bin/sh -c "$4"\n`, { mode: 0o755 });
  try {
    const r = await start({ ...base, do: 'places' }, { port, folder, env: { SHELL: shell } });
    assert.deepEqual([r.code, JSON.parse(r.stdout).state, holdsKey(r.stdout + r.stderr)], [0, 'ok', false]);
    assert.equal(holdsKey(fs.readFileSync(path.join(folder, 'arguments'), 'utf8')), false);
    const none = await start({ ...base, key: 'env:NOT_THERE', do: 'places' }, { port, folder, env: { SHELL: shell } });
    assert.deepEqual([none.code, JSON.parse(none.stdout).detail], [2, 'key-not-found']);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}));
