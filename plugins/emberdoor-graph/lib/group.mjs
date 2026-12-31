/**
 * Groups of files along the boundaries people declared: the nearest folder below the root that holds the manifest of
 * a package, else the folder of the first level. No edge is looked at, so the same list of files gives the same
 * groups, and editing an import moves nothing. The price: a subsystem that cuts across folders is not found.
 */
import path from 'node:path';

const MANIFESTS = new Set(['package.json', 'pyproject.toml', 'setup.py', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'go.mod', 'Cargo.toml', 'composer.json']);
const PLUGIN = '/.claude-plugin/plugin.json';
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The folders below the root that hold a manifest. */
function boundaries(files) {
  const found = new Set();
  for (const f of files) {
    if (f.endsWith(PLUGIN)) found.add(f.slice(0, -PLUGIN.length));
    else if (f.includes('/') && MANIFESTS.has(path.posix.basename(f))) found.add(path.posix.dirname(f));
  }
  return found;
}

/** `[{ id, name, nodes }]`, sorted. `idOf(file)` is the node of a file and `nameOf(folder)` the name its package.json gives. */
export function groupFiles(files, idOf, nameOf) {
  const packages = boundaries(files);
  const groups = new Map();
  for (const f of files) {
    let at = path.posix.dirname(f);
    while (at !== '.' && !packages.has(at)) at = path.posix.dirname(at);
    const [kind, folder] = at !== '.' ? ['package', at] : ['folder', f.includes('/') ? f.slice(0, f.indexOf('/')) : '.'];
    const id = `${kind}:${folder}`;
    if (!groups.has(id)) groups.set(id, { id, name: (kind === 'package' && nameOf(folder)) || path.posix.basename(folder), nodes: [] });
    groups.get(id).nodes.push(idOf(f));
  }
  return [...groups.values()].map((g) => ({ ...g, nodes: g.nodes.sort(cmp) })).sort((a, b) => cmp(a.id, b.id));
}

/** The folder of a group, which is also what a person opens. */
export const folderOfGroup = (g) => g.id.slice(g.id.indexOf(':') + 1);

const BETWEEN = ['imports', 'references', 'exports'];

/** `{ inside, across, links }`: for each group the edges in it and over its border, and for two groups the first edge and how many. */
export function groupEdges(graph, kinds = BETWEEN) {
  const of = new Map(graph.groups.flatMap((g) => g.nodes.map((id) => [id, g.id])));
  const count = new Map(graph.groups.map((g) => [g.id, { inside: 0, across: 0 }]));
  const links = new Map();
  for (const e of graph.edges) {
    const [a, b] = [of.get(e.from), of.get(e.to)];
    if (a === undefined || b === undefined || !kinds.includes(e.kind) || e.basis === 'inferred') continue;
    if (a === b) { count.get(a).inside += 1; continue; }
    count.get(a).across += 1;
    count.get(b).across += 1;
    const key = `${a}\0${b}`;
    if (links.has(key)) links.get(key).edges += 1; else links.set(key, { from: a, to: b, first: e, edges: 1 });
  }
  return { count, links: [...links.values()].sort((x, y) => cmp(x.from, y.from) || cmp(x.to, y.to)) };
}

/** Edges inside divided by all edges that touch the group; no figure where there is no edge. */
export const cohesion = ({ inside, across }) => (inside + across ? (inside / (inside + across)).toFixed(2) : 'n/a');
