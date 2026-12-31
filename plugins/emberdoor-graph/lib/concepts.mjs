/** What a model said about documents, as a graph.v1 of its own: every edge is `inferred`, quotes its line, and carries the model's number. */
import path from 'node:path';
import { cmp, conceptId, fileNode } from './build.mjs';
import { line } from './query.mjs';
import { redact } from './redact.mjs';
import { safeWrite } from './safe-write.mjs';
import { treeDigest } from './scope.mjs';
import { stateBase, stateName } from './state-folders.mjs';

const plain = (s) => s.replace(/\s+/g, ' ').trim();

/** `{ graph, lines, dropped }` from `[{ file, list }]`. A concept whose quote is not in the file is dropped: it has no evidence. */
export function conceptGraph(root, read, provider) {
  const extractor = `model-${provider}`;
  const nodes = new Map();
  const edges = new Map();
  const lines = [];
  let dropped = 0;
  for (const { file, list } of read) {
    const from = fileNode(file);
    nodes.set(from.id, from);
    const texts = file.text.split(/\r?\n/).map(plain);
    for (const c of list) {
      const quote = typeof c?.quote === 'string' ? plain(c.quote) : '';
      const at = quote.length >= 3 ? texts.findIndex((l) => l.includes(quote)) : -1;
      const good = typeof c?.name === 'string' && c.name.trim() && c.name.length <= 120 && typeof c.confidence === 'number' && c.confidence >= 0 && c.confidence <= 1;
      if (at < 0 || !good || redact(c.name).redacted) { dropped += 1; continue; }
      const node = { id: conceptId(plain(c.name)), kind: 'concept', name: plain(c.name) };
      nodes.set(node.id, node);
      const edge = { from: from.id, to: node.id, kind: 'documents', basis: 'inferred', evidence: { path: file.rel, line: at + 1 }, extractor, confidence: { value: c.confidence, assignedBy: 'model' } };
      if (!edges.has(`${edge.from}\0${edge.to}`)) lines.push(line({ edge, other: node }));
      edges.set(`${edge.from}\0${edge.to}`, edge);
    }
  }
  const files = read.map((r) => r.file).sort((a, b) => cmp(a.rel, b.rel));
  const graph = {
    schema: 'graph.v1', producedBy: 'emberdoor-graph', roots: [{ id: 'root', label: '.' }],
    build: {
      complete: true, digest: treeDigest(files.map((f) => ({ path: f.rel, sha256: f.sha256 }))),
      extractors: [{ id: extractor, version: '1', tier: 3, files: files.length, blind: 'a model wrote these names and numbers; it can miss a concept and can be wrong about one' }],
      skipped: [], extractorErrors: 0, errors: [], unresolved: [], redacted: 0,
    },
    nodes: [...nodes.values()].sort((a, b) => cmp(a.id, b.id)), edges: [...edges.values()].sort((a, b) => cmp(a.from, b.from) || cmp(a.to, b.to)), groups: [],
  };
  return { graph, lines, dropped };
}

/** Beside the graph, where git leaves it out and no question looks. */
export function writeConcepts(root, text) {
  safeWrite(root, path.join(stateBase(root), 'scratch', 'graph-concepts.json'), text);
  return `${stateName(root)}/scratch/graph-concepts.json`;
}
