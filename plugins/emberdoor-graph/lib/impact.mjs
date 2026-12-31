/**
 * What a change touches: the files that import the changed ones, the files that import those, and what
 * points at any of them. Every line is one edge with the place it was read from, so each step of a chain
 * can be opened and checked.
 *
 * An import carries a change further. A document or a workflow that names a file is listed and not
 * followed: a page that links a script does not pass the script's change on to the pages linking it. The same
 * holds for a record (a fact, a decision, a requirement) that names a file, or a folder the file lies in.
 */
const CARRIES = new Set(['imports', 'exports']);
const NAMES = new Set(['constrains', 'references']);

/** The id of the folder each file and folder lies in. */
export const folderOf = (graph) => new Map(graph.edges.filter((e) => e.kind === 'contains' && e.from.startsWith('directory:')).map((e) => [e.to, e.from]));
/** The folders above a node, nearest first. */
export function above(folders, id) {
  const list = [];
  for (let at = folders.get(id); at !== undefined; at = folders.get(at)) list.push(at);
  return list;
}

/** Edges by the node they end at, in the order the graph lists them. */
function incoming(graph) {
  const into = new Map();
  for (const e of graph.edges) {
    if (e.basis === 'inferred' || !(CARRIES.has(e.kind) || NAMES.has(e.kind))) continue;
    const list = into.get(e.to);
    if (list) list.push(e); else into.set(e.to, [e]);
  }
  return into;
}

/**
 * `steps`: `{ distance, edge }`, nearest first: for each file reached, the edge that reached it first. A file
 * that names a changed one and imports it further on has a line for each.
 * `files`: the ids reached, the changed ones left out. `cut`: true when `depth` stopped the walk.
 */
export function impact(graph, changed, { depth = Infinity } = {}) {
  const into = incoming(graph);
  const folders = folderOf(graph);
  const at = (e) => `${e.evidence.path}:${e.evidence.line}`;
  /** Of two edges read from one line of a document, the one that names the record is kept. */
  const onto = (id) => {
    const list = [...into.get(id) ?? [], ...above(folders, id).flatMap((dir) => into.get(dir) ?? [])];
    const lines = new Set(list.filter((e) => e.kind === 'constrains').map(at));
    return lines.size ? list.filter((e) => e.kind !== 'references' || !lines.has(at(e))) : list;
  };
  const start = new Set(changed.map((n) => n.id));
  const reached = new Set();
  const named = new Set();
  const steps = [];
  let front = [...start];
  let distance = 1;
  for (; front.length && distance <= depth; distance += 1) {
    const next = [];
    for (const id of front) {
      for (const edge of onto(id)) {
        if (start.has(edge.from) || reached.has(edge.from)) continue;
        if (CARRIES.has(edge.kind)) { reached.add(edge.from); next.push(edge.from); } else if (named.has(edge.from)) continue; else named.add(edge.from);
        steps.push({ distance, edge });
      }
    }
    front = next;
  }
  return { steps, files: new Set([...reached, ...named]), cut: front.some((id) => into.has(id)) };
}

/** One shortest chain of edges from `a` to `b`, in the direction the edges have; null when there is none. */
export function shortestPath(graph, a, b) {
  const out = new Map();
  for (const e of graph.edges) {
    if (e.basis === 'inferred' || e.kind === 'contains') continue;
    const list = out.get(e.from);
    if (list) list.push(e); else out.set(e.from, [e]);
  }
  const via = new Map([[a.id, null]]);
  const queue = [a.id];
  for (let i = 0; i < queue.length && !via.has(b.id); i += 1) {
    for (const e of out.get(queue[i]) ?? []) if (!via.has(e.to)) { via.set(e.to, e); queue.push(e.to); }
  }
  if (!via.has(b.id)) return null;
  const chain = [];
  for (let e = via.get(b.id); e; e = via.get(e.from)) chain.unshift(e);
  return chain;
}

/** Nodes within `depth` edges of `node` in either direction, nearest first, each with the edge that reached it. */
export function neighbours(graph, node, depth) {
  const beside = new Map();
  const link = (id, other, edge) => { const list = beside.get(id); if (list) list.push([other, edge]); else beside.set(id, [[other, edge]]); };
  for (const e of graph.edges) if (e.basis !== 'inferred' && e.kind !== 'contains') { link(e.from, e.to, e); link(e.to, e.from, e); }
  const seen = new Set([node.id]);
  const steps = [];
  let front = [node.id];
  for (let distance = 1; front.length && distance <= depth; distance += 1) {
    const next = [];
    for (const id of front) for (const [other, edge] of beside.get(id) ?? []) if (!seen.has(other)) { seen.add(other); next.push(other); steps.push({ distance, edge }); }
    front = next;
  }
  return steps;
}
