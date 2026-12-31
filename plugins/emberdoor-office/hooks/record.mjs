#!/usr/bin/env node
/**
 * Every event in hooks.json — writes one line about it for the office. It has no opinion on anything.
 *
 * Contract, one test each in test/record.test.mjs:
 *  1. Only the fields of lib/office-event.mjs are written. Not the input or the result of a tool, a prompt,
 *     an answer, the title of a task, an error message or a path.
 *  2. It never answers Claude Code: nothing on stdout, exit 0 whatever happens. It runs in the background,
 *     except on SessionEnd, where Claude Code may stop before a background process has written.
 *  3. How something ended, or what it waits for, is one of a few fixed words.
 *  4. The project is a mark, not a path.
 *  5. An agent that belongs to Claude Code itself is left out.
 *  6. Input it cannot read leaves nothing behind.
 *  7. When it cannot write, it records nothing and says so on stderr, with the error's code only.
 *  8. The record is readable by the user alone and is never written through a link.
 *  9. The record holds two files of about 2 MB at most.
 * 10. Agents working at once lose no line.
 * 11. A pipe that nobody closes, or an input past the limit, is given up: nothing is recorded.
 */
import path from 'node:path';
import { fromHook } from '../lib/from-hook.mjs';
import { append } from '../lib/record.mjs';

const nothing = (why) => process.stderr.write(`emberdoor-office: nothing recorded (${why})\n`);

/** As data/hook-registry.json declares them: how long the hook waits for more input, and how much it reads. */
const IDLE_MS = 2000;
const MAX_BYTES = 32 * 1024 * 1024;

async function readInput() {
  const { stdin } = process;
  const parts = [];
  let size = 0;
  const idle = setTimeout(() => stdin.destroy(Object.assign(new Error('stdin was not closed'), { code: 'STDIN_IDLE' })), IDLE_MS);
  try {
    for await (const part of stdin) {
      size += part.length;
      if (size > MAX_BYTES) throw Object.assign(new Error('stdin is too large'), { code: 'STDIN_TOO_LARGE' });
      parts.push(part);
      idle.refresh();
    }
  } finally { clearTimeout(idle); }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return null; }
}

try {
  // The hook input has no time. The start of this process is nearer to the event than the end of the read.
  const ts = new Date(performance.timeOrigin).toISOString();
  const event = fromHook(await readInput(), { ts, projectDir: process.env.CLAUDE_PROJECT_DIR });
  const dir = process.env.CLAUDE_PLUGIN_DATA;
  if (event && !(dir && path.isAbsolute(dir))) nothing('no data folder');
  else if (event) append(dir, event);
} catch (e) {
  nothing(e?.code ?? 'error');
}
process.exitCode = 0;
