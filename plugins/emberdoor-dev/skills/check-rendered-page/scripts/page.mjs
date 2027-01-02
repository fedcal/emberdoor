// Emberdoor: open one page at one width in a running browser, watch it and measure it.
// Apache-2.0. Node >= 22, standard library only.
//
// A local file is served to the browser by answering its requests from one folder, under a host name
// that never resolves. No server is started, and the page has no file:// access to the rest of the disk.

import fs from 'node:fs';
import path from 'node:path';
import { collect, nameOf } from './collect.mjs';
import { MIN_TARGET, TARGETS, readTargets } from './targets.mjs';

// https, so that the page is a secure context, as it will be where it is published. Requests are answered
// before any connection is made, so no certificate is involved.
export const LOCAL_ORIGIN = 'https://page.invalid';
const MAX_EVENTS = 50;
const MAX_PICTURE_HEIGHT = 8000;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.wasm': 'application/wasm', '.txt': 'text/plain', '.xml': 'application/xml', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

/** By origin, not by how the text starts: `https://page.invalid.example.net` is another site. */
export function isLocal(url) {
  try { return new URL(url).origin === LOCAL_ORIGIN; } catch { return false; }
}

/** An address as it is shown: a path for the page's own files, whole for everything else. */
const shown = (url) => (isLocal(url) ? url.replace(LOCAL_ORIGIN, '') : url);

/** The file a request path names inside `root`, or null. Nothing outside the folder, no dot files. */
export function localFile(root, base, pathname) {
  if (!pathname.startsWith(base)) return null;
  let relative;
  try { relative = decodeURIComponent(pathname.slice(base.length)); } catch { return null; }
  if (relative.includes('\0') || relative.split(/[/\\]/).some((s) => s.startsWith('.'))) return null;
  let file = path.join(root, relative);
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    const real = fs.realpathSync(file);
    const inside = path.relative(fs.realpathSync(root), real);
    return inside && !inside.startsWith('..') && !path.isAbsolute(inside) && fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

async function serve(client, sessionId, { root, base }, params) {
  const url = new URL(params.request.url);
  const file = isLocal(url) ? localFile(root, base, url.pathname) : null;
  const answer = file
    ? { responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' }], body: fs.readFileSync(file).toString('base64') }
    : { responseCode: 404, responseHeaders: [{ name: 'Content-Type', value: 'text/plain' }], body: Buffer.from('not found').toString('base64') };
  await client.send('Fetch.fulfillRequest', { requestId: params.requestId, ...answer }, sessionId);
}

const ICON = /\/favicon\.ico$/;
/**
 * Requests whose end is never told here, so nobody waits for them: video and sound stream while they play, the site
 * icon may stay open, and the document of a frame or the script of a worker (no loader) ends in another process.
 */
const endsElsewhere = ({ type, request, frameId, loaderId }, mainFrame) => type === 'Media' || ICON.test(request.url.split('?')[0]) || !loaderId || (type === 'Document' && frameId !== mainFrame);

/** Record script errors, failed requests and the main document's status, and keep count of what is in flight. */
export function watch(client, sessionId, { site }) {
  const outside = (url) => site.offline && !isLocal(url) && /^(https?|wss?):/i.test(url);
  const events = [];
  const requests = new Map();
  const state = { loaded: false, status: null, main: null, inflight: new Set(), last: Date.now() };
  const push = (event) => { if (events.length < MAX_EVENTS) events.push(event); };
  const failed = (id, reason) => {
    const request = requests.get(id);
    if (!request || ICON.test(request.url.split('?')[0]) || request.url.startsWith('data:')) return;
    push({ kind: outside(request.url) ? 'blocked' : 'resource', url: shown(request.url), type: request.type, reason });
  };
  const on = {
    'Page.loadEventFired': () => { state.loaded = true; },
    'Page.javascriptDialogOpening': () => { client.send('Page.handleJavaScriptDialog', { accept: false }, sessionId).catch(() => {}); },
    'Fetch.requestPaused': (p) => { serve(client, sessionId, site, p).catch(() => {}); },
    'Runtime.exceptionThrown': ({ exceptionDetails: d }) => push({ kind: 'script', message: d.exception?.description ?? d.exception?.value ?? d.text, where: `${shown(d.url ?? '')}:${d.lineNumber + 1}` }),
    'Runtime.consoleAPICalled': (p) => { if (p.type === 'error') push({ kind: 'console', message: p.args.map((a) => a.value ?? a.description ?? '').join(' ') }); },
    'Network.requestWillBeSent': (p) => { requests.set(p.requestId, { url: p.request.url, type: p.type }); state.main ??= p.frameId; if (!endsElsewhere(p, state.main)) { state.inflight.add(p.requestId); state.last = Date.now(); } },
    'Network.loadingFinished': (p) => { state.inflight.delete(p.requestId); state.last = Date.now(); },
    'Network.loadingFailed': (p) => { state.inflight.delete(p.requestId); state.last = Date.now(); if (!p.canceled) failed(p.requestId, p.blockedReason ?? p.errorText); },
    'Network.responseReceived': (p) => {
      if (p.type === 'Document' && state.status === null) state.status = p.response.status;
      else if (p.response.status >= 400) failed(p.requestId, `HTTP ${p.response.status}`);
    },
  };
  const stop = client.on((m) => { if (m.sessionId === sessionId) on[m.method]?.(m.params); });
  /** What is still being asked for; a page that asks again and again may have nothing open at this instant. */
  const waiting = () => [...(state.inflight.size ? state.inflight : [...requests.keys()].slice(-1))].map((id) => shown(requests.get(id).url));
  return { events, state, stop, waiting };
}

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function until(done, ms) {
  const end = Date.now() + ms;
  while (!done()) {
    if (Date.now() > end) return false;
    await wait(50);
  }
  return true;
}

/** Opens the page, waits for quiet and gives the addresses still being asked for when it stopped waiting. */
async function load(client, sessionId, spec, watched, { loadMs, quietMs }) {
  const moved = await client.send('Page.navigate', { url: spec.url }, sessionId, loadMs);
  if (moved.errorText) throw new Error(`the page did not load: ${moved.errorText}`);
  // A run that gave up closes the browser: waiting on would only keep the program from ending.
  const gone = () => client.isClosed?.() === true;
  const came = await until(() => watched.state.loaded || gone(), loadMs);
  if (gone()) throw new Error('the browser closed the connection');
  if (!came) throw new Error(`the page did not finish loading in ${Math.round(loadMs / 1000)} s`);
  if (watched.state.status >= 400) throw new Error(`the page did not load: HTTP ${watched.state.status}`);
  // Quiet for half a second. A page that is not quiet in time is measured as it is, and the run says so.
  const quiet = await until(() => gone() || (watched.state.inflight.size === 0 && Date.now() - watched.state.last > 500), quietMs);
  return quiet ? [] : watched.waiting();
}

async function prepare(client, sessionId, spec, size) {
  const send = (method, params) => client.send(method, params, sessionId);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  if (spec.root) await send('Fetch.enable', { patterns: [{ urlPattern: `${LOCAL_ORIGIN}/*` }] });
  await send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: size.mobile });
  if (size.mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
}

/** The whole page, as wide as it is up to twice the window, so that what sticks out can be seen. */
async function picture(client, sessionId, size, facts, file) {
  const height = facts.scrollHeight;
  const shot = await client.send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: Math.min(Math.max(facts.scrollWidth, size.width), size.width * 2), height: Math.min(Math.max(height, size.height), MAX_PICTURE_HEIGHT), scale: 1 },
  }, sessionId, 60_000);
  fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
  return { file, cut: height > MAX_PICTURE_HEIGHT };
}

/** A value as JavaScript that gives the same value, with no character that could end a script or a line. */
const asCode = (value) => (JSON.stringify(value) ?? 'undefined').replace(/[<>/\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** What the browser is given: the text of one function, with the only helper it may call beside it. */
export const sentToPage = (fn, argument) => `(() => { ${nameOf.toString()}\nreturn (${fn.toString()})(${asCode(argument)}); })()`;

/**
 * Opens the page at one size in a session of its own, waits for quiet, and gives it to `work`. Everything that needs
 * the page in a browser goes through here: `evaluate(fn, argument)` runs a function in a world the page cannot reach.
 */
export async function visit(client, spec, size, { loadMs = 30_000, quietMs = 5000, media = [], init = null }, work) {
  const { browserContextId } = await client.send('Target.createBrowserContext', { disposeOnDetach: true });
  try {
    await client.send('Browser.setDownloadBehavior', { behavior: 'deny', browserContextId });
    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
    const watched = watch(client, sessionId, { site: spec });
    try {
      await prepare(client, sessionId, spec, size);
      if (init) await client.send('Page.addScriptToEvaluateOnNewDocument', { source: init }, sessionId);
      if (media.length) await client.send('Emulation.setEmulatedMedia', { features: media }, sessionId);
      const stillOpen = await load(client, sessionId, spec, watched, { loadMs, quietMs });
      const send = (method, params, ms) => client.send(method, params, sessionId, ms);
      const { frameTree } = await send('Page.getFrameTree', {});
      const world = await send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'emberdoor' });
      const evaluate = async (fn, argument) => {
        const answer = await send('Runtime.evaluate', { expression: sentToPage(fn, argument), contextId: world.executionContextId, awaitPromise: true, returnByValue: true }, 90_000);
        if (answer.exceptionDetails || !answer.result?.value) throw new Error(`the page could not be measured: ${answer.exceptionDetails?.exception?.description?.slice(0, 200) ?? 'no result'}`);
        return answer.result.value;
      };
      return await work({ send, sessionId, watched, stillOpen, frameTree, evaluate });
    } finally {
      watched.stop();
    }
  } finally {
    await client.send('Target.disposeBrowserContext', { browserContextId }, undefined, 5000).catch(() => {});
  }
}

/** Targets are measured under this width: a finger is what the size is for. */
export const PHONE_BELOW = 600;

/** Facts, events and the picture for one width. Throws when the page cannot be measured. */
export async function measure(client, spec, size, { allow, out, loadMs = 30_000, quietMs = 5000, stillLoading = null, targets = false, dark = false, stayMs = 0 }) {
  const media = dark ? [{ name: 'prefers-color-scheme', value: 'dark' }] : [];
  return visit(client, spec, size, { loadMs, quietMs, media }, async ({ send, sessionId, watched, stillOpen, frameTree, evaluate }) => {
    const read = () => evaluate(collect, { width: size.width, allow });
    let value = await read();
    // Scrolling can make a page ask for more. What arrives in time is looked at in a second reading.
    const { inflight } = watched.state;
    if (inflight.size && !stillOpen.length && await until(() => inflight.size === 0, quietMs)) value = await read();
    const open = inflight.size ? [...new Set([...stillOpen, ...watched.waiting()])] : stillOpen;
    const pressed = targets && size.width < PHONE_BELOW ? await evaluate(readTargets, { selector: TARGETS, min: MIN_TARGET, allow }) : null;
    const measured = { ...value, mobile: size.mobile, ...(pressed ? { targets: pressed } : {}) };
    const shot = await picture(client, sessionId, size, measured, path.join(out, `${size.label}-${size.width}.png`));
    if (stayMs) await wait(stayMs);
    const { frameTree: { frame } } = await send('Page.getFrameTree', {});
    if (frame.loaderId !== frameTree.frame.loaderId) throw new Error(`the page was replaced while it was measured, by ${frame.url}`);
    const facts = { ...measured, asked: spec.url, final: `${frame.url}${frame.urlFragment ?? ''}`, open, stillLoading };
    return { facts, events: [...watched.events], picture: shot };
  });
}
