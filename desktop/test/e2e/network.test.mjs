/** Nothing of the window leaves the computer, by any way that Chromium has, and no window is outside the sandbox. Only this computer is asked, never another. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { launch } from './launch.mjs';

/** Asks WebRTC to find its way through a server on this computer, over UDP and over TCP. */
const CALL = ({ udp, tcp }) => `(async () => {
  const call = new RTCPeerConnection({ iceServers: [{ urls: 'stun:127.0.0.1:${udp}' }, { urls: ['turn:127.0.0.1:${udp}', 'turn:127.0.0.1:${tcp}?transport=tcp'], username: 'a', credential: 'b' }] });
  call.createDataChannel('x');
  await call.setLocalDescription(await call.createOffer());
  await new Promise((resolve) => { setTimeout(resolve, 3000); });
  call.close();
  return true;
})()`;

describe('the network and the sandbox', () => {
  let s;
  let ports;
  const heard = { udp: 0, tcp: 0 };
  const udp = createSocket('udp4', () => { heard.udp += 1; });
  const tcp = createServer((socket) => { heard.tcp += 1; socket.on('error', () => {}); socket.destroy(); });
  before(async () => {
    udp.bind(0, '127.0.0.1');
    tcp.listen(0, '127.0.0.1');
    await Promise.all([once(udp, 'listening'), once(tcp, 'listening')]);
    ports = { udp: udp.address().port, tcp: tcp.address().port };
    s = await launch({ claude: false });
  });
  after(async () => { await s?.close(); udp.close(); tcp.close(); });

  /** What is heard of the same call from a window without the protections. Asked once: silence says nothing where this one is not heard either. */
  let control;
  const unprotected = () => (control ??= (async () => {
    Object.assign(heard, { udp: 0, tcp: 0 });
    await s.app.evaluate(async ({ BrowserWindow }, call) => {
      const other = new BrowserWindow({ show: false, webPreferences: { partition: 'unprotected' } });
      other.webContents.setWebRTCIPHandlingPolicy('default');
      await other.loadURL('data:text/html,x');
      await other.webContents.executeJavaScript(call);
      other.destroy();
    }, CALL(ports));
    return { ...heard };
  })());
  /** Windows may not let what is sent from the address of its network card arrive at 127.0.0.1. */
  const unheard = ({ udp: count }) => process.platform === 'win32' && count === 0 && 'not measured: on this Windows not even a window without the protections is heard at 127.0.0.1';

  test('the keys of its connections are written nowhere, whatever it was started with', async () => {
    assert.equal(await s.app.evaluate(() => process.env.SSLKEYLOGFILE), undefined);
    assert.equal(existsSync(path.join(s.home, 'keys.txt')), false);
  });

  test('the page can show no box that looks like one of the system', async () => {
    // Playwright hears of each box, also when none is there: only one that is there can be closed.
    const closed = [];
    const close = (box) => { closed.push(box.dismiss().then(() => 'was there', () => 'was not there')); };
    s.page.on('dialog', close);
    assert.equal(await s.script("alert('Approve?'); confirm('Approve?')"), false);
    s.page.off('dialog', close);
    assert.ok(!(await Promise.all(closed)).includes('was there'));
  });

  test('a call made by the page reaches nobody', async (t) => {
    // Elsewhere the control comes after this one, so that nothing of it can still arrive here.
    if (process.platform === 'win32') {
      const why = unheard(await unprotected());
      if (why) return t.skip(why);
      Object.assign(heard, { udp: 0, tcp: 0 });
    }
    assert.equal(await s.script(CALL(ports)), true);
    assert.deepEqual(heard, { udp: 0, tcp: 0 });
    return undefined;
  });

  test('the same call from a window without the protections is heard, so the test above can fail', async (t) => {
    const without = await unprotected();
    const why = unheard(without);
    if (why) return t.skip(why);
    assert.ok(without.udp > 0, JSON.stringify(without));
    // The rule about names is for the whole app: without it this window is heard over TCP too.
    assert.equal(without.tcp, 0);
    return undefined;
  });

  test('a window that asks to be outside the sandbox is inside it all the same', { skip: process.platform === 'linux' && 'the system does not say it there' }, async () => {
    const sandboxed = await s.app.evaluate(async ({ app, BrowserWindow }) => {
      const other = new BrowserWindow({ show: false, webPreferences: { sandbox: false, partition: 'other' } });
      await other.loadURL('data:text/html,y');
      const pid = other.webContents.getOSProcessId();
      const { sandboxed: inside } = app.getAppMetrics().find((one) => one.pid === pid);
      other.destroy();
      return inside;
    });
    assert.equal(sandboxed, true);
  });

  test('even without its filter the session goes nowhere, and no name is looked up', async () => {
    const before = heard.tcp;
    const seen = await s.app.evaluate(async ({ session }, port) => {
      const own = session.defaultSession;
      const proxy = await own.resolveProxy(`http://127.0.0.1:${port}/`);
      const name = await own.resolveHost('example.com').then(() => 'found', (error) => error.message);
      own.webRequest.onBeforeRequest(null);
      const reached = await own.fetch(`http://127.0.0.1:${port}/`).then(() => 'reached', () => 'blocked');
      return { proxy, name, reached };
    }, ports.tcp);
    assert.deepEqual([seen.proxy, seen.reached, heard.tcp], ['PROXY 127.0.0.1:9', 'blocked', before]);
    assert.match(seen.name, /ERR_NAME_NOT_RESOLVED/);
  });
});
