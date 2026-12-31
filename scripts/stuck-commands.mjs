#!/usr/bin/env node
/**
 * Report the processes of this repository that nobody waits for any more, or that do nothing.
 *
 *   node scripts/stuck-commands.mjs [--minutes <n>] [--ignore <pattern>] [--state <file>]
 *
 * It only reports: it never stops anything. "Of this repository" means that the process works in one of
 * its worktrees, or names one in its command.
 *
 *   orphan          its parent is gone, for a minute or more: the shell that wanted the result has ended
 *   perhaps stuck   with everything under it, it used less than 1% of a processor for `--minutes` (5)
 *   only repeating  the same, for an hour, while it starts again and again programs that it had already started:
 *                   a retry that never succeeds, or a loop that is meant to last. A program with other arguments
 *                   each time (a build, or a retry that writes the time in its request) is taken for work
 *
 * Commands are named by program and script. Their arguments, which may hold a secret, are never shown.
 *
 * One look cannot tell "idle now" from "idle for five minutes", so each run leaves its numbers in the
 * state file (one per repository, in the temporary folder) and the next one compares. A command that is
 * old enough to be stuck and was never looked at before is "not judged yet". Looks more than 15 minutes apart
 * (three times `--minutes`, if that is more) are not compared: the computer may have been asleep.
 *
 *   0   measured, nothing found
 *   1   something found: one line for each, and the processes under it
 *   2   could not measure: the processes or their folders cannot be read, or something is not judged yet
 *
 * A watcher repeats it every minute or so and treats 2 that lasts as a failure of the watcher. What it
 * cannot see: a command that uses the processor for ever (scripts/heavy.sh has a time limit for that).
 * Programs that wait by trade are left out (waitsByTrade), and a shell loop around `sleep` is given an
 * hour too. A command that waits for the network is "perhaps stuck" too: read what it is before you stop it. Node standard library only; macOS and Linux.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startedDirectly } from './lib/entry.mjs';

const ORPHAN_AFTER = 60;
const ASLEEP_AFTER = 60 * 60;
const LEAST_SHARE = 0.01;
const MOST_KNOWN = 500;
const LEAST_SECONDS = 0.5;
const PATIENCE_MS = 20_000;
const LOOKS_APART = 15 * 60;
/** The assistant, editors, terminals, desktop apps and git's own helpers, by the program and not by a word of its arguments. */
const PROGRAMS = /^(claude|tmux|screen|login|sshd|caffeinate|code|vim?|nvim|emacs|tsserver|[\w-]*language-?server)$/;
const DESKTOP_APP = /^\/Applications\/|^\S*\.app\/Contents\/(?!MacOS\/Python)/;
const IDLE_SHELL = /^-?(\S*\/)?(ba|z|fi|da)?sh( -[il]+)?$/;
const GIT_HELPER = /^(\S*\/)?git .*\b(fsmonitor--daemon|for-each-ref|cat-file --batch)/;
/** A script that is a server of the assistant or of an editor: it waits for requests, and so do its own children. */
const SERVER = /(^|\/)(mcp\/[^/]+|[^/]*mcp-server[^/]*|[^/]+-mcp|[^/]*language-?server[^/]*)$/;
const INTERPRETER = /^(node|bun|deno|python[\d.]*|uv)$/i;
const base = (p) => p.slice(p.lastIndexOf('/') + 1);

/** What a server started belongs to it; the children of the other programs are looked at. */
function waitsByTrade(command) {
  const [program, first = ''] = command.split(/\s+/);
  if (INTERPRETER.test(base(program)) && SERVER.test(first)) return 'server';
  return PROGRAMS.test(base(program)) || DESKTOP_APP.test(command) || IDLE_SHELL.test(command) || GIT_HELPER.test(command) ? 'program' : null;
}

const WITH_SUBCOMMAND = /^(npm|npx|pnpm|yarn|bun|git|gh|docker|cargo|go|make|gradle|mvn|dotnet)$/;
const QUEUED = /^(\S*\/)?((ba|z|da)?sh (\S*\/)?)?heavy\.sh /;
const SCRIPT_FILE = /^[\w./@*+][\w./@*+-]*\.(mjs|cjs|js|ts|sh|py|rb|pl)$/;

/** The program and the script of a command, and an ellipsis for the rest. The same rules as short() in heavy.sh. */
export function nameOf(command) {
  const queued = QUEUED.exec(command);
  if (queued) return `heavy.sh: ${nameOf(command.slice(queued[0].length))}`;
  const [program, ...rest] = command.trim().split(/\s+/);
  const shown = [base(program)];
  if (WITH_SUBCOMMAND.test(shown[0]) && /^[a-z][a-z-]*$/.test(rest[0] ?? '')) {
    shown.push(rest[0]);
    if (rest[0] === 'run' && shown[0] !== 'docker' && /^[a-z][a-z0-9:_-]*$/.test(rest[1] ?? '')) shown.push(rest[1]);
  } else if (shown[0] === 'sleep' && /^[\d.]+$/.test(rest[0] ?? '')) shown.push(rest[0]);
  else {
    if (/^(--test|-c|-e)$/.test(rest[0] ?? '')) shown.push(rest[0]);
    const script = /^-[ce]$/.test(rest[0] ?? '') ? undefined : rest.find((w) => SCRIPT_FILE.test(w));
    if (script) shown.push(base(script));
  }
  return shown.join(' ') + (rest.length + 1 > shown.length ? ' …' : '');
}

/** The shell that the assistant wraps around each command: what counts is what runs inside it. */
const WRAPPER = /shell-snapshots\//;
const QUEUE = /^(\S*\/)?((ba|z|da)?sh (\S*\/)?)?heavy\.sh( |$)/;
const SLEEP = /^(\S*\/)?sleep /;

/** A command in the state file: recognised when it comes again, and not readable, because it may hold a secret. */
const marked = (command) => createHash('sha256').update(command).digest('hex').slice(0, 16);

/** `[[dd-]hh:]mm:ss[.cc]` in seconds. */
export function secondsOf(text) {
  const [, days = 0, rest] = /^(?:(\d+)-)?([\d:.]+)$/.exec(text) ?? [];
  if (rest === undefined) throw new Error(`not a duration: ${text}`);
  return Number(days) * 86_400 + rest.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
}

/** The table of `ps -o pid=,ppid=,stat=,etime=,time=,lstart=,command=` as a Map, without what has already ended. */
export function parseTable(text) {
  const rows = new Map();
  for (const line of text.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\w+\s+\w+\s+\d+\s+[\d:]+\s+\d+)\s+(.*)$/.exec(line);
    if (!m || m[3].startsWith('Z')) continue;
    rows.set(Number(m[1]), { pid: Number(m[1]), parent: Number(m[2]), age: secondsOf(m[4]), cpu: secondsOf(m[5]), born: m[6].replace(/\s+/g, '_'), command: m[7] });
  }
  return rows;
}

/** Under a copy of heavy.sh, the watcher that it starts beside its command, and what it sleeps with, are not the command. */
const commandsUnder = (rows, kids, pid) => (kids.get(pid) ?? []).filter((k) => !QUEUE.test(rows.get(pid).command) || !(QUEUE.test(rows.get(k).command) || SLEEP.test(rows.get(k).command)));

/** A process and everything under it, the nearest first: [{ row, depth }]. */
function treeOf(rows, kids, pid, depth = 0) {
  return [{ row: rows.get(pid), depth }, ...commandsUnder(rows, kids, pid).flatMap((k) => treeOf(rows, kids, k, depth + 1))];
}

/**
 * What one look says. `folders` maps a pid to its working folder, `roots` are the worktrees, `before` is
 * what the last look returned as `after`, `now` is in seconds, `self` is a pid to leave out with its ancestors.
 */
export function judge({ rows, folders, roots, before = {}, now, self, minutes = 5, ignore = null }) {
  const kids = new Map();
  for (const { pid, parent } of rows.values()) if (rows.has(parent)) kids.set(parent, [...(kids.get(parent) ?? []), pid]);
  const mine = new Set();
  for (let pid = self; rows.has(pid) && !mine.has(pid); pid = rows.get(pid).parent) mine.add(pid);
  const inside = (p) => p !== undefined && roots.some((r) => p === r || p.startsWith(`${r}/`));
  const ours = ({ pid, command }) => inside(folders.get(pid)) || roots.some((r) => command.includes(`${r}/`));
  const counts = (row) => !mine.has(row.pid) && ours(row) && !waitsByTrade(row.command) && !ignore?.test(row.command);
  // In line, meant to do nothing, and with a limit of its own.
  // Not one under a command that holds a place: the queue inside the queue waits for itself.
  const waitsInLine = (tree) => {
    const queues = tree.filter(({ row }) => QUEUE.test(row.command));
    const ends = tree.filter(({ row }) => !commandsUnder(rows, kids, row.pid).length);
    return queues.every((q) => ends.includes(q)) && ends.every((e) => queues.includes(e));
  };
  // On Linux a user's systemd, not process 1, takes over what lost its parent.
  const alone = ({ parent }) => parent === 1 || !rows.has(parent) || /^(\S*\/)?systemd --user/.test(rows.get(parent).command);

  const after = {};
  const found = [];
  const unjudged = [];
  let looked = 0;
  const visit = (row) => {
    if (waitsByTrade(row.command) === 'server') return;
    const isWrapper = WRAPPER.test(row.command);
    const below = kids.get(row.pid) ?? [];
    if (!counts(row) || (isWrapper && below.length)) { for (const k of below) visit(rows.get(k)); return; }
    if (isWrapper) return;
    looked += 1;
    const tree = treeOf(rows, kids, row.pid);
    const key = `${row.pid} ${row.born}`;
    const cpu = Object.fromEntries(tree.map(({ row: r }) => [`${r.pid} ${r.born}`, r.cpu]));
    const last = now - (before[key]?.at ?? -Infinity) <= Math.max(LOOKS_APART, 3 * 60 * minutes) && Array.isArray(before[key].known) ? before[key] : undefined;
    const used = last ? last.used + Object.entries(cpu).reduce((sum, [k, v]) => sum + Math.max(0, v - (last.cpu[k] ?? 0)), 0) : 0;
    const since = last ? last.since : now;
    // The time of a child that has ended is lost, so a program that was not started before counts as work. One
    // that was is a repetition, and a `sleep` is only a wait.
    const comes = last ? tree.map(({ row: r }) => r).filter((r) => !(`${r.pid} ${r.born}` in last.cpu) && !SLEEP.test(r.command)) : [];
    const known = last ? last.known : tree.map(({ row: r }) => marked(r.command));
    const fresh = comes.filter((r) => !known.includes(marked(r.command)));
    const moved = fresh.length > 0 || used >= Math.max(LEAST_SECONDS, (now - since) * LEAST_SHARE);
    const again = moved ? [] : [...new Set([...(last?.again ?? []), ...comes.map((r) => nameOf(r.command))])];
    after[key] = { since: moved ? now : since, used: moved ? 0 : used, cpu, at: now, again, known: [...known, ...fresh.map((r) => marked(r.command))].slice(-MOST_KNOWN) };
    const idle = now - after[key].since;
    const waits = again.length > 0 || tree.some(({ row: r }) => SLEEP.test(r.command));
    const limit = waits ? Math.max(ASLEEP_AFTER, minutes * 60) : minutes * 60;
    if (alone(row) && row.age >= ORPHAN_AFTER) found.push({ why: 'orphan: its parent is gone', row, tree });
    else if (waitsInLine(tree)) return;
    else if (idle >= limit && again.length) found.push({ why: `perhaps only repeating: for ${Math.floor(idle / 60)} min it has started nothing new, only ${again.join(', ')} again`, row, tree });
    else if (idle >= limit) found.push({ why: `perhaps stuck: no processor used for ${Math.floor(idle / 60)} min`, row, tree });
    else if (!last && row.age >= limit) unjudged.push({ row, wait: limit });
  };
  for (const row of rows.values()) if (!rows.has(row.parent)) visit(row);
  return { found, unjudged, looked, after };
}

function output(program, args, options = {}) {
  const r = spawnSync(program, args, { encoding: 'utf8', timeout: PATIENCE_MS, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...options });
  if (r.error) throw new Error(`${program}: ${r.error.message}`);
  return r;
}

/** The working folder of every process that this user may ask about. */
function foldersOf(rows) {
  const folders = new Map();
  if (fs.existsSync('/proc/self/cwd')) {
    for (const pid of rows.keys()) try { folders.set(pid, fs.readlinkSync(`/proc/${pid}/cwd`)); } catch { /* of another user, or gone */ }
    return folders;
  }
  // lsof also ends with 1 when it could not read one process out of many.
  let pid;
  for (const line of output('lsof', ['-a', '-u', String(process.getuid()), '-d', 'cwd', '-Fpn']).stdout.split('\n')) {
    if (line[0] === 'p') pid = Number(line.slice(1));
    else if (line[0] === 'n') folders.set(pid, line.slice(1));
  }
  return folders;
}

const optionsOf = (argv) => {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].replace(/^--/, '');
    if (!['--minutes', '--ignore', '--state'].includes(argv[i]) || argv[i + 1] === undefined) throw new Error('usage: stuck-commands.mjs [--minutes <n>] [--ignore <pattern>] [--state <file>]');
    options[name] = argv[i + 1];
  }
  const minutes = Number(options.minutes ?? 5);
  if (!(minutes > 0)) throw new Error(`--minutes is a number above 0, not ${options.minutes}`);
  return { minutes, ignore: options.ignore ? new RegExp(options.ignore) : null, state: options.state };
};

function look(argv) {
  const { minutes, ignore, state } = optionsOf(argv);
  if (process.platform === 'win32') throw new Error('this reads the processes of macOS and Linux');
  const git = output('git', ['worktree', 'list', '--porcelain']);
  const roots = git.stdout.split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9));
  if (git.status !== 0 || !roots.length) throw new Error(`no repository here: ${git.stderr.trim()}`);
  const table = output('ps', ['-axww', '-o', 'pid=,ppid=,stat=,etime=,time=,lstart=,command='], { env: { ...process.env, LC_ALL: 'C', TZ: 'UTC0' } });
  const rows = parseTable(table.stdout);
  const folders = foldersOf(rows);
  // The proof that both lists were really read: this process is in them.
  if (!rows.has(process.pid) || !folders.has(process.pid)) throw new Error(`the processes could not be listed: ${table.stderr.trim()}`);
  const name = createHash('sha256').update(roots[0]).digest('hex').slice(0, 12);
  const file = state ?? path.join(os.tmpdir(), `emberdoor-stuck-${process.getuid()}-${name}.json`);
  let before = {};
  try { before = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* the first look, or a damaged file: nothing to compare with */ }
  const seen = judge({ rows, folders, roots, before, now: Date.now() / 1000, self: process.pid, minutes, ignore });
  fs.writeFileSync(`${file}.${process.pid}`, JSON.stringify(seen.after), { mode: 0o600, flag: 'wx' });
  fs.renameSync(`${file}.${process.pid}`, file);
  return seen;
}

const minutesOf = (s) => `${Math.floor(s / 60)} min`;

function main(argv) {
  let seen;
  try { seen = look(argv); } catch (err) { console.error(`stuck-commands: could not measure: ${err.message}`); return 2; }
  const { found, unjudged, looked } = seen;
  for (const { why, row, tree } of found) {
    console.log(`${why}: pid ${row.pid}, ${minutesOf(row.age)} old: ${nameOf(row.command)}`);
    for (const { row: r, depth } of tree.slice(1)) console.log(`${'  '.repeat(depth)}${r.pid} ${minutesOf(r.age)} ${r.cpu.toFixed(1)} s ${nameOf(r.command)}`);
  }
  for (const { row, wait } of unjudged) console.log(`not judged yet, seen for the first time: pid ${row.pid}, ${minutesOf(row.age)} old: ${nameOf(row.command)} (look again in ${minutesOf(wait)})`);
  console.log(`stuck-commands: ${looked} commands of this repository looked at, ${found.length} found, ${unjudged.length} not judged yet`);
  if (found.length) return 1;
  return unjudged.length ? 2 : 0;
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
