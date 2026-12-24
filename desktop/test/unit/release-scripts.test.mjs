import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { control, debVersion, POSTINST } from '../../scripts/release/deb.mjs';
import { changeManifest, newManifest } from '../../scripts/release/manifest.mjs';
import { signManifest } from '../../scripts/release/sign.mjs';
import { checkVersion, readNotes } from '../../scripts/release/version.mjs';
import { readManifest } from '../../src/core/update/manifest.mjs';

const tags = ['desktop-v0.1.0', 'desktop-v0.2.0-beta.1', 'v0.3.4'];
const check = (tag, packaged = tag.replace('desktop-v', '')) => checkVersion({ tag, packaged, tags });

test('a release tag agrees with package.json and is later than every earlier one of the app', () => {
  assert.deepEqual(check('desktop-v0.2.0'), { version: '0.2.0', channel: 'stable' });
  assert.equal(check('desktop-v0.2.0-beta.2').channel, 'beta');
  for (const wrong of ['v0.2.0', 'desktop-v0.2', 'desktop-v0.1.0', 'desktop-v0.0.9', 'desktop-v0.2.0-beta.0']) assert.throws(() => check(wrong), wrong);
  assert.throws(() => check('desktop-v0.3.0', '0.2.9'), /package\.json/);
  assert.throws(() => readNotes('99.0.0'), /missing or empty/);
});

const notes = { en: 'Fixes.', it: 'Correzioni.' };
async function folderWith(...names) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'foundry-release-'));
  for (const name of names) await writeFile(path.join(folder, name), 'bytes');
  return folder;
}

test('the manifest lists the signed packages that are there, and reads back as the app reads it', async () => {
  const folder = await folderWith('Foundry-Desktop-0.2.0-mac-arm64.zip', 'foundry-desktop_0.2.0_amd64.deb', 'SHA256SUMS');
  const manifest = await newManifest({ version: '0.2.0', folder, notes, rollout: 10 });
  assert.deepEqual(Object.keys(manifest.files), ['darwin-arm64', 'linux-x64']);
  assert.equal(readManifest(JSON.stringify(manifest), 'stable').rollout, 10);
  await rm(folder, { recursive: true, force: true });
});

test('a package marked unsigned is never offered, and an empty folder measures nothing', async () => {
  const marked = await folderWith('foundry-desktop_0.2.0_amd64.deb', 'Foundry-Desktop-0.2.0-win-x64-UNSIGNED.zip');
  await assert.rejects(newManifest({ version: '0.2.0', folder: marked, notes }), /unsigned/);
  const empty = await folderWith();
  await assert.rejects(newManifest({ version: '0.2.0', folder: empty, notes }), /no package/);
  await Promise.all([marked, empty].map((folder) => rm(folder, { recursive: true, force: true })));
});

test('withdrawing and widening a release keep what was withdrawn and move the date on', () => {
  const first = { withdrawn: ['0.1.0'], rollout: 10, released: '2027-01-01T00:00:00.000Z' };
  const next = changeManifest(first, { withdraw: '0.2.0', now: new Date('2027-01-02T00:00:00Z') });
  assert.deepEqual([next.withdrawn, next.rollout, next.released], [['0.1.0', '0.2.0'], 10, '2027-01-02T00:00:00.000Z']);
  assert.equal(changeManifest(first, { rollout: 100 }).rollout, 100);
  assert.equal(first.rollout, 10);
});

test('a build says who delivers it, or is not marked at all', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/release/mark.mjs', import.meta.url))]);
  assert.equal(run.status, 2);
});

test('a manifest is signed only with a key the app trusts', () => {
  const pair = () => generateKeyPairSync('ed25519');
  const [mine, other] = [pair(), pair()];
  const pinned = [mine.publicKey.export({ format: 'der', type: 'spki' }).toString('base64')];
  const pem = ({ privateKey }) => privateKey.export({ format: 'pem', type: 'pkcs8' });
  assert.match(signManifest('text', pem(mine), pinned), /^[A-Za-z0-9+/=]+\n$/);
  assert.equal(signManifest('text', pem(other), pinned), null);
});

test('the Debian package keeps the sandbox and orders a beta before its release', () => {
  assert.equal(debVersion('0.2.0-beta.1'), '0.2.0~beta.1');
  assert.match(control('0.2.0', 100, 'A <a@example.com>'), /^Package: foundry-desktop\nVersion: 0\.2\.0\n/);
  assert.match(POSTINST, /chmod 4755 .*chrome-sandbox/);
  assert.doesNotMatch(POSTINST, /no-sandbox/);
});
