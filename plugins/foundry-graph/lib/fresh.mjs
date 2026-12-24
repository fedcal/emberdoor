/**
 * Fresh means: the stored graph is, byte for byte, what building the tree gives now. Recomputing
 * only the file digests would believe a graph that came with the repository, with its edges
 * rewritten and its digests left right, so the whole graph is rebuilt and compared.
 */
import { build, serialise } from './build.mjs';

const hashes = (graph) => new Map(graph.nodes.filter((n) => n.kind === 'file').map((n) => [n.path, n.sha256]));

/** `text` is the stored file and `stored` the same, parsed. `built` is what to answer from. */
export function freshness(root, settings, text, stored) {
  const { graph: built, shown } = build(root, settings);
  const fresh = serialise(built) === text;
  const then = hashes(stored);
  const changed = [];
  const added = [];
  for (const [file, sha] of hashes(built)) {
    if (!then.has(file)) added.push(file);
    else if (then.get(file) !== sha) changed.push(file);
    then.delete(file);
  }
  const extractors = built.build.extractors.filter((x) => !stored.build.extractors.some((g) => g?.id === x.id && g.version === x.version)).map((x) => x.id);
  return { fresh, built, changed, added, removed: [...then.keys()], extractors, shown };
}
