/**
 * Starting a tool of the project from a check script. Node standard library only.
 *
 *   onPath(name)                  the file of a program on PATH, from an absolute entry outside the repository; or null.
 *   fromPackages(dir, name, bin)  { file } of the command of a package in node_modules, here or above; or { why }.
 *   start(command, args, { env }) { code, stdout, stderr }, or { problem } when it did not end by itself.
 *   inTemp(work)                  work(folder) with a new temporary folder, removed afterwards.
 *   reportIn(stdout, isIt)       the last line that is a JSON object of the wanted kind; or null. Code of the project may print before it.
 *   reasonOf(run)                 the line of a failed run that says why, with the next one when it ends in a colon.
 *   relative(file)                a path the tool printed, from the current folder.
 *   notOnPath(name)               the reason to give when it is missing.
 *
 * There is no shell and no install. The kernel gives the variables that keep a program from fetching, the time that
 * is left and the top of the repository (emberdoor-core/lib/stack-packs/run.mjs).
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { readJson, upwards } from '../node-typescript/project.mjs';

const MAX_OUTPUT = 64 * 1024 * 1024;
const COLOUR = /\u001b\[[0-9;]*m/g;
const deadline = Date.now() + (Number(process.env.EMBERDOOR_TOOL_TIMEOUT_MS) || 55_000);

const isFile = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } };
const within = (dir, file) => { const rel = path.relative(dir, file); return !rel.startsWith('..') && !path.isAbsolute(rel); };

export function onPath(name) {
  const top = process.env.EMBERDOOR_TOOL_TOP || process.cwd();
  const dirs = (process.env.PATH ?? process.env.Path ?? '').split(path.delimiter).filter((d) => path.isAbsolute(d) && !within(top, d));
  return dirs.map((d) => path.join(d, process.platform === 'win32' ? `${name}.exe` : name)).find(isFile) ?? null;
}

export function fromPackages(dir, name, bin = name) {
  const home = upwards(dir).map((d) => path.join(d, 'node_modules', ...name.split('/'))).find((d) => isFile(path.join(d, 'package.json')));
  if (!home) return { why: `${name} is not in node_modules: install the packages of the project, then run this again` };
  const real = fs.realpathSync(home);
  const { bin: named } = readJson(path.join(real, 'package.json')).doc ?? {};
  const entry = typeof named === 'string' ? named : named?.[bin];
  const file = typeof entry === 'string' ? path.resolve(real, entry) : null;
  return file && within(real, file) && isFile(file) ? { file } : { why: `${name} has no command named ${bin}` };
}

export const notOnPath = (name) => `${name} is not on PATH${process.platform === 'win32' ? ` as ${name}.exe, the only form that is started without a shell` : ''}`;

export function start(command, args, { env = {} } = {}) {
  const timeout = Math.max(1, deadline - Date.now());
  const run = spawnSync(command, args, { env: { ...process.env, ...env }, encoding: 'utf8', timeout, maxBuffer: MAX_OUTPUT, windowsHide: true, input: '' });
  if (run.error?.code === 'ETIMEDOUT') return { problem: 'it did not finish in the time it had: give it more with --timeout' };
  if (run.error) return { problem: run.error.code === 'ENOBUFS' ? 'it printed more than can be read' : `it could not be started (${run.error.code})` };
  if (!Number.isInteger(run.status)) return { problem: `it was ended by ${run.signal ?? 'a signal'}` };
  return { code: run.status, stdout: run.stdout.replace(COLOUR, ''), stderr: run.stderr.replace(COLOUR, '') };
}

export function inTemp(work) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stack-tool-'));
  try { return work(dir); } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); }
}

export function reportIn(stdout, isIt) {
  for (const line of stdout.split(/\r?\n/).reverse()) {
    try { const doc = JSON.parse(line); if (doc && isIt(doc)) return doc; } catch { /* a line of something else */ }
  }
  return null;
}

export function reasonOf({ code, stdout, stderr }) {
  const lines = `${stderr}\n${stdout}`.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const at = lines.findIndex((l) => /\berror\b|\bcannot\b|\bcould not\b|\bnot found\b|\bno \w+ found\b|\bno required\b|\bmissing\b|\binvalid\b|\bunexpected\b|\bexception\b/i.test(l));
  const line = at < 0 ? lines.at(-1) : lines[at].endsWith(':') && lines[at + 1] ? `${lines[at]} ${lines[at + 1]}` : lines[at];
  return `exit ${code}${line ? `: ${line.slice(0, 300)}` : ''}`;
}

export function relative(file) {
  if (!path.isAbsolute(file)) return file.split(path.sep).join('/');
  const here = process.cwd();
  const base = [here, fs.realpathSync(here)].find((d) => within(d, file)) ?? here;
  return path.relative(base, file).split(path.sep).join('/');
}
