---
title: emberdoor-graph
description: "Incubating. What depends on a file and what a change touches, with the line behind every edge, and no answer when the graph is stale."
sidebar:
  order: 14
last_reviewed: "2026-12-31"
---

`emberdoor-graph` answers two questions about a repository: what depends on this file, and what does this change touch. Every
answer line carries the file and line it was read from, and the notes under it say what could not be read.

It runs no model, runs no code of the project and sends nothing. It needs only Node and git.

:::caution[Incubating]
This plugin is off by default. Read [what it cannot see](#limits) before you rely on an answer.
:::

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-graph@emberdoor
/plugin enable emberdoor-graph@emberdoor
```
<!-- gen:enable:end -->

## Ask what a change touches

```bash
emberdoor graph impact src/orders.ts --live
git -c core.quotePath=false diff --name-only main...HEAD | emberdoor graph impact - --live
```

```text title="An answer"
3 file(s) reached from src/orders.ts
1  .github/workflows/ci.yml:12  references  src/orders.ts  [matched]
1  src/checkout.ts:4  imports  src/orders.ts  [matched]
2  src/app.ts:2  imports  src/checkout.ts  [matched]
note: an impact list is a place to look, not proof that nothing else breaks
```

The first number is the distance from the change. Imports are followed step by step. A document or a workflow that names a
file is listed and not followed. If the change deletes a file, the imports that still point at it are listed as
`target missing`.

Files that are tests by their name end with `test`, and the first line counts them. A fact, a runbook, a decision record or a
requirement that names one of the files, or a folder it lies in, is a `constrains` line with the id and title of the record.

The plugin's own script gives the same answers without the kernel: `node scripts/graph.mjs --help`.

### Certain and possible

A line ends with `[matched]` only when the file is certain. That is a short, closed list: a relative path, or a prefix you
mapped in `graph.aliases`, that one file alone fits; `paths` and `baseUrl` of a tsconfig that extends and references nothing; a
package the importer's own `package.json` declares by folder or as `workspace:`, or maps in `imports`; a Python relative
import, or a package or module beside the importer's top package when that folder is the top of the tree, a folder with
`pyproject.toml`, `setup.py` or `setup.cfg`, or its `src`; a Java class in its own source root, or in `src/main/java` asked from the tests.

Everything else that finds a file ends with `[possible: <why>]`: a tsconfig that extends another, `$lib` of SvelteKit, a
package the importer does not declare, two files that both fit, `require` under another name, a Python name of the
standard library, a Python module in any other folder, a component with a file for one platform (`Button.ios.tsx`), a Java class in another source root. `impact` goes on through a possible link, lists what lies behind it last, and
never counts it as reached. On a `references` line `[matched]` means that a text names the file, and no more. With only possible lines the exit code is 2.

| Command | Answer |
|---|---|
| `impact <file>...` | the files a change reaches, nearest first; `-` reads the names from standard input |
| `review-scope <commit>..<commit>` | what to open to review a range: the changed files, what depends on them directly, their tests, the records that name them. The first line has the length of each list; under a `--budget` every list shows its first lines and what is left out is counted. Exit 1: a changed file is not in the graph, because it was deleted, is ignored or was not read, for example for its size |
| `importers <file>`, `imports <file>` | import edges into or out of a file |
| `path <a> <b>` | one shortest chain of edges from one file to another |
| `neighbours <file>` | what is one step away, in either direction; `--depth` goes further |
| `show <file>` | every edge of a file, with workflow, manifest and document references |
| `outline <file>` | headings of a Markdown file with their line ranges |
| `find <text>` | files, folders, packages and headings by name |
| `stats` | counts by kind, and the files most others import; `--groups` gives files, edges and cohesion for each group |
| `report` | import cycles, the most imported files, the busiest groups, and the records that name a path which is not there |
| `report --map` | the groups and what leads from one to another, inside `--budget` (2000 when you give none) |
| `export --format <format>` | the graph as `graphml`, `dot`, `mermaid` or `svg` on standard output |
| `view` | writes one page to open in a browser; it needs a stored graph |
| `status` | fresh or stale, what was left out and why, what each extractor cannot see |
| `build` | stores the graph; `--check` writes nothing and exits 1 with the first path that differs |

`--budget <tokens>` caps an answer and says how many lines were left out. The figure is an estimate: characters divided by
four. `--json` gives the same edges with their evidence, all of them: `--budget` does not shorten it.

| Exit | Meaning |
|---|---|
| 0 | answered; `status`: fresh |
| 1 | no file of that name, or several; a changed file that is not in the graph; `status`: stale |
| 2 | could not measure: no graph, a changed tree, a language whose imports are not read, a scope that could not be read whole, or nothing found while a place that may hold a use was not read or not followed |

## When nothing is found

The graph never says that nothing uses a file. An empty answer is one of two:

- **Exit 0**, "no import was found in what was read". A load by a computed name, configuration or a tool cannot be excluded.
- **Exit 2**, when a place that may hold a use of this very file was not read or not followed: a line that names the file and
  gave no edge, an import that was not followed and could be this one, or a file or folder that was not opened. Up to five
  places are listed, with their line. A gap that does not concern the file does not count.

`impact` follows the same rule when only a document or a manifest names the file, and also looks at settings files that name
it by its path. Both answers end with the command that searches the text for the name, whatever `--budget` is. Run it before you delete or move a file, whatever the exit code.

```text title="An empty answer"
could not measure: no import of src/worker.ts was found, and 1 place(s) that may hold one were not read or not followed:
  src/pool.ts:7  names it, and nothing was followed there
next: search the text: git -C "/work/shop" grep --untracked -nF -e "worker"
```

## Records that name your files

Facts and runbooks of the state folder, decision records in a folder called `adr` or `decisions`, and requirements whose
heading or front matter starts with `REQ-` are read for the paths they name. `show`, `impact` and `review-scope` print the
record, its title and the line; the text of the record stays where it is, and nothing is written to it.

```text title="Records of a file"
docs/adr/0003-api.md:12  constrains  0003 One API (accepted)  [matched, through src/api/]
docs/adr/0002-store.md:9  constrains  0002 One store (superseded)  [matched]
packages/a/docs/adr/0001-pay.md:7  constrains  0001 Pay (status not read)  [possible: `src/pay.mjs` could be packages/a/src/pay.mjs or src/pay.mjs]
```

After the title of a decision stands the status its front matter, its `Status:` line or its `Status` heading begins with, when that is an
English word for one (proposed, draft, accepted, approved, rejected, deprecated, superseded, withdrawn, obsolete); otherwise
`status not read`. A fact with a last day shows `until` or, past that day (UTC), `expired`. A fact that a newer one replaces is not marked.

A path is `[matched]` when one file or folder fits it, from the folder of the record or from one of the folders above it. It is
`[possible]`, with what it could be, when two fit, when it is only the end of a longer path, when it is a name without a folder that
several files have, when it may be a part of a longer name (`my b.mjs`, `src/a,b.mjs`), and when it is a pattern such as `src/*.test.mjs` or `docs/<name>.md`. A pattern or a name that fits more than 50 files is
counted in one note and not listed for each file. `status` counts the words with no certain file, and `report` names the first ten, with the
patterns that fit nothing. When a record that may name the file is all that was found, the exit code is 2.

Naming a path is all that is proven. Open the record before you rely on it. A decision in another format than Markdown is not
read as a record: the answers count those files, and an empty answer names the ones that contain the path.

## Tools for the model

With the plugin on, Claude Code starts a local MCP server, `graph`, with seven tools that only read: `importers`, `imports`,
`impact`, `path`, `outline`, `find` and `status`. They give the same answers as the commands, from the stored graph, and
never build it, store anything or send anything. Every answer starts with a line that says whether the graph is fresh and which
folder was read:

```text title="First line of an answer"
fresh: true  tree: /work/shop
```

Read that folder. A session that works in another checkout of the project, such as an agent in its own worktree, would get answers
about the wrong files: use the command there. A stale or missing graph is an error with the command that builds it.

The names, descriptions and schemas of the seven tools are about 600 tokens, estimated at four characters per token. By default Claude
Code loads only the names and the instructions of a server at the start of a session, and a definition
[when it needs one](https://code.claude.com/docs/en/mcp) (read on 2026-12-31). With the plugin off they cost nothing.
`emberdoor tokens` prints the figure for your plugins. No session with these tools was compared with one without them, so
nothing is known about their effect on the cost of real work.

## Groups, map and exports

A group is the nearest folder with the manifest of a package, else the folder of the first level. Groups depend on the list of
files only, so two builds of one tree give the same groups. Cohesion is the share of a group's edges that stay inside it, and
`n/a` where there is none.

`mermaid` and `svg` draw at most 60 nodes. A larger graph, or `--groups`, gives a drawing of the groups, and the file says so.
`graphml` and `dot` hold every node and edge with its kind and basis. The exports are compared with stored examples; they
were not opened in Graphviz, Mermaid or a graph editor. Each file names what the graph could not read or follow; possible links are counted there, not drawn.

## See it in a browser

`emberdoor graph view` writes `view.html` beside the stored graph and prints its path. Open the file: it needs no server and no
network. Its own policy tells the browser to run only the scripts inside it and to make no request.

- **The drawing** goes from what uses to what is used. A dashed line is only possible.
- **The lists** under it hold the same boxes and lines as text, with the file and line that prove each one. Every entry is a
  button that opens what touches it, so the page works without a mouse and without the drawing.
- **Folders and search** reach every file.

A folder is drawn only where a record names it. With more than 150 files, packages, records and such folders (`graph.viewNodeLimit`) the page opens on the groups and says so. A view with
more boxes than that draws the first ones, says how many are left, and lists them all. The page was opened in Chrome on macOS;
other browsers and screen readers were not tried.

The page holds the names of your files: git ignores it, and you decide who gets a copy. A build never writes it. It is a
picture of one moment, so run `view` again after a build, and it shows nothing of what agents are doing.

## Store the graph, or do not

With `--live` the tree is read, the answer is given and nothing is stored. It works in any repository.

`emberdoor graph build` stores the graph in `.emberdoor/graph/graph.json`. In a project that never ran `emberdoor init` it
refuses, because creating that folder would switch the gates on. After an edit, a build extracts only what it must and gives the
same bytes as a full build; a file added or removed means a full one.

A stored graph is checked before every answer: the tree is read again, and a graph that is not byte for byte what the tree
gives answers nothing and names the changed files. `--allow-stale` answers all the same, under a first line reading `STALE`.

The graph can be committed. It holds no time and no path of your computer, and files that git ignores do not change it, so
`emberdoor graph build --check` in CI finds a graph that is out of date. A new file you have not added to git is in your graph
and in nobody's clone, so the check would fail there: `build` names such files. To keep the graph out of git, set
`graph.artifact` to `ignored`.

`emberdoor doctor` reads no file of the tree. It compares the size and time of the files the graph lists with those of the last
build, and the settings, so it does not see files added since; `emberdoor graph status` does.

## Settings

In `.emberdoor/config.json`, under `graph`:

| Key | Effect |
|---|---|
| `include`, `exclude` | globs of what enters the graph and what does not |
| `aliases` | import prefix to folder, for example `{ "@/": "src/" }`, for JavaScript and TypeScript. It makes such an import certain where a tsconfig only makes it possible |
| `artifact` | `tracked` (default) or `ignored` |
| `queryBudget`, `queryDepth` | the default of `--budget` and `--depth` |
| `viewNodeLimit` | how many boxes one drawing of `view` holds: 150 |
| `maxFileBytes`, `maxFiles`, `deadlineSeconds` | limits: 1000000 bytes a file, 20000 files, 60 seconds. A project can lower them, not raise them |

## What is never read

Files ignored by git, links, nested repositories, `node_modules`, files over the size limit, and names that usually hold
secrets (`.env`, keys, password and credential files, a `secret` or `secrets` folder). A file with a sensitive name is not opened and its name is not
printed.

The graph holds names, not contents: paths, headings and package names. A heading or package name shaped like a credential is
replaced by `[redacted]` and counted.

A checkout is treated as untrusted. Its git settings cannot make a file listing run a program, a graph folder that is a link
is neither written nor read, and a tree over a limit is not measured rather than cut.

## Limits

Each limit is shown by a test of that name in [`limits.test.mjs`](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-graph/test/limits.test.mjs).

| Limit | Test |
|---|---|
| Edges come from a scanner and patterns, not from a syntax tree, so they can be wrong in both directions: an import through an object that holds `require` is missed, and a sentence that names a file is an edge. | `edges can be wrong in both directions` |
| Imports are read for JavaScript, TypeScript, Python and Java. A question about the importers of a Go or C# file is could-not-measure. A `.vue`, `.svelte`, `.astro` or HTML file can import and is not read: the answer counts them, and an empty one lists those that name the file. | `imports are read for JavaScript, TypeScript, Python and Java only` |
| There is no symbol, call or inheritance edge. | `there is no symbol, call or inheritance edge` |
| Name matching has no notion of meaning: `find authentication` does not find `login.mjs`. | `a name search has no notion of meaning` |
| An impact list is a place to look, not proof that nothing else breaks. Code that opens a file by a computed name is not in it, and an empty list says so. | `an impact list is a place to look, not proof that nothing else breaks` |
| A computed import, an alias you have not mapped, a wildcard, a class name that two things could mean is counted in a note, not followed. When it could be the file you ask about, an empty answer is could-not-measure and lists it. | `an import that cannot be proven is counted, not followed` |
| Java classes of one package use each other without an import, and that use is no edge: an empty answer lists the files of the package that name the class. | `Java classes of one package use each other without an import` |
| Two paths that differ only by case are two files, and an import with the wrong case is counted as `similar-name`. A system that ignores case keeps only one of them, so its graph differs from the one Linux gives. | `two paths that differ only by case are two files, and a system that ignores case keeps one` |
| Line endings are part of a file. A checkout that rewrites them gives another graph, so with a tracked graph set them in `.gitattributes`. | `line endings are part of a file, so a checkout that rewrites them gives another graph` |
| A group follows declared packages and folders. A subsystem that cuts across folders is not found. | `a group follows declared packages and folders, so a subsystem across folders is not one` |
| A record that names a path may be out of date, or name it only as an example. | `a record that names a path is not proof that it rules the path or still holds` |
| A test is known by its name or folder. A check called otherwise is listed as any other file. | `a test is known by its name, not by what it runs` |
| Outside a git repository no ignore rules apply. | `outside a git repository no ignore rules apply` |

No token saving has been measured. Nothing is claimed about what a session spends with the graph, because no model run has compared
a session with it and one without.

Two cases are not in the table: `python -m <module>` in a shell script, and an import through a link of another
name, are not followed, and the graph still exits 0 on them, with a warning and the text search. What the graph does to
token use has not been measured.

## Agents

<!-- gen:agents:start -->
This plugin has no agents.
<!-- gen:agents:end -->

The kernel's `context-broker` asks this graph when the plugin is on, and its briefing says which path it took. That is an
instruction to an agent, not a gate.

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `query-project-graph` | `/emberdoor-graph:query-project-graph impact <file>... \| importers\|imports\|show\|outline <file> \| path <a> <b> \| find <text> \| review-scope <a>..<b> \| report [--map] \| stats \| status \| build` | `/emberdoor-graph:query-project-graph impact src/orders.ts` |

| Skill | Use it when | Input → output |
|---|---|---|
| `query-project-graph` | Use before moving, deleting or changing a file others may import, before reading many files to orient, or to list what a branch reaches. Imports are read for JavaScript, TypeScript, Python and Java. Not for symbol or call analysis; an empty answer is not proof that nothing depends on a file. | project tree -> graph.v1 -> lines with path:line |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `query-project-graph` | `sonnet` | `low` | you or Claude | Allowed tools: `Read`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/graph.mjs" *)` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->
