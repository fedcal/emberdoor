/**
 * The locked-down window: isolated, sandboxed, no navigation, no new windows, no permissions and no
 * network. https://www.electronjs.org/docs/latest/tutorial/security, read 2026-12-24.
 */
import { ORIGIN } from './protocol.mjs';

/** Switches that let another program drive, read or weaken the window from the command line. */
const REFUSED_SWITCHES = [
  'remote-debugging-port', 'remote-debugging-pipe', 'remote-allow-origins', 'inspect', 'inspect-brk', 'inspect-port', 'js-flags',
  'load-extension', 'disable-extensions-except', 'disable-web-security', 'disable-site-isolation-trials', 'user-data-dir', 'no-sandbox',
  'enable-automation', 'test-type',
];

export function refusedSwitch(argv) {
  // Chromium also reads a single dash and, on Windows, a slash.
  const names = argv.slice(1).filter((a) => /^(--?|\/)/.test(a)).map((a) => a.replace(/^(--?|\/)/, '').split('=')[0].toLowerCase());
  return REFUSED_SWITCHES.find((name) => names.includes(name)) ?? null;
}

export const windowPreferences = (preload, { developerTools }) => ({
  preload,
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
