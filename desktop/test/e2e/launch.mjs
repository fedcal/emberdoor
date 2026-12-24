/**
 * Starts the real app, unpackaged, in a computer of its own: a temporary home, data directory and
 * PATH. `claude` is a stand-in that answers two questions and writes down every question it is
 * asked and the environment it was given. The Foundry plugin is a copy of this repository's, so the real
 * `foundry doctor` runs. It is presented as a later version, because the app runs the checks
 * only of a plugin that is new enough.
 */
import { chmod, cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';
import { QUIET, quietEngine, usualEngine } from '../quiet/engine.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const PLUGIN = path.join(APP, '..', 'plugins', 'foundry-core');
const WINDOWS = process.platform === 'win32';
const CLOSE_MS = 60_000;
/** Put in the app's environment under three names; no program it starts may see it. */
export const PLANTED = 'planted-value-of-the-app-environment';

async function writeClaude(bin, home, installed, version) {
  await writeFile(path.join(home, 'plugins.json'), JSON.stringify([{ id: 'foundry-core@foundry', version, enabled: true, installPath: installed }]));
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

/** Goes to a page as a person does: in a narrow window the pages are behind a button. */
export async function goTo(page, view) {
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
async function holdChecks(installed) {
  const [program, held] = ['foundry.mjs', 'held'].map((name) => path.join(installed, 'bin', name));
  const [first, ...rest] = (await readFile(program, 'utf8')).split('\n');
  const wait = "{ const { existsSync } = await import('node:fs'); while (existsSync(new URL('held', import.meta.url))) await new Promise((go) => { setTimeout(go, 20); }); }";
  await writeFile(held, '');
  if (rest[0] !== wait) await writeFile(program, [first, wait, ...rest].join('\n'));
  return () => rm(held, { force: true });
}

/**
 * Closes the app and says how long it took, or null when it had to be stopped: this one process,
 * nothing else. The limit is wide because on a busy computer a healthy app took over 5 seconds.
 */
async function stopApp(app, child) {
  if (child.exitCode !== null) return 0;
  // What a test left unsaved is lost, as a person would answer; the test of that question closes by itself.
  await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 1; }).catch(() => {});
  const from = Date.now();
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(resolve, CLOSE_MS, false); });
  const closed = await Promise.race([app.close().then(() => true, () => false), late]);
  clearTimeout(timer);
  if (!closed && child.exitCode === null) child.kill('SIGKILL');
  return closed ? Date.now() - from : null;
}

/**
 * `code` is what Electron runs: this folder, or the archive of a finished build. `again` is the home of an app
 * that was stopped, to start it a second time. No window is shown (test/quiet) unless `shown` asks for it: a
 * real window takes the keyboard from who is using the computer. `usualData` leaves the app to choose its folder for
 * data: where the system has a place for it, which is in the temporary home too, and on Windows cannot be moved.
 * `surroundings` are variables to add, or to take away with undefined.
 */
export async function launch({ claude = true, code = APP, foundry = '99.0.0', again = null, shown = false, usualData = false, surroundings = {} } = {}) {
  const home = again ?? await realpath(await mkdtemp(path.join(os.tmpdir(), 'foundry-desktop-e2e-')));
  const [bin, project, data] = ['bin', 'payments', 'data'].map((name) => path.join(home, name));
  for (const directory of [bin, project, data]) await mkdir(directory, { recursive: true });
  const installed = path.join(home, '.claude', 'plugins', 'cache', 'foundry', 'foundry-core', '0.0.1');
  if (claude && !again) {
    await cp(PLUGIN, installed, { recursive: true, filter: (file) => path.basename(file) !== 'test' });
    await writeClaude(bin, home, installed, foundry);
  }
  const { HOME, USERPROFILE, CLAUDE_CONFIG_DIR, ELECTRON_RUN_AS_NODE, SHELL, PATH, Path, ...rest } = process.env;
  const place = { HOME: home, USERPROFILE: home, CFFIXED_USER_HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), ...(usualData ? {} : { FOUNDRY_DESKTOP_DATA: data }) };
  const env = { ...rest, GITHUB_TOKEN: PLANTED, ANTHROPIC_API_KEY: PLANTED, FOUNDRY_PLANTED: PLANTED, SSLKEYLOGFILE: path.join(home, 'keys.txt'), ...place, PATH: claude ? [bin, path.dirname(process.execPath)].join(path.delimiter) : bin, ...surroundings };
  // Without its name a computer with Wayland would show the window there, whatever DISPLAY says.
  // The mock keychain keeps macOS from asking about a keychain that a temporary home does not have.
  const app = await _electron.launch({ executablePath: shown ? usualEngine() : await quietEngine(), args: [...(shown ? [] : ['-r', QUIET]), code, '--use-mock-keychain', '--lang=en-US', ...(process.platform === 'linux' ? ['--ozone-platform=x11'] : [])], env });
  const child = app.process();
  // No test may open anything on the computer it runs on: `opened()` says what would have been.
  await app.evaluate(({ shell }) => { globalThis.opened = []; shell.openExternal = async (url) => { globalThis.opened.push(url); }; });
  const page = await app.firstWindow();
  await page.locator('h1').waitFor();
  await useEnglish(page);

  const script = (code) => app.evaluate(({ BrowserWindow }, text) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(text), code);
  return {
    app, page, home, project, data, script,
    opened: () => app.evaluate(() => globalThis.opened),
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
    holdChecks: () => holdChecks(installed),
    given: () => readFile(path.join(home, 'given.txt'), 'utf8'),
    questions: async () => (await readFile(path.join(home, 'asked.txt'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean),
    stop: () => stopApp(app, child),
    /** The code it leaves with, for a test that closes it in a way of its own. */
    left: () => new Promise((resolve) => { if (child.exitCode === null) child.once('exit', resolve); else resolve(child.exitCode); }),
    remove: () => rm(home, { recursive: true, force: true, maxRetries: 5 }),
    async close() { await this.stop(); await this.remove(); },
  };
}
