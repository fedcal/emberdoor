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

/**
 * Is the log of questions kept, and where (REQ-GRAPH-048)? Off unless the person's own settings say so: true, or "text"
 * for what they typed as well. A project cannot turn it on for them; its lock can hold it off. Unreadable settings are "off".
 */
export function queryLog(root) {
  let said;
  try { said = hasState(root) ? readLayers(root).own('graph.queryLog') : undefined; } catch { /* off */ }
  return { on: said === true || said === 'text', text: said === 'text', where: `${stateName(root)}/metrics/${QUERIES}` };
}

/** Which command, on which day, about which files of the graph, and what came of it. Never a line of a file. */
export function logQuery(root, graph, question, names, { code, results }) {
  const { on, text } = queryLog(root);
  if (!on) return;
  const known = new Set(graph.nodes.filter((n) => n.kind === 'file').map((n) => n.path));
  const name = (typed) => {
    const rel = path.relative(root, path.resolve(root, typed)).split(path.sep).join('/');
    if (known.has(rel)) return rel;
    if (rel.startsWith('..') || path.isAbsolute(typed) || path.isAbsolute(rel)) return '(outside the project)';
    return text ? redact(typed).text : '(text)';
  };
  const row = { day: new Date().toISOString().slice(0, 10), question, names: names.slice(0, 50).map(name), code, results: Array.isArray(results) ? results.length : results?.files?.length ?? 0 };
  try { safeAppend(root, path.join(stateBase(root), 'metrics', QUERIES), `${JSON.stringify(row)}\n`, { maxBytes: MAX_BYTES, rolled: 'graph-queries.1.jsonl' }); } catch { /* as record() */ }
}
