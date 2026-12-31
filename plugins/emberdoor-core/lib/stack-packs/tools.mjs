/**
 * Running a static tool the project already has (ROADMAP M104). Node standard library only.
 *
 *   locateTool(tool, { at, top, env })    { command, args } to spawn, or { why } when it is not there.
 *   readOutput(output, text)              { messages, looked, stopped, problem } from what a tool printed.
 *   runTool(tool, { at, top, env, timeoutMs })   { status, why?, messages, command }.
 *
 * NOTHING IS DOWNLOADED. An npm-package tool is looked for in node_modules, from the project directory up
 * to the top of its repository, and run with this node. A program on PATH is taken only from an absolute
 * PATH entry outside the repository. There is no npx, no install and no shell. Programs that fetch or write a
 * lockfile by themselves are told not to (NOTHING_FETCHED).
 *
 * A TOOL IS NOT TRUSTED TO HAVE WORKED. "clean" needs an exit code the pack calls clean AND proof that it
 * looked at a file. A code the pack does not name, output that cannot be read, a severity the pack does not
 * know, "findings" with none understood, or fewer messages than the tool counted is could-not-measure. What was
 * understood is still returned.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

import { clean } from '../eol/files.mjs';

export const TOOL_TIMEOUT_MS = 300_000;
const MAX_OUTPUT = 64 * 1024 * 1024;
const UNKNOWN = 'could-not-measure';
/**
 * Each read on 2026-12-31: doc.rust-lang.org/cargo/reference/config.html, rust-lang.github.io/rustup/environment-variables.html,
 * go.dev/ref/mod, go.dev/doc/toolchain. BUNDLE_FROZEN was tried: without it `bundle exec` writes a missing Gemfile.lock.
 */
export const NOTHING_FETCHED = Object.freeze({ CARGO_NET_OFFLINE: 'true', RUSTUP_AUTO_INSTALL: '0', GOPROXY: 'off', GOTOOLCHAIN: 'local', BUNDLE_FROZEN: 'true' });
const COLOUR = /\u001b\[[0-9;]*m/g;

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const inside = (dir, file) => { const rel = path.relative(dir, file); return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel); };

/** `at` and every directory above it, up to and with `top`. */
export function upwards(at, top) {
  const out = [at];
  while (out[out.length - 1] !== top && path.dirname(out[out.length - 1]) !== out[out.length - 1]) out.push(path.dirname(out[out.length - 1]));
  return out[out.length - 1] === top ? out : [at];
}

function packageEntry(dir, tool) {
  let bin;
  try { bin = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).bin; } catch { return { why: `the package.json of ${tool.name} cannot be read` }; }
  const name = tool.bin ?? tool.name.split('/').pop();
  const rel = typeof bin === 'string' ? bin : bin?.[name];
  if (typeof rel !== 'string') return { why: `${tool.name} has no command named ${name}` };
  const file = path.resolve(dir, rel);
  return inside(dir, file) && isFile(file) ? { file } : { why: `the command of ${tool.name} is not in the package` };
}

function fromNodeModules(tool, { at, top }) {
  const dirs = upwards(at, top).map((d) => path.join(d, 'node_modules', ...tool.name.split('/')));
  const dir = dirs.find((d) => isFile(path.join(d, 'package.json')));
  if (!dir) return { why: `${tool.name} is not in node_modules: install the project's own packages, then run this again` };
  const { file, why } = packageEntry(fs.realpathSync(dir), tool);
  return file ? { command: process.execPath, args: [file] } : { why };
}

function fromPath(tool, { top, env }) {
  const names = process.platform === 'win32' ? [`${tool.name}.exe`] : [tool.name];
  const dirs = (env.PATH ?? env.Path ?? '').split(path.delimiter).filter((d) => path.isAbsolute(d) && d !== top && !inside(top, d));
  const file = dirs.flatMap((d) => names.map((n) => path.join(d, n))).find(isFile);
  return file ? { command: file, args: [] } : { why: `${tool.name} is not on PATH` };
}

export function locateTool(tool, { at, top = at, env = process.env }) {
  return tool.from === 'npm-package' ? fromNodeModules(tool, { at, top }) : fromPath(tool, { top, env });
}

/* -------------------------------------------------------------- output */

const severityOf = (output, said) => (output.severities.find((s) => s.said === String(said)) ?? output.severities.find((s) => s.said === '*'))?.severity ?? null;

function message(output, { file, line, code, text, said }) {
  const number = Number(line);
  return {
    ...(typeof file === 'string' && file ? { file } : {}), ...(Number.isInteger(number) && number > 0 ? { line: number } : {}),
    ...(code ? { code: String(code) } : {}), text: String(text), severity: severityOf(output, said ?? '*'), said: String(said ?? ''),
  };
}

function readLines(output, text) {
  const [found, looked, stopped] = [output.pattern, output.looked, output.stopped].map((p) => (p ? new RegExp(p) : null));
  const out = { messages: [], looked: 0, stopped: null };
  for (const line of text.replace(COLOUR, '').split(/\r?\n/)) {
    const m = found.exec(line);
    if (m) out.messages.push(message(output, { ...m.groups, text: m.groups.message, said: m.groups.severity }));
    else if (stopped?.test(line)) out.stopped ??= line;
    else if (looked.test(line)) out.looked += 1;
  }
  return out;
}

/**
 * How many messages the tool says it has, where it is not the number that was read, else null. With `unit` a line counts one part of the
 * project, and a message can be in several: when the pattern has `less`, the repeated ones are taken away and
 * the rest is added up; when it has not, the largest count of each unit is what must be there at least.
 */
export function miscount(output, text, messages) {
  const lines = text.replace(COLOUR, '').split(/\r?\n/);
  for (const { pattern, said } of output.totals ?? []) {
    const re = new RegExp(pattern);
    const units = new Map();
    for (const { groups } of lines.map((l) => re.exec(l)).filter(Boolean)) {
      const count = Number(groups.count) - Number(groups.less ?? 0);
      const before = units.get(groups.unit) ?? 0;
      units.set(groups.unit, groups.unit === undefined || 'less' in groups ? before + count : Math.max(before, count));
    }
    const counted = [...units.values()].reduce((a, b) => a + b, 0);
    const read = messages.filter((m) => said === undefined || m.said === said).length;
    if (units.size && (units.has(undefined) ? read !== counted : read < counted)) return { counted, read };
  }
  return null;
}

function readJson(output, text) {
  let list;
  try { list = JSON.parse(text); } catch { return { messages: [], looked: 0, problem: 'its output is not JSON' }; }
  const { fields, each } = output;
  if (!Array.isArray(list) || list.some((f) => typeof f?.[fields.file] !== 'string' || !Array.isArray(f[each]))) {
    return { messages: [], looked: 0, problem: 'its JSON does not have the shape the pack describes' };
  }
  const messages = list.flatMap((f) => f[each].map((m) => message(output, {
    file: f[fields.file], line: m?.[fields.line], code: m?.[fields.code], text: m?.[fields.message] ?? '', said: m?.[fields.severity],
  })));
  return { messages, looked: list.length, stopped: null };
}

export function readOutput(output, text) {
  return output.format === 'json' ? readJson(output, text) : readLines(output, text);
}

/* ----------------------------------------------------------------- run */

function spawnTool(command, args, { cwd, env, timeoutMs }) {
  return new Promise((resolve) => {
    execFile(command, args, { cwd, env, timeout: timeoutMs, maxBuffer: MAX_OUTPUT, windowsHide: true, encoding: 'utf8', shell: false }, (error, stdout, stderr) => {
      resolve({ error, code: error ? error.code : 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

/** The line of a failure worth showing: the one that names an error, else the last that is not a stack frame. */
function reasonIn(...texts) {
  const lines = texts.flatMap((t) => t.replace(COLOUR, '').split(/\r?\n/)).map((l) => l.trim()).filter((l) => l && !/^at /.test(l));
  return lines.find((l) => /^\w*Error\b|\berror:|\bcannot\b|\bcould not\b|\bcouldn't\b/i.test(l)) ?? lines.pop();
}

function notEnded({ error, code, stdout, stderr }, tool, timeoutMs) {
  if (code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return 'it printed more than can be read';
  if (typeof code === 'string') return `it could not be started (${code})`;
  if (error?.killed) return `it did not finish within ${Math.round(timeoutMs / 1000)} seconds`;
  if (!Number.isInteger(code)) return `it was ended by ${error?.signal ?? 'a signal'}`;
  if ([...tool.exit.clean, ...tool.exit.findings].includes(code)) return null;
  const reason = reasonIn(stderr, stdout);
  return `it could not do its work (exit ${code})${reason ? `: ${reason}` : ''}`;
}

function doubt(tool, code, read) {
  if (read.problem) return read.problem;
  if (read.stopped) return `it stopped: ${read.stopped}`;
  const strange = read.messages.find((m) => m.severity === null);
  if (strange) return `it used a severity the pack does not know, "${strange.said}"`;
  if (read.miscount) return `it counted ${read.miscount.counted} and ${read.miscount.read} could be read, so what it found is not all here`;
  if (!read.messages.length && !tool.exit.clean.includes(code)) return `it reported findings (exit ${code}) and none could be read`;
  if (!read.messages.length && !read.looked) return 'it ran and looked at no file of the project, so its silence proves nothing';
  return null;
}

/** A tool may name a file from a folder above, as Cargo does from the top of the workspace: the nearest that has it. */
function placeOf(at, top, file) {
  if (path.isAbsolute(file)) return file;
  const home = upwards(at, top).find((d) => isFile(path.resolve(d, file)));
  return home && home !== at ? path.relative(at, path.resolve(home, file)).split(path.sep).join('/') : file;
}

const relativeTo = (at, file) => { const full = path.resolve(at, file); return inside(at, full) ? path.relative(at, full).split(path.sep).join('/') : file; };

/** The command as a person would type it. */
export const commandOf = (tool) => [tool.bin ?? tool.name, ...tool.args].join(' ');

export async function runTool(tool, { at, top = at, env = process.env, timeoutMs = TOOL_TIMEOUT_MS } = {}) {
  const shown = commandOf(tool);
  const place = locateTool(tool, { at, top, env });
  if (place.why) return { status: UNKNOWN, why: clean(place.why, 300), messages: [], command: shown };
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'stack-tool-'));
  try {
    const args = [...place.args, ...tool.args.map((a) => a.replaceAll('{temp}', temp))];
    const run = await spawnTool(place.command, args, { cwd: at, env: { ...env, ...NOTHING_FETCHED }, timeoutMs });
    const ended = notEnded(run, tool, timeoutMs);
    if (ended) return { status: UNKNOWN, why: clean(ended, 300), messages: [], command: shown };
    const stream = tool.output.stream ?? 'stdout';
    const read = readOutput(tool.output, run[stream]);
    if (tool.output.format === 'lines') {
      // Some tools print the findings on one stream, and on the other the files they read, a stop or their totals.
      const other = readOutput(tool.output, run[stream === 'stdout' ? 'stderr' : 'stdout']);
      read.looked += other.looked;
      read.stopped ??= other.stopped;
      read.miscount = miscount(tool.output, `${run.stdout}\n${run.stderr}`, read.messages);
    }
    // On macOS the temporary and home folders are links: a tool prints the real path of the project.
    const real = fs.realpathSync(at);
    const messages = read.messages.filter((m) => m.severity !== null)
      .map((m) => (m.file ? { ...m, file: placeOf(at, top, relativeTo(real, relativeTo(at, m.file))) } : m));
    const why = doubt(tool, run.code, read);
    if (why) return { status: UNKNOWN, why: clean(why, 300), messages, command: shown };
    return { status: messages.length ? 'findings' : 'clean', messages, command: shown };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
