# foundry-graph

Incubating, off by default.

A graph of the project's files: what imports what, what a workflow or a document points at, what a
package declares. Every edge carries the file and line it was read from. A query on a tree that
changed since the build answers "could not measure" instead of the old answer.

```bash
node scripts/graph.mjs build --root /path/to/project
node scripts/graph.mjs importers src/a.mjs --root /path/to/project
```

Commands: `build`, `status`, `importers`, `imports`, `show`, `outline`, `find`. Exit 0 answered,
1 no match or stale status, 2 could not measure.

Needs Node 22 or later, and git in a git repository (to honour the ignore rules). No other
dependency, no network, and no write outside `.foundry/graph/`.

## Limits

- Import edges exist for JavaScript and TypeScript only, and only for literal specifiers. Path
  aliases are not followed. The answer counts what it could not follow.
- Edges come from a scanner and patterns, not from a syntax tree: they can be wrong in both
  directions. JSX text and unusual regular expressions are the likeliest places.
- An impact list is a place to look, not proof that nothing else breaks.
- Name matching has no notion of meaning.
- A graph committed to the repository is trusted as to its edges once its digest matches the tree.
  `build --check` is what verifies them.
- Outside a git repository no ignore rules apply.
- Line endings are part of a file's hash, so a checkout that rewrites them gives another graph.
