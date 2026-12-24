/**
 * Reading and writing `.foundry/graph/graph.json`. A checkout may ship that folder as a link to
 * somewhere else, or a graph of its own: neither a write nor a read leaves the project, and a file
 * that is not a graph is "no readable graph".
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CouldNotMeasure } from './scope.mjs';
import { GRAPH_REL, MAX_GRAPH_BYTES } from './build.mjs';

const lstat = (p) => { try { return fs.lstatSync(p); } catch (err) { if (err.code === 'ENOENT') return null; throw new CouldNotMeasure(`cannot inspect ${path.basename(p)} (${err.code})`); } };

/** The absolute graph path, refusing any link or non-folder on the way. */
function graphPath(root, { create = false } = {}) {
  let at = fs.realpathSync(root);
  const parts = GRAPH_REL.split('/');
  for (const [n, part] of parts.entries()) {
    at = path.join(at, part);
    let stat = lstat(at);
    const last = n === parts.length - 1;
    if (stat?.isSymbolicLink()) throw new CouldNotMeasure(`${parts.slice(0, n + 1).join('/')} is a link; the graph is only read and written inside the project`);
    if (stat && (last ? !stat.isFile() : !stat.isDirectory())) throw new CouldNotMeasure(`${parts.slice(0, n + 1).join('/')} is not ${last ? 'a file' : 'a folder'}`);
    if (!stat && !last && create) { fs.mkdirSync(at); stat = lstat(at); }
  }
  return at;
}

export function writeGraph(root, text) {
  if (Buffer.byteLength(text) > MAX_GRAPH_BYTES) throw new CouldNotMeasure(`the graph would exceed ${MAX_GRAPH_BYTES} bytes; set graph.exclude`);
  try {
    const target = graphPath(root, { create: true });
    // The graph is not for committing: its folder ignores itself. `wx` writes through no link.
    try { fs.writeFileSync(path.join(path.dirname(target), '.gitignore'), '*\n', { flag: 'wx' }); } catch (err) { if (err.code !== 'EEXIST') throw err; }
    const tmp = `${target}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, text, { flag: 'wx' });
    fs.renameSync(tmp, target); // an interrupted build leaves the previous graph
  } catch (err) {
    if (err instanceof CouldNotMeasure) throw err;
    throw new CouldNotMeasure(`cannot write ${GRAPH_REL} (${err.code || 'error'})`);
  }
}

/** The stored text, or null when there is none. */
export function readText(root) {
  const file = graphPath(root);
  const stat = lstat(file);
  if (!stat) return null;
  if (stat.size > MAX_GRAPH_BYTES) throw new CouldNotMeasure(`${GRAPH_REL} is larger than ${MAX_GRAPH_BYTES} bytes and was not read`);
  return fs.readFileSync(file, 'utf8');
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const BASES = ['parsed', 'matched', 'declared', 'inferred'];

/** A root-relative path that cannot leave the project; the pattern of `graph.v1`. */
// eslint-disable-next-line no-control-regex
const INSIDE = /^(?![/~]|[A-Za-z]:|\.\.?(?:\/|$))(?!.*\/(?:\.\.?)?(?:\/|$))[^\\\u0000-\u001f\u007f-\u009f]+$/;

/** What a schema cannot check: ids are unique and match their kind, every edge ends at a node. */
function consistent(g) {
  const roots = new Set((Array.isArray(g.roots) ? g.roots : []).map((r) => r?.id));
  const ids = new Set();
  for (const n of g.nodes) {
    const m = /^([a-z]+):([a-z0-9][a-z0-9-]{0,63})\//.exec(n.id);
    if (!m || m[1] !== n.kind || !roots.has(m[2]) || ids.has(n.id)) return false;
    if (n.path !== undefined && !INSIDE.test(n.path)) return false;
    if (n.kind === 'file' && n.path === undefined) return false;
    ids.add(n.id);
  }
  return g.edges.every((e) => ids.has(e.from) && ids.has(e.to) && INSIDE.test(e.evidence.path));
}

export function readGraph(root, text = readText(root)) {
  if (text === null) throw new CouldNotMeasure('there is no graph');
  let g;
  try { g = JSON.parse(text); } catch { throw new CouldNotMeasure(`${GRAPH_REL} is not valid JSON`); }
  const ok = isObject(g) && g.schema === 'graph.v1' && isObject(g.build) && typeof g.build.digest === 'string'
    && Array.isArray(g.build.extractors) && Array.isArray(g.build.unresolved) && Array.isArray(g.nodes) && Array.isArray(g.edges)
    && g.nodes.every((n) => isObject(n) && typeof n.id === 'string' && typeof n.kind === 'string' && typeof n.name === 'string' && (n.path === undefined || typeof n.path === 'string'))
    && g.edges.every((e) => isObject(e) && typeof e.from === 'string' && typeof e.to === 'string' && typeof e.kind === 'string'
      && BASES.includes(e.basis) && typeof e.extractor === 'string' && isObject(e.evidence) && typeof e.evidence.path === 'string' && Number.isInteger(e.evidence.line));
  if (!ok || !consistent(g)) throw new CouldNotMeasure(`${GRAPH_REL} is not a graph.v1 graph`);
  return g;
}
