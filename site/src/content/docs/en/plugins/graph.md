---
title: foundry-graph
description: "A graph of the project's files: what imports what, with the line it was read from, and no answer when the tree has changed."
sidebar:
  order: 14
last_reviewed: "2026-12-24"
---

`foundry-graph` builds a graph of the files in a project and answers questions from it: which files
import this one, what this file imports, what a workflow or a document points at. Every answer line
carries the file and line it was read from. It uses no model, no network and no dependency beyond
Node and git.

It is **incubating** and off by default.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `foundry-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/foundry
/plugin install foundry-graph@foundry
/plugin enable foundry-graph@foundry
```
<!-- gen:enable:end -->

## Use it

Ask the agent, or run the script of the installed plugin yourself:

```bash
node scripts/graph.mjs build --root /path/to/project
node scripts/graph.mjs importers src/orders.ts --root /path/to/project
```

| Command | Answer |
|---|---|
| `build` | writes `.foundry/graph/graph.json`; `--check` writes nothing and exits 1 when the stored file differs |
| `status` | fresh or stale, what was left out and why, what each extractor cannot see |
| `importers <file>`, `imports <file>` | import edges into or out of a file |
| `show <file>` | every edge of a file, including workflow, manifest and document references |
| `outline <file>` | headings of a Markdown file with their line ranges |
| `find <text>` | files, folders, packages and headings by name |

`--budget <tokens>` caps an answer and says how many lines were left out; the figure is an estimate
of characters divided by four. There is no `foundry graph` command yet.

| Exit | Meaning |
|---|---|
| 0 | answered; `status`: fresh |
| 1 | no file of that name or several; `status`: stale |
| 2 | could not measure: no graph, the tree changed since the build, or part of the scope could not be read |

A query rebuilds the graph from the tree and answers only when the stored file is byte for byte that
rebuild. A changed tree, or a graph file that says something else, answers nothing and names the
changed files. `--allow-stale` answers from the stored file under a first line reading `STALE`, which
says it was not verified.

An import that cannot be proven gets no edge: a computed specifier, an alias, a name no manifest
declares, a workspace package without one certain entry, or anything written after the first JSX tag
of a file. The answer counts them in a note.

## What is never read

Files ignored by git, links, nested repositories, `node_modules`, files larger than
`graph.maxFileBytes`, and names that usually hold secrets (`.env`, keys, credential files, a
`secrets` folder). A file with a sensitive name is not opened and its name is not printed. The graph
holds names, not file contents. Front matter, HTML comments and code blocks give no heading, and a
heading or package name shaped like a credential, or holding a `NAME=value`, is replaced by
`[redacted]` and counted.

A checkout is treated as untrusted: the git settings that make a file listing run a program are
forced off, a git configuration that points at another work tree stops the build, a
`.foundry/graph` that is a link is neither written nor read, and a tree over the file, record or time
limit is not measured rather than cut. The project's settings can lower a limit, not raise it.

## The graph file

`graph.v1` is a kernel contract: check a file with `foundry validate graph.v1 .foundry/graph/graph.json`.
The file is not for committing: `build` writes a `.gitignore` beside it that ignores the folder. It
can be rebuilt at any time.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|

| Agent | Use it when | Writes |
|---|---|---|
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `query-project-graph` | `/foundry-graph:query-project-graph importers\|imports\|show\|outline <file> \| find <text> \| status \| build` | `/foundry-graph:query-project-graph importers src/orders.ts` |

| Skill | Use it when | Input → output |
|---|---|---|
| `query-project-graph` | Use before reading many files to orient, before moving or deleting a file, or when a change needs the list of its direct importers. Not for symbol or call analysis, not for languages other than JavaScript and TypeScript imports, and an empty answer is not proof that nothing depends on a file. | project tree -> graph.v1 -> lines with path:line |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `query-project-graph` | `sonnet` | `low` | you or Claude | Allowed tools: `Read`, `Bash` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- Edges come from a scanner and patterns, not from a syntax tree: they can be wrong in both
  directions.
- Import edges exist for JavaScript and TypeScript only, and only for literal specifiers. A computed
  or aliased import is counted, not followed.
- There is no symbol, call or inheritance edge.
- Name matching has no notion of meaning.
- An impact list is a place to look, not proof that nothing else breaks.
- `.vue`, `.svelte`, `.astro` and HTML files can import and are not read for imports. `require.resolve`
  and workers started with `new URL()` are not seen.
- Outside a git repository no ignore rules apply.
- Nothing is claimed about what a session spends with the graph: no model run has measured it.
