/**
 * A program that stands for Claude Code in the tests of the adapter. It has no model, no account and no network: it plays
 * the scenario in the file that is its first argument, and writes in another what it was given.
 *
 *   { "seen": "<file>", "deaf": ["SIGINT", "SIGTERM"], "first": [step…], "work": [step…] }
 *
 * `first` is played at once, `work` when the first message that asks for work has come. A step has one of these:
 *   { "say": {…} }          one line of the stream          { "raw": "…" }        the same, as text that may be no JSON
 *   { "wait": ms }          nothing for a while             { "exit": code }      ends
 *   { "crash": true }       ends by a signal                { "hush": true }      closes its output, and stays
 *   { "leave": true }       ends when its input is closed   { "child": "group" | "own" }   starts a program that hears no signal
 *                                                         `"helped"`: in a group of its own, by a helper that has ended
 *   { "tool": {…} }         gives this to the question tool of the run, and writes what it answered
 * Without a step that ends it, it stays, as one that hangs.
 */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { callTool } from './claude-tool.mjs';

const { seen, deaf = [], first = [], work = [] } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const args = process.argv.slice(3);
const note = (line) => appendFileSync(seen, `${JSON.stringify(line)}\n`);
const later = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

for (const name of ['SIGINT', 'SIGTERM']) process.on(name, () => { note({ signal: name }); if (!deaf.includes(name)) process.exit(name === 'SIGTERM' ? 143 : 0); });
// It stays until something ends it.
setInterval(() => {}, 60_000);

const STAYS = "process.on('SIGINT', () => {}); process.on('SIGTERM', () => {}); setInterval(() => {}, 1000);";
let isClosed;
const closed = new Promise((resolve) => { isClosed = resolve; });

function startOne(where) {
  const child = spawn(process.execPath, ['-e', STAYS], { stdio: 'ignore', detached: where === 'own' });
  child.unref();
  note({ child: child.pid });
}
const ACTS = {
  say: (line) => { process.stdout.write(`${JSON.stringify(line)}\n`); },
  raw: (text) => { process.stdout.write(`${text}\n`); },
  wait: later,
  exit: (code) => new Promise(() => { process.stdout.write('', () => process.exit(code)); }),
  crash: () => { process.kill(process.pid, 'SIGKILL'); return later(60_000); },
  hush: () => { process.stdout.end(); },
  leave: async () => { await closed; process.exit(0); },
  child: (where) => {
    if (where !== 'helped') { startOne(where); return; }
    const helper = `const { spawn } = require('node:child_process'); const child = spawn(process.execPath, ['-e', ${JSON.stringify(STAYS)}], { stdio: 'ignore', detached: true }); child.unref(); console.log(child.pid);`;
    note({ child: Number(execFileSync(process.execPath, ['-e', helper], { encoding: 'utf8' })) });
  },
  tool: async (given) => { note({ tool: await callTool(args, given) }); },
};
async function play(steps) {
  for (const step of steps) {
    const [[name, value]] = Object.entries(step);
    await ACTS[name](value);
  }
}

note({ pid: process.pid, args, cwd: process.cwd(), order: process.env.EMBERDOOR_TASK_ORDER ?? null, names: Object.keys(process.env).sort() });
let isAtWork = false;
const opening = play(first);
createInterface({ input: process.stdin }).on('line', (line) => {
  const message = JSON.parse(line);
  note({ given: message });
  if (message.shouldQuery === false || isAtWork) return;
  isAtWork = true;
  opening.then(() => play(work));
}).on('close', () => { note({ closed: true }); isClosed(); });
