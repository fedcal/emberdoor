/**
 * The locked-down window: isolated, sandboxed, no navigation, no new windows, no permissions and no
 * network. https://www.electronjs.org/docs/latest/tutorial/security, read 2026-12-24.
 */
import { ORIGIN } from './protocol.mjs';

export const SELF_CHECK = '--self-check';

/**
 * The first argument that a finished app does not accept, or null. It accepts one, exactly as it is written, and
 * what old versions of macOS add. There is no way to tell the others apart from here: Chromium has hundreds of
 * switches that drive, read or weaken the window, and finds them under spaces, with one dash or with a slash.
 */
export function refusedArgument(argv, platform) {
  const accepted = (a) => a === SELF_CHECK || (platform === 'darwin' && /^-psn_\d+_\d+$/.test(a));
  return argv.slice(1).find((a) => !accepted(a)) ?? null;
}

/** `commands` and `news` are the names the window may use; the preload script reads them. */
export const windowPreferences = (preload, { developerTools, commands = [], news = [] }) => ({
  preload,
  additionalArguments: [`--emberdoor-commands=${commands.join()}`, `--emberdoor-news=${news.join()}`],
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false,
  webSecurity: true,
  webviewTag: false,
  // Off because on Windows and Linux the spelling dictionaries are downloaded from a server.
  spellcheck: false,
  // A box of the page would look like one of the system, and only the system's may ask for a decision.
  disableDialogs: true,
  devTools: developerTools,
});

/** A proxy that is never there, for every address and this computer's own too: what the filter lets by still goes nowhere. */
export const NOWHERE = Object.freeze({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9', proxyBypassRules: '<-loopback>' });

/** No name is looked up, except those of `hosts`: the ones that the app itself, and not a page, has to reach. */
export const resolverRules = (hosts = []) => ['MAP * ~NOTFOUND', ...hosts.map((host) => `EXCLUDE ${host}`)].join(', ');

/**
 * On Windows and Linux, Chromium downloads a spelling dictionary from a server of its own as soon as a session has a
 * spellchecker, whether or not a page uses it: `spellcheck: false` on the window does not stop that.
 */
export function noDictionaries(session) {
  session.setSpellCheckerEnabled(false);
  session.setSpellCheckerLanguages([]);
}

/**
 * Every session, not only the one of the pages: the one that asks for updates would download a dictionary too. To be
 * called before the app is ready, so that the first one is among them.
 */
export function quietSessions(app) {
  app.on('session-created', noDictionaries);
}

export async function lockSession(session, { developerTools = false } = {}) {
  noDictionaries(session);
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.setPermissionCheckHandler(() => false);
  session.setDevicePermissionHandler(() => false);
  session.on('will-download', (event) => event.preventDefault());
  session.webRequest.onBeforeRequest(({ url }, callback) => callback({ cancel: !isAllowedRequest(url, { developerTools }) }));
  await session.setProxy(NOWHERE);
}

/** The app's own pages, and the developer tools of an unpackaged build. */
export const isAllowedRequest = (url, { developerTools = false } = {}) => url.startsWith(`${ORIGIN}/`) || (developerTools && url.startsWith('devtools://'));

export function lockContents(contents) {
  // The filter does not see what WebRTC sends by itself.
  contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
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
