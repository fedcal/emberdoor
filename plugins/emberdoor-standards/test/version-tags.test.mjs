/** How the edition watch reads its two public sources (M81). A server on this machine stands for them: nothing here leaves it. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { compareTags, tagNames } from '../lib/edition-watch.mjs';
import { wrongIn } from '../lib/standards-catalogue.mjs';
import { askPublic, compared, patient, run } from '../scripts/edition-watch.mjs';
import { folder, PLUGIN, read } from './search.mjs';

const table = read(path.join(PLUGIN, 'data', 'standards-catalogue.json'));
const row = (id) => table.rows.find((r) => r.id === id);
const answer = (...names) => JSON.stringify(names.map((n) => ({ ref: `refs/tags/${n}`, object: { type: 'commit' } })));
const ISO = JSON.stringify({ reference: 'ISO 9001:2026', supplementType: null, publicationDate: '2026-09-01', edition: 6, currentStage: 6060 });
const LIMITS = { timeout: 5_000, max: 10_000 };

let server; let base; let reply; let seen;
before(async () => {
  server = http.createServer((q, s) => { seen.push({ path: q.url, headers: q.headers }); reply(q, s); });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); });
const say = (status, body = '', headers = {}) => (q, s) => { s.writeHead(status, headers); s.end(body); };
const serve = (f) => { seen = []; reply = f; };

/** The watch over these rows, with every address of the data file taken to the server of this test. */
const here = (url, o) => askPublic(url.replace(/^https:\/\//, `${base}/`), { ...o, timeout: Math.min(o.timeout, 5_000) });
const watch = (...ids) => compared({ online: true }, { ...table, rows: ids.map(row) }, here);

test('the tags are read at the address in the data file, with no token, and a newer version is a finding', async () => {
  serve(say(200, answer('v2.0.0', 'v2.1.0', 'v3.0.0')));
  const r = await watch('owasp-masvs');
  assert.deepEqual(r.unmeasured, []);
  assert.match(r.findings.join(), /owasp-masvs: OWASP\/masvs has the version 3\.0\.0, and the row holds 2\.1\.0/);
  assert.deepEqual(seen.map((x) => x.path), ['/api.github.com/repos/OWASP/masvs/git/matching-refs/tags/']);
  assert.deepEqual([seen[0].headers.authorization, seen[0].headers.cookie, seen[0].headers['user-agent']], [undefined, undefined, 'standards-edition-watch']);
});

test('the same version, and the ISO file with it: nothing', async () => {
  serve((q, s) => say(200, q.url.includes('iso_deliverables') ? `${ISO}\n` : answer('v2.1.0'))(q, s));
  assert.deepEqual(await watch('iso-9001', 'owasp-masvs'), { newer: [], findings: [], unmeasured: [] });
});

test('a service that limits the calls is not measured, says until when, and is not asked again', async () => {
  serve(say(403, '{"message":"API rate limit exceeded"}', { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1798749707' }));
  const r = await watch('owasp-masvs', 'cyclonedx', 'slsa');
  assert.equal(r.unmeasured.length, 3);
  for (const why of r.unmeasured) assert.match(why, /limits the calls, until 2026-12-31T20:41Z: that is a limit of the service and says nothing about the standard/);
  assert.equal(seen.length, 1);
  serve(say(403, '', { 'retry-after': '60' }));
  assert.match((await watch('owasp-masvs')).unmeasured.join(), /limits the calls/);
  serve(say(429));
  assert.match((await watch('owasp-masvs')).unmeasured.join(), /limits the calls/);
  serve(say(429, '', { 'x-ratelimit-reset': '9'.repeat(30) }));
  assert.match((await watch('owasp-masvs')).unmeasured.join(), /limits the calls/);
});

test('with time to wait, a service that limits the calls is asked again when it says, three times at most', async () => {
  const waits = [];
  const asked = (minutes, now = 0) => { waits.length = 0; return patient(here, minutes, { now: () => now, wait: async (ms) => { waits.push(ms); } })(row('owasp-masvs').edition.tags, LIMITS); };
  const limit = (headers) => say(403, '', { 'x-ratelimit-remaining': '0', ...headers });
  const twice = (headers) => (q, s) => (seen.length < 3 ? limit(headers) : say(200, answer('v2.1.0')))(q, s);

  serve(twice({ 'retry-after': '30' }));
  assert.equal(tagNames(Buffer.concat(await Array.fromAsync((await asked(5)).chunks)).toString()).names[0], 'v2.1.0');
  assert.deepEqual([waits, seen.length], [[30_000, 30_000], 3]);

  serve(limit({ 'x-ratelimit-reset': '1798749707' }));
  await assert.rejects(asked(65, 1798749707_000 - 600_000), /limits the calls.*asked 3 times/);
  assert.deepEqual([waits, seen.length], [[601_000, 601_000], 3]);

  for (const headers of [{}, { 'retry-after': '9'.repeat(40) }, { 'retry-after': 'soon', 'x-ratelimit-reset': '-1' }]) {
    serve(limit(headers));
    await assert.rejects(asked(65), /limits the calls/);
    assert.deepEqual(waits, [60_000, 120_000], 'no time that can be read: a minute, then two');
  }

  for (const headers of [{ 'retry-after': '3600' }, { 'x-ratelimit-reset': '9999999999' }]) {
    serve(limit(headers));
    await assert.rejects(asked(5), /limits the calls/);
    assert.deepEqual([waits, seen.length], [[], 1], 'longer than the time there is: no wait');
  }
  serve(say(500));
  await assert.rejects(asked(5), /answered 500/);
  assert.deepEqual([waits, seen.length], [[], 1], 'any other refusal is not a limit');
});

test('the time to wait is one for the whole run', async () => {
  const waits = [];
  const ask = patient(here, 1, { now: () => 0, wait: async (ms) => { waits.push(ms); } });
  serve(say(429, '', { 'retry-after': '40' }));
  for (let i = 0; i < 2; i += 1) await assert.rejects(ask(row('owasp-masvs').edition.tags, LIMITS), /limits the calls/);
  assert.deepEqual(waits, [40_000]);
});

test('the whole command ends with 0, 1 or 2 by what the service answers', async (t) => {
  t.mock.method(process.stdout, 'write', () => true);
  t.mock.method(fs, 'writeSync', () => 1);
  const file = path.join(folder({ 'c.json': JSON.stringify({ ...table, rows: [row('owasp-masvs')] }) }, { git: false }), 'c.json');
  for (const [f, exit] of [[say(200, answer('v2.1.0')), 0], [say(200, answer('v2.1.0', 'v2.2.0')), 1], [say(429), 2], [(q, s) => s.destroy(), 2]]) {
    serve(f);
    assert.equal(await run(['--online', '--on', '2026-12-31', '--catalogue', file], here), exit);
  }
  serve((q, s) => (seen.length === 1 ? say(429, '', { 'retry-after': '1' }) : say(200, answer('v2.1.0')))(q, s));
  assert.equal(await run(['--online', '--wait-minutes', '1', '--on', '2026-12-31', '--catalogue', file], here), 0, 'it waited one second and asked again');
  for (const minutes of ['-1', 'soon', '999']) await assert.rejects(run(['--online', '--wait-minutes', minutes], here), /--wait-minutes/);
  await assert.rejects(run(['--wait-minutes', '5'], here), /goes with --online/);
});

test('an edition of ISO with no day of publication is not measured', async () => {
  serve(say(200, `${ISO}\n${ISO.replace('9001:2026', '9001:2031').replace('2026-09-01', '<b>soon</b>')}\n`));
  const r = await watch('iso-9001');
  assert.deepEqual([r.newer, r.unmeasured], [[], ['iso-9001: ISO Open Data has the edition 2031 of ISO 9001, with no day of publication']]);
});

test('any other answer that is not a whole list is not measured, with the reason', async () => {
  const cases = [
    [say(403), /answered 403/], [say(404), /answered 404/], [say(500), /answered 500/],
    [say(200, '<html>1.7</html>'), /not a list of tags/], [say(200, '{"ref":"refs/tags/v2.1.0"}'), /not a list of tags/],
    [say(200, '[{"ref":"refs/heads/v2.1.0"}]'), /not a list of tags/], [say(200, '[]'), /has no tag for 2\.1\.0/],
    [say(200, answer('v2.1.0'), { link: '<https://api.github.com/x?page=2>; rel="next"' }), /more pages/],
    [say(200, `[${' '.repeat(2_000_000)}]`), /larger than/],
    [(q, s) => s.destroy(), /could not be read/],
  ];
  for (const [f, why] of cases) {
    serve(f);
    const r = await watch('owasp-masvs');
    assert.deepEqual(r.findings, []);
    assert.match(r.unmeasured.join(), why);
  }
});

test('a service that is silent, or stops half way, ends at the time limit', async () => {
  for (const f of [() => {}, (q, s) => { s.writeHead(200); s.write('['); }]) {
    serve(f);
    await assert.rejects(askPublic(base, { timeout: 200, max: 100 }).then((r) => Array.fromAsync(r.chunks)), /no whole answer in time/);
  }
});

test('a redirect is followed on the same host only, and not for ever', async () => {
  const text = async (url) => Buffer.concat(await Array.fromAsync((await askPublic(url, LIMITS)).chunks)).toString();
  serve((q, s) => (q.url === '/b' ? say(200, 'here') : say(301, '', { location: '/b' }))(q, s));
  assert.equal(await text(`${base}/a`), 'here');
  for (const to of ['https://example.invalid/b', `http://localhost:${new URL(base).port}/b`, 'file:///etc/hosts', base.replace('http:', 'https:'), 'http://']) {
    serve(say(302, '', { location: to }));
    await assert.rejects(text(`${base}/a`), /to another host/, to);
    assert.equal(seen.length, 1);
  }
  serve(say(302, '', { location: '/a' }));
  await assert.rejects(text(`${base}/a`), /redirects too often/);
  serve(say(302));
  await assert.rejects(text(`${base}/a`), /to another host/);
});

test('the ISO file has limits too: cut off or too large is not measured', async () => {
  serve((q, s) => { s.writeHead(200); s.write(`${ISO}\n`, () => s.destroy()); });
  assert.match((await watch('iso-9001')).unmeasured.join(), /ISO Open Data could not be read/);
  serve(say(200, `${ISO}\n`.repeat(200)));
  await assert.rejects(askPublic(base, LIMITS).then((r) => Array.fromAsync(r.chunks)), /larger than/);
});

test('the names of tags are data: only short numbers with dots are versions, and nothing else is repeated', () => {
  const odd = ['v9.9.9; rm x', '$(id)', '../../9.9', '9.9\n10.0', `9.${'9'.repeat(400)}`, '\u001b[31m9.9'];
  assert.deepEqual(compareTags(row('owasp-masvs'), tagNames(answer('v2.1.0', ...odd)).names), {});
  const { why } = tagNames('[{"ref":"\u001b[31mx"}]');
  assert.match(why, /^gave something that is not a list of tags$/);
});

test('the addresses are a fixed list: whole, in the data file, and on no other host', async () => {
  const listed = table.rows.filter((r) => r.edition.tags).map((r) => r.edition.tags);
  assert.equal(listed.length, 8);
  for (const url of listed) assert.match(url, /^https:\/\/api\.github\.com\/repos\/[\w-]+\/[\w-]+\/git\/matching-refs\/tags\/$/);
  for (const tags of ['http://api.github.com/repos/a/b/git/matching-refs/tags/', 'https://example.invalid/repos/a/b/git/matching-refs/tags/', 'https://api.github.com/repos/a/../git/matching-refs/tags/', 'OWASP/masvs']) {
    const changed = { ...table, rows: table.rows.map((r) => (r.id === 'owasp-masvs' ? { ...r, edition: { ...r.edition, tags } } : r)) };
    assert.match(wrongIn(changed).join('\n'), /owasp-masvs: edition: "tags" is not an address/, tags);
    let asked = 0;
    const r = await compared({ online: true }, { ...table, rows: changed.rows.filter((x) => x.id === 'owasp-masvs') }, () => { asked += 1; });
    assert.equal(asked, 0);
    assert.match(r.unmeasured.join(), /is not an address/);
  }
});

test('the ISO file is asked of the host of ISO Open Data and of no other', async () => {
  for (const url of ['https://example.invalid/iso.jsonl', 'http://isopublicstorageprod.blob.core.windows.net/x', 'https://isopublicstorageprod.blob.core.windows.net.example.invalid/x', 'https://isopublicstorageprod.blob.core.windows.net@example.invalid/x', 'nowhere', undefined]) {
    const sources = { ...table.sources, 'iso-open-data': { ...table.sources['iso-open-data'], url } };
    let asked = 0;
    const r = await compared({ online: true }, { ...table, sources, rows: [row('iso-9001')] }, () => { asked += 1; });
    assert.equal(asked, 0, url);
    assert.match(r.unmeasured.join(), /ISO Open Data could not be read \(its address is not on the host of ISO Open Data\)/);
    assert.match(wrongIn({ ...table, sources }).join('\n'), /the source iso-open-data: is not on the host of ISO Open Data/);
  }
});

test('one place opens connections, and no program is started', () => {
  const source = ['scripts/edition-watch.mjs', 'lib/edition-watch.mjs'].map((f) => fs.readFileSync(path.join(PLUGIN, f), 'utf8')).join('');
  assert.equal(source.match(/\bfetch\(/g).length, 1);
  assert.doesNotMatch(source, /child_process|spawn|process\.env/);
});
