#!/usr/bin/env node
/**
 * How often `verify.emptyRun: "deny"` would refuse a stop, on sessions recorded on this machine
 * (ROADMAP M140). It is how the cost of a stricter default is measured without shipping one.
 *
 *   node evals/verify-gate/empty-runs.mjs --sessions <folder> [--root <project>] [--list] [--json]
 *
 * It reads every .jsonl below the folder, takes each turn that ended, and asks the completion gate
 * twice, with "record" (the default) and with "deny". It prints numbers only: transcripts are private.
 * --list adds the file and line of each stop that "deny" refuses and "record" does not, to read them by
 * hand: whether a refused stop was honest is a judgement, and no number here makes it.
 *
 * Exit 0: the sessions were read, whatever the numbers. Exit 2: could-not-measure, no turn with a test
 * run was found, or the folder cannot be read. Exit 1: wrong options.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { CORE, args } from './lib.mjs';

const lib = (name) => import(pathToFileURL(path.join(CORE, 'lib', name)).href);
const cnm = (why) => { console.log(`could-not-measure: ${why}`); process.exit(2); };
let opt;
try { opt = args(process.argv.slice(2), { sessions: '', root: process.cwd(), list: false, json: false }); } catch (err) { console.error(String(err.message)); process.exit(1); }
if (!opt.sessions) { console.error('--sessions <folder> is required'); process.exit(1); }

const { turnEvents } = await lib('transcript.mjs');
const { evaluate } = await lib('receipt-build.mjs');
const { readConfig } = await lib('emberdoor.mjs');
const { loadStacks } = await lib('stacks.mjs');
const data = loadStacks();

let files;
try {
  files = fs.readdirSync(opt.sessions, { recursive: true }).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(opt.sessions, f)).sort();
} catch (err) { cnm(`cannot read ${opt.sessions} (${err.code ?? err.message}).`); }

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-empty-runs-'));
const total = { files: files.length, unreadLines: 0, stops: 0, withTestRun: 0, withEmptyRun: 0, refusedAsShipped: 0, refusedByDeny: 0 };
const found = [];

const textOf = (content) => (typeof content === 'string' ? content : (content ?? []).filter((b) => b?.type === 'text').map((b) => b.text).join('\n'));
const handback = (content) => (Array.isArray(content) ? content.find((b) => b?.type === 'tool_use' && b.name === 'SubagentHandback')?.input?.message : undefined);

/** One stop, with the lines of its turn: counted, and judged at both values when a run in it was empty. */
function judge(lines, message, file, line) {
  total.stops += 1;
  const { events } = turnEvents(lines, { data });
  const tests = events.filter((e) => e.type === 'run' && e.kind === 'test');
  if (!tests.length) return;
  total.withTestRun += 1;
  if (!tests.some((e) => e.empty || e.emptyBehind)) return;
  total.withEmptyRun += 1;
  const transcript = path.join(scratch, 'turn.jsonl');
  fs.writeFileSync(transcript, `${lines.join('\n')}\n`);
  const outcome = (emptyRun) => {
    const cfg = readConfig(scratch).config;
    return evaluate({ input: { hook_event_name: 'Stop', last_assistant_message: message, transcript_path: transcript }, root: opt.root, cfg: { ...cfg, verify: { ...cfg.verify, emptyRun } }, git: false }).outcome;
  };
  const shipped = outcome('record') === 'blocked';
  if (shipped) total.refusedAsShipped += 1;
  if (outcome('deny') === 'blocked' && !shipped) { total.refusedByDeny += 1; found.push(`${file}:${line}`); }
}

try {
  for (const file of files) {
    let turn = [];
    let n = 0;
    for await (const line of readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
      n += 1;
      if (!line.trim()) continue;
      let entry;
      try { entry = JSON.parse(line); } catch { total.unreadLines += 1; continue; }
      turn.push(line);
      const m = entry.message;
      if (m?.role !== 'assistant') continue;
      const message = handback(m.content) ?? (m.stop_reason === 'end_turn' ? textOf(m.content) : '');
      if (message.trim()) { judge(turn, message, file, n); turn = []; }
    }
  }
} finally { fs.rmSync(scratch, { recursive: true, force: true }); }

if (!total.withTestRun) cnm(`${total.files} session file(s) and ${total.stops} stop(s) read, and no turn ran a test command this gate knows.`);
if (opt.json) console.log(JSON.stringify({ ...total, ...(opt.list ? { found } : {}) }, null, 2));
else {
  console.log(`${total.files} session files, ${total.stops} stops, ${total.withTestRun} with a test run, ${total.withEmptyRun} with a test run that executed no test${total.unreadLines ? `; ${total.unreadLines} lines could not be read` : ''}`);
  console.log(`refused as shipped among those: ${total.refusedAsShipped}; refused besides by verify.emptyRun "deny": ${total.refusedByDeny}`);
  if (opt.list) for (const f of found) console.log(`  ${f}`);
}
