// How long the lines of a built page are and which sizes its footer uses, measured in a hidden browser
// already on the machine, and which names on the home page lie over other text. Used by site/test/reading.test.mjs
// and stage-labels.test.mjs.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launch } from '../../../plugins/emberdoor-dev/skills/check-rendered-page/scripts/browser.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

async function serve(root) {
  const server = http.createServer((req, res) => {
    const name = path.join(root, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    const file = fs.existsSync(name) && fs.statSync(name).isDirectory() ? path.join(name, 'index.html') : name;
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    return fs.createReadStream(file).pipe(res);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return server;
}

// Runs in the page. A line is what shares a row inside one block; tables and code keep their own width.
const READ = `(async () => {
  await document.fonts.ready;
  const blocks = new Map();
  const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const holder = node.parentElement;
    if (holder.closest('table, pre, svg, script, style, h1, h2, h3, h4, h5, h6, .sr-only')) continue;
    if (!node.data.trim() || !holder.checkVisibility({ visibilityProperty: true })) continue;
    let block = holder;
    while (getComputedStyle(block).display === 'inline') block = block.parentElement;
    const lines = blocks.get(block) ?? [];
    blocks.set(block, lines);
    for (let i = 0; i < node.data.length; i += 1) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const box = range.getBoundingClientRect();
      if (!box.width) continue;
      const middle = box.top + box.height / 2;
      let line = lines.find((l) => Math.abs(l.middle - middle) < box.height / 2);
      if (!line) lines.push(line = { middle, text: '' });
      line.text += /\\s/.test(node.data[i]) ? ' ' : node.data[i];
    }
  }
  const long = [];
  let longest = 0;
  for (const [block, lines] of blocks) for (const { text } of lines) {
    const length = text.trim().length;
    longest = Math.max(longest, length);
    if (length > 80) long.push({ length, tag: block.tagName.toLowerCase(), cls: block.className, text: text.trim().slice(0, 60), w: Math.round(block.getBoundingClientRect().width), fs: getComputedStyle(block).fontSize, path: [block, block.parentElement, block.parentElement.parentElement].map((e) => e.tagName + '.' + String(e.className).split(' ')[0]).join(' < ') });
  }
  const footer = [...document.querySelectorAll('.emberdoor-footer, .emberdoor-footer *')]
    .filter((e) => e.checkVisibility() && [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()));
  const names = [...document.querySelectorAll('[data-department]')].map((e) => ({ name: e.textContent.trim(), box: e.getBoundingClientRect() }));
  const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
  const rows = [...document.querySelectorAll('.group li')].map((li) => [li.firstElementChild, li.querySelector('.group__ships')]);
  // The letters, not the box: a long name sticks out of its box.
  const letters = (e) => { range.selectNodeContents(e); return [...range.getClientRects()]; };
  return {
    names: names.length,
    meeting: [
      ...names.flatMap((a, i) => names.slice(i + 1).filter((b) => over(a.box, b.box)).map((b) => a.name + ' and ' + b.name)),
      ...rows.filter(([a, b]) => letters(a).some((r) => over(r, b.getBoundingClientRect()))).map(([a]) => a.textContent.trim() + ' and its status'),
    ],
    longest,
    long,
    footerSizes: [...new Set(footer.map((e) => parseFloat(getComputedStyle(e).fontSize)))].sort((a, b) => a - b),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
})()`;

/** Opens each page of the build at each width and returns `[{ page, width, names, meeting, longest, long, footerSizes, overflow }]`. */
export async function measurePages(dist, browser, pages, widths) {
  const server = await serve(dist);
  const running = await launch(browser);
  try {
    const { client } = running;
    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => client.send(method, params, sessionId);
    await send('Page.enable');
    const out = [];
    for (const width of widths) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 1100 });
      for (const page of pages) {
        let off;
        const loaded = new Promise((done) => { off = client.on((m) => m.method === 'Page.loadEventFired' && m.sessionId === sessionId && done()); });
        const { errorText } = await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}${page}` });
        if (errorText) throw new Error(`${page}: ${errorText}`);
        await loaded;
        off();
        const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: READ, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(`${page}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
        out.push({ page, width, ...result.value });
      }
    }
    return out;
  } finally {
    await running.close();
    server.closeAllConnections();
    server.close();
  }
}
