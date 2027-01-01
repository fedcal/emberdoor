/**
 * The lines a gate writes in .emberdoor/audit/actions.jsonl for the runs it let through. One place for the gates that must leave
 * a trace: the gate of active tests and the question about production.
 *
 *   writeRuns({ tools, root, file, source }, input, runs, now, extra)   one line for each run, or throws NoRecord
 *   plain(text)                                                         without the characters that move a cursor
 *
 * `now` is the moment the command was let through, not the one it ended. Node standard library only.
 */
import path from 'node:path';

/** The record could not be written: the reason is on the disk, not in the gate and not in what a person agreed to. */
export class NoRecord extends Error {}

export const plain = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ');

export function writeRuns({ tools, root, file, source }, input, runs, now, extra) {
  const word = (v) => (typeof v === 'string' ? v.slice(0, 200) : null);
  // One write for all: a line for each of thousands of runs must not take the time of thousands of writes.
  const lines = runs.map((run) => `${JSON.stringify({
    ts: now.toISOString(), agent: word(input.agent_type) ?? 'main', agentId: word(input.agent_id), sessionId: word(input.session_id),
    class: 'outward', tool: word(input.tool_name), action: plain(run.shown), target: run.target ?? null,
    source, phase: 'pre', outcome: 'let-through', ...extra(run),
  })}\n`);
  try {
    tools.safeMkdir(root, path.dirname(file));
    tools.safeAppend(root, file, lines.join(''));
  } catch (e) {
    const why = /^E[A-Z]+$/.test(e?.code ?? '') ? e.code : 'it is not a plain file, or its folder is not a plain folder';
    throw new NoRecord(`its line could not be written in the record ${path.relative(root, file)} (${why})`);
  }
}
