/**
 * The event `handoff` (interface 3.12): told for each new file that names this run, once the program of the plugin has read
 * it, and for each new one that is not valid, as `valid: false`. It is looked for when the tool that writes one has
 * answered, when the program says that the phase has ended (in-order.mjs), and once more when the run is over.
 *
 * WHO DELIVERED IT. The event names the worker that called the tool. Which file a call has written is in the answer of the
 * tool, and the server of the plugin writes that line: not `producedBy`, which an agent writes. Two workers can write at the
 * same moment, so a file waits while the answer of a call is still to come. When nobody can tell who, no worker is named:
 * the conversation itself wrote it, no answer or more than one names the file, or its worker has begun again since.
 */
import { isInside } from '../../../core/engine/events.mjs';

const WRITES = /(?:^|__)blackboard_write$/;
/** A line of `taskHandoff` in the server of the plugin. The file is only compared with those that the reader gives. */
const KEPT = /^Kept with task \S+ as (.+) of the main checkout, /gm;
const blocksOf = (message, type) => (Array.isArray(message?.content) ? message.content.filter((one) => one?.type === type) : []);

const textOf = ({ content }) => (Array.isArray(content) ? content.filter((one) => one?.type === 'text').map(({ text }) => text).join('\n') : String(content ?? ''));
/** A refusal can repeat what the agent wrote, so it names no file. */
const filesIn = (block) => (block.is_error === true ? [] : [...textOf(block).matchAll(KEPT)].map(([, file]) => file));

/** The calls of the tool in one run: which wait for an answer, and which worker each file is of. */
function createCalls(workerOf) {
  /** By the id of the call: its worker as it was then, or null. */
  const open = new Map();
  /** By file, one entry for each answer that names it. */
  const writers = new Map();
  return {
    begin(call) { open.set(call, workerOf(call)); },
    /** Whether the block answers one of them. */
    end(block) {
      const { tool_use_id: call } = block;
      if (!open.has(call)) return false;
      const by = open.get(call);
      open.delete(call);
      for (const file of filesIn(block)) writers.set(file, [...writers.get(file) ?? [], { call, by }]);
      return true;
    },
    /** A call whose answer has not come. */
    areOpen: () => open.size > 0,
    files: () => [...writers.keys()],
    isKnown: (file) => writers.has(file) || open.size === 0,
    /** `{ worker }`, or nothing when nobody can tell. The news of an earlier run of a worker counts as nothing (port.mjs). */
    writerOf(file) {
      const [one, ...others] = writers.get(file) ?? [];
      const isSure = one !== undefined && others.length === 0 && one.by !== null && workerOf(one.call)?.run === one.by.run;
      return isSure ? { worker: one.by } : {};
    },
  };
}

export function createHandoffs({ readerFor, note }) {
  function watch({ runId, order, say, workerOf = () => null }) {
    const read = readerFor(order.folder);
    const told = new Set();
    const said = new Set();
    const calls = createCalls(workerOf);
    let going = null;
    let isAsked = false;
    let isAll = false;
    let isOver = false;
    /** Whether the reading that was the last to end has failed, and whether a person did not wait for the last one. */
    let [hasFailed, wasCut] = [false, false];
    /** What was there before the start is of an earlier run. Without it nobody can say what is new, and nothing is told. */
    const ready = read(order.taskId).then((all) => { for (const { file } of all) told.add(file); return true; }, () => { note('trace-not-read'); hasFailed = true; return false; });

    async function lookOnce() {
      if (!await ready) return;
      const isLast = isAll;
      isAll = false;
      const all = await read(order.taskId).catch(() => { note('trace-not-read'); return null; });
      hasFailed = all === null;
      if (hasFailed) return;
      for (const { file, valid, handoff } of all) {
        if (isOver || told.has(file) || (valid && handoff.run === runId && !isLast && !calls.isKnown(file))) continue;
        told.add(file);
        if ((!valid || handoff.run === runId) && isInside(file)) { said.add(file); say({ kind: 'handoff', ...(valid ? calls.writerOf(file) : {}), handoff: { file, valid } }); }
      }
    }
    /** One reading at a time. What is written while one goes on is seen by the next. `last`: no answer is waited for. */
    async function look(last = false) {
      isAsked = true;
      isAll ||= last;
      going ??= (async () => { while (isAsked) { isAsked = false; await lookOnce(); } })().finally(() => { going = null; });
      return going;
    }
    return Object.freeze({
      ready,
      look,
      hear({ message }) {
        for (const { id, name } of blocksOf(message, 'tool_use')) if (WRITES.test(name)) calls.begin(id);
        if (blocksOf(message, 'tool_result').filter(calls.end).length > 0) look();
      },
      /** `isCut`: somebody waits for the end, so nothing more is looked for. */
      async close(isCut) { wasCut ||= isCut; if (!isCut) await look(true); isOver = true; },
      /** After `close`: whether a document may be there that was not told, so of nobody can it be said that there is none. */
      isUnread: () => hasFailed || calls.files().some((file) => !said.has(file)) || (wasCut && (going !== null || calls.areOpen())),
    });
  }
  return Object.freeze({ watch });
}
