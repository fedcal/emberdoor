---
title: emberdoor-graph
description: "Incubating. What depends on a file and what a change touches, with the line behind every edge, and no answer when the graph is stale."
sidebar:
  order: 14
last_reviewed: "2026-12-31"
---

`emberdoor-graph` answers two questions about a repository: what depends on this file, and what does this change touch. Every
answer line carries the file and line it was read from, and the notes under it say what could not be read.

As installed it runs no model, runs no code of the project and sends nothing. [What can send something](#what-can-send-something) is off until you turn it on. It needs only Node and git.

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

Enabling it turns on no [query log](#query-log) and nothing that sends.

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
never build it, store anything or send anything. The answers of these tools reach the provider of your model, because they enter
the conversation: paths, headings, titles of records, and the full path of the project, which often holds your user name. The output of
a command that Claude runs goes the same way. Every answer starts with a line that says whether the graph is fresh and which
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
| `queryLog` | `true` or `"text"` keeps the [query log](#query-log). Not from the settings of the project |
| `sources` | `"tracked"` lets [documents from outside](#documents-from-outside) into git and the graph. Not from the settings of the project |
| `outward` | [what can send something](#what-can-send-something) |
| `tools`, `transcriptionModel` | whole paths of your programs, and the model for `transcribe`. A path in the settings of the project is refused |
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

## What can send something

Nothing leaves the machine unless you turned on a named capability that sends, listed here:

| Name | Command | What it sends | You are asked |
|---|---|---|---|
| `fetch` | `add` | one GET request for the address you give, and your IP address | first use |
| `model` | `read` | the whole text of the files you name, and your key | every use |
| `neo4j` | `push neo4j` | the nodes and edges of the graph: paths, headings, package names, the ids of facts, runbooks, decisions and requirements (their titles only when you ask for them), the web addresses and table names you let in, and your database credential | every use |
| `falkordb` | `push falkordb` | the nodes and edges of the graph: paths, headings, package names, the ids of facts, runbooks, decisions and requirements (their titles only when you ask for them), the web addresses and table names you let in, and your database credential | every use |
| `workspace` | `export-shortcut` | the id of the document, through the command-line tool you configured and with its own sign-in | every use |
| `database` | `schema` | a question about the names of tables, columns and keys and about data types, through psql, and your database credential | every use |
| `updates` | `check-update` | one GET request that says nothing about your project, and your IP address | first use |
| `clone` | `clone` | the repository address and the branch, through git and with no sign-in | first use |
| `install` | `tools install` | the name of the package, through pip, which may contact other hosts for the files | every use |

**None of these was tried on the real service.** They were tested against servers and stand-in programs on one machine. Treat a first use as a trial, on something you can lose.

Each one is off. To turn one on, write it with one destination in `.emberdoor/config.local.json`:

```json
{ "graph": { "outward": { "fetch": { "on": true, "to": "https://docs.example.org" } } } }
```

Git does not ignore that file by itself. Add `.emberdoor/config.local.json` to `.gitignore`; the command warns you while it is missing.

- **The setting is not enough.** The command shows the destination and what it sends, and waits for the whole word `yes` in a terminal. A no sends nothing. The destination is shown again at each use.
- **When you are asked.** At every use for a model, a push, a workspace document, a database and an installation: this is our choice for now. For `fetch`, `updates` and `clone` one yes covers later uses in the same project, and the question says so. A change of the setting asks again. For `fetch`, an address with a query (the part after `?`) is asked about every time, because names and searches are there; `clone` refuses one.
- **Without a terminal nothing is sent**, also after an earlier yes. An agent's shell has none. This is not a sandbox: a program that runs as you can open a terminal of its own and type the word.
- **Taking a yes back.** Run `emberdoor graph revoke`, or `revoke fetch` for one. Turning a capability off stops it, but the yes is still there if you turn the same setting on again. `revoke` removes no setting, document or concepts file, and lists those that are still here. The answers are in `.local/state/emberdoor/layer-records/graph/` in your home folder (`AppData\Local\emberdoor` on Windows). A program that runs as you can write that file.
- **Nothing leaves this machine unencrypted.** `http://` and `redis://` are refused for any other host, and psql is told to require encryption.
- **What was sent cannot be called back.** A model provider or a site keeps the text or the request under its own terms, and this plugin cannot delete it there. Names and e-mail addresses in a file go with it: only a line shaped like a credential stops a send.
- **A key chooses nothing.** A key or password in the environment is not looked at until you name its variable in the setting (`keyEnv`, `passwordEnv`) and say yes.
- **A team can lock them off** in `.emberdoor/config.json`: `{ "locks": { "graph.outward": "locked" } }`, or `graph.outward.fetch` for one. The lock wins over local and global settings.
- **Two people.** A push, a workspace document, a database and an installation follow the [connector rules](/en/integrations/). Where the scale of the project asks for two people, an approval in `.emberdoor/approvals.json` is needed too.

| Name | More settings | What to know |
|---|---|---|
| `fetch` | | only https and only public addresses, checked on the address really reached and again at each redirect; 20 MB and 30 seconds; an answer that does not say how long it is is not kept. The query of the address is not recorded |
| `model` | `provider` (`anthropic`, `gemini`, `openai-chat`), `model`, `keyEnv`, `cachePrompt` | your provider bills you. The question names each file, its length and the start of its hash. A file with a line shaped like a credential is refused. The concepts are written to `.emberdoor/scratch/graph-concepts.json`, not into the graph, and no question answers from them |
| `neo4j`, `falkordb` | `project` (needed), `userEnv`, `passwordEnv`, `database` or `graph` | a push adds and updates, and never deletes. After a failure it says how many batches arrived, and it is safe to repeat. The titles of facts, runbooks, decisions and requirements stay here, and so do the headings of their files, because they can hold a person's name; the question says how many. `--titles` sends them. A file name is sent also when it repeats a title. Read it first with `cypher`, with the same option. To delete it there: `MATCH (n:Emberdoor {project: '<name>'}) DETACH DELETE n`; backups and logs of that database keep what they have |
| `workspace` | `program`, `args` with `{id}` and `{out}`, `as`, `env` (names of variables your program needs) | the program is yours, so this one is not accepted from the settings of the project |
| `database` | `userEnv`, `passwordEnv` | PostgreSQL only: names of tables, columns and keys, and data types; no row, no default value |
| `clone` | | public repositories only: your git settings are not read, so there is no sign-in. A redirect to another place is refused. For a private one, clone it yourself |
| `updates` | | says whether a newer release exists, exits 1 if so, and never updates |
| `install` | | knows `whisper` alone. `--break-system-packages` has a second question of its own |

`transcribe <file> --model <name>` starts the speech-to-text program you named in `graph.tools.whisper`, after a yes at every use. This plugin sends nothing there; what your program does is up to it, and it may download its model.

A program is started in a new empty folder of yours, under `.local/state/emberdoor/run/` in your home folder (`AppData\Local\emberdoor\run` on Windows), with a short fixed list of variables such as `PATH` and `HOME`. Others do not pass, so a proxy, `PGHOSTADDR` or `PIP_EXTRA_INDEX_URL` in your environment changes nothing. Python still reads your own packages folder, as every Python you start does: a `pip.py` or `usercustomize.py` there runs.

That folder can hold a transcript or a document while the program works. It is removed at the end and when you interrupt the command. If the process is killed or the computer stops, it stays until the next program is started: delete it yourself if you do not want to wait.

### Documents from outside

Web pages, workspace documents, transcripts and database schemas are kept in `.emberdoor/sources/`, until you delete them.

- **Each file has a neutral name**: its kind and a random number, for example `transcript-3f9a0c71b2de.txt`. A name can say who and what. The real name and the address are in `addresses.json`.
- **Git does not take them**: the folder gets its own `.gitignore`. Only `sources.json`, the list of the neutral names, is tracked. If git already tracks another file of that folder, or cannot say, the command stops before anything is sent.
- **The graph holds a node with the neutral name.** No heading, text, real name or address enters it, and a push does not send them.
- **To let them in**, set `"sources": "tracked"` under `graph` in your local or global settings, and delete `.emberdoor/sources/.gitignore`. From then on git and the graph see every document of that folder, with its headings, its real name and the address it came from. The settings of a project cannot do this for you.
- **To delete one**, delete the file and its line in `sources.json` and `addresses.json`, then build again. If it was committed, it is still in the history of git.

There is no hosted service. Not built yet: the read guard (a hook that suggests the graph before many files are read) and the installers for other assistants.

## Commands that stay on this machine

| Command | What it does |
|---|---|
| `cypher`, `vault <new folder>` | the graph as Cypher statements, without the titles of records unless you add `--titles`; or as one linked note per node |
| `together <folder> <folder>...` | one graph over several folders, in `.emberdoor/scratch/`; `--watch` keeps it up to date while it runs |
| `save --question <text> --answer <text>`, `lessons` | an answer worth keeping, and what several saved answers show, as memory candidates. No fact changes until the `memory-curator` accepts one |
| `instructions` | shows a section for `CLAUDE.md` and writes it after a yes; `--remove` takes it out |
| `merge-driver` | shows a change to the git settings of this clone and to `.gitattributes`, and makes it after a yes. Git then joins two graphs, and the result answers nothing until `build --full` |
| `tools find` | looks for `git`, `psql`, `python3` and `whisper`, and keeps their paths in your local settings after a yes. It also adds that file to `.gitignore`, because it holds paths of your computer |
| `revoke` | takes back a yes you gave for sending |
| `hook-check`, and the option `--html` | nothing. They are accepted so that a script written for another tool does not fail |

`--confidence` puts a number beside the basis of an edge, never in its place: one divided by the number of files that fit, "assigned by the program". In the concepts file of `read` the number is "assigned by a model".

`find` splits words in any script the way your Node does, so `登录` finds a heading that holds it.

### Query log

The query log is off, and only your local or global settings turn it on, never those of a project. With `"queryLog": true` under `graph`, each question is written to `.emberdoor/metrics/graph-queries.jsonl`: the day, the command, the files of the graph it named, the exit code and the number of results. Other words become `(text)`, a path elsewhere `(outside the project)`. `"queryLog": "text"` keeps the words too. A question the model asks through the [tools](#tools-for-the-model) is not in it.

At 5 MB the file is renamed to `graph-queries.1.jsonl`, in place of the one before. There is no time limit: delete both files when you like. `emberdoor doctor` prints whether the log is on and where it is.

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

[Support the project](https://github.com/fedcal/emberdoor) on its page. This link is also in the help, and never in an answer.

No token saving has been measured. Nothing is claimed about what a session spends with the graph, because no model run has compared
a session with it and one without.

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
| `query-project-graph` | `/emberdoor-graph:query-project-graph impact <file>... \| importers\|imports\|show\|outline <file> \| path <a> <b> \| find <text> \| stats \| status \| build` | `/emberdoor-graph:query-project-graph impact src/orders.ts` |

| Skill | Use it when | Input → output |
|---|---|---|
| `query-project-graph` | Use before moving, deleting or changing a file others may import, before reading many files to orient, or to list what a branch reaches. Imports are read for JavaScript, TypeScript, Python and Java. Not for symbol or call analysis; an empty answer is not proof that nothing depends on a file. | project tree -> graph.v1 -> lines with path:line |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `query-project-graph` | `sonnet` | `low` | you or Claude | Allowed tools: `Read`, `Bash` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->
