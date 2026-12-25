/**
 * Finds a call of `emberdoor decide` in a shell command, for hooks/guard-bash.mjs (REQ-CONS-ORG-020).
 * That command records the decision of a person, so an agent that runs it is asked, always.
 * Node standard library only; every step is linear in the length of the command.
 *
 *   decideCall(text)             { id, choice } or null. It looks for words and not for a command line:
 *                                the call may sit in `bash -c`, in Python, behind a variable. Whether the
 *                                words are only the message of a commit is asked next (lib/only-reads.mjs);
 *                                in doubt, the
 *                                person is asked. A name put together at run time is not found: the
 *                                command itself refuses a shell opened by Claude Code.
 *   decideReason(call, root)     what the person is asked, with the question that waits and the answer.
 */

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { decideArgs } from './decide-args.mjs';
import { startedCommands } from './heredoc-data.mjs';
import { timeLeft } from './judge-budget.mjs';
import { EMBERDOOR as COMMAND } from './only-reads.mjs';
import { clean, cut } from './printable.mjs';

const CLI = fileURLToPath(new URL('../bin/emberdoor.mjs', import.meta.url));
const LOOKUP_MS = 3000;
/** With less than this left the list is not asked for: the person is asked all the same. */
const LEAST_MS = 100;
const SHOWN = 300;
const NOT_SHOWN = 'question and answer: not shown: this command does not say with certainty which one thing and which one answer it would record: it holds more than the one call, mentions it a second time, or does not write it out.\nanswer: not shown. Write the one call out in full, on its own, to see them here.';
const MODULE = /(?:^|\/)decisions(?:-cli)?\.mjs$/;
const CALLED = /(?:^|\.)decide(?:Command)?$/;
const ITEM = /^d-[0-9a-f]+$/i;
/** What the shell may still change in a word it is given: a variable, an output, a pattern, a list, a home folder. */
const OPEN = /[$`{*?[~\ufffe]|^=/;

/** The words, whatever quotes them. A backslash is an escape in one reading and a Windows path in the other. */
const wordsOf = (text) => text.replace(/['"`]/g, '').split(/[\s,;|&()<>=[\]{}$]+/);

/**
 * The id and the answer the command line would record, or nothing. Shown only when the call is written out: one
 * call of the command itself, every word as the command gets it, beside it only `cd`, and no other word that
 * mentions it. Another command could run a second call or replace the program, so every doubt shows no answer.
 */
function recorded(command) {
  const commands = (command === null ? null : startedCommands(command)) ?? [{ words: [''] }];
  const calls = [];
  for (const { words } of commands) {
    const at = ['npx', 'node'].includes(words[0]) ? 1 : 0;
    if (COMMAND.test(words[at] ?? '') && words[at + 1] === 'decide') calls.push(words.slice(at + 2));
    else if (words[0] !== 'cd' || words.some((w) => /decide/i.test(w))) return NOTHING; // a redirection alone too
  }
  if (calls.length !== 1 || calls[0].some((w) => OPEN.test(w) || /decide/i.test(w))) return NOTHING;
  const { id, answer, problem } = decideArgs(calls[0]);
  return problem ? NOTHING : { id, choice: answer.choose ?? null };
}
const NOTHING = Object.freeze({ id: null, choice: null, unsure: true });

/** `command`: the call as bash gets it, or null where its words cannot be read as the shell reads them. */
export function decideCall(text, command = text) {
  for (const reading of [text.replace(/\\/g, ''), text.replace(/\\/g, '/')]) {
    const words = wordsOf(reading);
    const id = words.find((w) => ITEM.test(w)) ?? null;
    const chooses = words.includes('--choose');
    // The command and the word beside it: a folder may be named emberdoor too (`cd ~/emberdoor && grep decide .`).
    const spelled = words.some((w, i) => w === 'decide' && COMMAND.test(words[i - 1] ?? ''));
    const hit = spelled || (words.includes('decide') && (id || chooses)) || (chooses && (id || words.some((w) => COMMAND.test(w))))
      || (words.some((w) => MODULE.test(w)) && words.some((w) => CALLED.test(w)));
    if (hit) return recorded(command);
  }
  return null;
}

/** The time limit of the lookup: what is left of the gate's time, never over LOOKUP_MS; 0 when it is too little. */
export function lookupLimit() {
  const ms = Math.floor(Math.min(LOOKUP_MS, timeLeft()));
  return ms >= LEAST_MS ? ms : 0; // never 0 to spawnSync, which reads it as no limit
}

/** The waiting item, asked of the command itself in a process that is stopped if it takes too long. */
function waiting(id, root) {
  const timeout = lookupLimit();
  if (!id || !timeout) return null;
  const r = spawnSync(process.execPath, [CLI, 'decisions', '--json'], {
    cwd: root, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8', timeout, killSignal: 'SIGKILL', maxBuffer: 16_000_000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
  });
  try { return JSON.parse(r.stdout).waiting.find((i) => i.id === id) ?? null; } catch { return null; }
}

export function decideReason({ id, choice, unsure }, root) {
  const item = waiting(id, root);
  const line = (name, v) => (v ? `${name}: ${cut(clean(v), SHOWN)}` : null);
  return [
    '`emberdoor decide` records the decision of a person, and here a program would answer in their place.',
    unsure ? NOT_SHOWN : item ? line('question', item.question) : `question: not known${id ? `: nothing that waits has the id ${cut(clean(id), 40)}, or the list could not be read in time` : ''}`,
    line('about', item?.subject), line('prepared by', item?.from), unsure ? null : line('answer', choice) ?? 'answer: not readable in the command',
    'Say no, and run the command yourself in a terminal of your own if this is your decision.',
  ].filter(Boolean).join('\n');
}
