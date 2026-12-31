/** Helpers for the tests of the server: requests with the headers a test chooses, and the lines of a stream. */
import http from 'node:http';
import { liveRoute } from '../lib/live.mjs';
import { startServer } from '../lib/server.mjs';

export async function open(t, { data, project = null, inventory, ...more }) {
  const server = await startServer({ route: liveRoute({ data, project, inventory, everyMs: 20, projectEveryMs: 50, streams: () => server.streams }), ...more });
  t.after(() => server.close('the test is over'));
  return server;
}
/** `fetch` does not let a caller choose Host or Origin, so this speaks plain HTTP. */
export const ask = (server, path = '', { method = 'GET', headers = {}, key = server.url.split('/')[3], body } = {}) => new Promise((resolve, reject) => {
  const request = http.request({ host: '127.0.0.1', port: server.port, path: `/${key}/${path}`, method, headers }, (response) => {
    let text = '';
    response.setEncoding('utf8');
    response.on('data', (d) => { text += d; });
    response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, text }));
  });
  request.on('error', reject);
  request.end(body);
});
/** Hears the stream until `enough(messages)` is true. */
export const hear = (server, enough, act = () => {}) => new Promise((resolve, reject) => {
  const messages = [];
  const request = http.get(`${server.url}events`, (response) => {
    let rest = '';
    response.setEncoding('utf8');
    response.on('data', (d) => {
      const parts = (rest + d).split('\n\n');
      rest = parts.pop();
      for (const part of parts.filter((p) => p.startsWith('event:'))) messages.push({ name: part.split('\n')[0].slice(7), data: JSON.parse(part.split('\n')[1].slice(6)), at: Date.now() });
      act(messages);
      if (enough(messages)) { request.destroy(); resolve(messages); }
    });
  });
  request.on('error', (e) => { if (!enough(messages)) reject(e); });
  setTimeout(() => { request.destroy(); reject(new Error(`not heard: ${JSON.stringify(messages.map((m) => m.name))}`)); }, 10_000).unref();
});
