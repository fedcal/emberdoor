'use strict';

/**
 * Loaded before the app by the tests (`electron -r quiet.cjs <app>`): windows are drawn and never shown, so
 * nothing takes the keyboard, the Dock or the front from who is working on this computer. Never in the app.
 *
 * On Linux a window that is not shown is drawn well until another page is opened in it. From then on it is drawn once
 * or twice a second and hears of a click or a wheel two seconds late. A picture may never come. So where nobody can
 * see the display (unseen.cjs) the window is shown for real.
 *
 * Full screen and maximised would show a window too, so here they are only pretended: the window gets the size
 * of the screen and says it is so. What the system really does needs a shown window.
 */
const { app, BrowserWindow, dialog, screen } = require('electron');
const { isUnseen } = require('./unseen.cjs');

app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
const nothing = () => {};
const unseen = isUnseen();
if (process.env.UNSEEN_DISPLAY && !unseen) console.error('UNSEEN_DISPLAY: somebody may see this display, so no window is shown');
app.focus = nothing;
app.show = nothing;
if (app.dock) {
  app.dock.show = () => Promise.resolve();
  app.dock.bounce = () => -1;
}

const pretended = new WeakMap();
const of = (window) => pretended.get(window) ?? { full: false, large: false, normal: null };
const real = { getNormalBounds: BrowserWindow.prototype.getNormalBounds };

function pretend(window, part) {
  const was = of(window);
  const now = { ...was, ...part };
  const normal = was.normal ?? window.getBounds();
  const filled = now.full || now.large;
  pretended.set(window, { ...now, normal: filled ? normal : null });
  const display = screen.getDisplayMatching(normal);
  window.setBounds(now.full ? display.bounds : now.large ? display.workArea : normal);
  if (was.full !== now.full) window.emit(now.full ? 'enter-full-screen' : 'leave-full-screen');
  if (was.large !== now.large) window.emit(now.large ? 'maximize' : 'unmaximize');
}

Object.assign(BrowserWindow.prototype, {
  ...(unseen ? {} : { show: nothing, showInactive: nothing }), focus: nothing, moveTop: nothing, restore: nothing, minimize: nothing,
  setFullScreen(full) { if (full !== of(this).full) pretend(this, { full }); },
  isFullScreen() { return of(this).full; },
  maximize() { if (!of(this).large) pretend(this, { large: true }); },
  unmaximize() { if (of(this).large) pretend(this, { large: false }); },
  isMaximized() { return of(this).large; },
  getNormalBounds() { return of(this).normal ?? real.getNormalBounds.call(this); },
});

// A dialog of the system would be shown: a test that needs one puts its own answer in place of these.
const unanswered = (name) => { throw new Error(`${name}: no test has answered this dialog`); };
for (const name of ['showMessageBox', 'showOpenDialog', 'showSaveDialog']) {
  dialog[name] = async () => unanswered(name);
  dialog[`${name}Sync`] = () => unanswered(`${name}Sync`);
}
dialog.showErrorBox = (title, text) => console.error(`error box: ${title}\n${text}`);
// On Windows the tests see the end of the shell around the app, so the app says its own.
process.on('exit', (code) => { if (code) console.error(`the app leaves with code ${code}`); });

/** Windows makes no window larger than the screen, not even one that is not shown, unless the window names its own limit. */
const LARGEST = 8000;

app.on('browser-window-created', (_event, window) => {
  window.webContents.setBackgroundThrottling(false);
  if (process.platform === 'win32') window.setMaximumSize(LARGEST, LARGEST);
});
