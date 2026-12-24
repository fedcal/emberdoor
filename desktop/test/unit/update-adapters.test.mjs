import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDownloads } from '../../src/computer/update/downloads.mjs';
import { allowHosts, createTransport } from '../../src/computer/update/transport.mjs';
import { createVerify } from '../../src/computer/update/verify.mjs';

const pair = () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { pinned: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), sign: (t) => sign(null, Buffer.from(t), privateKey).toString('base64') };
};

test('either pinned key is enough, so that a lost key can be replaced by the other', () => {
  const [first, spare, stranger] = [pair(), pair(), pair()];
  const check = createVerify([first.pinned, spare.pinned]);
  assert.equal(check('text', spare.sign('text')), true);
  assert.equal(check('text', `${stranger.sign('text')}\n${first.sign('text')}\n`), true);
  assert.equal(check('text', stranger.sign('text')), false);
  assert.equal(check('other', first.sign('text')), false);
  assert.equal(check('text', ''), false);
  assert.equal(createVerify([])('text', first.sign('text')), false);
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
  const directory = path.join(await mkdtemp(path.join(os.tmpdir(), 'foundry-downloads-')), 'updates');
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
  await assert.rejects(downloads.fetch('1.0.1', { ...file, name: 'b.zip', size: 2 }), { reason: 'damaged' });
  assert.deepEqual(await readdir(directory), []);
  const refusing = createDownloads({ directory, open, free: async () => { throw Object.assign(new Error('no'), { code: 'EROFS' }); } });
  await assert.rejects(refusing.fetch('1.0.0', file), { reason: 'read-only' });
  await rm(path.dirname(directory), { recursive: true, force: true });
});
