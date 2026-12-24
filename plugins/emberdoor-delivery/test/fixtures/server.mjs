/**
 * A recording server: it answers from a table and keeps every request, so a test can say which calls
 * were made and that no credential was printed. Loopback only.
 *
 *   const s = await recordingServer({ 'GET /repos/a/b': { status: 200, json: {...} } })
 *   the table may be a function of the key, for answers that change with the state of a test
 *   an answer is an object, a list (one per request, the last one repeats) or a function (call, n) => object
 *   { status, json | text, headers, hang }     hang: never answers
 */
import http from 'node:http';

export async function recordingServer(routes = {}) {
  const calls = [];
  const counts = new Map();
  const sockets = new Set();
  const server = http.createServer((req, res) => {
    const key = `${req.method} ${req.url}`;
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const n = counts.get(key) ?? 0;
      counts.set(key, n + 1);
      calls.push({ method: req.method, path: req.url, authorization: req.headers.authorization ?? null, body: Buffer.concat(chunks).toString('utf8') });
      const route = (typeof routes === 'function' ? routes(key) : routes[key]) ?? { status: 404, json: { message: 'Not Found' } };
      const answer = typeof route === 'function' ? route(calls.at(-1), n) : Array.isArray(route) ? route[Math.min(n, route.length - 1)] : route;
      if (answer.hang) return;
      res.writeHead(answer.status ?? 200, { 'content-type': 'application/json', ...answer.headers });
      res.end(answer.text ?? JSON.stringify(answer.json ?? null));
    });
  });
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    calls,
    routes,
    close: () => new Promise((resolve) => { for (const s of sockets) s.destroy(); server.close(resolve); }),
  };
}

/** A clock that only moves when something sleeps, so no test waits. */
export function fakeTime(start = Date.parse('2026-12-24T10:00:00Z')) {
  const slept = [];
  let t = start;
  return { slept, now: () => t, advance: (ms) => { t += ms; }, sleep: async (ms) => { slept.push(ms); t += ms; } };
}
