import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RECORDER = path.join(PLUGIN, 'hooks', 'record.mjs');
export const READER = path.join(PLUGIN, 'scripts', 'office-record.mjs');
export const START = Date.parse('2026-12-24T09:00:00.000Z');
export const at = (seconds) => new Date(START + seconds * 1000).toISOString();

/** A data folder of its own for each test, removed at the end. */
export function dataFolder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'office-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
export const recordOf = (dir) => path.join(dir, 'events.jsonl');
export const linesOf = (file) => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

const environment = (dir, more) => {
  const { CLAUDE_PLUGIN_DATA: _data, CLAUDE_PROJECT_DIR: _project, ...rest } = process.env;
  return { ...rest, ...(dir ? { CLAUDE_PLUGIN_DATA: dir } : {}), ...more };
};
/** The hook as Claude Code starts it: a process, with its input on stdin. */
export const hook = (dir, payload, more = {}) => spawnSync(process.execPath, [RECORDER], {
  input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8', env: environment(dir, more), timeout: 30_000,
});
export const hookAsync = (dir, payload) => new Promise((resolve) => {
  const child = spawn(process.execPath, [RECORDER], { env: environment(dir), stdio: ['pipe', 'ignore', 'ignore'] });
  child.on('close', resolve);
  child.stdin.end(JSON.stringify(payload));
});
export const reader = (...args) => spawnSync(process.execPath, [READER, ...args], { encoding: 'utf8', env: environment(null), timeout: 30_000 });
export const payload = (event, more = {}) => ({ session_id: 's-1', transcript_path: '/home/nobody/t.jsonl', cwd: '/home/nobody/work', permission_mode: 'default', hook_event_name: event, ...more });
