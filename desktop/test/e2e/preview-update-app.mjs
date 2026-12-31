/**
 * Not the app: the app's own updater put together in Electron as a preview is built, with a server on this computer in
 * the place of every name there is. So whatever it asked, anybody's address included, is heard and written down.
 * Prints one line of JSON for each case. test/e2e/preview-update.test.mjs starts it.
 */
import { app, session } from 'electron';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import https from 'node:https';
import path from 'node:path';
import { assembleUpdater, reachable, readUpdateConfig } from '../../src/computer/update/assemble.mjs';
import { nameFor } from '../../src/core/update/packages.mjs';
import { noDictionaries } from '../../src/main/hardening.mjs';

const [FEED, DOWNLOADS, ASSETS] = ['feed.example.test', 'downloads.example.test', 'assets.example.test'];
const root = process.env.PREVIEW_ROOT;
const source = path.join(root, 'src');
const TARGET = `${process.platform}-${process.arch}`;
const pairs = [generateKeyPairSync('ed25519'), generateKeyPairSync('ed25519')];
const manifest = (released, version = '1.1.0') => JSON.stringify({
  schema: 1, channel: 'stable', version, released: new Date(released).toISOString(), expires: new Date(Date.now() + 86_400_000).toISOString(), rollout: 100, withdrawn: [],
  plugins: { from: '0.3.5' }, notes: { en: 'n', it: 'n' }, files: { [TARGET]: { name: nameFor(TARGET, version) ?? 'package.zip', size: 10, sha256: createHash('sha256').update('x').digest('hex') } },
});
const signed = (text) => ({ [`${FEED}/stable.json`]: text, [`${FEED}/stable.json.sig`]: pairs.map(({ privateKey }) => sign(null, Buffer.from(text), privateKey).toString('base64')).join('\n') });
const NEWER = manifest(Date.now() - 1000);

let files = {};
let heard = [];
const server = https.createServer({ cert: await readFile(path.join(root, 'cert.pem')), key: await readFile(path.join(root, 'key.pem')) }, ({ method, headers, url }, response) => {
  heard.push({ method, asked: `${headers.host}${url}`, headers });
  const found = files[`${headers.host}${url}`];
  if (found) response.end(found);
  else response.writeHead(404).end();
});
await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
app.commandLine.appendSwitch('host-resolver-rules', `MAP * 127.0.0.1:${server.address().port}`);

await mkdir(path.join(source, 'data'), { recursive: true });
await writeFile(path.join(source, 'data', 'build.json'), JSON.stringify({ release: true, distribution: 'direct', install: 'notice' }));
await writeFile(path.join(source, 'data', 'update.json'), JSON.stringify({ sentTo: [ASSETS], feedBase: `https://${FEED}/`, downloadBase: `https://${DOWNLOADS}/`, page: `https://${DOWNLOADS}/`, keys: pairs.map(({ publicKey }) => publicKey.export({ format: 'der', type: 'spki' }).toString('base64')) }));

let kept = 0;
/** A new installation, or with `choices` one that keeps what an earlier one kept. */
async function installation(choices = { value: null }) {
  const data = path.join(root, `data-${kept += 1}`);
  const store = { choices: { read: async () => choices.value, write: async (value) => { choices.value = value; } }, name: { read: async () => null, write: async () => {} } };
  const pretended = { isPackaged: true, getVersion: () => '1.0.0', getPath: () => data };
  const made = await assembleUpdater({ electron: { app: pretended, session }, source, store, busy: () => false, changed: () => {}, organisationPath: path.join(root, 'none.json') });
  return { ...made, data };
}

async function say(name, updater, data, check = { manual: true }) {
  heard = [];
  await updater.check(check);
  const { phase, reason, version } = updater.state();
  const left = await readdir(path.join(data, 'updates')).catch(() => []);
  console.log(JSON.stringify({ name, phase, reason, version, file: await updater.file(), left, heard }));
}

async function start() {
  // As the app does. Its proxy and its name rules are left out on purpose: here everything that is asked has to arrive.
  noDictionaries(session.defaultSession);
  session.fromPartition('updates', { cache: false }).setCertificateVerifyProc((_request, answer) => answer(0));
  console.log(JSON.stringify({ name: 'names', heard: [], names: reachable(readUpdateConfig(source)) }));

  const choices = { value: null };
  const first = await installation(choices);
  files = signed(NEWER);
  await say('newer', first.updater, first.data);
  const second = await installation();
  await say('another installation', second.updater, second.data);
  files = signed(manifest(Date.now() - 100_000, '1.2.0'));
  await say('older than one seen', (await installation(choices)).updater, first.data);
  files = { ...signed(NEWER), [`${FEED}/stable.json.sig`]: 'no' };
  const wrong = await installation();
  await say('wrong signature', wrong.updater, wrong.data);
  files = signed(NEWER);
  const off = await installation();
  await off.updater.change({ enabled: false });
  await say('turned off', off.updater, off.data, {});
}
app.whenReady().then(start).then(() => app.exit(0), (error) => { console.error(error); app.exit(2); });
