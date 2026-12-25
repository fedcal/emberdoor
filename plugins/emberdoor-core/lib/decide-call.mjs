/**
 * Finds a call of `emberdoor decide` in a shell command, for hooks/guard-bash.mjs (REQ-CONS-ORG-020).
 * That command records the decision of a person, so an agent that runs it is asked, always.
 * Node standard library only; every step is linear in the length of the command.
 *
 *   decideCall(text)             { id, choice } or null. It looks for words and not for a command line:
 *                                the call may sit in `bash -c`, in Python, behind a variable. Whether the
 *                                words are only text is asked next (lib/only-reads.mjs); in doubt, the
 *                                person is asked. A name put together at run time is not found: the
 *                                command itself refuses a shell opened by Claude Code.
 *   decideReason(call, root)     what the person is asked, with the question that waits and the answer.
 */

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { EMBERDOOR as COMMAND } from './only-reads.mjs';
import { clean, cut } from './printable.mjs';

const CLI = fileURLToPath(new URL('../bin/emberdoor.mjs', import.meta.url));
const LOOKUP_MS = 3000;
const SHOWN = 300;
const MODULE = /(?:^|\/)decisions(?:-cli)?\.mjs$/;
const CALLED = /(?:^|\.)decide(?:Command)?$/;
const ITEM = /^d-[0-9a-f]+$/i;
const CHOICE = /--choose(?:\s+|=)("(?:[^"\\]|\\.){0,2000}"|'[^']{0,2000}'|\S+)/;

/** The words, whatever quotes them. A backslash is an escape in one reading and a Windows path in the other. */
const wordsOf = (text) => text.replace(/['"`]/g, '').split(/[\s,;|&()<>=[\]{}$]+/);

export function decideCall(text) {
  for (const reading of [text.replace(/\\/g, ''), text.replace(/\\/g, '/')]) {
    const words = wordsOf(reading);
    const id = words.find((w) => ITEM.test(w)) ?? null;
    const chooses = words.includes('--choose');
    // The command and the word beside it: a folder may be named emberdoor too (`cd ~/emberdoor && grep decide .`).
    const spelled = words.some((w, i) => w === 'decide' && COMMAND.test(words[i - 1] ?? ''));
    const hit = spelled || (words.includes('decide') && (id || chooses)) || (chooses && (id || words.some((w) => COMMAND.test(w))))
      || (words.some((w) => MODULE.test(w)) && words.some((w) => CALLED.test(w)));
    if (hit) return { id, choice: CHOICE.exec(text)?.[1].replace(/^(["'])([\s\S]*)\1$/, '$2') ?? null };
  }
  return null;
}

/** The waiting item, asked of the command itself in a process that is stopped if it takes too long. */
function waiting(id, root) {
  if (!id) return null;
  const r = spawnSync(process.execPath, [CLI, 'decisions', '--json'], {
    cwd: root, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8', timeout: LOOKUP_MS, killSignal: 'SIGKILL', maxBuffer: 16_000_000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
  });
  try { return JSON.parse(r.stdout).waiting.find((i) => i.id === id) ?? null; } catch { return null; }
}

export function decideReason({ id, choice }, root) {
  const item = waiting(id, root);
  const line = (name, v) => (v ? `${name}: ${cut(clean(v), SHOWN)}` : null);
  return [
    '`emberdoor decide` records the decision of a person, and here a program would answer in their place.',
    item ? line('question', item.question) : `question: not known${id ? `: nothing that waits has the id ${cut(clean(id), 40)}, or the list could not be read` : ''}`,
    line('about', item?.subject), line('prepared by', item?.from), line('answer', choice) ?? 'answer: not readable in the command',
    'Say no, and run the command yourself in a terminal of your own if this is your decision.',
  ].filter(Boolean).join('\n');
}
