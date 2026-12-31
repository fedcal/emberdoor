/**
 * An incremental build: a file that did not change is not extracted again, and what it added to the
 * graph is taken from the previous one. The result is byte for byte the full build (a test holds it),
 * because a file's part is taken over only when everything it was resolved against is the same: the
 * list of files, the package manifests, the aliases and the extractors. When one of those changed the
 * build is a full one.
 *
 * `manifest.json` beside the graph records the hashes this is decided on. Neither file is evidence: they
 * may have come with the checkout. A query never answers from them without a full build of its own, so
 * a forged part makes the graph stale and not wrong (lib/fresh.mjs).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { build, fileId } from './build.mjs';
import { EXTRACTORS } from './extract.mjs';
import { RESOLVER } from './resolve.mjs';
import { RECORD_KINDS } from './records.mjs';
import { INSIDE, readGraph, readManifestText, readText } from './store.mjs';

const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const readBy = (rel) => Object.fromEntries(EXTRACTORS.filter((x) => x.handles(rel)).map((x) => [x.id, x.version]));
/** A document that is only listed has a node and no hash (lib/sources.mjs). */
const wasRead = (n) => n.kind === 'file' && n.sha256 !== undefined;
const isPackageManifest = (rel) => EXTRACTORS.find((x) => x.id === 'json-manifest').handles(rel);

/** Everything the import of one file is resolved against, except the file itself. */
function contextOf(graph, settings) {
  const files = graph.nodes.filter(wasRead);
  return sha(JSON.stringify([
    files.map((n) => (isPackageManifest(n.path) ? [n.path, n.sha256] : n.path)),
    RESOLVER, EXTRACTORS.map((x) => [x.id, x.version]), Object.entries(settings.aliases).sort(),
  ]));
}

/** The settings that decide what a graph holds; the limits of a question do not. */
const settingsHash = (s) => sha(JSON.stringify([s.includes, s.exclude, Object.entries(s.aliases).sort(), s.maxFileBytes, s.maxFiles, s.artifact]));

/** The text of `manifest.json` for a finished build. One file per line. */
export function manifestOf({ graph, parts, times }, text, settings) {
  const rows = graph.nodes.filter(wasRead).map((n) => {
    const { weight, redacted } = parts.get(n.path);
    return `    ${JSON.stringify(n.path)}: ${JSON.stringify({ sha256: n.sha256, bytes: n.bytes, mtimeMs: times.get(n.path), extractors: readBy(n.path), weight, redacted })}`;
  });
  return `{\n  "schema": "emberdoor-graph-manifest",\n  "graph": "${sha(text)}",\n  "context": "${contextOf(graph, settings)}",\n  "settings": "${settingsHash(settings)}",\n  "files": {\n${rows.join(',\n')}\n  }\n}\n`;
}

/** What each file added to the stored graph, by path. */
function partsOf(graph, manifest) {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const parts = new Map(Object.entries(manifest.files).map(([p, m]) => [p, { nodes: [], edges: [], unresolved: [], dangling: [], errors: [], redacted: m.redacted, weight: m.weight }]));
  for (const n of graph.nodes) if (n.kind === 'heading' || RECORD_KINDS.includes(n.kind)) parts.get(n.path)?.nodes.push(n);
  for (const e of graph.edges) {
    if (e.extractor === 'fs') continue;
    const part = parts.get(e.evidence.path);
    if (!part || (e.from !== fileId(e.evidence.path) && !(RECORD_KINDS.includes(nodes.get(e.from).kind) && nodes.get(e.from).path === e.evidence.path))) continue;
    part.edges.push(e);
    if (e.to.startsWith('package:')) part.nodes.push(nodes.get(e.to));
  }
  for (const u of graph.build.unresolved) parts.get(u.path)?.unresolved.push(u);
  for (const e of graph.build.errors) parts.get(e.path)?.errors.push(e);
  return parts;
}

const goodEntry = (m) => isObject(m) && typeof m.sha256 === 'string' && isObject(m.extractors) && [m.weight, m.redacted, m.bytes].every((n) => Number.isInteger(n) && n >= 0) && typeof m.mtimeMs === 'number';

function parsed(text) {
  let manifest;
  try { manifest = JSON.parse(text); } catch { return null; }
  return isObject(manifest) && isObject(manifest.files) && Object.entries(manifest.files).every(([p, m]) => INSIDE.test(p) && goodEntry(m)) ? manifest : null;
}

/**
 * What the stamp of the last build says, for `emberdoor doctor`: the size and the time of each file it lists, asked
 * to the file system without opening one. A file added since is not seen, which only a build can tell.
 */
export function stampState(root, text, settings) {
  const manifest = parsed(readManifestText(root) ?? '');
  if (manifest === null) return { known: false };
  const moved = [];
  const gone = [];
  const updated = new Set();
  for (const [rel, m] of Object.entries(manifest.files)) {
    let stat = null;
    try { stat = fs.lstatSync(path.join(root, rel)); } catch { /* not there, or not reachable: gone for us */ }
    if (!stat?.isFile()) gone.push(rel);
    else if (stat.size !== m.bytes || stat.mtimeMs !== m.mtimeMs) moved.push(rel);
    for (const [id, version] of Object.entries(readBy(rel))) if (m.extractors[id] !== version) updated.add(id);
  }
  return { known: true, same: sha(text) === manifest.graph, set: settingsHash(settings) === manifest.settings, moved, gone, updated: [...updated] };
}

/** The previous graph and its manifest, or `{ reason }` why they cannot be used. */
function previous(root) {
  const text = readManifestText(root);
  if (text === null) return { reason: null }; // the first build
  const manifest = parsed(text);
  if (manifest === null) return { reason: 'manifest unreadable' };
  let graphText;
  let graph;
  try { graphText = readText(root); graph = readGraph(root, graphText); } catch { return { reason: 'the previous graph is not readable' }; }
  if (sha(graphText) !== manifest.graph) return { reason: 'the previous graph is not the one the manifest describes' };
  return { manifest, graph };
}

/**
 * Builds from the previous graph where that is sound, else in full. `extracted` counts the files that were
 * read by an extractor; `note` says why a full build was made in place of an incremental one.
 */
export function buildIncremental(root, settings) {
  const before = previous(root);
  const full = (note) => { const r = build(root, settings); return { ...r, note, extracted: r.parts.size }; };
  if (!before.manifest) return full(before.reason);
  const parts = partsOf(before.graph, before.manifest);
  let taken = 0;
  const reuse = (f) => {
    const m = Object.hasOwn(before.manifest.files, f.rel) ? before.manifest.files[f.rel] : null;
    if (!m || m.sha256 !== f.sha256 || isPackageManifest(f.rel) || JSON.stringify(m.extractors) !== JSON.stringify(readBy(f.rel))) return null;
    const part = parts.get(f.rel);
    // What was looked for is not in the graph, and whether it was left out depends on paths the graph does not list.
    if (part.unresolved.some((u) => ['missing', 'similar-name', 'excluded'].includes(u.reason))) return null;
    taken += 1;
    return part;
  };
  const r = build(root, settings, { reuse });
  if (contextOf(r.graph, settings) !== before.manifest.context) return full('the list of files, a package manifest, an alias or an extractor changed');
  return { ...r, note: null, extracted: r.parts.size - taken };
}
