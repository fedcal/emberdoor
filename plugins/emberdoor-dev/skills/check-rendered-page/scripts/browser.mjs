// Emberdoor: find a Chromium-family browser already on the machine, start it with a throwaway profile,
// speak the DevTools protocol to it over a pipe, and end it.
// Apache-2.0. Node >= 22, standard library only. No install, and no network of its own.
//
// --remote-debugging-pipe puts the protocol on file descriptors 3 and 4 of the child: no TCP port is
// opened, not even on loopback, so nothing else on the machine or the network can drive the browser.
// --no-sandbox is never passed: the page is untrusted. Where the sandbox cannot start, the run exits 2.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawn, spawnSync } from 'node:child_process';

export const NOT_INSTALLED = 'Emberdoor does not install a browser. Install Google Chrome, Chromium, Microsoft Edge or Brave yourself, or name one with --browser <path> or EMBERDOOR_BROWSER.';

const MAC = ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`);
const UNIX_NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'];
const WINDOWS = ['Google/Chrome/Application/chrome.exe', 'Chromium/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'BraveSoftware/Brave-Browser/Application/brave.exe'];

/** Where a browser may be, in the order tried. Pure: everything it reads is passed in. */
export function candidates(platform, env) {
  if (platform === 'win32') {
    return [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean)
      .flatMap((root) => WINDOWS.map((rel) => path.win32.join(root, ...rel.split('/'))));
  }
  const onPath = (env.PATH ?? '').split(':').filter(Boolean).flatMap((d) => UNIX_NAMES.map((n) => path.posix.join(d, n)));
  return platform === 'darwin' ? [...MAC, ...onPath] : onPath;
}

/** `{ path }` or `{ error }`. A named browser that does not exist is an error, never a silent fallback. */
export function findBrowser({ explicit, env = process.env, platform = process.platform, exists = fs.existsSync } = {}) {
  const named = explicit ?? env.EMBERDOOR_BROWSER;
  if (named) return exists(named) ? { path: named } : { error: `no browser at "${named}". ${NOT_INSTALLED}` };
  const found = candidates(platform, env).find((p) => exists(p));
  return found ? { path: found } : { error: `no Chromium-family browser found. ${NOT_INSTALLED}` };
}

// No name and no address resolves, so nothing the page asks for leaves the machine, or reaches a
// server on it. Requests answered from the local folder never get as far as name resolution.
const OFFLINE = ['--host-resolver-rules=MAP * ~NOTFOUND', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'];

/** Every switch the browser is started with. The profile is new, empty and removed afterwards. */
export function browserArgs(profile, { offline = false } = {}) {
  return [
    ...(offline ? OFFLINE : []),
    '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
    '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
    '--mute-audio', '--password-store=basic', '--use-mock-keychain', 'about:blank',
  ];
}

/** A protocol client over two streams: messages are JSON ended by a NUL byte. */
export function createClient(output, input, { timeoutMs = 30_000 } = {}) {
  let next = 0;
  let pending = Buffer.alloc(0);
  let closed = null;
  const waiting = new Map();
  const listeners = new Set();
  const close = (why) => {
    closed ??= why;
    for (const w of waiting.values()) { clearTimeout(w.timer); w.reject(new Error(closed)); }
    waiting.clear();
  };
  const receive = (text) => {
    let message;
    try { message = JSON.parse(text); } catch { return; }
    if (message.id === undefined) { for (const l of listeners) l(message); return; }
    const w = waiting.get(message.id);
    if (!w) return;
    waiting.delete(message.id);
    clearTimeout(w.timer);
    if (message.error) w.reject(new Error(`${w.method}: ${message.error.message}`));
    else w.resolve(message.result);
  };
  input.on('data', (chunk) => {
    pending = Buffer.concat([pending, chunk]);
    for (let end = pending.indexOf(0); end >= 0; end = pending.indexOf(0)) {
      const text = pending.subarray(0, end).toString('utf8');
      pending = pending.subarray(end + 1);
      receive(text);
    }
  });
  for (const stream of [input, output]) stream.on('error', () => close('the browser closed the connection'));
  input.on('end', () => close('the browser closed the connection'));
  return {
    close,
    isClosed: () => closed !== null,
    on(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    send(method, params = {}, sessionId, ms = timeoutMs) {
      if (closed) return Promise.reject(new Error(closed));
      const id = next += 1;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`${method}: no answer in ${ms} ms`)); }, ms);
        waiting.set(id, { resolve, reject, timer, method });
        output.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
      });
    },
  };
}

const exited = (child, ms) => new Promise((resolve) => {
  if (child.exitCode !== null || child.signalCode !== null) return resolve(true);
  const timer = setTimeout(() => resolve(false), ms);
  child.once('exit', () => { clearTimeout(timer); resolve(true); });
  return undefined;
});

/** End the process this run started, with its children, and nothing else. */
function killTree(child) {
  if (!child.pid) return;
  if (process.platform === 'win32') {
    if (child.exitCode === null && child.signalCode === null) spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
    return;
  }
  // The child leads its own process group (detached), so this reaches its helpers and no one else.
  try { process.kill(-child.pid, 'SIGKILL'); } catch { /* the group is already gone */ }
}

const removeProfile = (dir) => {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); return true; } catch { return false; }
};

// What a browser prints when its sandbox is what stops it.
const SANDBOX_SAID = /sandbox|new namespace/i;

/** Why a start failed, in words. The sandbox is named only when the browser's own output points to it. */
function notStarted(message, said, sandboxSaid) {
  const why = said.replace(/\s+/g, ' ').trim().slice(-300);
  return [
    `the browser did not start (${message})`,
    /no answer in \d+ ms$/.test(message) ? ': no answer in time. The first start after switching the computer on can be slow; run it again.' : '.',
    why ? ` It said: ${why}` : '',
    sandboxSaid ? ' The sandbox is never switched off; a system that cannot run it (a root user, some containers) cannot be measured here.' : '',
  ].join('');
}

/**
 * Start a browser and return `{ client, profile, pid, close }`. `prefix` is put before the switches,
 * so that a test can start a stand-in script with Node.
 */
export async function launch({ path: binary, prefix = [] }, { timeoutMs = 30_000, offline = false } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-browser-'));
  const child = spawn(binary, [...prefix, ...browserArgs(profile, { offline })], {
    stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  let stderr = '';
  let sandboxSaid = false;
  // Looked for as it arrives: a long trace after the line about the sandbox pushes it out of what is kept.
  child.stderr?.on('data', (d) => {
    sandboxSaid ||= SANDBOX_SAID.test(stderr + d);
    stderr = (stderr + d).slice(-600);
  });
  const spawnFailed = new Promise((_, reject) => { child.once('error', (e) => reject(e)); });
  const emergency = () => { killTree(child); removeProfile(profile); };
  const onSignal = (signal) => { emergency(); process.exit(signal === 'SIGINT' ? 130 : 143); };
  process.once('exit', emergency);
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  let client = null;
  const close = async () => {
    if (client) await client.send('Browser.close', {}, undefined, 3000).catch(() => {});
    await exited(child, 3000);
    killTree(child);
    await exited(child, 3000);
    client?.close('the run is over');
    // A process the browser started may outlive it and hold these pipes open, and this one would wait for it.
    for (const stream of child.stdio) stream?.destroy();
    process.removeListener('exit', emergency);
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    if (!removeProfile(profile)) console.error(`note: could not remove the temporary profile ${profile}`);
  };
  try {
    if (!child.stdio[3] || !child.stdio[4]) await spawnFailed;
    client = createClient(child.stdio[3], child.stdio[4], { timeoutMs });
    child.once('exit', () => setTimeout(() => client.close('the browser exited'), 100));
    await Promise.race([client.send('Browser.getVersion'), spawnFailed]);
  } catch (e) {
    await close();
    throw new Error(notStarted(e.message, stderr, sandboxSaid));
  }
  return { client, profile, pid: child.pid, close };
}
