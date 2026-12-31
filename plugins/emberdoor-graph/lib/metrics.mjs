/**
 * Counts, in the project's own metrics log and nowhere else (REQ-GRAPH-029): that a graph was built, asked
 * or found stale. Never the question, never a path. A project with no state folder records nothing.
 */
import path from 'node:path';
import { hasState, stateBase } from './state-folders.mjs';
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
