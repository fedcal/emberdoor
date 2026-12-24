/**
 * The one place that changes the window: its size, its zoom and full screen. The menu, the keys and the page
 * all ask here, what is asked is checked here, and whoever shows it is told from here.
 */
import { placeWindow } from '../core/window-rules.mjs';
import { nextZoom, zoomKey, ZOOMS } from '../core/zoom.mjs';

/** What each screen has free, the main one first. */
const areasOf = (screen) => [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map(({ workArea }) => workArea);

/** A screen was taken away, or has another size or scale: back to a visible place, no larger than it. */
function fit(window, areas) {
  const now = window.getNormalBounds();
  const { bounds, minimum } = placeWindow(now, areas);
  window.setMinimumSize(minimum.width, minimum.height);
  const same = ['x', 'y', 'width', 'height'].every((side) => now[side] === bounds[side]);
  if (!same && !window.isFullScreen() && !window.isMaximized()) window.setBounds(bounds);
}

/**
 * Keeps what the person does to the window. In full screen the system may call the window maximised or not, so
 * what it was before is kept. While it closes the system takes it out of full screen: nobody chose that.
 */
function follow(window, { kept, keep, full, gone }) {
  let closing = false;
  const place = () => ({ bounds: window.getNormalBounds(), maximized: window.isFullScreen() ? kept().maximized : window.isMaximized() });
  for (const name of ['resize', 'move', 'maximize', 'unmaximize']) window.on(name, () => { if (!closing && !window.isFullScreen()) keep(place()); });
  window.on('enter-full-screen', () => { if (!closing) full(true); });
  window.on('leave-full-screen', () => { if (!closing) full(false); });
  window.on('close', () => {
    keep({ ...place(), fullScreen: window.isFullScreen() });
    closing = true;
    gone();
  });
}

export function createWindowControl({ screen, memory, platform, tell }) {
  let window = null;
  let fullScreen = false;

  const read = () => ({ zoom: memory.get().zoom, zooms: ZOOMS, fullScreen });
  const changed = () => { const state = read(); tell(state); return state; };
  const applyZoom = () => window?.webContents.setZoomFactor(memory.get().zoom / 100);

  function setZoom(request) {
    const zoom = nextZoom(memory.get().zoom, request);
    if (zoom === null) return null;
    if (zoom === memory.get().zoom) return read();
    memory.change({ zoom });
    applyZoom();
    return changed();
  }

  /** `{ zoom }` or `{ fullScreen }`, never both. Null when it is neither, or not a value we know. */
  function change(request) {
    const [name, ...more] = Object.keys(request ?? {});
    if (more.length > 0) return null;
    if (name === 'zoom') return setZoom(request.zoom);
    if (name !== 'fullScreen' || typeof request.fullScreen !== 'boolean') return null;
    window?.setFullScreen(request.fullScreen);
    return read();
  }

  for (const name of ['display-removed', 'display-metrics-changed']) screen.on(name, () => { if (window && !window.isDestroyed()) fit(window, areasOf(screen)); });

  function attach(opened) {
    window = opened;
    fullScreen = false;
    follow(opened, {
      kept: () => memory.get(),
      keep: memory.change,
      full: (on) => { fullScreen = on; memory.change({ fullScreen: on }); changed(); if (!on) fit(opened, areasOf(screen)); },
      gone: () => { if (window === opened) window = null; },
    });
    opened.webContents.on('dom-ready', applyZoom);
    opened.webContents.on('before-input-event', (event, input) => {
      const request = zoomKey(input, platform);
      if (!request) return;
      event.preventDefault();
      setZoom(request);
    });
  }

  /** The size and place to open with. */
  function opening() {
    const { bounds, minimum } = placeWindow(memory.get().bounds, areasOf(screen));
    return { ...bounds, minWidth: minimum.width, minHeight: minimum.height };
  }

  /** After it is shown, because a hidden window cannot be large or in full screen on every system. */
  function restore() {
    const { maximized, fullScreen: full } = memory.get();
    if (maximized) window?.maximize();
    if (full) window?.setFullScreen(true);
  }

  return { opening, attach, restore, read, change };
}
