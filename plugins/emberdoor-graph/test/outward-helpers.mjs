/** A person who answers, a home folder of their own, and a server on this machine reached through the seam. */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { run } from '../lib/cli.mjs';
import { write } from './helpers.mjs';

export const none = path.join(os.tmpdir(), 'no-managed-settings-here.json');
export const person = (yes = true) => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graph-person-')));
  const asked = [];
  return { asked, home, seam: { home, env: {}, terminal: true, managedFile: none, isPublic: () => true, ask: async (q) => { asked.push(q); return yes ? { yes } : { yes, why: 'the test said no' }; } } };
};
export async function more(root, seam, command, ...args) {
  const out = [];
  const code = await run([command, '--root', root, ...args], { out: (s) => out.push(s), seam });
  return { code, text: out.join('\n') };
}
export const settings = (root, name, graph, extra = {}) => write(root, `.emberdoor/${name}.json`, JSON.stringify({ graph, ...extra }));
export const turnOn = (root, id, value, extra = {}) => settings(root, 'config.local', { outward: { [id]: { on: true, ...value } }, ...extra });
/** The person lets documents from outside into git and the graph (lib/sources.mjs). */
export const LET_IN = { sources: 'tracked' };

/** `{ origin, seen, close }`; `answer(req, res, body)` writes the answer. */
export async function server(answer) {
  const seen = [];
  const s = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => { seen.push({ method: req.method, url: req.url, headers: req.headers, body }); answer(req, res, body); });
  });
  await new Promise((done) => { s.listen(0, '127.0.0.1', done); });
  return { origin: `http://127.0.0.1:${s.address().port}`, port: s.address().port, seen, close: () => { s.closeAllConnections(); s.close(); } };
}
