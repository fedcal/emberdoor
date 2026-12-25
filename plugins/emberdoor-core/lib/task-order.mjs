/**
 * The order of the app, read for the server and for the gates (slice K5 of docs/requirements/app-tasks-plan.md; interface
 * 3.12). Only a run that the desktop app started has one, in the variable EMBERDOOR_TASK_ORDER, and nothing else can give
 * a task or a run: no tool has a parameter for them.
 *   order                       `{ state: 'none' | 'unreadable' }`, or `{ state: 'read', task, run, folder }`.
 *   keepHandoff(handoff)        writeHandoff() of task-trace.mjs, for the task and the run of the order.
 *   noteDeny(gate, tool)        for a gate, just before it denies: one line in the record of the task.
 *   noteRefusal(gate, tool)     the same for the server, which has no time limit of its own.
 *
 * Without a readable order the library is not even loaded, so everything works as if this file were not there.
 *
 * A RECORD CHANGES NO ANSWER. noteDeny() throws nothing and gives back nothing. It switches the count of the gate's work
 * off first: the record is made of small steps too, and the count would answer in the place of the deny. It does not begin
 * after NOTE_UNTIL_MS. What it cannot do: a call to a disk that stands still cannot be interrupted, here as in every
 * other write of a hook.
 *
 * The folder of the order is the folder of every record, never the one where the agent is at that moment.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { loadSchema, validate } from './emberdoor.mjs';
import { stopBudget } from './judge-budget.mjs';

/** What `.mcp.json` says, when whoever starts the server leaves it as it stands. */
const AS_IT_STANDS = '${EMBERDOOR_TASK_ORDER:-}';
/** From the start of the process. The shortest limit of the four gates is 15 s (hooks/hooks.json). */
export const NOTE_UNTIL_MS = 10_000;

const isFolder = (at) => typeof at === 'string' && path.isAbsolute(at) && fs.statSync(at).isDirectory();

/** All of it or nothing: a part that is missing or wrong makes the whole order unreadable. */
export function readOrder(text) {
  if (text === undefined || text === '' || text === AS_IT_STANDS) return { state: 'none' };
  try {
    const { v, task, run, folder } = JSON.parse(text);
    const { properties } = loadSchema('handoff.v3').schema;
    const isId = (value, schema) => typeof value === 'string' && value !== '' && validate(schema, value).length === 0;
    if (v === 1 && isId(task, properties.task) && isId(run, properties.run) && isFolder(folder)) return { state: 'read', task, run, folder };
  } catch { /* no JSON, or a folder that is not there */ }
  return { state: 'unreadable' };
}

export const order = Object.freeze(readOrder(process.env.EMBERDOOR_TASK_ORDER));

/** The library, or the error that kept it from loading: a gate goes on without it. */
const library = order.state === 'read' ? await import('./task-trace.mjs').catch((error) => ({ error })) : null;

/** Only with a readable order. Throws what the disk refuses, as every other write of the kernel. */
export function keepHandoff(handoff) {
  if (library.error) throw library.error;
  return library.writeHandoff(order.folder, handoff, { ordered: order.task, run: order.run });
}

export function noteRefusal(gate, tool) {
  if (order.state !== 'read') return;
  try { library.noteStop(order.folder, { gate, what: tool }, { ordered: order.task }); } catch { /* the refusal stands without its record */ }
}

export function noteDeny(gate, tool) {
  if (order.state !== 'read' || typeof tool !== 'string' || !tool) return; // a call that names no tool is not counted by task
  try {
    if (performance.now() > NOTE_UNTIL_MS) return;
    stopBudget();
    noteRefusal(gate, tool);
  } catch { /* the deny stands without its record */ }
}
