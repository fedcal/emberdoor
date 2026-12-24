import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, protocol, session, shell } from 'electron';
import { mkdtempSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApprovals } from '../core/approvals.mjs';
import { claudeLink } from '../computer/claude-link.mjs';
import { createDemoCycle } from '../core/demo-cycle.mjs';
import * as files from '../computer/files.mjs';
import { readGuides } from '../core/guides.mjs';
import { createProjectStore } from '../computer/project-store.mjs';
import { run } from '../computer/run.mjs';
import { createSettings } from '../computer/settings.mjs';
import { createWorkbench } from '../computer/workbench.mjs';
import { translator } from '../locales/index.mjs';
import { answer, createCommands } from './commands.mjs';
import { createAskPerson } from './confirm.mjs';
import { isTrustedSender, lockContents, lockSession, refusedSwitch, windowPreferences } from './hardening.mjs';
import { menuTemplate } from './menu.mjs';
import { createPageHandler, START_PAGE } from './protocol.mjs';
import { selfCheck } from './self-check.mjs';

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WINDOW = path.join(SOURCE, '..', 'build', 'window');
const REFUSED = 3;
const checking = process.argv.includes('--self-check');
const developerTools = !app.isPackaged;

/** Tests use their own data directory; a packaged app does not read this variable. */
function chooseDataDirectory() {
  const test = app.isPackaged ? undefined : process.env.EMBERDOOR_DESKTOP_DATA;
  const directory = checking ? mkdtempSync(path.join(os.tmpdir(), 'emberdoor-desktop-check-')) : test;
  if (directory) app.setPath('userData', directory);
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1100, height: 760, minWidth: 320, minHeight: 400, show: false, title: app.getName(),
    webPreferences: windowPreferences(path.join(SOURCE, 'preload', 'preload.cjs'), { developerTools }),
  });
  if (!checking) window.once('ready-to-show', () => window.show());
  return window;
}

/** The guides copied by scripts/bundle-guides.mjs, or the fixture. Null leaves the rest of the app working. */
async function loadGuides() {
  const read = async (name) => readGuides(JSON.parse(await readFile(path.join(SOURCE, 'data', name), 'utf8')));
  try {
    return await read('guides.json').catch((error) => { if (error.code === 'ENOENT') return read('guides.fixture.json'); throw error; });
  } catch (error) {
    console.error(`guides: ${error.message}`);
    return null;
  }
}

/** Opens the person's own Claude Code through its own link. `not-ready` when no program answers the link. */
async function openClaude(project) {
  const link = claudeLink(project, process.platform);
  if (!link) return { outcome: 'folder' };
  if (!app.getApplicationNameForProtocol(link)) return { outcome: 'not-ready' };
  await shell.openExternal(link);
  return { outcome: 'opened' };
}

async function start() {
  protocol.handle('app', createPageHandler(WINDOW));
  lockSession(session.defaultSession);

  const settings = createSettings(path.join(app.getPath('userData'), 'settings.json'), app.getLocale());
  await settings.load();
  const translate = () => translator(settings.get().language);
  const applySettings = () => {
    nativeTheme.themeSource = settings.get().theme;
    Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate(translate(), { platform: process.platform, developerTools })));
  };
  applySettings();

  let window = null;
  const person = os.userInfo().username;
  const { read, decide } = createDemoCycle();
  const commands = createCommands({
    about: { version: app.getVersion(), person },
    settings,
    onSettings: applySettings,
    store: createProjectStore(path.join(app.getPath('userData'), 'projects')),
    cycle: { read },
    approvals: createApprovals({ read, decide, person, askPerson: createAskPerson({ dialog, window: () => window, translate }) }),
    workbench: createWorkbench({ env: process.env, platform: process.platform, home: os.homedir(), files, run }),
    openClaude,
    guides: await loadGuides(),
    openPage: (page) => shell.openExternal(page),
    async chooseFolder() {
      const chosen = await dialog.showOpenDialog(window, { title: translate()('project.choose'), properties: ['openDirectory'] });
      return chosen.canceled ? null : chosen.filePaths[0] ?? null;
    },
  });
  for (const [name, command] of Object.entries(commands)) {
    ipcMain.handle(name, (event, input) => {
      if (!window || !isTrustedSender(event, window.webContents)) return { ok: false, error: 'unexpected' };
      return answer(command, input, (error) => console.error(`${name}: ${error.name}: ${error.code ?? 'no code'}`));
    });
  }

  const open = async () => {
    window = createWindow();
    window.on('closed', () => { window = null; });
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

const refused = app.isPackaged ? refusedSwitch(process.argv) : null;
if (refused) {
  console.error(`refused: --${refused}`);
  app.exit(REFUSED);
} else if (!checking && app.isPackaged && !app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  chooseDataDirectory();
  app.enableSandbox();
  protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true } }]);
  app.on('web-contents-created', (_event, contents) => lockContents(contents));
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.whenReady().then(start).catch((error) => { console.error(`could not start: ${error.name}: ${error.message}`); app.exit(1); });
}
