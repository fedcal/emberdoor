/**
 * Reading and writing the graph folder, `<state folder>/graph/`. A checkout may ship that folder as a
 * link to somewhere else, or a graph of its own: neither a write nor a read leaves the project
 * (lib/safe-write.mjs), and a file that is not a graph is "no readable graph".
 */
import fs from 'node:fs';
import path from 'node:path';
import { CouldNotMeasure } from './scope.mjs';
import { MAX_GRAPH_BYTES } from './build.mjs';
import { hasState, stateBase, stateName } from './state-folders.mjs';
import { checkWritable, safeWrite } from './safe-write.mjs';

/** The path to show to a person, with the state folder under the name this project has it. */
export const graphRel = (root) => `${stateName(root)}/graph/graph.json`;
const at = (root, name) => path.join(stateBase(root), 'graph', name);

/** What git leaves out of the folder. A tracked graph leaves out the manifest and the page, which each machine makes. */
const IGNORED = { tracked: 'manifest.json\nview.html\n', ignored: '*\n' };

/**
 * Writes the graph, then the manifest that describes it, each to a new file renamed over the old one: an
 * interrupted build leaves the previous graph, and a manifest that does not match its graph is not used.
 * A project with no state folder is left as it is, because creating the folder switches the gates of
 * Emberdoor on for the project, and that is the choice of `emberdoor init`.
 */
export function writeGraph(root, text, { manifest = null, artifact = 'tracked' } = {}) {
  if (!hasState(root)) throw new CouldNotMeasure('this project has no state folder, and creating one would switch the Emberdoor gates on; run `emberdoor init` first, or ask with --live, which stores nothing');
  if (Buffer.byteLength(text) > MAX_GRAPH_BYTES) throw new CouldNotMeasure(`the graph would exceed ${MAX_GRAPH_BYTES} bytes; set graph.exclude`);
  try {
    if (readSmall(at(root, '.gitignore')) !== IGNORED[artifact]) safeWrite(root, at(root, '.gitignore'), IGNORED[artifact]);
    safeWrite(root, at(root, 'graph.json'), text);
    if (manifest !== null) safeWrite(root, at(root, 'manifest.json'), manifest);
  } catch (err) {
    throw new CouldNotMeasure(`cannot write ${graphRel(root)}: ${err.message}`);
  }
}

/** Writes the page of `view` beside the graph, and returns the path to show. */
export function writeView(root, text, artifact) {
  if (Buffer.byteLength(text) > MAX_GRAPH_BYTES) throw new CouldNotMeasure(`the page would exceed ${MAX_GRAPH_BYTES} bytes; set graph.exclude`);
  try {
    if (readSmall(at(root, '.gitignore')) !== IGNORED[artifact]) safeWrite(root, at(root, '.gitignore'), IGNORED[artifact]);
    safeWrite(root, at(root, 'view.html'), text);
  } catch (err) {
    throw new CouldNotMeasure(`cannot write the page: ${err.message}`);
  }
  return at(root, 'view.html');
}

const readSmall = (file) => { try { return fs.lstatSync(file).isFile() ? fs.readFileSync(file, 'utf8') : null; } catch { return null; } };

/** A file of the graph folder, or null when it is not there. Never through a link. */
function readOwn(root, name) {
  const file = at(root, name);
  try { checkWritable(root, file); } catch (err) { throw new CouldNotMeasure(err.message); }
  let stat;
  try { stat = fs.lstatSync(file); } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new CouldNotMeasure(`cannot inspect ${name} (${err.code})`);
  }
  if (stat.size > MAX_GRAPH_BYTES) throw new CouldNotMeasure(`${name} is larger than ${MAX_GRAPH_BYTES} bytes and was not read`);
  try { return fs.readFileSync(file, 'utf8'); } catch (err) { throw new CouldNotMeasure(`cannot read ${name} (${err.code})`); }
}

/** The stored text, or null when there is none. */
export const readText = (root) => readOwn(root, 'graph.json');
export const readManifestText = (root) => { try { return readOwn(root, 'manifest.json'); } catch { return ''; } };

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const BASES = ['parsed', 'matched', 'declared', 'inferred'];

/** A root-relative path that cannot leave the project; the pattern of `graph.v1`. */
// eslint-disable-next-line no-control-regex
export const INSIDE = /^(?![/~]|[A-Za-z]:|\.\.?(?:\/|$))(?!.*\/(?:\.\.?)?(?:\/|$))[^\\\u0000-\u001f\u007f-\u009f]+$/;

const isText = (v) => typeof v === 'string';
const goodBuild = (b) => isObject(b) && isText(b.digest)
  && [b.extractors, b.unresolved, b.errors, b.skipped].every((l) => Array.isArray(l) && l.every(isObject))
  && b.extractors.every((x) => isText(x.id) && isText(x.version))
  && b.unresolved.every((u) => isText(u.path) && Number.isInteger(u.line) && isText(u.reason))
  && b.errors.every((e) => isText(e.path) && isText(e.extractor) && isText(e.reason))
  && b.skipped.every((s) => isText(s.reason) && Number.isInteger(s.count));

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
  try { g = JSON.parse(text); } catch { throw new CouldNotMeasure(`${graphRel(root)} is not valid JSON`); }
  const ok = isObject(g) && g.schema === 'graph.v1' && goodBuild(g.build)
    && Array.isArray(g.nodes) && Array.isArray(g.edges)
    && g.nodes.every((n) => isObject(n) && typeof n.id === 'string' && typeof n.kind === 'string' && typeof n.name === 'string' && (n.path === undefined || typeof n.path === 'string'))
    && g.edges.every((e) => isObject(e) && typeof e.from === 'string' && typeof e.to === 'string' && typeof e.kind === 'string'
      && BASES.includes(e.basis) && typeof e.extractor === 'string' && isObject(e.evidence) && typeof e.evidence.path === 'string' && Number.isInteger(e.evidence.line));
  if (!ok || !consistent(g)) throw new CouldNotMeasure(`${graphRel(root)} is not a graph.v1 graph`);
  return g;
}
