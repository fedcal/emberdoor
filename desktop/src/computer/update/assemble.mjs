/** A build that downloads nothing has no code that could: the two files are not loaded, and a package does not hold them. */
const NOTHING = Object.freeze({ clear: async () => {} });

async function downloading(install, { directory, open, autoUpdater }) {
  if (install === 'notice') return { downloads: NOTHING, apply: undefined };
  const [{ createDownloads }, { installWithSquirrel }] = await Promise.all([import('./downloads.mjs'), import('./squirrel.mjs')]);
  return { downloads: createDownloads({ directory, open }), apply: (zip, version) => installWithSquirrel({ autoUpdater, zip, version }) };
}

/**
 * The updater of this copy: its own session, which reaches the hosts of src/data/update.json and no other, its
 * clock, and why it may stay switched off. It is given Electron and a place for its data.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { APP } from '../../core/identity.mjs';
import { UpdateProblem } from '../../core/update/problem.mjs';
import { offReason, SIGNATURES } from '../../core/update/off.mjs';
import { createUpdater } from '../../core/update/updater.mjs';
import { readJson } from '../files.mjs';
import { parseJson } from '../../core/parse-json.mjs';
import { createBucket, organisationFile, organisationForbids, replaceable } from './system.mjs';
import { allowHosts, createTransport } from './transport.mjs';
import { createVerify } from './verify.mjs';

const FIRST_CHECK_MS = 30_000;
const EVERY_MS = 4 * 60 * 60 * 1000;

/** What build.json says, or null where nothing wrote it: a checkout, and a package made by hand. */
function readBuild(source) {
  try { return parseJson(readFileSync(path.join(source, 'data', 'build.json'), 'utf8')); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Downloading and installing is turned on in the build, once signed updates have been tried. */
export const installMode = (build, mac) => (build?.install !== 'auto' ? 'notice' : mac ? 'restart' : 'manual');

/**
 * `{ hosts, feedBase, downloadBase, page, keys, install }`. The hosts are those of the list, and only in a build that
 * downloads those of the files too, with those in `sentTo`, where a download is sent on. A build that only says that there
 * is a newer version can reach no place a file comes from. Read before the app is ready too: they are then fixed.
 */
export function readUpdateConfig(source, mac = process.platform === 'darwin') {
  const { sentTo, ...config } = JSON.parse(readFileSync(path.join(source, 'data', 'update.json'), 'utf8'));
  const install = installMode(readBuild(source), mac);
  const [feed, downloads] = [config.feedBase, config.downloadBase].map((address) => new URL(address).hostname);
  return { ...config, install, hosts: install === 'notice' ? [feed] : [feed, downloads].concat(sentTo ?? []) };
}

/** The names that have to be looked up: none in an app that asks nobody. */
export const reachable = ({ keys, hosts }) => (keys.length < SIGNATURES ? [] : hosts);

/** A session of its own: the window's stays closed to the network. */
function lockedFetch(session, allow) {
  const own = session.fromPartition('updates', { cache: false });
  own.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  own.setUserAgent(APP.name.replaceAll(' ', ''));
  // Chromium adds the computer's language to every request: it says something about the person.
  own.webRequest.onBeforeSendHeaders(({ requestHeaders }, callback) => callback({ requestHeaders: Object.fromEntries(Object.entries(requestHeaders).filter(([name]) => name.toLowerCase() !== 'accept-language')) }));
  let refused = false;
  own.webRequest.onBeforeRequest(({ url }, callback) => { const cancel = !allow(url); refused ||= cancel; callback({ cancel }); });
  /** Electron calls a redirect that was cancelled above a failed connection, as if there were no network. One request at a time. */
  return async (url, init) => {
    refused = false;
    try { return await own.fetch(url, init); } catch (error) { throw refused ? new UpdateProblem('address') : error; }
  };
}

/** `store` has a document for the person's choices and one for the name behind this copy's share; `changed()` is called at each step. */
export async function assembleUpdater({ electron: { app, session, autoUpdater }, source, store, busy, changed, organisationPath }) {
  const config = readUpdateConfig(source);
  const build = await readJson(path.join(source, 'data', 'build.json'));
  const allow = allowHosts(config.hosts);
  const transport = createTransport({ fetch: lockedFetch(session, allow), feedBase: config.feedBase, downloadBase: config.downloadBase, allow });
  const organisation = await organisationForbids(organisationPath ?? organisationFile(process.platform, process.env));
  const off = offReason({ organisation, packaged: app.isPackaged, store: build?.distribution === 'store' || Boolean(process.windowsStore || process.mas), release: build?.release === true, keys: config.keys });
  const mac = process.platform === 'darwin';
  const { downloads, apply } = await downloading(config.install, { directory: path.join(app.getPath('userData'), 'updates'), open: transport.open, autoUpdater });
  const updater = createUpdater({
    built: build?.built,
    current: app.getVersion(), target: `${process.platform}-${process.arch}`, off: () => off, busy, changed,
    bucket: await createBucket(store.name),
    store: store.choices,
    feed: transport.feed, verify: createVerify(config.keys),
    downloads,
    install: {
      mode: config.install,
      blocked: async () => (mac && !(await replaceable(app.getPath('exe'))) ? 'read-only' : null),
      apply,
    },
    log: (error) => console.error(`updates: ${error.name}: ${error.code ?? error.message}`),
  });
  await updater.load();
  return { updater, config, off };
}

/** Looks for a newer version by itself, unless this copy never does. */
export function startClock({ updater, off }, { checking }) {
  if (off || checking) return;
  setTimeout(() => updater.check(), FIRST_CHECK_MS).unref();
  setInterval(() => updater.check(), EVERY_MS).unref();
}
