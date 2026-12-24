/**
 * The updater in the app: its own session that reaches three hosts and no other, its own commands, and
 * the clock. Nothing here runs in a development build, during --self-check, or where it is switched off.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDownloads } from '../computer/update/downloads.mjs';
import { installWithSquirrel } from '../computer/update/squirrel.mjs';
import { createBucket, organisationFile, organisationForbids, replaceable } from '../computer/update/system.mjs';
import { allowHosts, createTransport } from '../computer/update/transport.mjs';
import { createVerify } from '../computer/update/verify.mjs';
import { readJson, writeJson } from '../computer/files.mjs';
import { APP } from '../core/identity.mjs';
import { offReason } from '../core/update/off.mjs';
import { createUpdater } from '../core/update/updater.mjs';

const FIRST_CHECK_MS = 30_000;
const EVERY_MS = 4 * 60 * 60 * 1000;

/** Counts the commands that are running, so that nothing restarts under one of them. */
export function countRunning(ipc) {
  let running = 0;
  const handle = (name, handler) => ipc.handle(name, async (...args) => {
    running += 1;
    try { return await handler(...args); } finally { running -= 1; }
  });
  return { ipc: { handle }, busy: () => running > 0 };
}

export function updateCommands(updater, { openPage, showFile }) {
  return {
    'updates.read': async () => updater.state(),
    /** Answers at once: the window asks again to follow it. */
    'updates.check': async () => { updater.check({ manual: true }); return updater.state(); },
    'updates.settings': async (input) => { await updater.change({ enabled: input?.enabled, channel: input?.channel }); return updater.state(); },
    'updates.restart': async (input) => updater.restart({ unsaved: input?.unsaved !== false }),
    'updates.show': async () => { const file = updater.file(); if (file) showFile(file); },
    'updates.page': async () => openPage(),
  };
}

/** Downloading and installing is turned on in the build, once signed updates have been tried. */
export const installMode = (build, mac) => (build?.install !== 'auto' ? 'notice' : mac ? 'restart' : 'manual');

/** A session of its own: the window's stays closed to the network. */
function lockedFetch(session, allow) {
  const own = session.fromPartition('foundry-updates', { cache: false });
  own.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  own.setUserAgent(APP.name.replaceAll(' ', ''));
  // Chromium adds the computer's language to every request: it says something about the person.
  own.webRequest.onBeforeSendHeaders(({ requestHeaders }, callback) => callback({ requestHeaders: Object.fromEntries(Object.entries(requestHeaders).filter(([name]) => name.toLowerCase() !== 'accept-language')) }));
  own.webRequest.onBeforeRequest(({ url }, callback) => callback({ cancel: !allow(url) }));
  return (url, init) => own.fetch(url, init);
}

async function assembleUpdater({ app, session, autoUpdater, source, busy, organisationPath }) {
  const config = await readJson(path.join(source, 'data', 'update.json'));
  const build = await readJson(path.join(source, 'data', 'build.json'));
  const data = app.getPath('userData');
  const allow = allowHosts(config.hosts);
  const transport = createTransport({ fetch: lockedFetch(session, allow), feedBase: config.feedBase, downloadBase: config.downloadBase, allow });
  const organisation = await organisationForbids(organisationPath ?? organisationFile(process.platform, process.env));
  const off = offReason({ organisation, packaged: app.isPackaged, store: build?.distribution === 'store' || Boolean(process.windowsStore || process.mas), release: build?.release === true, keys: config.keys });
  const settings = path.join(data, 'updates.json');
  const mac = process.platform === 'darwin';
  const updater = createUpdater({
    current: app.getVersion(), target: `${process.platform}-${process.arch}`, off: () => off, busy,
    bucket: await createBucket(path.join(data, 'update-name.json')),
    store: { read: () => readJson(settings), write: (value) => writeJson(settings, value) },
    feed: transport.feed, verify: createVerify(config.keys),
    downloads: createDownloads({ directory: path.join(data, 'updates'), open: transport.open }),
    install: {
      mode: installMode(build, mac),
      blocked: async () => (mac && !(await replaceable(app.getPath('exe'))) ? 'read-only' : null),
      apply: (zip, version) => installWithSquirrel({ autoUpdater, zip, version }),
    },
    log: (error) => console.error(`updates: ${error.name}: ${error.code ?? error.message}`),
  });
  await updater.load();
  return { updater, config, off };
}

/** `ipc` is handed to the other commands through `countRunning`; `isTrusted` is the same test they use. */
export async function startUpdates({ app, ipc, session, shell, autoUpdater, source, checking, busy, isTrusted, organisationPath }) {
  const { updater, config, off } = await assembleUpdater({ app, session, autoUpdater, source, busy, organisationPath });
  const commands = updateCommands(updater, { openPage: () => shell.openExternal(config.page), showFile: (file) => shell.showItemInFolder(file) });
  for (const [name, command] of Object.entries(commands)) {
    ipc.handle(name, async (event, input) => {
      if (!isTrusted(event)) return { ok: false, error: 'unexpected' };
      try { return { ok: true, data: await command(input) }; } catch (error) {
        console.error(`${name}: ${error.name}: ${error.code ?? 'no code'}`);
        return { ok: false, error: 'unexpected' };
      }
    });
  }
  if (off || checking) return;
  setTimeout(() => updater.check(), FIRST_CHECK_MS).unref();
  setInterval(() => updater.check(), EVERY_MS).unref();
}
