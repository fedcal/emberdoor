/**
 * `emberdoor decisions`, `emberdoor decide` and `emberdoor signoff` over lib/decisions.mjs.
 * decisions: 0 nothing waits, 1 something waits, 2 could not measure.
 * signoff check: 0 every document is signed as it is now, 1 one is not, 2 could not measure.
 * decide: 0 recorded, 1 the person did not confirm, 2 not a valid or not a personal answer.
 */

import readline from 'node:readline/promises';

import { decide, queue, signoffState } from './decisions.mjs';
import { confineTarget } from './check-kinds.mjs';
import { brief, clean, printJson } from './register-values.mjs';

const line = (s) => clean(s).replace(/\s+/g, ' ');
/** Set by Claude Code in every shell it opens, for an agent and for the person who types "!" there. */
const AGENT_SHELL = ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'AI_AGENT'];
const SAID = {
  waiting: 'waits for a person', signed: 'signed', refused: 'refused', expired: 'the signature has expired',
  changed: 'changed after a person answered: it must be read again',
};

export function decisionsCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  if (args.some((a) => a !== '--json')) { errOut('usage: emberdoor decisions [--json]'); return 2; }
  const q = queue(root);
  const code = q.unmeasured.length ? 2 : q.waiting.length ? 1 : 0;
  if (args.length) { out(printJson({ code, waiting: q.waiting, unmeasured: q.unmeasured })); return code; }
  for (const i of q.waiting) {
    out(`${i.id}  ${line(i.question)}`);
    out(`    ${i.subject}, from ${i.from}${i.since ? `, since ${i.since}` : ''}${i.reader ? `, for ${i.reader}` : ''}${i.expired ? ', the last answer has expired' : i.earlier ? ', changed since the last answer' : ''}`);
    out(`    emberdoor decide ${i.id} --choose ${i.choices ? i.choices.join('|') : '"your answer"'} --by "Your Name"`);
  }
  for (const u of q.unmeasured) errOut(`could not measure: ${u}`);
  if (!code) errOut('nothing waits for you'); // stdout stays empty, for scripts (REQ-CONS-ORG-019)
  return code;
}

export function signoffCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const [sub, file, ...more] = args;
  if (sub !== 'check' || more.length || file?.startsWith('--')) { errOut('usage: emberdoor signoff check [<file>]'); return 2; }
  const q = queue(root);
  const all = q.items.filter((i) => i.kind === 'sign-off');
  const items = file ? all.filter((i) => i.subject === confineTarget(file)) : all;
  for (const u of q.unmeasured) errOut(`could not measure: ${u}`);
  if (!items.length) { errOut(`could not measure: ${file ? `nobody asked for a signature on ${brief(file)}` : 'no document was put forward for a signature'} (register sign-offs)`); return 2; }
  const states = items.map((i) => [i, signoffState(i)]);
  for (const [i, s] of states) {
    const d = i.decision;
    out(`${i.subject}  ${SAID[s]}${d ? `, ${d.by}, ${d.at.slice(0, 10)}${d.reason ? `: ${line(d.reason)}` : ''}` : ` (${i.reader})`}`);
  }
  out('A signature says that a named person answered the question. It is not an assurance opinion.');
  return q.unmeasured.length ? 2 : states.every(([, s]) => s === 'signed') ? 0 : 1;
}

async function askAtTerminal(text) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return await rl.question(text); } finally { rl.close(); }
}

export async function decideCommand(args, { root, out = console.log, errOut = console.error, io, ask = askAtTerminal, env = process.env, tty = { stdin: process.stdin.isTTY, stdout: process.stdout.isTTY } } = {}) {
  if (AGENT_SHELL.some((k) => env[k])) {
    errOut('this shell was opened by an agent. A decision is recorded only by a person, in a terminal of their own: open a terminal of your own and run the command there.');
    return 2;
  }
  const answer = {};
  let id;
  let wrong = false;
  for (let i = 0; i < args.length; i += 1) {
    const key = /^--(choose|by|reason|expires)$/.exec(args[i])?.[1];
    if (key && args[i + 1] !== undefined) { i += 1; answer[key] = args[i]; } else if (!args[i].startsWith('--') && id === undefined) id = args[i];
    else wrong = true;
  }
  if (wrong || !id) { errOut('usage: emberdoor decide <id> --choose <answer> --by "Your Name" [--reason "..."] [--expires YYYY-MM-DD]'); return 2; }
  const terminal = io ?? {
    interactive: Boolean(tty.stdin && tty.stdout),
    ask,
  };
  const r = await decide(root, id, answer, terminal);
  (r.code ? errOut : out)(r.message);
  return r.code;
}
