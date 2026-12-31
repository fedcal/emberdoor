/** The yes of a person: what it covers, when it is asked again, how it is taken back. Then clear text, and answers that never end. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { project, write } from './helpers.mjs';
import { more, person, server, turnOn } from './outward-helpers.mjs';
import { request } from '../lib/outward/net.mjs';
import { endOfReply } from '../lib/outward/push.mjs';

const MODEL = JSON.stringify({ choices: [{ message: { content: '{"concepts":[]}' } }] });

test('a model is asked about at every use, and a yes never covers another file, content or key', async (t) => {
  const s = await server((req, res) => res.end(MODEL));
  t.after(s.close);
  const root = project({ 'a.md': '# A\n', 'hr.md': '# Mario Rossi\n' });
  const conf = { to: s.origin, provider: 'openai-chat', model: 'm', keyEnv: 'KEY_A' };
  turnOn(root, 'model', conf);
  const p = person();
  p.seam.env = { KEY_A: 'k-a', KEY_B: 'k-b' };
  const first = await more(root, p.seam, 'read', 'a.md');
  assert.equal(first.code, 0, first.text);
  assert.match(first.text, /a\.md \(4 characters, sha256 [0-9a-f]{12}\)/, 'the content is named in what is accepted');
  const mute = { ...p.seam, terminal: false, ask: undefined };
  for (const change of [() => {}, () => write(root, 'a.md', '# B\n'), () => turnOn(root, 'model', { ...conf, keyEnv: 'KEY_B' })]) {
    change();
    const r = await more(root, mute, 'read', 'a.md');
    assert.equal(r.code, 2);
    assert.match(r.text, /nobody could be asked/);
  }
  assert.equal((await more(root, mute, 'read', 'hr.md')).code, 2);
  assert.equal(s.seen.length, 1, 'one yes, one file sent');
  await more(root, p.seam, 'read', 'a.md');
  assert.equal(p.asked.length, 2);
});

test('what was read before the question is what is sent after it', async (t) => {
  const s = await server((req, res) => res.end(MODEL));
  t.after(s.close);
  const root = project({ 'a.md': '# A\n' });
  turnOn(root, 'model', { to: s.origin, provider: 'openai-chat', model: 'm' });
  const p = person();
  p.seam.ask = async () => { write(root, 'a.md', '# changed while the question was open\n'); return { yes: true }; };
  await more(root, p.seam, 'read', 'a.md');
  assert.doesNotMatch(s.seen[0].body, /changed while/);
});

test('an earlier yes needs a person at a terminal, covers one setting, says so, and can be taken back', async (t) => {
  const s = await server((req, res) => { res.setHeader('content-type', 'text/plain'); res.end('x'); });
  t.after(s.close);
  const root = project({ 'a.mjs': '' });
  turnOn(root, 'fetch', { to: s.origin });
  const p = person();
  const go = (seam = p.seam) => more(root, seam, 'add', `${s.origin}/x`);
  assert.equal((await go()).code, 0);
  assert.match(p.asked[0], /this and every later use of fetch in this project/);
  assert.equal((await go()).code, 0);
  assert.equal(p.asked.length, 1);
  const before = s.seen.length;
  const mute = await go({ ...p.seam, terminal: false });
  assert.equal(mute.code, 2);
  assert.match(mute.text, /an earlier yes does not count without a person at a terminal/);
  assert.equal(s.seen.length, before);
  turnOn(root, 'fetch', { to: s.origin, note: 'changed' });
  await go();
  assert.equal(p.asked.length, 2, 'another setting is another question');

  const r = await more(root, p.seam, 'revoke', 'fetch');
  assert.equal(r.code, 0);
  assert.match(r.text, /withdrawn: fetch/);
  await go();
  assert.equal(p.asked.length, 3);
  assert.match((await more(root, p.seam, 'revoke')).text, /withdrawn: fetch/);
  assert.match((await more(root, p.seam, 'revoke')).text, /no yes is on record/);
  assert.equal((await more(root, p.seam, 'revoke', 'nonsense')).code, 2);
});

test('a damaged record of a yes is taken back in words', async () => {
  const root = project({ 'a.mjs': '' });
  const p = person();
  const dir = path.join(p.home, ...(process.platform === 'win32' ? ['AppData', 'Local'] : ['.local', 'state']), 'emberdoor', 'layer-records', 'graph');
  const id = crypto.createHash('sha256').update(fs.realpathSync(root)).digest('hex');
  const put = (value) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, `${id}.json`), value); };
  for (const [value, says] of [['[null, {}, 7, {"capability":"fetch"}]', /4 damaged/], ['{"capability":"fetch"}', /1 damaged/], ['not json', /1 damaged/]]) {
    put(value);
    const r = await more(root, p.seam, 'revoke');
    assert.equal(r.code, 0, r.text);
    assert.doesNotMatch(r.text, /undefined|null|NaN/);
    assert.match(r.text, says, value);
    assert.match((await more(root, p.seam, 'revoke')).text, /no yes is on record/, 'and it is gone');
  }
  put('[{"capability":"fetch"}, {"capability":"clone","to":"https://git.example.org","setting":"x","at":"2026-12-31T00:00:00.000Z"}]');
  assert.match((await more(root, p.seam, 'revoke', 'fetch')).text, /1 damaged/);
  assert.match((await more(root, p.seam, 'revoke')).text, /withdrawn: clone to https:\/\/git\.example\.org, given 2026-12-31/, 'a good one of another name stays');
});

test('revoke says what it does not remove', async () => {
  const root = project({ 'a.mjs': '' });
  const p = person();
  assert.doesNotMatch((await more(root, p.seam, 'revoke')).text, /still here/);
  turnOn(root, 'fetch', { to: 'https://docs.example.org' });
  write(root, '.emberdoor/sources/sources.json', '{"sources":[]}');
  write(root, '.emberdoor/sources/web-1.md', 'x');
  write(root, '.emberdoor/scratch/graph-concepts.json', '{}');
  const { text } = await more(root, p.seam, 'revoke');
  assert.match(text, /still here, until you remove it yourself: the setting of fetch, which is on; 1 document\(s\) in \.emberdoor\/sources\/; \.emberdoor\/scratch\/graph-concepts\.json/);
});

test('a settings file of the person that git would take is told before the question', async () => {
  const root = project({ 'a.mjs': '' }, { git: true });
  const p = person(false);
  turnOn(root, 'fetch', { to: 'https://docs.example.org' });
  const go = async () => (await more(root, p.seam, 'add', 'https://docs.example.org/x')).text;
  assert.match(await go(), /warning: git does not ignore \.emberdoor\/config\.local\.json/);
  write(root, '.gitignore', '.emberdoor/config.local.json\n');
  assert.doesNotMatch(await go(), /warning/);
});

test('nothing leaves this machine unencrypted, with or without a credential', async () => {
  const root = project({ 'a.md': '# A\n' });
  const p = person();
  for (const [id, conf, command] of [
    ['fetch', { to: 'http://docs.example.org' }, ['add', 'http://docs.example.org/x']],
    ['model', { to: 'http://api.example.org', provider: 'openai-chat', model: 'm' }, ['read', 'a.md']],
    ['neo4j', { to: 'http://db.example.org:7474', project: 'p' }, ['push', 'neo4j']],
    ['falkordb', { to: 'redis://db.example.org', project: 'p' }, ['push', 'falkordb']],
    ['updates', { to: 'http://api.example.org' }, ['check-update']],
  ]) {
    turnOn(root, id, conf);
    const r = await more(root, p.seam, ...command);
    assert.equal(r.code, 2, id);
    assert.match(r.text, /unencrypted/, id);
  }
  assert.equal(p.asked.length, 0);
});

/** A server that writes bytes of its own choice. */
async function raw(t, talk) {
  const open = new Set();
  const s = net.createServer((c) => { open.add(c); c.on('error', () => {}); c.once('data', () => talk(c)); });
  await new Promise((done) => { s.listen(0, '127.0.0.1', done); });
  t.after(() => { open.forEach((c) => c.destroy()); s.close(); });
  return `http://127.0.0.1:${s.address().port}/`;
}
const get = (url) => { const from = Date.now(); return request(url, { allowed: () => true, ms: 400 }).then((r) => ({ r, ms: Date.now() - from }), (e) => ({ e, ms: Date.now() - from })); };

test('every answer ends inside the limit, and one that is cut or gives no length is never kept', { timeout: 20_000 }, async (t) => {
  const switched = await get(await raw(t, (c) => c.write('HTTP/1.1 101 Switching Protocols\r\nupgrade: x\r\nconnection: upgrade\r\n\r\n')));
  assert.match(switched.e.message, /another protocol/);
  assert.ok(switched.ms < 2000);
  const early = await get(await raw(t, (c) => c.write('HTTP/1.1 100 Continue\r\n\r\n')));
  assert.match(early.e.message, /no answer within/);
  const slow = await get(await raw(t, (c) => { c.write('HTTP/1.1 200 OK\r\n\r\nhalf of it'); }));
  assert.ok(slow.e, 'a slow answer with no length is no answer');
  const closed = await get(await raw(t, (c) => { c.end('HTTP/1.1 200 OK\r\n\r\nperhaps half'); }));
  assert.match(closed.e.message, /does not say how long/);
  const chunked = await get(await raw(t, (c) => { c.write('HTTP/1.1 200 OK\r\ntransfer-encoding: chunked\r\n\r\n4\r\nhalf\r\n'); }));
  assert.match(chunked.e.message, /no answer within/);
  const whole = await get(await raw(t, (c) => { c.end('HTTP/1.1 200 OK\r\ncontent-length: 4\r\n\r\nfull'); }));
  assert.equal(String(whole.r.body), 'full');
});

test('a database answer nested without end is refused, not followed', () => {
  assert.throws(() => endOfReply(Buffer.from('*1\r\n'.repeat(100_000))), /nested/);
});
