/**
 * Starts the real app, unpackaged, in a computer of its own: a temporary home, data directory and
 * PATH. `claude` is a stand-in that answers two questions and writes down every question it is
 * asked and the environment it was given. The plugin is a copy of this repository's, so the real checks run.
 * It is presented under the present name and as a later version, because the app runs the checks
 * only of a plugin that is new enough.
 */
import { chmod, cp, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';
import { APP as NAMED, FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { INNER_VIEWS } from '../../src/parts/index.mjs';
import { QUIET, quietEngine, usualEngine } from '../quiet/engine.mjs';
import { HERE } from '../repository.mjs';
import { openings } from './opening.mjs';
import { endApp, whyNotStarted, withoutSecrets, wordsFor } from './start.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const PLUGIN = path.join(APP, '..', 'plugins', HERE.plugin);
const WINDOWS = process.platform === 'win32';
const CLOSE_MS = 60_000;
const ENDING_MS = 2_000;
/** How much of what the app wrote is kept, in characters. */
const WRITTEN = 4_000;
const programOf = (installed, command) => path.join(installed, 'bin', `${command}.mjs`);
/** Put in the app's environment under three names; no program it starts may see it. */
export const PLANTED = 'planted-value-of-the-app-environment';

/** A copy of the plugin of this repository, with its program under the name that `names` says. */
async function install(installed, names) {
  await cp(PLUGIN, installed, { recursive: true, filter: (file) => path.basename(file) !== 'test' });
  const [mine, wanted] = [HERE, names].map(({ command }) => programOf(installed, command));
  if (mine !== wanted) await rename(mine, wanted);
}

async function writeClaude(bin, home, installed, { plugin, marketplace }, version) {
  await writeFile(path.join(home, 'plugins.json'), JSON.stringify([{ id: `${plugin}@${marketplace}`, version, scope: 'user', enabled: true, installPath: installed }]));
  if (WINDOWS) {
    const manifest = path.join(bin, 'node_modules', '@anthropic-ai', 'claude-code');
    await mkdir(manifest, { recursive: true });
    await writeFile(path.join(manifest, 'package.json'), '{"version":"9.8.7"}');
    await writeFile(path.join(bin, 'claude.cmd'), '@exit /b 1\r\n');
    return;
  }
  const program = path.join(bin, 'claude');
  await writeFile(program, `#!/bin/sh\necho "$*" >> "$HOME/asked.txt"\n/usr/bin/env >> "$HOME/given.txt"\ncase "$*" in\n  --version) echo "9.8.7 (stand-in)";;\n  "plugin list --json") /bin/cat "$HOME/plugins.json";;\n  *) exit 1;;\nesac\n`);
  await chmod(program, 0o755);
}

/**
 * A page without an entry is opened by its id, whatever leads to it. The app has no command for that, so the session is
 * taken from what React keeps beside the root. A page that is reached with the mouse has a test of its own.
 */
const openInner = (page, view) => page.evaluate((id) => {
  const root = document.getElementById('root');
  const { child } = root[Object.keys(root).find((key) => key.startsWith('__reactContainer$'))];
  return child.memoizedProps.session.show(id);
}, view);

/** Goes to a page as a person does: in a narrow window the pages are behind a button. */
export async function goTo(page, view) {
  if (INNER_VIEWS.includes(view)) { await openInner(page, view); return; }
  const menu = page.locator('#open-menu');
  if (await menu.count()) await menu.click();
  await page.locator(`#view-${view}`).click();
}

/** A home that was used before may have another language. */
async function useEnglish(page) {
  if ((await page.locator('html').getAttribute('lang')) === 'en') return;
  await goTo(page, 'settings');
  await page.locator('#language-en').click();
  await page.locator('html[lang=en]').waitFor();
  await goTo(page, 'project');
}

/**
 * The real checks, which wait before their first line until the function that this returns is called: a test that
 * needs them to go on cannot trust their speed, because they take a tenth of a second here and seconds there.
 */
async function holdChecks(installed, { command }) {
  const [program, held] = [programOf(installed, command), path.join(installed, 'bin', 'held')];
  const [first, ...rest] = (await readFile(program, 'utf8')).split('\n');
  const wait = "{ const { existsSync } = await import('node:fs'); const end = Date.now() + 120_000; while (existsSync(new URL('held', import.meta.url))) { if (Date.now() > end) throw new Error('held for 120 s: the test did not let the checks go on'); await new Promise((go) => { setTimeout(go, 20); }); } }";
  await writeFile(held, '');
  if (rest[0] !== wait) await writeFile(program, [first, wait, ...rest].join('\n'));
  return () => rm(held, { force: true });
}

/**
 * Follows a process that has just been started. `explain` adds to an error whether the app had ended, with which code or
 * signal, and the last of what it wrote: "the page was closed" alone does not say whether the app or the test did it.
 */
export function watch(child, env = {}) {
  let written = '';
  child.stderr?.on('data', (text) => { written = (written + text).slice(-WRITTEN); });
  return {
    async explain(error) {
      // The page is lost a moment before the system says how the process ended.
      if (child.exitCode === null && child.signalCode === null) await Promise.race([once(child, 'exit'), new Promise((resolve) => { setTimeout(resolve, ENDING_MS); })]);
      const how = child.signalCode ? `ended by ${child.signalCode}` : child.exitCode === null ? 'still running' : `ended with code ${child.exitCode}`;
      return new Error(withoutSecrets(`the app did not open: ${error.message}\nthe app: ${how}\nit wrote: ${written.trim() || 'nothing'}`, env), { cause: error });
    },
  };
}

/**
 * Closes the app and says how long it took, or null when it had to be stopped: this one app,
 * nothing else. The limit is wide because on a busy computer a healthy app took over 5 seconds.
 */
async function stopApp(app, child) {
  if (child.exitCode !== null) return 0;
  const from = Date.now();
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(resolve, CLOSE_MS, false); });
  // What a test left unsaved is lost, as a person would answer; the test of that question closes by itself.
  const leaving = app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 1; }).catch(() => {}).then(() => app.close());
  const closed = await Promise.race([leaving.then(() => true, () => false), late]);
  clearTimeout(timer);
  if (!closed && child.exitCode === null) endApp(child);
  return closed ? Date.now() - from : null;
}

/** On Windows the programs of an app that has just ended may hold its files for some seconds more. */
const removeHome = (home) => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

/** The app with its first page. One that does not open is stopped: a test file with an app that still goes would not end. */
async function start({ shown, code, env }) {
  // On Linux the display is named: a computer with Wayland would show the window there, whatever DISPLAY says.
  const app = await _electron.launch({ executablePath: shown ? usualEngine() : await quietEngine(), args: wordsFor({ code, quiet: shown ? null : QUIET }), env })
    .catch((error) => { throw whyNotStarted(error, env); });
  const child = app.process();
  const watched = watch(child, env);
  const page = await opened(app).catch(async (error) => {
    const told = await watched.explain(error);
    await stopApp(app, child);
    throw told;
  });
  return { app, child, page };
}

/** The first page, ready and in English. No test may open anything on the computer it runs on: `opened()` says what would have been. */
async function opened(app) {
  await app.evaluate(({ shell }) => { globalThis.opened = []; shell.openExternal = async (url) => { globalThis.opened.push(url); }; });
  const page = await app.firstWindow();
  await page.locator('h1').waitFor();
  await useEnglish(page);
  return page;
}

/**
 * `code` is what Electron runs: this folder, or the archive of a finished build. `again` is the home of an app
 * that was stopped, to start it a second time. No window is shown (test/quiet) unless `shown` asks for it: a
 * real window takes the keyboard from who is using the computer. `usualData` leaves the app to choose its folder for
 * data: where the system has a place for it, which is in the temporary home too, and on Windows cannot be moved.
 * `surroundings` are variables to add, or to take away with undefined. `emberdoor` is the version of the plugin, `former`
 * gives it the earlier name, and `marketplace` another one than its own: that of an updated plugin is FORMER.marketplace.
 */
export async function launch({ claude = true, code = APP, emberdoor = '99.0.0', former = false, marketplace = null, again = null, shown = false, usualData = false, surroundings = {} } = {}) {
  const home = again ?? await realpath(await mkdtemp(path.join(os.tmpdir(), `${NAMED.slug}-e2e-`)));
  const [bin, project, data] = ['bin', 'payments', 'data'].map((name) => path.join(home, name));
  for (const directory of [bin, project, data]) await mkdir(directory, { recursive: true });
  const usual = former ? FORMER : PRODUCT;
  const names = { ...usual, marketplace: marketplace ?? usual.marketplace };
  const installed = path.join(home, '.claude', 'plugins', 'cache', names.marketplace, names.plugin, '0.0.1');
  if (claude && !again) {
    await install(installed, names);
    await writeClaude(bin, home, installed, names, emberdoor);
  }
  const { HOME, USERPROFILE, CLAUDE_CONFIG_DIR, ELECTRON_RUN_AS_NODE, SHELL, PATH, Path, ...rest } = process.env;
  const place = { HOME: home, USERPROFILE: home, CFFIXED_USER_HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), ...(usualData ? {} : { EMBERDOOR_DESKTOP_DATA: data }) };
  const env = { ...rest, GITHUB_TOKEN: PLANTED, ANTHROPIC_API_KEY: PLANTED, EMBERDOOR_PLANTED: PLANTED, SSLKEYLOGFILE: path.join(home, 'keys.txt'), ...place, PATH: claude ? [bin, path.dirname(process.execPath)].join(path.delimiter) : bin, ...surroundings };
  const { app, child, page } = await start({ shown, code, env }).catch(async (error) => { if (!again) await removeHome(home).catch(() => {}); throw error; });

  const script = (code) => app.evaluate(({ BrowserWindow }, text) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(text), code);
  return {
    app, page, home, project, data, script,
    ...openings(app),
    /** Answers the next dialogs of the system in place of a person; `asked()` is what they said. */
    answerDialogs: (response) => app.evaluate(({ dialog }, r) => {
      dialog.showMessageBox = async (_window, options) => { globalThis.asked = options; return { response: r }; };
    }, response),
    /** The same for the question asked while the window closes, which waits for its answer. */
    answerClosing: (response) => app.evaluate(({ dialog }, r) => {
      dialog.showMessageBoxSync = (_window, options) => { globalThis.asked = options; return r; };
    }, response),
    asked: () => app.evaluate(() => globalThis.asked ?? null),
    chooseFolder: (folder) => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, folder),
    holdChecks: () => holdChecks(installed, names),
    given: () => readFile(path.join(home, 'given.txt'), 'utf8'),
    questions: async () => (await readFile(path.join(home, 'asked.txt'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean),
    stop: () => stopApp(app, child),
    /** The code it leaves with, for a test that closes it in a way of its own. */
    left: () => new Promise((resolve) => { if (child.exitCode === null) child.once('exit', resolve); else resolve(child.exitCode); }),
    remove: () => removeHome(home),
    async close() { await this.stop(); await this.remove(); },
  };
}
