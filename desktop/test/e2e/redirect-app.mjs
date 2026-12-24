/**
 * Not the app: a program that puts together the app's own updater in Electron, with a server on this computer in the
 * place of the three hosts. Their names are invented, and any other name is refused, so nothing leaves the computer.
 * Prints one line of JSON for each case. test/e2e/redirect.test.mjs starts it.
 */
import { app, session } from 'electron';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import https from 'node:https';
import path from 'node:path';
import { assembleUpdater } from '../../src/computer/update/assemble.mjs';
import { nameFor } from '../../src/core/update/packages.mjs';

const [FEED, DOWNLOADS, ASSETS, OTHER] = ['feed.example.test', 'downloads.example.test', 'assets.example.test', 'other.example.test'];
const root = process.env.REDIRECT_ROOT;
const TARGET = `${process.platform}-${process.arch}`;
const NAME = nameFor(TARGET, '1.1.0') ?? 'package-1.1.0.zip';
const PACKAGE = `${DOWNLOADS}/desktop-v1.1.0/${NAME}`;
const bytes = randomBytes(50_000);
const pairs = [generateKeyPairSync('ed25519'), generateKeyPairSync('ed25519')];
const manifest = JSON.stringify({
  schema: 1, channel: 'stable', version: '1.1.0', released: new Date(Date.now() - 1000).toISOString(), expires: new Date(Date.now() + 86_400_000).toISOString(), rollout: 100, withdrawn: [],
  plugins: { from: '0.3.5' }, notes: { en: 'n', it: 'n' }, files: { [TARGET]: { name: NAME, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } },
});
const FILES = { [`${FEED}/stable.json`]: manifest, [`${FEED}/stable.json.sig`]: pairs.map(({ privateKey }) => sign(null, Buffer.from(manifest), privateKey).toString('base64')).join('\n'), [PACKAGE]: bytes, [`${ASSETS}/file`]: bytes, [`${OTHER}/file`]: bytes, [`${OTHER}/stable.json`]: manifest };
const to = (location, status = 302) => ({ status, location });
const CASES = {
  'to a host on the list': { [PACKAGE]: to(`https://${ASSETS}/file`) },
  'to another host': { [PACKAGE]: to(`https://${OTHER}/file`) },
  'to another host, in two steps': { [PACKAGE]: to(`https://${ASSETS}/step`), [`${ASSETS}/step`]: to(`https://${OTHER}/file`) },
  'to another host, with the other kind of redirect': { [PACKAGE]: to(`https://${OTHER}/file`, 307) },
  'to another port': { [PACKAGE]: to(`https://${ASSETS}:8443/file`) },
  'to an address with a name in it': { [PACKAGE]: to(`https://somebody@${ASSETS}/file`) },
  'the list itself, to another host': { [`${FEED}/stable.json`]: to(`https://${OTHER}/stable.json`) },
};

let special = {};
let heard = [];
const server = https.createServer({ cert: await readFile(path.join(root, 'cert.pem')), key: await readFile(path.join(root, 'key.pem')) }, ({ headers, url }, response) => {
  const asked = `${headers.host}${url}`;
  heard.push(asked);
  const found = special[asked] ?? FILES[asked];
  if (found?.location) response.writeHead(found.status, { location: found.location }).end();
  else if (found) response.end(found);
  else response.writeHead(404).end();
});
await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
const { port } = server.address();
app.commandLine.appendSwitch('host-resolver-rules', [...[FEED, DOWNLOADS, ASSETS, OTHER].map((host) => `MAP ${host} 127.0.0.1:${port}`), 'MAP * ~NOTFOUND'].join(', '));

async function start() {
  // Only this server has the certificate, and no other name can be reached.
  session.fromPartition('updates', { cache: false }).setCertificateVerifyProc((_request, answer) => answer(0));
  const [source, executable] = [path.join(root, 'src'), path.join(root, 'Any.app', 'Contents', 'MacOS', 'Any')];
  await mkdir(path.join(source, 'data'), { recursive: true });
  await mkdir(path.dirname(executable), { recursive: true });
  await writeFile(path.join(source, 'data', 'build.json'), JSON.stringify({ release: true, distribution: 'direct', install: 'auto' }));
  await writeFile(path.join(source, 'data', 'update.json'), JSON.stringify({ hosts: [FEED, DOWNLOADS, ASSETS], feedBase: `https://${FEED}/`, downloadBase: `https://${DOWNLOADS}/`, page: `https://${DOWNLOADS}/`, keys: pairs.map(({ publicKey }) => publicKey.export({ format: 'der', type: 'spki' }).toString('base64')) }));
  for (const [index, [name, answers]] of Object.entries(CASES).entries()) {
    [special, heard] = [answers, []];
    const nothingKept = { read: async () => null, write: async () => {} };
    const pretended = { isPackaged: true, getVersion: () => '1.0.0', getPath: (what) => (what === 'exe' ? executable : path.join(root, `data-${index}`)) };
    const { updater } = await assembleUpdater({ electron: { app: pretended, session }, source, store: { choices: nothingKept, name: nothingKept }, busy: () => false, changed: () => {}, organisationPath: path.join(root, 'none.json') });
    await updater.check({ manual: true });
    const { phase, reason } = updater.state();
    console.log(JSON.stringify({ name, phase, reason, elsewhere: heard.some((asked) => asked.startsWith(OTHER)) }));
  }
}
app.whenReady().then(start).then(() => app.exit(0), (error) => { console.error(error); app.exit(2); });
