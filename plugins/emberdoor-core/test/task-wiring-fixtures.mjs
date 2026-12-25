/** The server, the gates and the reader of a task, run as processes with and without the order of the app (slice K5). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { spawn, spawnSync } from './bounded-spawn.mjs';
import { ENV, placeIn } from './task-trace-fixtures.mjs';

const CORE = fileURLToPath(new URL('..', import.meta.url));
export const ORDER = 'EMBERDOOR_TASK_ORDER';
/** What stands in .mcp.json, when whoever starts the server does not fill it in. */
export const AS_IT_STANDS = '${EMBERDOOR_TASK_ORDER:-}';
export const TOKEN = `ghp_${'a1B2'.repeat(9)}`;

export const orderFor = (folder, over = {}) => JSON.stringify({ v: 1, task: 'PRE-70', run: 'run-1', folder, ...over });
const envWith = (order, more = {}) => ({
  ...Object.fromEntries(Object.entries(ENV).filter(([k]) => !/^(?:EMBERDOOR_|CLAUDE_)/.test(k))),
  ...(order === undefined ? {} : { [ORDER]: order }), ...more,
});

/** One hook run on `input`: what it printed on both channels and how it ended. */
export function hook(name, cwd, input, order, more) {
  const r = spawnSync(process.execPath, [path.join(CORE, 'hooks', `${name}.mjs`)], {
    input: JSON.stringify({ cwd, session_id: 'sess-1', hook_event_name: 'PreToolUse', ...input }), encoding: 'utf8', cwd, env: envWith(order, more),
  });
  return { status: r.status, out: r.stdout, err: r.stderr };
}

/** One session of the server at `root`: the results of `requests`, in their order. */
export function session(root, requests, order) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(CORE, 'mcp', 'server.mjs')], { cwd: root, env: envWith(order, { EMBERDOOR_PROJECT_DIR: root }) });
    let [out, err] = ['', ''];
    child.stdout.on('data', (d) => {
      out += d;
      if (out.split('\n').length > requests.length) child.stdin.end();
    });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', () => {
      if (err) reject(new Error(err));
      else resolve(out.trim().split('\n').map((line) => JSON.parse(line)));
    });
    child.stdin.write(requests.map((r, id) => `${JSON.stringify({ jsonrpc: '2.0', id, ...r })}\n`).join(''));
  });
}
const callOf = ([name, args]) => ({ method: 'tools/call', params: { name, arguments: args } });
/** The answers of the tools: `{ text, failed }` for each call. */
export async function tools(root, calls, order) {
  const answers = await session(root, calls.map(callOf), order);
  return answers.map(({ result }) => ({ text: result.content[0].text, failed: result.isError === true }));
}

/** The program that reads a task: its answer, its code, and what it printed beside it. */
export function readerProgram(input, args = []) {
  const r = spawnSync(process.execPath, [path.join(CORE, 'scripts', 'task-trace.mjs'), ...args], {
    input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8', env: envWith(),
  });
  return { code: r.status, err: r.stderr, answer: JSON.parse(r.stdout) };
}

/** Every file below `dir` but the event log and git's own: name to text. */
export function filesIn(dir, without = /(?:^|\/)(?:\.git|metrics)(?:\/|$)/) {
  const names = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() || e.isSymbolicLink())
    .map((e) => path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join('/')).filter((n) => !without.test(n)).sort();
  return Object.fromEntries(names.map((n) => [n, fs.lstatSync(path.join(dir, n)).isFile() ? fs.readFileSync(path.join(dir, n), 'utf8') : 'a link']));
}
/** The events of a project without what changes from run to run. */
export function eventsOf(root) {
  const file = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map(({ kind, gate, tool, schema, items, bytes }) => ({ kind, gate, tool, schema, items, bytes }));
}
/** The lines of stops.jsonl of a task, as `gate what`. */
export function stopsOf(root, key = 'PRE-70') {
  const file = path.join(placeIn(root, key), 'stops.jsonl');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((s) => `${s.gate} ${s.what}`) : [];
}
