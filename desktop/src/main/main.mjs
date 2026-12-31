import * as electron from 'electron';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { claudeLink } from '../computer/claude-link.mjs';
import { noticesInside } from '../core/about.mjs';
import { readContributors } from '../core/contributors.mjs';
import { createDemoCycle } from '../core/demo-cycle.mjs';
import { APP } from '../core/identity.mjs';
import { createConnections } from '../computer/connections.mjs';
import { createDelivery } from '../computer/delivery-file.mjs';
import { createDeliveryWriter } from '../computer/delivery-writer.mjs';
import * as files from '../computer/files.mjs';
import { guidesFor, readGuides, systemOf } from '../core/guides.mjs';
import { createJsonStore } from '../computer/json-store.mjs';
import { createPlugins } from '../computer/plugins.mjs';
import { createRemote } from '../computer/remote.mjs';
import { run } from '../computer/run.mjs';
import { reachable, readUpdateConfig } from '../computer/update/assemble.mjs';
import { dataDirectory } from '../computer/update/system.mjs';
import { createWorkbench } from '../computer/workbench.mjs';
import { commandsOf, newsOf } from '../core/part.mjs';
import { translator } from '../locales/index.mjs';
import { PARTS } from '../parts/index.mjs';
import { createLog } from '../services/log.mjs';
import { createSettings } from '../services/settings.mjs';
import { createWindowMemory } from '../services/window-memory.mjs';
import { createEnding, watchEnding } from './ending.mjs';
import { createAskPerson, createAskToConfirm, createAskToWrite, createIssueWords, createMayLeave } from './confirm.mjs';
import { isTrustedSender, lockContents, lockSession, quietSessions, resolverRules, windowPreferences } from './hardening.mjs';
import { menuTemplate } from './menu.mjs';
import { watchPage } from './page-watch.mjs';
import { createPageHandler, START_PAGE } from './protocol.mjs';
import { createRecovery } from './recovery.mjs';
import { selfCheck } from './self-check.mjs';
import { startOf, tellRefused } from './start.mjs';
import { createWindowControl } from './window.mjs';
import { assemble, connect, createNews } from './wiring.mjs';

const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, protocol, screen, session, shell } = electron;
const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WINDOW = path.join(SOURCE, '..', 'build', 'window');
const REFUSED = 3;
const begun = startOf({ argv: process.argv, env: process.env, platform: process.platform, packaged: app.isPackaged });
const { checking, refused, alone, data } = begun;
const developerTools = !app.isPackaged;

/** The person's own, which follows the app's id and not its name. Another for a self-check, gone after it. */
function chooseDataDirectory() {
  const directory = checking ? mkdtempSync(path.join(os.tmpdir(), 'emberdoor-desktop-check-')) : data ?? dataDirectory(app.getPath('appData'));
  mkdirSync(directory, { recursive: true });
  app.setPath('userData', directory);
  // The system empties its temporary folder later where a file is still in use.
  if (checking) process.on('exit', () => { try { rmSync(directory, { recursive: true, force: true }); } catch { /* as above */ } });
}

/** Its mark is in the data folder: asked for before that is chosen, Chromium would make a second one with the app's name. */
function isOnlyOne() {
  chooseDataDirectory();
  return !alone || app.requestSingleInstanceLock();
}

function createWindow(control) {
  const window = new BrowserWindow({
    ...control.opening(), show: false, title: app.getName(), icon: path.join(SOURCE, '..', 'build', 'icon.png'),
    webPreferences: windowPreferences(path.join(SOURCE, 'preload', 'preload.cjs'), { developerTools, commands: commandsOf(PARTS), news: newsOf(PARTS) }),
  });
  control.attach(window);
  if (!checking) window.once('ready-to-show', () => { window.show(); control.restore(); });
  return window;
}

/** What `read` makes of a file of the app, or null: then the rest of the app goes on working. */
async function loadOwn(read, ...names) {
  for (const name of names) {
    try {
      return read(await readFile(path.join(SOURCE, name), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT' && name !== names.at(-1)) continue;
      console.error(`${name}: ${error.message}`);
      return null;
    }
  }
  return null;
}
const readGuidesHere = (text) => guidesFor(readGuides(JSON.parse(text)), systemOf(process.platform));

/** Opens the person's own Claude Code through its own link. `not-ready` when no program answers the link. */
async function openClaude(project) {
  const link = claudeLink(project, process.platform);
  if (!link) return { outcome: 'folder' };
  if (!app.getApplicationNameForProtocol(link)) return { outcome: 'not-ready' };
  await shell.openExternal(link);
  return { outcome: 'opened' };
}

/** What parts have to finish before the app leaves. It leaves all the same when one of them fails. */
function createLeaving() {
  const last = [];
  let left = false;
  app.on('will-quit', (event) => {
    if (left || last.length === 0) return;
    event.preventDefault();
    left = true;
    Promise.allSettled(last.map((finish) => finish())).finally(() => app.quit());
  });
  return (finish) => { last.push(finish); };
}

async function start() {
  protocol.handle('app', createPageHandler(WINDOW));
  await lockSession(session.defaultSession, { developerTools });

  const store = createJsonStore(app.getPath('userData'));
  const log = createLog(store);
  // Not for a self-check, whose folder is gone after it.
  const ending = checking ? null : createEnding(path.join(app.getPath('userData'), 'running'));
  const before = ending?.begun();
  if (ending) watchEnding({ ending, app, process, say: (line) => console.error(line) });
  if (before) await log.note({ operation: 'last-run', outcome: 'failed', reason: before.reason, at: before.at }).catch(() => {});
  const settings = createSettings(store, app.getLocale());
  await settings.load();
  const translate = () => translator(settings.get().language);
  let window = null;
  /** What stops when nobody looks any more: the window closed, and on macOS the app goes on without one, or its page ended. */
  const closing = [];
  const leave = () => { for (const act of closing) act(); };
  const tell = createNews((name, count) => { if (window && !window.isDestroyed()) window.webContents.send('news', name, count); });
  const onQuit = createLeaving();
  const memory = createWindowMemory(store, { onProblem: (error) => console.error(`window: ${error.name}: ${error.code ?? 'no code'}`) });
  await memory.load();
  onQuit(memory.flush);
  const appWindow = createWindowControl({ screen, memory, platform: process.platform, tell: () => tell('display'), mayLeave: createMayLeave({ dialog, translate }) });
  const applySettings = () => {
    nativeTheme.themeSource = settings.get().theme;
    Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate(translate(), { platform: process.platform, developerTools, zoom: (request) => appWindow.change({ zoom: request }) })));
  };
  applySettings();

  const recovery = createRecovery({
    reload: () => { if (window && !window.isDestroyed()) window.loadURL(START_PAGE).catch((error) => console.error(`page: ${error.name}: ${error.code ?? 'no code'}`)); },
    giveUp: () => { dialog.showErrorBox(translate()('app.failing'), translate()('app.failing.explain')); app.exit(1); },
  });

  const running = new Set();
  const person = os.userInfo().username;
  const workbench = createWorkbench({ env: process.env, platform: process.platform, home: os.homedir(), files, run });
  const commands = await assemble({
    // For a part that needs more than the services below: the system, a place for data, and the ways to the window.
    electron, dataStore: store, source: SOURCE, checking, translate, window: () => window, onQuit, onClosed: (act) => { closing.push(act); }, tell, appWindow,
    isWorking: (except) => [...running].some((name) => name !== except),
    cycle: createDemoCycle(),
    person,
    askPerson: createAskPerson({ dialog, window: () => window, translate }),
    about: { version: app.getVersion(), person },
    recovery,
    ending,
    settings,
    onSettings: applySettings,
    delivery: createDelivery(),
    writer: createDeliveryWriter(),
    askToWrite: createAskToWrite({ dialog, window: () => window, translate }),
    askToConfirm: createAskToConfirm({ dialog, window: () => window, translate }),
    issueWords: createIssueWords({ translate }),
    env: process.env,
    log,
    workbench,
    connections: createConnections({ describe: workbench.describe, env: process.env }),
    remote: createRemote({ describe: workbench.describe, env: process.env }),
    plugins: createPlugins({ describe: workbench.describe }),
    openClaude,
    guides: await loadOwn(readGuidesHere, 'data/guides.json'),
    contributors: await loadOwn((text) => readContributors(JSON.parse(text)), 'data/contributors.json', 'data/contributors.fixture.json'),
    notices: await loadOwn(noticesInside, '../THIRD-PARTY-NOTICES.md'),
    openPage: (page) => shell.openExternal(page),
    /** The window itself may not (hardening.mjs). A part gives only a text that it made here. */
    copyText: (text) => electron.clipboard.writeText(text),
    showFile: (file) => shell.showItemInFolder(file),
    async chooseFolder() {
      // The system's own window: where it takes the app with it, no code of ours runs, and this is what is known of it.
      ending?.because('folder-chooser');
      const chosen = await dialog.showOpenDialog(window, { title: translate()('project.choose'), properties: ['openDirectory'] })
        .finally(() => ending?.because(''));
      return chosen.canceled ? null : chosen.filePaths[0] ?? null;
    },
  });
  connect({
    ipc: ipcMain,
    running,
    commands,
    isTrusted: (event) => Boolean(window) && isTrustedSender(event, window.webContents),
    note: log.note,
    log: (name, error) => console.error(`${name}: ${error.name}: ${error.code ?? 'no code'}`),
  });

  const open = async () => {
    window = createWindow(appWindow);
    window.on('closed', () => { window = null; leave(); });
    window.webContents.on('render-process-gone', (_event, details) => {
      console.error(`page: ended: ${details.reason}`);
      leave();
      if (!checking) recovery.ended(details);
    });
    watchPage(window.webContents);
    await window.loadURL(START_PAGE);
  };
  await open();
  if (checking) {
    const { good, seen } = await selfCheck(window.webContents);
    console.log(JSON.stringify({ good, ...seen }));
    return app.exit(good ? 0 : 1);
  }
  // Another start of the app only brings this window forward. What it was started with is ignored:
  // no command line and no link can open a project or ask for an approval.
  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
  app.on('activate', () => { if (!window) open(); });
  return undefined;
}

if (refused !== null) {
  console.error(`refused: ${JSON.stringify(refused)}`);
  // No port for a debugger is open while the box waits: Chromium opens it after this file has run.
  tellRefused(begun, { languages: app.getPreferredSystemLanguages(), box: (...texts) => dialog.showErrorBox(...texts) });
  app.exit(REFUSED);
} else if (!isOnlyOne()) {
  app.exit(0);
} else {
  // How Linux finds the entry and the icon of the app for its window: the package installs them under this name.
  if (process.platform === 'linux') app.setDesktopName(`${APP.id}.desktop`);
  app.enableSandbox();
  // Chromium would write the keys of its connections there, for whoever started the app with it.
  delete process.env.SSLKEYLOGFILE;
  app.commandLine.appendSwitch('host-resolver-rules', resolverRules(reachable(readUpdateConfig(SOURCE))));
  protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true } }]);
  quietSessions(app);
  app.on('web-contents-created', (_event, contents) => lockContents(contents));
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.whenReady().then(start).catch((error) => { console.error(`could not start: ${error.name}: ${error.message}`); app.exit(1); });
}
