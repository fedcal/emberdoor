/**
 * Fresh means: the stored graph is, byte for byte, what building the tree gives now. Recomputing
 * only the file digests would believe a graph that came with the repository, with its edges
 * rewritten and its digests left right, so the whole graph is built again, in full, and compared.
 */
import { build, serialise } from './build.mjs';

const hashes = (graph) => new Map(graph.nodes.filter((n) => n.kind === 'file').map((n) => [n.path, n.sha256]));

/** Files that differ between two graphs, each list in path order. */
export function changes(before, after) {
  const then = before ? hashes(before) : new Map();
  const now = hashes(after);
  return {
    changed: [...now].filter(([p, sha]) => then.has(p) && then.get(p) !== sha).map(([p]) => p),
    added: [...now.keys()].filter((p) => !then.has(p)),
    removed: [...then.keys()].filter((p) => !now.has(p)),
  };
}

/** `text` is the stored file and `stored` the same, parsed. `built` is what to answer from. */
export function freshness(root, settings, text, stored) {
  const { graph: built, shown, ignored, dangling, open, gone, doubts, unopened } = build(root, settings);
  const extractors = built.build.extractors.filter((x) => !stored.build.extractors.some((g) => g?.id === x.id && g.version === x.version)).map((x) => x.id);
  return { fresh: serialise(built) === text, built, dangling, open, gone, doubts, unopened, ...changes(stored, built), extractors, shown, ignored };
}
