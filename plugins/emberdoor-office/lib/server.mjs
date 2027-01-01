/**
 * The local server of the page and of the mockups. Node standard library only.
 *
 * It listens on 127.0.0.1 and on nothing else, and refuses to start on another address. Every address of it
 * begins with a key made for this run, so a page of another site or another program cannot guess one. A
 * request is answered only when its Host is this server and its Origin, when it has one, is this server too.
 * It can be asked to show and never to act: every route of the office is a GET.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import http from 'node:http';

export const LOOPBACK = '127.0.0.1';
const POLICY = "default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";
const MOST_BODY = 4096;

const HEADERS = {
  'Content-Security-Policy': POLICY, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin',
};

const same = (one, other) => { const [a, b] = [Buffer.from(one), Buffer.from(other)]; return a.length === b.length && timingSafeEqual(a, b); };

/** Why a request is refused, or null. */
export function refusal({ method, url, headers }, { key, port, methods }) {
  const hosts = [`${LOOPBACK}:${port}`, `localhost:${port}`];
  if (!hosts.includes(headers.host ?? '')) return 'host';
  if (headers.origin !== undefined && !hosts.some((h) => headers.origin === `http://${h}`)) return 'origin';
  if (!['same-origin', 'none', undefined].includes(headers['sec-fetch-site'])) return 'origin';
  if (!same(url.split('/')[1] ?? '', key)) return 'key';
  return methods.includes(method) ? null : 'method';
}

export async function bodyOf(request) {
  const parts = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > MOST_BODY) throw new Error('too long');
    parts.push(part);
  }
  return Buffer.concat(parts).toString('utf8');
}

/**
 * `route({ path, request, response, send })` answers one request or returns false. Resolves to
 * `{ url, port, close, streams }`; rejects with the error of `listen` when the port is taken.
 */
export function startServer({ route, host = LOOPBACK, port = 0, idleMs = 600_000, methods = ['GET'], onStop = () => {}, watch = () => null, watchMs = 2000 }) {
  if (host !== LOOPBACK) return Promise.reject(Object.assign(new Error(`This server listens on ${LOOPBACK} only.`), { code: 'NOT_LOOPBACK' }));
  const key = randomBytes(24).toString('base64url');
  const streams = new Set();
  let used = Date.now();
  let over = null;

  const send = (response, status, type, body, more = {}) => { response.writeHead(status, { ...HEADERS, 'Content-Type': type, ...more }); response.end(body); };
  const server = http.createServer(async (request, response) => {
    const refused = refusal(request, { key, port: server.address()?.port, methods });
    if (refused) return send(response, refused === 'method' ? 405 : 403, 'text/plain; charset=utf-8', refused === 'method' ? 'This page can only be read.\n' : 'Refused: use the whole address that was printed when the office was opened.\n');
    used = Date.now();
    try {
      const path = request.url.slice(key.length + 1).split('?')[0];
      if ((await route({ path, request, response, send: (...a) => send(response, ...a) })) === false) send(response, 404, 'text/plain; charset=utf-8', 'There is nothing here.\n');
    } catch {
      if (!response.headersSent) send(response, 500, 'text/plain; charset=utf-8', 'This could not be shown.\n');
      else response.end();
    }
    return undefined;
  });
  server.requestTimeout = 10_000;

  const stop = (why) => over ??= new Promise((resolve) => {
    clearInterval(timer);
    for (const stream of streams) stream.end();
    server.close(() => { onStop(why); resolve(why); });
    server.closeAllConnections();
  });
  const timer = setInterval(() => {
    if (streams.size > 0) used = Date.now();
    const why = watch() ?? (Date.now() - used >= idleMs ? 'nobody was looking' : null);
    if (why) stop(why);
  }, Math.min(watchMs, idleMs));

  return new Promise((resolve, reject) => {
    server.once('error', (e) => { clearInterval(timer); reject(e); });
    server.listen({ host, port, exclusive: true }, () => {
      const at = server.address();
      resolve({ url: `http://${LOOPBACK}:${at.port}/${key}/`, port: at.port, address: at.address, close: stop, streams });
    });
  });
}

/** Opens a stream of events (SSE) for one reader and returns the way to write to it. */
export function openStream(response, streams) {
  response.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream' });
  response.write('retry: 2000\n\n');
  streams.add(response);
  response.on('close', () => streams.delete(response));
  return (name, data) => response.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
}
