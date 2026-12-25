/**
 * The questions of the runs. Each run has a way of its own for them (channel.mjs) and a file that tells Claude Code which
 * program is the question tool. That file has the mark of the run, so only this person can read it, and the mark is never
 * on a command line, where every program sees it.
 */
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { writeJson } from '../../files.mjs';
import { decisionOf, readAsked, refusal } from './about.mjs';
import { openChannel } from './channel.mjs';
import { ASK } from './options.mjs';

/** The person's Node.js cannot read a file inside the package of the app, so each run gets a copy beside its file. */
const PROGRAM = new URL('./ask-program.mjs', import.meta.url);
/** A person has a day for an answer. It caps the whole call, also while the tool gives a sign of life. */
const LONGEST_MS = 24 * 60 * 60_000;

/** `node()` answers the full path of the person's Node.js, or null: the app's own cannot be used so. */
export function createQuestions({ node, note, everyMs = 60_000 }) {
  /** What waits, by the id of the question: `(reply) => whether it could be sent`. */
  const waiting = new Map();

  function open({ workerOf, say }) {
    const mine = new Set();
    let channel = null;
    let isOver = false;
    function onAsk(asked, reply) {
      const read = readAsked(asked);
      if (read === null || isOver) { reply(refusal()); return null; }
      const { tool, about, call } = read;
      const id = `q-${randomUUID()}`;
      const worker = workerOf(call);
      const question = { id, about: about.about };
      const close = () => { waiting.delete(id); mine.delete(id); };
      mine.add(id);
      waiting.set(id, (given) => { close(); return reply(decisionOf({ asked, about }, given)); });
      say({ kind: 'question', question, ...(worker ? { worker } : {}), ...(tool ? { tool } : {}) }, about);
      // Nobody waits for an answer any more: something else has decided, or the tool is gone.
      return () => { if (mine.has(id) && !isOver) say({ kind: 'question-closed', question }); close(); };
    }
    return Object.freeze({
      /** The file for `--mcp-config`. It fails without Node.js: a run whose agents could not ask was not what was ordered. */
      async config() {
        const command = await node();
        if (command === null) throw new Error('the question tool needs Node.js');
        channel = await openChannel({ onAsk, note });
        const [file, program] = ['tool.json', 'ask.mjs'].map((name) => path.join(channel.folder, name));
        await writeFile(program, await readFile(PROGRAM), { mode: 0o600 });
        await writeJson(file, { mcpServers: { [ASK.server]: { type: 'stdio', command, args: [program], timeout: LONGEST_MS, env: { ASK_AT: channel.at, ASK_MARK: channel.mark, ASK_EVERY_MS: String(everyMs) } } } });
        return file;
      },
      async close() { isOver = true; mine.forEach((id) => waiting.delete(id)); mine.clear(); await channel?.close(); },
    });
  }
  return Object.freeze({ open, answer: (questionId, reply) => (waiting.get(questionId)?.(reply) ? 'taken' : 'too-late') });
}
