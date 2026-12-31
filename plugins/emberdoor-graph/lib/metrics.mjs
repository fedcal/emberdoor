/**
 * Counts, in the project's own metrics log and nowhere else (REQ-GRAPH-029): that a graph was built, asked
 * or found stale. Never the question, never a path. A project with no state folder records nothing.
 */
import path from 'node:path';
import { hasState, stateBase, stateName } from './state-folders.mjs';
import { readLayers } from './layers.mjs';
import { redact } from './redact.mjs';
import { safeAppend } from './safe-write.mjs';

const MAX_BYTES = 5 * 1024 * 1024; // as the kernel's own recorder
const KINDS = Object.freeze({ graph_build: ['files', 'extracted'], graph_lookup: ['results'], graph_stale: [] });

export function record(root, kind, counts = {}) {
  if (!hasState(root)) return;
  const kept = Object.fromEntries(KINDS[kind].filter((k) => Number.isInteger(counts[k])).map((k) => [k, counts[k]]));
  try {
    safeAppend(root, path.join(stateBase(root), 'metrics', 'events.jsonl'), `${JSON.stringify({ ts: new Date().toISOString(), kind, ...kept })}\n`, { maxBytes: MAX_BYTES, rolled: 'events.1.jsonl' });
  } catch { /* a count that cannot be written must not lose the answer */ }
}

const QUERIES = 'graph-queries.jsonl';

/** Is the log of questions kept, and where (REQ-GRAPH-048)? Off unless a layer says `graph.queryLog: true`; unreadable settings are "off". */
export function queryLog(root) {
  let on = false;
  try { on = hasState(root) && readLayers(root).value('graph.queryLog').value === true; } catch { /* off */ }
  return { on, where: `${stateName(root)}/metrics/${QUERIES}` };
}

/** The question as it was asked, and what came of it: never a line of a file. Kept on this machine, in the project's own state folder. */
export function logQuery(root, question, names, { code, results }) {
  if (!queryLog(root).on) return;
  const row = { ts: new Date().toISOString(), question, names: names.slice(0, 50).map((n) => redact(n).text), code, results: Array.isArray(results) ? results.length : results?.files?.length ?? 0 };
  try { safeAppend(root, path.join(stateBase(root), 'metrics', QUERIES), `${JSON.stringify(row)}\n`, { maxBytes: MAX_BYTES, rolled: 'graph-queries.1.jsonl' }); } catch { /* as record() */ }
}
