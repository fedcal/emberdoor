/**
 * Fresh means: the files in scope today, with their hashes, are exactly the ones the graph was
 * built from, by the same extractor versions. The whole tree is hashed, not only the files an
 * answer cites: a new importer is in no cited file.
 */
import { scan, treeDigest } from './scope.mjs';
import { EXTRACTORS } from './extract.mjs';

export function freshness(root, settings, graph) {
  const now = [];
  const { shown, skipped, ignoreRules } = scan(root, settings, (f) => now.push({ path: f.rel, sha256: f.sha256 }));
  const then = new Map(graph.nodes.filter((n) => n.kind === 'file').map((n) => [n.path, n.sha256]));
  const changed = [];
  const added = [];
  for (const f of now) {
    if (!then.has(f.path)) added.push(f.path);
    else if (then.get(f.path) !== f.sha256) changed.push(f.path);
    then.delete(f.path);
  }
  const removed = [...then.keys()];
  const extractors = EXTRACTORS.filter((x) => !graph.build.extractors.some((g) => g?.id === x.id && g.version === x.version)).map((x) => x.id);
  const fresh = !changed.length && !added.length && !removed.length && !extractors.length && treeDigest(now) === graph.build.digest;
  return { fresh, changed, added, removed, extractors, skipped, shown, ignoreRules };
}
