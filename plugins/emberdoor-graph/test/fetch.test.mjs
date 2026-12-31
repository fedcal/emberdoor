/** REQ-GRAPH-034, -035: the fetcher, against a server on this machine that only the seam of the test can reach. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { graph, project, stored } from './helpers.mjs';
import { LET_IN, more, person, server, turnOn } from './outward-helpers.mjs';
import { connect, isPublic, request } from '../lib/outward/net.mjs';

const page = (req, res) => { res.setHeader('content-type', 'text/markdown; charset=utf-8'); res.end('# Prices\n'); };
const kept = (root) => { try { return fs.readdirSync(path.join(root, '.emberdoor', 'sources')); } catch { return []; } };

test('a fetched document that the person let in is a node with its address, and the graph is still what the tree gives', async (t) => {
  const s = await server(page);
  t.after(s.close);
  const root = project({ 'a.mjs': '' });
  turnOn(root, 'fetch', { to: s.origin }, LET_IN);
  const p = person();
  const r = await more(root, p.seam, 'add', `${s.origin}/docs/prices?v=2&token=abc#top`);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, new RegExp(`^destination: ${s.origin}\nsends: GET /docs/prices`));
  assert.equal(graph(root, 'build').code, 0);
  const node = stored(root).nodes.find((n) => n.sourceUrl);
  assert.equal(node.sourceUrl, `${s.origin}/docs/prices`, 'the query is not recorded');
  assert.match(node.path, /^\.emberdoor\/sources\/.+\.md$/);
  assert.ok(stored(root).nodes.some((n) => n.kind === 'heading' && n.name === 'Prices'));
  assert.equal(graph(root, 'build', '--check').code, 0);
  assert.equal((await more(root, p.seam, 'add', `${s.origin}/two`)).code, 0);
  assert.equal(graph(root, 'build').code, 0);
  assert.equal(graph(root, 'build', '--check').code, 0, 'the incremental build knows the new address');
  assert.equal(p.asked.length, 2, 'the address with a query was a question of its own');
});

test('addresses of this machine, a private network, a link or a cloud host are not public', () => {
  for (const a of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.100.100.200', '168.63.129.16', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fe80::1', 'fe80::1%en0', 'fd00:ec2::254', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '64:ff9b::a00:1', '2002:7f00:1::', '2001:db8::1', 'ff02::1', '', 'localhost']) assert.equal(isPublic(a), false, a);
  for (const a of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700:4700::1111', '2a00:1450:4002::1']) assert.equal(isPublic(a), true, a);
});

test('with the rule the command ships, a local address is refused in every spelling and nothing connects', async (t) => {
  const s = await server(page);
  t.after(s.close);
  const p = person();
  const { isPublic: _seam, ...seam } = p.seam;
  for (const host of ['127.0.0.1', 'localhost', '2130706433', '0x7f.1', '127.1', '[::1]', '[::ffff:127.0.0.1]', '169.254.169.254']) {
    const root = project({ 'a.mjs': '' });
    turnOn(root, 'fetch', { to: `http://${host}:${s.port}` });
    const r = await more(root, seam, 'add', `http://${host}:${s.port}/x`);
    assert.equal(r.code, 2, host);
    assert.match(r.text, /a private, local or reserved address|would travel unencrypted/, host);
    assert.deepEqual(kept(root), []);
  }
  assert.equal(s.seen.length, 0);
});

test('the address really reached is checked, not only the one the name gave', async (t) => {
  const s = await server(page);
  t.after(s.close);
  let asked = 0;
  // Right for the name, wrong for the connection: what a name that changes between the two would do.
  const allowed = () => { asked += 1; return asked === 1; };
  await assert.rejects(connect(new URL(s.origin), { allowed, signal: AbortSignal.timeout(5000) }), /the connection reached 127\.0\.0\.1/);
  assert.equal(s.seen.length, 0);
});

test('each redirect is checked again: a file, another host, a private address, a loop', async (t) => {
  let to = '';
  const s = await server((req, res) => { if (req.url === '/end') return page(req, res); res.writeHead(302, { location: to }); return res.end(); });
  const other = await server(page);
  t.after(() => { s.close(); other.close(); });
  const root = project({ 'a.mjs': '' });
  turnOn(root, 'fetch', { to: s.origin });
  const p = person();
  for (const [target, why] of [['file:///etc/passwd', /file: is neither http nor https/], ['ftp://x.example/a', /ftp: is neither/], ['data:text/plain,x', /data: is neither/], [`${other.origin}/x`, /not the destination you turned on/], ['http://169.254.169.254/latest', /not the destination you turned on/], ['/again', /more than 5 redirects/]]) {
    to = target;
    const r = await more(root, p.seam, 'add', `${s.origin}/start`);
    assert.equal(r.code, 2, target);
    assert.match(r.text, why, target);
  }
  assert.equal(other.seen.length, 0);
  assert.deepEqual(kept(root), []);
  to = '/end';
  assert.equal((await more(root, p.seam, 'add', `${s.origin}/start`)).code, 0);
  // The address rule runs for each hop, also on one host.
  let hops = 0;
  await assert.rejects(request(`${s.origin}/start`, { follow: true, allowed: () => { hops += 1; return hops <= 2; } }), /private, local or reserved/);
});

test('size, time, kind and scheme have limits', async (t) => {
  const s = await server((req, res) => {
    if (req.url === '/slow') return;
    if (req.url === '/zip') { res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }); res.end('x'); return; }
    if (req.url === '/exe') { res.writeHead(200, { 'content-type': 'application/octet-stream' }); res.end('x'); return; }
    if (req.url === '/gone') { res.writeHead(404); res.end(); return; }
    res.write('x'.repeat(600)); res.end('x'.repeat(600)); // no length given
  });
  t.after(s.close);
  const allowed = () => true;
  await assert.rejects(request(`${s.origin}/big`, { allowed, bytes: 1000 }), /larger than 1000 bytes/);
  await assert.rejects(request(`${s.origin}/slow`, { allowed, ms: 200 }), (e) => /no answer within 0\.2 seconds/.test(e.message) && e.sent);
  const root = project({ 'a.mjs': '' });
  turnOn(root, 'fetch', { to: s.origin });
  for (const [url, why] of [[`${s.origin}/zip`, /compressed/], [`${s.origin}/exe`, /octet-stream is not kept/], [`${s.origin}/gone`, /answered 404/], ['file:///etc/passwd', /neither http nor https/], ['https://elsewhere.example/', /fetch is on for/], ['nonsense', /not an address/]]) {
    const r = await more(root, person().seam, 'add', url);
    assert.equal(r.code, 2, url);
    assert.match(r.text, why, url);
  }
  assert.deepEqual(kept(root), []);
});

test('a list of sources that came with a checkout cannot name another file or a bad address', () => {
  const LISTS = JSON.stringify({ sources: [{ file: '../../a.md', url: 'https://x.example/' }, { file: 'b.md', url: 'https://user:pw@x.example/' }, { file: 'b.md', url: 'javascript:alert(1)' }, null] });
  const root = project({ 'a.md': '# A\n', '.emberdoor/sources/b.md': '# B\n', '.emberdoor/sources/sources.json': LISTS, '.emberdoor/sources/addresses.json': LISTS });
  assert.equal(graph(root, 'build').code, 0);
  assert.equal(stored(root).nodes.filter((n) => n.sourceUrl).length, 0);
  assert.deepEqual(stored(root).nodes.filter((n) => n.kind === 'file' && !n.sha256), [], 'no node for a file elsewhere');
});
