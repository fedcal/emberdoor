import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDownloads } from '../../src/computer/update/downloads.mjs';
import { allowHosts, createTransport } from '../../src/computer/update/transport.mjs';
import { createVerify } from '../../src/computer/update/verify.mjs';
import { UpdateProblem } from '../../src/core/update/problem.mjs';

const pair = () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { pinned: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), sign: (t) => sign(null, Buffer.from(t), privateKey).toString('base64') };
};

test('two different pinned keys have to sign, so that one alone, stolen or lost, decides nothing', () => {
  const [release, person, spare, stranger] = [pair(), pair(), pair(), pair()];
  const check = createVerify([release.pinned, person.pinned, spare.pinned]);
  const by = (...keys) => keys.map((key) => key.sign('text')).join('\n');
  for (const both of [[release, person], [person, spare], [stranger, spare, release]]) assert.equal(check('text', `${by(...both)}\n`), true);
  for (const few of [[release], [person], [release, release], [release, stranger], [stranger, stranger], []]) assert.equal(check('text', by(...few)), false);
  assert.equal(check('other', by(release, person)), false);
  assert.equal(createVerify([])('text', by(release, person)), false);
  assert.equal(createVerify([release.pinned, release.pinned])('text', by(release, release)), false, 'one key pinned twice is one key');
});

test('only https addresses of the listed hosts, on the usual port and with no name in them', () => {
  const allow = allowHosts(['github.com']);
  assert.equal(allow('https://github.com/a'), true);
  for (const wrong of ['http://github.com/a', 'https://github.com.evil.example/a', 'https://evil.example/', 'https://me@github.com/a', 'https://github.com:8443/a', 'file:///etc/passwd', 'not an address']) assert.equal(allow(wrong), false, wrong);
});

test('a redirect that ends elsewhere is refused', async () => {
  const transport = createTransport({
    fetch: async () => ({ url: 'https://evil.example/x', ok: true, status: 200, body: [] }),
    feedBase: 'https://ok.example/', downloadBase: 'https://ok.example/', allow: allowHosts(['ok.example']),
  });
  await assert.rejects(transport.feed('stable'), { reason: 'address' });
});

test('a verified file is not downloaded again, and a failure leaves nothing behind', async () => {
  const directory = path.join(await mkdtemp(path.join(os.tmpdir(), 'emberdoor-downloads-')), 'updates');
  const bytes = Buffer.from('a package');
  const file = { name: 'a.zip', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  let asked = 0;
  const open = () => { asked += 1; return [bytes]; };
  const downloads = createDownloads({ directory, open });
  await downloads.fetch('1.0.0', file);
  await downloads.fetch('1.0.0', file);
  assert.equal(asked, 1);
  assert.equal(await downloads.intact(file), true);
  await writeFile(path.join(directory, file.name), 'another one');
  assert.equal(await downloads.intact(file), false);
  assert.equal(await downloads.intact({ ...file, name: 'gone.zip' }), false);
  await downloads.fetch('1.0.0', file);
  assert.deepEqual([asked, await downloads.intact(file)], [2, true], 'one with the right name and other bytes is downloaded again');
  await assert.rejects(downloads.fetch('1.0.1', { ...file, name: 'b.zip', size: 2 }), { reason: 'damaged' });
  assert.deepEqual(await readdir(directory), []);
  const refusing = createDownloads({ directory, open, free: async () => { throw Object.assign(new Error('no'), { code: 'EROFS' }); } });
  await assert.rejects(refusing.fetch('1.0.0', file), { reason: 'read-only' });
  await rm(path.dirname(directory), { recursive: true, force: true });
});

/** A server that answers `pieces`, one each `ms`, and then says nothing more until it is stopped. */
const slowly = ({ pieces, ms }) => async (_address, { signal }) => ({
  ok: true, status: 200, url: '',
  body: (async function* () {
    for (let sent = 0; ; sent += 1) {
      const stopped = await new Promise((resolve) => { const timer = setTimeout(() => resolve(false), sent < pieces ? ms : 60_000); signal.addEventListener('abort', () => { clearTimeout(timer); resolve(true); }); });
      if (stopped) throw new Error('aborted');
      yield Buffer.from('x');
    }
  })(),
});

test('an answer that stops, or that never ends, is given up', async () => {
  const usual = { feedBase: 'https://ok.example/', downloadBase: 'https://ok.example/', allow: allowHosts(['ok.example']) };
  const from = performance.now();
  await assert.rejects(createTransport({ ...usual, fetch: slowly({ pieces: 1, ms: 1 }), patienceMs: 50, longestMs: 20_000 }).feed('stable'), { reason: 'interrupted' });
  const all = createTransport({ ...usual, fetch: slowly({ pieces: 1000, ms: 5 }), patienceMs: 10_000, longestMs: 100 });
  await assert.rejects(all.feed('stable'), { reason: 'interrupted' });
  await assert.rejects(async () => { for await (const piece of all.open('1.0.0', { name: 'a.zip', size: 9 })) assert.equal(piece.length, 1); }, { reason: 'interrupted' });
  assert.ok(performance.now() - from < 8_000, 'by the limit that is tried, and not by the other');
});

test('an address outside the list is not even asked, and one refused on the way is not called a lack of network', async () => {
  let asked = 0;
  const transport = createTransport({ fetch: async () => { asked += 1; throw new UpdateProblem('address'); }, feedBase: 'https://ok.example/', downloadBase: 'https://other.example/', allow: allowHosts(['ok.example']) });
  const open = async () => { for await (const piece of transport.open('1.0.0', { name: 'a.zip', size: 9 })) assert.fail(String(piece)); };
  await assert.rejects(open, { reason: 'address' });
  assert.equal(asked, 0);
  await assert.rejects(transport.feed('stable'), { reason: 'address' });
  assert.equal(asked, 1);
});
