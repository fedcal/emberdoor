// Foundry: open one page at one width in a running browser, watch it and measure it.
// Apache-2.0. Node >= 22, standard library only.
//
// A local file is served to the browser by answering its requests from one folder, under a host name
// that never resolves. No server is started, and the page has no file:// access to the rest of the disk.

import fs from 'node:fs';
import path from 'node:path';
import { collect } from './collect.mjs';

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
  const file = url.origin === LOCAL_ORIGIN ? localFile(root, base, url.pathname) : null;
  const answer = file
    ? { responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' }], body: fs.readFileSync(file).toString('base64') }
    : { responseCode: 404, responseHeaders: [{ name: 'Content-Type', value: 'text/plain' }], body: Buffer.from('not found').toString('base64') };
  await client.send('Fetch.fulfillRequest', { requestId: params.requestId, ...answer }, sessionId);
}

/** Record script errors, failed requests and the main document's status, and keep count of what is in flight. */
export function watch(client, sessionId, { site }) {
  const outside = (url) => site.offline && !url.startsWith(LOCAL_ORIGIN) && /^(https?|wss?):/i.test(url);
  const events = [];
  const requests = new Map();
  const state = { loaded: false, status: null, inflight: new Set(), last: Date.now() };
  const push = (event) => { if (events.length < MAX_EVENTS) events.push(event); };
  const failed = (id, reason) => {
    const request = requests.get(id);
    if (!request || /\/favicon\.ico$/.test(request.url.split('?')[0]) || request.url.startsWith('data:')) return;
    push({ kind: outside(request.url) ? 'blocked' : 'resource', url: request.url.replace(LOCAL_ORIGIN, ''), type: request.type, reason });
  };
  const on = {
    'Page.loadEventFired': () => { state.loaded = true; },
    'Page.javascriptDialogOpening': () => { client.send('Page.handleJavaScriptDialog', { accept: false }, sessionId).catch(() => {}); },
    'Fetch.requestPaused': (p) => { serve(client, sessionId, site, p).catch(() => {}); },
    'Runtime.exceptionThrown': ({ exceptionDetails: d }) => push({ kind: 'script', message: d.exception?.description ?? d.exception?.value ?? d.text, where: `${(d.url ?? '').replace(LOCAL_ORIGIN, '')}:${d.lineNumber + 1}` }),
    'Runtime.consoleAPICalled': (p) => { if (p.type === 'error') push({ kind: 'console', message: p.args.map((a) => a.value ?? a.description ?? '').join(' ') }); },
    'Network.requestWillBeSent': (p) => { requests.set(p.requestId, { url: p.request.url, type: p.type }); state.inflight.add(p.requestId); state.last = Date.now(); },
    'Network.loadingFinished': (p) => { state.inflight.delete(p.requestId); state.last = Date.now(); },
    'Network.loadingFailed': (p) => { state.inflight.delete(p.requestId); state.last = Date.now(); if (!p.canceled) failed(p.requestId, p.blockedReason ?? p.errorText); },
    'Network.responseReceived': (p) => {
      if (p.type === 'Document' && state.status === null) state.status = p.response.status;
      else if (p.response.status >= 400) failed(p.requestId, `HTTP ${p.response.status}`);
    },
  };
  const stop = client.on((m) => { if (m.sessionId === sessionId) on[m.method]?.(m.params); });
  return { events, state, stop };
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

async function open(client, sessionId, spec, watched, loadMs) {
  const moved = await client.send('Page.navigate', { url: spec.url }, sessionId, loadMs);
  if (moved.errorText) throw new Error(`the page did not load: ${moved.errorText}`);
  if (!await until(() => watched.state.loaded, loadMs)) throw new Error(`the page did not finish loading in ${Math.round(loadMs / 1000)} s`);
  if (watched.state.status >= 400) throw new Error(`the page did not load: HTTP ${watched.state.status}`);
  // Quiet for half a second, or five seconds at most: a page that polls is never quiet.
  await until(() => watched.state.inflight.size === 0 && Date.now() - watched.state.last > 500, 5000);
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

/** Facts, events and the picture for one width. Throws when the page cannot be measured. */
export async function measure(client, spec, size, { allow, out, loadMs = 30_000 }) {
  const { browserContextId } = await client.send('Target.createBrowserContext', { disposeOnDetach: true });
  try {
    await client.send('Browser.setDownloadBehavior', { behavior: 'deny', browserContextId });
    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
    const watched = watch(client, sessionId, { site: spec });
    try {
      await prepare(client, sessionId, spec, size);
      await open(client, sessionId, spec, watched, loadMs);
      const { frameTree } = await client.send('Page.getFrameTree', {}, sessionId);
      const world = await client.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'foundry' }, sessionId);
      const answer = await client.send('Runtime.evaluate', {
        expression: `(${collect.toString()})(${JSON.stringify({ width: size.width, allow })})`,
        contextId: world.executionContextId, awaitPromise: true, returnByValue: true,
      }, sessionId, 90_000);
      if (answer.exceptionDetails || !answer.result?.value) throw new Error(`the page could not be measured: ${answer.exceptionDetails?.exception?.description?.slice(0, 200) ?? 'no result'}`);
      const facts = { ...answer.result.value, mobile: size.mobile };
      const shot = await picture(client, sessionId, size, facts, path.join(out, `${size.label}-${size.width}.png`));
      return { facts, events: [...watched.events], picture: shot };
    } finally {
      watched.stop();
    }
  } finally {
    await client.send('Target.disposeBrowserContext', { browserContextId }, undefined, 5000).catch(() => {});
  }
}
