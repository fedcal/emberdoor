/** The service-level report, live verification and problem records (ROADMAP M117). Every record is invented. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { run as live } from '../scripts/live-verify.mjs';
import { run as problems } from '../scripts/problem-check.mjs';
import { run as report } from '../scripts/service-level-report.mjs';

const now = new Date('2026-12-31T12:00:00Z');
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
function project(files, registers = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-service-')));
  made.push(root);
  for (const [rel, body] of [...Object.entries(files), ...Object.entries(registers).map(([id, rows]) => [`.emberdoor/registers/${id}.json`, { register: id, rows }])]) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}
const ask = async (run, argv, opts = {}) => {
  let text = '';
  const code = await run([...argv, '--json'], { now, out: (s) => { text += s; }, ...opts });
  let plain = '';
  await run(argv, { now, out: (s) => { plain += s; }, ...opts });
  return { code, plain, text, ...JSON.parse(text) };
};
const rules = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();

test('the shared files are the same as in emberdoor-security', () => {
  for (const f of ['kernel', 'cli', 'entry', 'check-run']) assert.equal(fs.readFileSync(fileURLToPath(new URL(`../lib/${f}.mjs`, import.meta.url)), 'utf8'), fs.readFileSync(fileURLToPath(new URL(`../../emberdoor-security/lib/${f}.mjs`, import.meta.url)), 'utf8'), f);
});

const REVIEW = { periodDays: 30, incidentLabels: ['Incident'], changeLabels: ['change'], severityLabels: ['sev1', 'sev2'], changeWindowHours: 24 };
const item = (sourceId, labels, createdAt, more = {}) => ({ schema: 'tracker-item.v1', producedBy: 'x', provider: 'github', sourceId, title: 'Private: Ada Example cannot sign in', type: 'bug', state: 'done', nativeState: 'closed', labels, createdAt, updatedAt: createdAt, ...more });
const incident = (id, opened, response, restored, more = {}) => item(id, ['incident', 'service:shop', 'sev1'], opened, { closedAt: restored, flow: { historyRead: true, ...(response ? { enteredInProgress: response } : {}), ...(restored ? { enteredDone: restored } : {}) }, ...more });
const T = (m) => new Date(Date.parse('2026-12-10T10:00:00Z') + m * 60_000).toISOString();
const tell = (items, review = REVIEW) => ask(report, ['--root', project({ 'items.json': items, '.emberdoor/config.json': { service: { review } } }), '--file', 'items.json']);

test('each figure has the number of cases behind it, and an incident with no end is left out and named', async () => {
  const r = await tell([incident('#1', T(0), T(10), T(60)), incident('#2', T(100), T(130), T(300)), incident('#3', T(200), T(205), undefined, { state: 'in-progress' }),
    incident('#4', '2026-10-01T10:00:00Z', T(0), T(0)), incident('#5', T(0), T(1), T(2), { state: 'cancelled' }), item('#6', ['change', 'service:shop'], T(-600), { closedAt: T(-30) }), item('#7', ['change', 'service:shop'], T(-9000), { closedAt: T(-8000) })]);
  assert.equal(r.code, 0, r.text);
  const [shop] = r.services;
  assert.equal(shop.service, 'shop');
  assert.equal(shop.incidents, 3);
  assert.deepEqual(shop.firstResponse, { cases: 3, leftOut: 0, median: 10, p85: 30 });
  assert.deepEqual(shop.restore, { cases: 2, leftOut: 1, median: 60, p85: 200 });
  assert.deepEqual([shop.open, shop.changes, shop.changesFollowedByIncident], [['#3'], 2, 1]);
  assert.match(r.plain, /median 60 min, 85th percentile 200 min \(2 cases, 1 left out/);
  assert.match(r.plain, /open-or-unrecorded: #3/);
  assert.doesNotMatch(r.plain + r.text, /Ada|sign in/);
});

test('a period with no incident says no-occurrence and no percentage', async () => {
  const r = await tell([incident('#4', '2026-10-01T10:00:00Z', T(0), T(0)), item('#6', ['change', 'service:shop'], T(-600), { closedAt: T(-30) })]);
  assert.equal(r.code, 0);
  assert.match(r.plain, /no-occurrence/);
  assert.doesNotMatch(r.plain, /%|100/);
});

test('no choice, another spelling of the label, an old export and another kind of file are not measured', async () => {
  const one = [incident('#1', T(0), T(10), T(60))];
  for (const key of Object.keys(REVIEW)) assert.match((await tell(one, { ...REVIEW, [key]: undefined })).plain, new RegExp(`service\\.review\\.${key}`));
  const spelled = await tell([item('#1', ['outage'], T(0))]);
  assert.equal(spelled.code, 2);
  assert.match(spelled.plain, /labels there are: outage/);
  assert.equal((await tell([incident('#4', '2026-01-01T10:00:00Z', T(0), T(0), { updatedAt: '2026-01-02T00:00:00Z' })])).code, 2);
  for (const file of [[{ id: 1 }], [], 'x', [{ ...one[0], createdAt: undefined }, one[0]]]) assert.equal((await tell(file)).code, 2);
});

const PROBE = { id: 'home', service: 'shop', url: 'https://shop.example.com/', status: 200, maxMs: 500 };
const SERVICE = { id: 'shop', name: 'Shop', system: 's', owner: 'Ada Example', state: 'in-service', hours: 'x', objectives: ['a'], supportPath: 'x', restoreProcedure: 'a' };
const probed = (rows, service) => project({ a: 'x', '.emberdoor/config.json': { service } }, { 'live-probes': rows, services: [SERVICE], landscape: [{ id: 's' }] });
const ON = { liveVerify: { enabled: true }, targets: { production: ['shop.example.com'] } };
const spy = (answer, addresses = ['203.0.113.10']) => { const sent = []; const said = []; return { sent, said, warn: (t) => said.push(t), resolve: async () => addresses, request: async (url) => { sent.push(String(url)); return answer; } }; };

test('a declared host that leads inside is not asked, unless the user says so, and the hosts are named before the first request', async () => {
  for (const addresses of [['127.0.0.1'], ['10.1.2.3'], ['172.20.0.1'], ['192.168.1.1'], ['169.254.169.254'], ['100.64.0.1'], ['0.0.0.0'], ['::1'], ['fe80::1'], ['fd00::1'], ['::ffff:127.0.0.1'], ['64:ff9b::a00:1'], ['203.0.113.10', '10.0.0.1'], []]) {
    const s = spy({ status: 200, ms: 1 }, addresses);
    const r = await ask(live, ['--root', probed([PROBE], ON)], s);
    assert.equal(r.code, 2, String(addresses));
    assert.deepEqual([s.sent, s.said], [[], []], String(addresses));
  }
  const s = spy({ status: 200, ms: 1 }, ['10.0.0.1']);
  assert.equal((await ask(live, ['--root', probed([PROBE], { ...ON, liveVerify: { enabled: true, allowPrivate: true } })], s)).code, 0);
  assert.equal(s.sent.length, s.said.length);
  assert.match(s.said[0], /shop\.example\.com/);
});

test('nothing is sent while it is off, to a host that is not declared, or with a password in the address', async () => {
  for (const service of [{}, { ...ON, liveVerify: { enabled: 'true' } }, { liveVerify: { enabled: true } }]) { const s = spy({ status: 200, ms: 1 }); assert.equal((await ask(live, ['--root', probed([PROBE], service)], s)).code, 2); assert.deepEqual(s.sent, []); }
  for (const url of ['https://shop.example.com.evil.example/', 'https://other.example.com/', 'https://shop.example.com:8443/', 'https://a:b@shop.example.com/', 'https://shop.example.com@evil.example/']) {
    const s = spy({ status: 200, ms: 1 });
    const r = await ask(live, ['--root', probed([{ ...PROBE, url }], ON)], s);
    assert.equal(r.code, 2, url);
    assert.deepEqual(s.sent, [], url);
  }
  assert.match((await ask(live, ['--root', probed([{ ...PROBE, url: 'https://other.example.com/' }], ON)], spy({}))).plain, /target-not-declared/);
});

test('it answers 0, 1 or 2 by status and time, and writes what it asked without the query', async () => {
  const root = probed([{ ...PROBE, url: 'https://shop.example.com/a?key=invented' }], ON);
  const good = await ask(live, ['--root', root], spy({ status: 200, ms: 120 }));
  assert.equal(good.code, 0, good.text);
  assert.match(good.plain, /200 in 120 ms/);
  const rows = fs.readFileSync(path.join(root, '.emberdoor/audit/live-verify.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual([rows[0].probe, rows[0].method, rows[0].url], ['home', 'GET', 'https://shop.example.com/a']);
  assert.doesNotMatch(good.text + good.plain, /invented/);
  assert.deepEqual(rules(await ask(live, ['--root', root], spy({ status: 503, ms: 900 }))), ['other-status', 'too-slow']);
  assert.equal((await ask(live, ['--root', root], spy({ error: 'no answer (ECONNREFUSED)' }))).code, 2);
});

test('a real request to a server of this test: one GET, no cookie, a redirection is not followed', async () => {
  const seen = [];
  const server = http.createServer((req, res) => { seen.push([req.method, req.url, req.headers.cookie]); res.writeHead(req.url === '/old' ? 302 : 200, { location: '/new' }); res.end('x'); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  try {
    const host = `127.0.0.1:${server.address().port}`;
    const root = probed([{ ...PROBE, url: `http://${host}/old`, maxMs: 5000 }], { liveVerify: { enabled: true, allowPrivate: true }, targets: { production: [host] } });
    let text = '';
    const code = await live(['--root', root], { out: (s) => { text += s; } });
    assert.equal(code, 1, text);
    assert.match(text, /must answer 200 and answered 302/);
    assert.deepEqual(seen, [['GET', '/old', undefined]]);
  } finally { server.close(); }
});

const inc = (id, openedAt, cause = 'session store') => ({ id, service: 'shop', openedAt, cause });
const PROBLEM = { id: 'prob-1', service: 'shop', cause: 'Session  store', incidents: ['i1', 'i2'], knownError: 'x', workaround: 'x', fixTask: 'SHOP-41', owner: 'Ada Example', reviewBy: '2027-01-31' };
const kept = (incidents, list) => ask(problems, ['--root', project({ a: 'x' }, { ...(incidents ? { 'service-incidents': incidents } : {}), ...(list ? { problems: list } : {}), services: [SERVICE], landscape: [{ id: 's' }] })]);
const [I1, I2, I3] = [inc('i1', '2026-12-01T10:00:00Z'), inc('i2', '2026-12-05T10:00:00Z'), inc('i3', '2026-12-20T10:00:00Z')];

test('a cause that came back needs one record that names every incident', async () => {
  assert.equal((await kept([I1, inc('i2', I2.openedAt, 'mail')], null)).code, 0);
  assert.deepEqual(rules(await kept([I1, I2], null)), ['repeated-without-record']);
  assert.equal((await kept([I1, I2], [PROBLEM])).code, 0);
  assert.deepEqual(rules(await kept([I1, I2, I3], [PROBLEM])), ['incident-not-linked']);
});

test('a fix that did not hold, a late review, and no incident at all', async () => {
  const fixed = { ...PROBLEM, fixedAt: '2026-12-10T10:00:00Z' };
  assert.equal((await kept([I1, I2], [fixed])).code, 0);
  assert.deepEqual(rules(await kept([inc('i0', '2026-11-20T10:00:00Z'), I1, I2], [fixed])), ['incident-not-linked'], 'an earlier one of the same cause');
  const back = await kept([I1, I2, I3], [fixed]);
  assert.deepEqual(rules(back), ['fix-did-not-hold']);
  assert.match(back.plain, /SHOP-41.*i3/);
  assert.deepEqual(rules(await kept([I1, I2], [{ ...PROBLEM, reviewBy: '2026-12-15' }])), ['review-late']);
  assert.equal((await kept(null, [PROBLEM])).code, 2);
  assert.equal((await kept([], null)).code, 2);
  const damaged = project({ a: 'x', '.emberdoor/registers/problems.json': '{' }, { 'service-incidents': [I1, I2], services: [SERVICE], landscape: [{ id: 's' }] });
  assert.equal((await ask(problems, ['--root', damaged])).code, 2);
});
