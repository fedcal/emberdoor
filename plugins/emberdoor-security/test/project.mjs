/** A throwaway project for the tests of this plugin: files in, folder out, removed at the end. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';

const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

/** `files` is { path: text, bytes or an object written as JSON }; `registers` is { id: rows }. */
export function project(files = {}, registers = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-security-')));
  made.push(root);
  const rows = Object.entries(registers).map(([id, list]) => [`.emberdoor/registers/${id}.json`, { register: id, rows: list }]);
  for (const [rel, body] of [...Object.entries(files), ...rows]) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  }
  return root;
}

/** Run a check in this process and read its answer. */
export async function answer(run, argv, { now, json = true, env } = {}) {
  let text = '';
  const code = await run([...argv, ...(json ? ['--json'] : [])], { ...(now ? { now } : {}), ...(env ? { env } : {}), out: (s) => { text += `${s}\n`; } });
  return { code, text, ...(json && text.startsWith('{') ? { report: JSON.parse(text) } : {}) };
}
export const rulesOf = (r) => [...new Set(r.report.findings.map((f) => f.rule))].sort();
