// A hidden, muted browser on the built site, for the tests of the film player. The server answers ranges,
// without which a video cannot be moved in, and writes down what was asked of film/.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launch } from '../../../plugins/emberdoor-dev/skills/check-rendered-page/scripts/browser.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.vtt': 'text/vtt', '.json': 'application/json', '.woff2': 'font/woff2' };

function serve(root, asked, gone) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url.startsWith('/film/')) asked.push(url);
    const name = path.join(root, path.normalize(url));
    const file = fs.existsSync(name) && fs.statSync(name).isDirectory() ? path.join(name, 'index.html') : name;
    if (!fs.existsSync(file) || gone.has(url)) return res.writeHead(404).end();
    const { size } = fs.statSync(file);
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const from = range ? Number(range[1]) : 0;
    const to = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(range ? 206 : 200, {
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'accept-ranges': 'bytes', 'content-length': to - from + 1,
      ...(range && { 'content-range': `bytes ${from}-${to}/${size}` }),
    });
    return fs.createReadStream(file, { start: from, end: to }).pipe(res);
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

const KEYS = { ' ': ['Space', 32, ' '], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], Home: ['Home', 36], End: ['End', 35], Tab: ['Tab', 9], Enter: ['Enter', 13, '\r'] };

export async function openSite(dist, browser) {
  const asked = [];
  const gone = new Set();
  const server = await serve(dist, asked, gone);
  const running = await launch(browser);
  const { client } = running;
  const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => client.send(method, params, sessionId);
  await send('Page.enable');

  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  /** Waits for a condition of the page, and fails naming it. */
  const until = async (expression, ms = 10_000) => {
    const end = Date.now() + ms;
    while (!(await run(expression))) {
      if (Date.now() > end) throw new Error(`never true: ${expression}`);
      await new Promise((done) => setTimeout(done, 50));
    }
  };
  const size = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 1100 });
  const go = async (page) => {
    let off;
    const loaded = new Promise((done) => { off = client.on((m) => m.method === 'Page.loadEventFired' && m.sessionId === sessionId && done()); });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}${page}` });
    await loaded;
    off();
  };
  /** A real click of the mouse, so that the browser takes it for a person's. */
  const click = async (selector) => {
    const { x, y } = await run(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  };
  const press = async (key) => {
    const [code, vk, text] = KEYS[key] ?? [/\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`, key.toUpperCase().charCodeAt(0), key];
    await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, text });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
  };
  const close = async () => {
    await running.close();
    server.closeAllConnections();
    server.close();
  };
  return { asked, gone, send, run, until, size, go, click, press, close };
}
