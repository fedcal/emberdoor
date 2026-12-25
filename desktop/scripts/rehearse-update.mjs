#!/usr/bin/env node
/**
 * Rehearses an update with no account and no network: throwaway keys made here, two invented versions
 * served on this computer, and the updater's real rules, signature check, transport and downloads.
 * Each refusal differs from the accepted update by one thing, and has to fail for that reason.
 * Exit 0: all as expected. 1: something is not. 2: nothing, or not everything, could be measured.
 *
 * It does not prove the step of the operating system that installs, nor a platform's code signature.
 */
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDownloads } from '../src/computer/update/downloads.mjs';
import { createTransport } from '../src/computer/update/transport.mjs';
import { createVerify } from '../src/computer/update/verify.mjs';
import { nameFor } from '../src/core/update/packages.mjs';
import { createUpdater } from '../src/core/update/updater.mjs';

const TARGET = 'linux-x64';
const [INSTALLED, NEXT] = ['1.0.0', '1.1.0'];
const PACKAGE = randomBytes(300 * 1024);
const NAME = nameFor(TARGET, NEXT);

const keyPair = () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { pinned: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), sign: (text) => sign(null, Buffer.from(text), privateKey).toString('base64') };
};
const [RELEASE, PERSON, STRANGER] = [keyPair(), keyPair(), keyPair()];
/** As a release does: the workflow signs, then a person does. */
const signedByBoth = (text) => `${RELEASE.sign(text)}\n${PERSON.sign(text)}\n`;

function release(over = {}) {
  return JSON.stringify({
    schema: 1, channel: 'stable', version: NEXT, released: new Date().toISOString(), expires: new Date(Date.now() + 86_400_000).toISOString(), rollout: 100, withdrawn: [],
    plugins: { from: '0.3.5' }, notes: { en: 'A rehearsal.', it: 'Una prova.' },
    files: { [TARGET]: { name: NAME, size: PACKAGE.length, sha256: createHash('sha256').update(PACKAGE).digest('hex') } }, ...over,
  });
}

/** What the server holds in one case. `null` is a file that is not there. */
function serving({ manifest = release(), served, signature, packageBytes = PACKAGE, cut = false } = {}) {
  return { '/feed/stable.json': served ?? manifest, '/feed/stable.json.sig': signature === undefined ? signedByBoth(manifest) : signature, [`/download/desktop-v${NEXT}/${NAME}`]: packageBytes, cut };
}

async function startServer() {
  let files = {};
  const server = createServer((request, response) => {
    const found = files[request.url];
    if (found === null || found === undefined) { response.writeHead(404).end(); return; }
    const bytes = Buffer.from(found);
    response.writeHead(200, { 'content-length': bytes.length });
    if (files.cut && request.url.startsWith('/download/')) response.write(bytes.subarray(0, 1024), () => response.destroy());
    else response.end(bytes);
  });
  await new Promise((resolve, reject) => { server.on('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { origin: `http://127.0.0.1:${server.address().port}`, hold: (next) => { files = next; }, close: () => { server.closeAllConnections(); server.close(); } };
}

/** An installation of the app as main.mjs builds it, but for the network and the step that installs. */
function installation({ origin, directory, current = INSTALLED, free }) {
  const transport = createTransport({ fetch, feedBase: `${origin}/feed/`, downloadBase: `${origin}/download/`, allow: (address) => address.startsWith(`${origin}/`), patienceMs: 2000 });
  let kept = null;
  return createUpdater({
    current, target: TARGET, off: () => null, busy: () => false, bucket: () => 0,
    store: { read: async () => kept, write: async (value) => { kept = value; } },
    feed: transport.feed, verify: createVerify([RELEASE.pinned, PERSON.pinned]),
    downloads: createDownloads({ directory, open: transport.open, ...(free === undefined ? {} : { free: async () => free }) }),
    install: { mode: 'manual', blocked: async () => null, apply: async () => {} },
    log: (error) => console.error(error.message),
  });
}

const changed = () => { const bytes = Buffer.from(PACKAGE); bytes[1000] ^= 1; return bytes; };
const LATER = release();
export const CASES = Object.freeze([
  { name: 'a later, signed version is found and its package verified', phase: 'downloaded' },
  { name: 'a package with one byte changed is refused', server: { packageBytes: changed() }, reason: 'damaged' },
  { name: 'a manifest changed after it was signed is refused', server: { served: release({ rollout: 99 }) }, reason: 'bad-signature' },
  { name: 'a manifest with no signature is refused', server: { signature: null }, reason: 'bad-signature' },
  { name: 'a signature of an unknown key does not count', server: { manifest: LATER, signature: `${STRANGER.sign(LATER)}\n${RELEASE.sign(LATER)}` }, reason: 'bad-signature' },
  { name: 'one key alone is not enough, not even twice', server: { manifest: LATER, signature: `${RELEASE.sign(LATER)}\n${RELEASE.sign(LATER)}` }, reason: 'bad-signature' },
  { name: 'an earlier version is not installed over a later one', options: { current: '1.2.0' }, phase: 'current' },
  { name: 'a list past its date is refused, though it is signed', server: { manifest: release({ released: '2026-01-01T00:00:00Z', expires: '2026-03-01T00:00:00Z' }) }, reason: 'expired' },
  { name: 'a withdrawn version is not offered', server: { manifest: release({ withdrawn: [NEXT] }) }, phase: 'current' },
  { name: 'a download cut half way is refused', server: { cut: true }, reason: 'interrupted' },
  { name: 'with too little disk nothing is downloaded', options: { free: 1024 }, reason: 'no-space' },
  { name: 'with no server it says offline', offline: true, reason: 'offline' },
]);

async function runCase(one, server, root, index) {
  const directory = path.join(root, String(index));
  server.hold(serving(one.server));
  // Port 9 is the discard service: nothing answers there.
  const updater = installation({ origin: one.offline ? 'http://127.0.0.1:9' : server.origin, directory, ...one.options });
  await updater.check({ manual: true });
  const { phase, reason } = updater.state();
  const left = await readdir(directory).catch(() => []);
  const wanted = one.phase ?? 'failed';
  const good = phase === wanted && reason === (one.reason ?? null) && left.join() === (wanted === 'downloaded' ? NAME : '');
  return { good, seen: `${phase}${reason ? ` ${reason}` : ''}${left.length ? `, left ${left.join(' ')}` : ''}` };
}

export async function rehearse(cases = CASES, say = console.log) {
  let server;
  const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-rehearsal-'));
  let measured = 0;
  let wrong = 0;
  try {
    server = await startServer();
    for (const [index, one] of cases.entries()) {
      const { good, seen } = await runCase(one, server, root, index);
      measured += 1;
      wrong += good ? 0 : 1;
      say(`${good ? 'ok  ' : 'FAIL'} ${one.name}: ${seen}`);
    }
  } catch (error) {
    say(`could not measure: ${error.message}`);
  } finally {
    server?.close();
    await rm(root, { recursive: true, force: true });
  }
  say(`${measured} of ${cases.length} cases measured, ${wrong} not as expected`);
  if (wrong > 0) return 1;
  return measured === 0 || measured < cases.length ? 2 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await rehearse();
