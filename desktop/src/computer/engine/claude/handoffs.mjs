/**
 * The event `handoff` (interface 3.12): told for each new file that names this run, once the program of the plugin has read
 * it, and for each new one that is not valid, as `valid: false`. It is looked for when the tool that writes one has
 * answered, when the program says that the phase has ended (in-order.mjs), and once more when the run is over.
 */
import { isInside } from '../../../core/engine/events.mjs';

const WRITES = /(?:^|__)blackboard_write$/;
const blocksOf = (message, type) => (Array.isArray(message?.content) ? message.content.filter((one) => one?.type === type) : []);

export function createHandoffs({ readerFor, note }) {
  function watch({ runId, order, say }) {
    const read = readerFor(order.folder);
    const told = new Set();
    const calls = new Set();
    let going = null;
    let isAsked = false;
    let isOver = false;
    /** What was there before the start is of an earlier run. Without it nobody can say what is new, and nothing is told. */
    const ready = read(order.taskId).then((all) => { for (const { file } of all) told.add(file); return true; }, () => { note('trace-not-read'); return false; });

    async function lookOnce() {
      if (!await ready) return;
      const all = await read(order.taskId).catch(() => { note('trace-not-read'); return []; });
      for (const { file, valid, handoff } of all) {
        if (isOver || told.has(file)) continue;
        told.add(file);
        if ((!valid || handoff.run === runId) && isInside(file)) say({ kind: 'handoff', handoff: { file, valid } });
      }
    }
    /** One reading at a time. What is written while one goes on is seen by the next. */
    async function look() {
      isAsked = true;
      going ??= (async () => { while (isAsked) { isAsked = false; await lookOnce(); } })().finally(() => { going = null; });
      return going;
    }
    return Object.freeze({
      ready,
      look,
      hear({ message }) {
        for (const { id, name } of blocksOf(message, 'tool_use')) if (WRITES.test(name)) calls.add(id);
        if (blocksOf(message, 'tool_result').some(({ tool_use_id: call }) => calls.delete(call))) look();
      },
      /** `isCut`: somebody waits for the end, so nothing more is looked for. */
      async close(isCut) { if (!isCut) await look(); isOver = true; },
    });
  }
  return Object.freeze({ watch });
}
