/**
 * The locked-down window: isolated, sandboxed, no navigation, no new windows, no permissions and no
 * network. https://www.electronjs.org/docs/latest/tutorial/security, read 2026-12-24.
 */
import { ORIGIN } from './protocol.mjs';

/**
 * A finished app is started with nothing but `--self-check`. Any other switch is refused, by a rule and not
 * by a list of bad ones: many of Chromium's drive, read or weaken the window. Chromium also reads a single
 * dash and, on Windows, a slash. Old versions of macOS add `-psn_`.
 */
export function refusedSwitch(argv, platform) {
  const start = platform === 'win32' ? /^(?:--?|\/)/ : /^--?/;
  const added = (a) => platform === 'darwin' && /^-psn_[\d_]+$/.test(a);
  const odd = argv.slice(1).find((a) => start.test(a) && a !== '--self-check' && !added(a));
  return odd === undefined ? null : odd.replace(start, '').split('=')[0];
}

/** `commands` and `news` are the names the window may use; the preload script reads them. */
export const windowPreferences = (preload, { developerTools, commands = [], news = [] }) => ({
  preload,
  additionalArguments: [`--foundry-commands=${commands.join()}`, `--foundry-news=${news.join()}`],
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false,
  webSecurity: true,
  webviewTag: false,
  // Off because on Windows and Linux the spelling dictionaries are downloaded from a server.
  spellcheck: false,
  devTools: developerTools,
});

export function lockSession(session) {
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.setPermissionCheckHandler(() => false);
  session.setDevicePermissionHandler(() => false);
  session.on('will-download', (event) => event.preventDefault());
  session.webRequest.onBeforeRequest(({ url }, callback) => callback({ cancel: !isAllowedRequest(url) }));
}

/** The app's own pages, and the developer tools of an unpackaged build. */
export const isAllowedRequest = (url) => url.startsWith(`${ORIGIN}/`) || url.startsWith('devtools://');

export function lockContents(contents) {
  contents.on('will-navigate', (event) => event.preventDefault());
  contents.on('will-frame-navigate', (event) => event.preventDefault());
  contents.on('will-redirect', (event) => event.preventDefault());
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

/** A command is accepted from the main frame of our own window, showing our own page. */
export function isTrustedSender(event, contents) {
  const frame = event.senderFrame;
  return Boolean(frame) && event.sender === contents && frame === contents.mainFrame && frame.url.startsWith(`${ORIGIN}/`);
}
