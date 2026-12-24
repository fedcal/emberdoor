# Parity analysis — graphify → Emberdoor project plugin `emberdoor-graph`

Prefix: `REQ-GRAPH`. Every requirement below is **proposed, not decided**, and so is its ordering
(decision D24: Track V gates breadth). Nothing in this file is a commitment to a date, and no
number in it is a threshold chosen on the maintainer's behalf: where a number is missing it is
listed in §7 as an open question with a named owner.

## 1. Header

### 1.1 Source, version and licence

| Field | Value | How it was verified (2026-12-08) |
|---|---|---|
| Source studied | graphify: the Claude Code skill `~/.claude/skills/graphify/SKILL.md` (1,156 lines) that drives the Python package `graphifyy` (import name `graphify`) | `wc -l` on the file; read in full |
| Skill version on this machine | `0.8.25` | `~/.claude/skills/graphify/.graphify_version` |
| Package installed locally | **No.** Nothing from the package was executed | `command -v graphify` exits 1; `python3 -c "import graphify"` raises `ModuleNotFoundError`. `uv` and `pipx` are present, so the skill's first step would have installed it on first use |
| Package metadata | latest release `0.9.128`, uploaded 2026-12-07T23:15:50Z; 294 releases; `requires_python >=3.11.5,<3.15` | PyPI JSON API `https://pypi.org/pypi/graphifyy/json`, retrieved 2026-12-08T09:18:01Z |
| Repository | `https://github.com/Graphify-Labs/graphify`; tag `v0.9.128` → commit `b2d70c5cfb1c125f26d323da933844a23802487d` (committer date 2026-12-07T23:15:14Z), which was also the newest commit on the default branch | PyPI `project_urls`; GitHub REST API, unauthenticated, retrieved 2026-12-08T09:22:22Z |
| Source text read | sdist `graphifyy-0.9.128.tar.gz`, sha256 `ba0b6494f00f4e9e2f1573aa582642f024589ed59b68f1952cda295239061298`; sdist `graphifyy-0.8.25.tar.gz`, sha256 `3894572f2d477e377d9d0a6c3d4fdca8c9ce97c680238c3564f5b6a058ae0430` | `shasum -a 256` on both downloads; both digests equal the ones the PyPI API lists. Unpacked into a scratch directory and read, never run |
| Licence of `0.8.25` (the installed skill's version) | **MIT** | `PKG-INFO`: `License: MIT License`; one `LICENSE` file, MIT, "Copyright (c) 2026 Safi Shamsi" |
| Licence of `0.9.128` (latest) | **Apache-2.0**, with earlier contributions still offered under MIT | PyPI `license_expression: Apache-2.0`; GitHub licence API `spdx_id: Apache-2.0`; the sdist ships `LICENSE` (Apache 2.0), `LICENSE-MIT` and a `NOTICE` saying the project was relicensed and that portions contributed before the relicensing remain available under MIT |
| No local licence file | The skill directory holds only `SKILL.md` and `.graphify_version` | `ls -la ~/.claude/skills/graphify/` |

The brief says "sources are MIT". That holds for the version installed here and **not** for the
current release. The licence changed between `0.8.25` (2026-05-29) and `0.9.128`; the exact
release where it changed was not looked up.

**What this means for Emberdoor (a flag, not a ruling).** This analysis copies no text and no code
(brief rule 2, `AUTHORING.md` §0.2); it describes behaviour in its own words and reuses only short
identifiers (subcommand and flag names). Section 4 of the Apache licence, read in the sdist's
`LICENSE`, sets conditions for redistributing the work or derivative works: a copy of the licence,
change notices on modified files, retained attribution notices, and the content of `NOTICE`.
Whether any future Emberdoor asset would count as a derivative work is a question for
`emberdoor-legal:licence-analyst`; REQ-GRAPH-033 keeps the question from arising by forbidding
derivation.

### 1.2 Version basis of the inventory

The inventory (§3 and Appendix A) has two tagged layers, because the installed skill and the
current package differ:

- **S** — observed in the installed skill `0.8.25` (`SKILL.md`, cited by line).
- **P** — observed only in the `0.9.128` package (cited by file in the sdist): capabilities the
  skill on this machine does not mention but a user who installs today would get.

A row is never tagged from memory. Rows tagged P rest on module docstrings, the comments of the
CLI dispatcher (`graphify/cli.py`) and the README of the sdist. **None of them was traced through
the code paths**, and five modules have no docstring (`affected.py`, `global_graph.py`,
`pg_introspect.py`, `security.py`, `hooks.py`): their rows rest on function names and the first
lines of the file. A layer-P row therefore says that a capability is offered, not how well it works.

### 1.3 Counts

Taken by command from the inventory file (Appendix A; the commands are in §3.4).

| Quantity | Count |
|---|---|
| Capabilities inventoried | **143** (80 from the installed skill `0.8.25`, 63 only in package `0.9.128`) |
| Verdict EXISTS | 3 |
| Verdict PLANNED | 0 |
| Verdict GAP | 111 |
| Verdict DECLINE | 29 |
| Requirements written | **33** (REQ-GRAPH-001 … 033) |
| Priority P0 / P1 / P2 | 14 / 12 / 7 |
| Open questions for the maintainer | 15 (§7) |

---

## 2. How the source works

### 2.1 Two layers: a prompt that orchestrates, a package that computes

graphify is two things that ship together.

1. **A skill** (one Markdown file of 1,156 lines). It is a procedure addressed to the host model:
   nine numbered steps plus one section per subcommand. It contains shell blocks the model is told
   to run, a subagent prompt template the model is told to send, and rules the model is told to
   keep. The model is the control flow: it decides which step comes next, substitutes paths into
   the shell blocks, dispatches subagents, names the communities and writes the final message.
2. **A Python package** (`graphifyy`; in `0.9.128`, 121,481 lines of Python across the package by
   `wc -l`, 74,791 of them in the top-level modules, of which `extract.py` alone is 15,439). It does the deterministic work:
   classifying files, parsing code, caching, building the graph, clustering, scoring, exporting,
   answering queries, serving MCP.

`0.9.128` declares **31 required dependencies** (26 of them `tree-sitter` and its grammars, plus
`networkx`, `numpy`, `rapidfuzz`, `pyyaml` and a conditional `tomli`) and **30 extras** (`mcp`,
`neo4j`, `falkordb`, `pdf`, `watch`, `svg`, `leiden`, `office`, `google`, `postgres`, `video`,
`kimi`, `ollama`, `bedrock`, `anthropic`, `gemini`, `openai`, `chinese`, `sql`, `pascal`, `dm`,
`terraform`, `ocaml`, `commonlisp`, `robot`, `vbnet`, `r`, `erlang`, `solidity`, `all`). Both
counts were taken from the PyPI `requires_dist` list by script.

### 2.2 The pipeline, step by step (skill `0.8.25`)

| Step | What happens | Who does it | Skill lines |
|---|---|---|---|
| 0 | A GitHub URL is cloned into a per-user cache directory and reused on later runs. Several URLs are cloned, built one by one, then merged into one cross-repository graph in which each node carries its repository of origin. Monorepo subfolders are built separately through the CLI and merged at the root | package (`clone`, `merge-graphs`) | 60–101 |
| 1 | The Python interpreter that can import the package is located (through `uv`, then the shebang of the installed binary, then `python3`). If the import fails the package is **installed without asking**, with `uv tool install` or `pip install`, falling back to `pip install --break-system-packages`. The interpreter path and the scan root are written into the output directory | host model runs shell | 103–143 |
| 2 | Files are classified into code, document, paper, image and video, and words are counted. Files that look sensitive are skipped and only their count is reported. Above 2,000,000 words or 500 files the model must show a warning, list the five largest first-level directories and ask which one to run on | package (`detect`), then model | 145–180 |
| 2.5 | Audio and video are transcribed locally with a Whisper model (default size `base`); the model writes a one-sentence domain hint from the most connected labels and passes it as the initial prompt. Transcripts then count as documents | package (`transcribe`) with the `video` extra | 182–225 |
| 3A | **Structural extraction** of code: a parser per language produces nodes and edges with no model call | package (`extract`) | 244–268 |
| 3B | **Semantic extraction** of documents, papers and images. A cache is consulted first so unchanged files are not re-sent. The rest is divided into groups of 20 to 25 files (an image gets a group of its own) and every chunk is given to a subagent, all dispatched in one message. Each subagent writes a JSON fragment to an absolute path. If a Gemini key is in the environment the package's own client is used instead of subagents. Chunks that failed are warned about and skipped; if more than half failed the run stops | host model + subagents, or package (`llm`) | 270–476 |
| 3C | Structural and semantic fragments are merged; structural nodes win on id collisions | host model runs shell | 478–510 |
| 4 | The graph is built (undirected by default, directed on request), split into communities, each community gets a cohesion score, the most connected nodes ("god nodes") and the edges that cross communities unexpectedly ("surprising connections") are computed, questions the graph can answer are suggested, and `GRAPH_REPORT.md` and `graph.json` are written. An empty graph stops the run | package (`build`, `cluster`, `analyze`, `report`, `export`) | 512–562 |
| 5 | The model reads each community's node labels and invents a 2–5 word name for it; the report is regenerated with the names | host model | 564–602 |
| 6–7d | Outputs: an interactive HTML page (always, unless suppressed; aggregated to a community view above 5,000 nodes), and on request an Obsidian vault, a wiki, a Cypher file or a direct push to Neo4j, SVG, GraphML, and a stdio MCP server | package (`export`, `wiki`, `serve`) | 604–680 |
| 8 | If the corpus has more than 5,000 words a token-reduction benchmark is run and printed | package (`benchmark`) | 682–690 |
| 9 | A manifest of the scanned files is saved for later incremental runs, token counts are appended to a cumulative cost file, intermediate files are deleted, three report sections are pasted into the chat, and the model offers to trace the question it judges most worth following | host model runs shell | 694–764 |

### 2.3 What the extraction contract looks like

Each fragment is `{nodes, edges, hyperedges, input_tokens, output_tokens}` (skill line 393).

- A **node** has an id, a label, one of six kinds (`code`, `document`, `paper`, `image`,
  `rationale`, `concept`), its source file and location, and optional provenance copied from YAML
  front matter (source URL, capture date, author, contributor).
- An **edge** has source, target, one of eight relations (`calls`, `implements`, `references`,
  `cites`, `conceptually_related_to`, `shares_data_with`, `semantically_similar_to`,
  `rationale_for`), a weight, and two confidence fields: a class (`EXTRACTED`, `INFERRED`,
  `AMBIGUOUS`) and a score. Extracted edges score 1.0; inferred ones take one of five fixed values
  from 0.55 to 0.95; ambiguous ones 0.1–0.3. The fixed values exist because, the skill says, models
  collapsed a continuous range into two clusters.
- A **hyperedge** groups three or more nodes that take part in one flow or pattern (at most three
  per chunk).
- **Node ids** are built from the immediate parent directory, the file stem and the symbol name,
  lowercased. Only one directory level is used, so the skill warns at length about duplicate
  "ghost" nodes when a subagent builds the id differently from the parser, and two files with the
  same stem in same-named directories would share ids by construction.

The semantic pass is also asked for things no parser can know: design rationale stored as a node
attribute, "semantically similar" pairs with no structural link, and image content read with
vision (screenshots, charts, diagrams, whiteboards).

### 2.4 Query, incremental update and the other entry points

- **Query** (lines 959–1023). The package matches nodes by case-folded substring with an inverse
  document frequency weight; it has no stemming, no synonyms and no cross-language matching. The
  skill therefore makes the model first dump the graph's label vocabulary, pick at most 12 tokens
  **from that list only**, print them, and run the traversal with those tokens instead of the
  user's question. Traversal is breadth-first by default, depth-first on request, capped by a token
  budget. The model must answer from the returned subgraph only and then **save the question and
  answer back** into the corpus so the next update turns it into a node.
- **Path** and **explain** (1027–1059): the shortest path between two named nodes, and one node
  with everything attached to it; the prose is the model's.
- **Incremental update** (786–943). The saved manifest is compared with the tree; only new and
  changed files are extracted, deleted files are pruned. When every changed file is code, the
  semantic pass is skipped and no model is called. The previous graph is kept so a diff of new
  nodes and edges can be printed.
- **Re-cluster only** (947–955), **add a URL** (1063–1093: web page, tweet, arXiv abstract, PDF,
  image or video, each saved into `./raw` and then merged by an incremental run), **watch**
  (1097–1114: a background process with a 3-second debounce that rebuilds on code changes and
  writes a flag file when a document changed), **git hook** (1118–1130: a post-commit hook,
  appended to any existing one, that rebuilds from the files of the last commit), and **always-on
  mode** (1134–1146: a section written into the project's `CLAUDE.md` telling the model to consult
  the graph first and rebuild after changes).

### 2.5 What `0.9.128` adds over the installed skill

Read from the sdist; none of this is in the `0.8.25` skill on this machine.

- **Terse lookups** (`graphify/terse.py`): `def`, `callers`, `callees`, `chain`, `importers`,
  `tests`, `outline`, each answering with a few `file:line` lines instead of a scored subgraph. The
  module's docstring gives the reason: a normal query prints a subgraph of roughly 1.6k–3.9k
  tokens however small the question is.
- **Blast radius** (`graphify/affected.py`, subcommand `affected`, MCP tool `affected`): a reverse
  traversal over a fixed list of relation kinds that includes dynamic imports.
- **Import cycles**, a **most-connected-nodes** subcommand, a **diagnose** subcommand, a **section**
  subcommand that returns the text of one Markdown section from the current file.
- **A pull-request dashboard** (`graphify/prs.py`): CI and review state, which communities a pull
  request touches, model-ranked triage, and pull requests that share subsystems.
- **A cross-project "global" graph** (`graphify/global_graph.py`) and cross-repository call
  completion (`cross_repo_calls.py`).
- **Deterministic manifest ingestion** (`manifest_ingest.py`: package manifests of several
  ecosystems), **MCP configuration ingestion** (`mcp_ingest.py`), **database introspection**
  (`pg_introspect.py`), and an **external index reader** (`scip_ingest.py`) whose own docstring
  calls it a simplified skeleton that is not wired to the CLI.
- **Entity deduplication** (`dedup.py`), **reflection** over saved answers (`reflect.py`: a
  "lessons" file loaded at the next session), a **query log** written under the user's cache
  directory by default (README "Privacy").
- **More outputs**: a collapsible tree page, a call-flow page, FalkorDB export.
- **More backends** for the semantic pass: the README lists Gemini, Kimi, Claude, OpenAI, DeepSeek,
  Azure, Bedrock and Ollama, selected by whichever key is present, plus a setting that disables
  every backend.
- **Team features**: a `.graphifyrc` project file, a `.graphifyignore`, a post-checkout hook, a
  git **merge driver** for the committed graph, a `hook-guard` subcommand that injects a reminder
  to use the graph before a raw read or search and, in an opt-in strict mode, blocks the first raw
  read or search of a session (`cli.py`, comment at the `hook-guard` branch).
- **Installers for other assistants** (`graphify/install.py` and one skill file per assistant; the
  package description names 16).
- **A security module** (`security.py`): URL validation and a fetcher that refuses private
  addresses and file redirects, a size cap on graph files, label sanitising and secret redaction.

### 2.6 Activation: how the graph gets used at all

| Mechanism | Strength |
|---|---|
| The skill's description tells the host to treat any question about a codebase as a graph query when an output directory exists | advisory: the model may or may not load the skill |
| The "fast path" paragraph tells the model to skip the pipeline and query directly when `graph.json` exists | advisory |
| `graphify claude install` writes a section into `CLAUDE.md` | advisory: prose the model may ignore, which is the pain Emberdoor's decision D22 is built on |
| `hook-guard` (`0.9.x`) | a reminder by default; a one-time block per session only in the opt-in strict mode |
| The git hooks and the watcher | mechanical for **freshness** of code edges; documents and images still wait for a manual update |

### 2.7 Enforced versus advisory

| Enforced by code | Advisory (held only by the prompt) |
|---|---|
| File classification, ignore rules and the sensitive-file skip | The instruction to run the steps in order and to skip none |
| Structural extraction, the content-keyed cache, the manifest diff | Dispatching subagents in parallel, and using a subagent type that can write files (the skill spends several paragraphs on what happens when the model picks a read-only type and the chunk silently disappears) |
| Graph build, clustering, cohesion scores, the report text | The whole semantic fragment: which nodes exist, which edges are `INFERRED`, and every confidence score |
| Query matching, traversal and the token budget | Choosing expansion tokens only from the vocabulary file |
| The 5,000-node aggregation of the HTML page | Token counts: the model must copy them from each subagent result into the fragment, which otherwise holds zeros (line 409) |
| Validation of the fragment's shape (`validate.py`) | Community names; "answer only from the graph"; the five "Honesty Rules" at the end of the skill |
| Fetch safety, graph path and size checks (`security.py`, `0.9.x`) | Saving each answer back into the corpus |

The deterministic half is real engineering and is where the value for Emberdoor lies. The half that
makes graphify "any input to knowledge graph" — documents, papers, images, rationale, similarity —
rests on a prompt, and its audit trail records what a model said about its own confidence.

---

## 3. Inventory and verdicts

### 3.1 Method

Each capability the installed skill describes, and each capability found in the `0.9.128` package
by the method of §1.2, is one row in Appendix A with exactly one verdict against Emberdoor as it
stands on branch `phase1/integration` (kernel `0.2.9`).

**What counts as a row, and what was folded.** A subcommand, an input type, an output format or a
pipeline step is a row. A flag that only tunes a capability already listed is folded into that
capability's row: `--obsidian-dir` into the Obsidian row (G071); `--node-limit` into the
aggregation row (G067); `--resolution` and `--exclude-hubs` into G054; `--batch-size` and
`--missing-only` into the label row (G131); `--dedup-llm` and `--no-dedup` into deduplication
(G042); `--global` into the global graph (G120); `--postgres` and `--google-workspace` into G017
and G014; the `provider` subcommand into G034; the standalone most-connected-nodes subcommand
into G056. The five "Honesty Rules" that close the skill are not rows: each restates a row
(G045, G023, G048, G055, G067). The 11 optional language extras are part of G001. The package's
112 Python files were not each opened (§1.2), so a capability that appears in none of the three
places read can be missing from the inventory.

The comparison points on Emberdoor's side were read, not assumed:

| Emberdoor surface | What was read |
|---|---|
| Plugins | `plugins/` (13 plugins), `plugins/emberdoor-core/{lib,hooks,mcp,bin,schemas,agents,skills}` |
| Roadmap | `ROADMAP.md` of `phase1/integration` (5,798 lines): §3 plugin map, §4.1 lateral protocol, M15, M66, M69, M73, §5.13 Track V with M88 and M89, and the Track V gate |
| Memory system | `AUTHORING.md` §3, `fact.v1.schema.json`, `.emberdoor/memory/INDEX.md` |
| `context-broker` | `plugins/emberdoor-core/agents/context-broker.md` |
| Token accounting | `plugins/emberdoor-core/lib/usage.mjs`, `emberdoor tokens`, `emberdoor usage ingest`, M69, M88 |
| Parity register | `docs/requirements/parity-register.md` on branch `roadmap/parity-2026-12-08` at `1e023b2` (not merged): REQ-ECCA-015, REQ-EXT-CFG-001, clusters CL-09, CL-22, CL-25, CL-38, CL-52, CL-53, CL-55 |

A search of the roadmap for graph, symbol, code map, repository map and dependency graph found
**no milestone** that builds a structural graph of a project. The only neighbouring items are
`change-impact.v1` (M15: a hand-written manifest of department artefacts a change must touch) and,
in the unmerged parity register, REQ-ECCA-015 (a token-bounded architecture map with a drift
check). That is why there is no PLANNED verdict below: the brief reserves PLANNED for an existing
milestone whose text covers the item.

### 3.2 Verdict totals

| Verdict | Rows | Meaning here |
|---|---|---|
| EXISTS | 3 | usage recording (`lib/usage.mjs`); pull-request listing with review and check state, and pull-request triage (`issue-triager`) |
| PLANNED | 0 | no roadmap milestone builds or consumes a project graph |
| GAP | 111 | covered by REQ-GRAPH-001…033 (§4) |
| DECLINE | 29 | each with its reason in the row; grouped in §3.3 |
| **Total** | **143** | 80 from the installed skill (layer S), 63 only in `0.9.128` (layer P) |

| Group | Rows | GAP | EXISTS | DECLINE |
|---|---|---|---|---|
| Inputs | 20 | 15 | 0 | 5 |
| Detection | 7 | 7 | 0 | 0 |
| Extraction | 25 | 22 | 0 | 3 |
| Audit trail | 5 | 3 | 1 | 1 |
| Build and analysis | 16 | 16 | 0 | 0 |
| Outputs | 15 | 10 | 0 | 5 |
| Query | 19 | 15 | 0 | 4 |
| Incremental | 7 | 7 | 0 | 0 |
| Freshness | 4 | 3 | 0 | 1 |
| Activation | 5 | 1 | 0 | 4 |
| Operations | 16 | 9 | 2 | 5 |
| Security | 4 | 3 | 0 | 1 |

### 3.3 The declines, and the instruction "all of graphify's functionality"

The maintainer asked for **all** of graphify's functionality. 114 of 143 rows are met by an
existing asset or a requirement. The 29 declines are listed here in one place so that the
maintainer can overrule any of them (§7, Q1); none is silent.

| Reason | Rows | Items |
|---|---|---|
| **It sends project content, or a request, off the machine from inside the plugin** — the opposite of the privacy requirement in the task and of Track V pain cluster #1 | 10 | `add <url>` fetcher; Gemini backend; the other model backends and their tuning settings (two rows); Neo4j push; FalkorDB export; Google Workspace export; live PostgreSQL introspection; `check-update`; the hosted product |
| **It exists only because the source is a Python package** | 3 | automatic installation (including `--break-system-packages`); interpreter discovery; Whisper model selection |
| **It would create a second memory or a second rule channel beside Emberdoor's own** | 5 | `save-result`; `reflect`; the query log outside the project; the `CLAUDE.md` section; `hook-guard` |
| **A better Emberdoor mechanism makes it unnecessary** | 4 | model-assigned confidence scores (replaced by REQ-GRAPH-006); the git merge driver (REQ-GRAPH-028); the fetch guard (nothing to guard); branch selection for a clone (a git argument) |
| **A single vendor's format** | 2 | Obsidian vault; Cypher file |
| **Outside this plugin's scope today** | 3 | installers for other assistants (gated by D24); non-Latin tokenisation (a dependency; published as a limit); the sponsorship link |
| **It has no behaviour to adopt** | 2 | `hook-check` (a compatibility stub); the `--html` flag (documented as a no-op) |

Each decline that removes a user-visible capability names the requirement that gives the user
the same outcome by another route: a fetched document is still graphed (REQ-GRAPH-024), a remote
repository is still graphed once the user's git has cloned it (REQ-GRAPH-025), semantic edges are
still available through the host session (REQ-GRAPH-023), and exchange with a graph database goes
through GraphML (REQ-GRAPH-021).

Four requirements derive from Emberdoor's side and from no source row: REQ-GRAPH-014 (the kernel
gate), REQ-GRAPH-015 (the lateral probe), REQ-GRAPH-031 (published limits) and REQ-GRAPH-033
(clean-room rule).

### 3.4 Re-checking the counts

The counts in §1.3, §3.2 and §3.3 come from Appendix A and can be recomputed from this file:

```bash
F=docs/research/parity/graphify.md
grep -c '^| G[0-9][0-9][0-9] ' "$F"                                             # rows
grep '^| G[0-9][0-9][0-9] ' "$F" | awk -F'|' '{print $7}' | sort | uniq -c      # verdicts
grep '^| G[0-9][0-9][0-9] ' "$F" | awk -F'|' '{print $3}' | sort | uniq -c      # layers S / P
grep '^| G[0-9][0-9][0-9] ' "$F" | awk -F'|' '{print $4 "|" $7}' | sort | uniq -c   # per group
grep -c '^#### REQ-GRAPH-[0-9][0-9][0-9] ' "$F"                                 # requirements
grep '^- \*\*Priority:\*\*' "$F" | awk '{print $3}' | sort | uniq -c            # priorities
```

---

## 4. Requirements

33 requirements, REQ-GRAPH-001 to REQ-GRAPH-033, grouped by domain. They describe an Emberdoor
plugin proposed under the name **`emberdoor-graph`** plus the small kernel surface it needs. The
owner of each requirement — the person who decides whether it is satisfied — is the maintainer;
that is stated once here and not repeated per requirement.

Every acceptance criterion states an outcome that a test under `plugins/emberdoor-graph/test/` can
assert, so each is checked by one command: `node --test 'plugins/*/test/*.test.mjs'`, which exits
0 or 1. Where the outcome is a command's own exit code, the criterion states it. Paths such as
`plugins/emberdoor-graph/test/fixtures/js-small` are proposed fixture names. A number that appears
inside a criterion is a **test input** (a fixture size, a budget passed on the command line), not
a product threshold. Product thresholds that nobody has chosen yet are written as a configuration
key and listed in §7.

### 4.0 Story map, walking skeleton and the design decisions that shape the requirements

#### 4.0.1 Story map

The backbone is in the order the user meets it.

```
Backbone :  Enable  →  Build  →  Keep fresh  →  Ask  →  Act on the answer  →  Trust it  →  Share it
```

| Activity | Walking skeleton (the P0 slice) | Later (P1) | Later (P2) |
|---|---|---|---|
| **Enable** | the plugin is installed opt-in and passes the author-new-plugin gates (032) | graph keys in the global / team / local layers (027) | — |
| **Build** | files, directories, imports of JS/TS, JSON manifests, Markdown, YAML; scope and sensitive-file rules; one contract (001, 002, 005, 006) | symbols and heuristic call edges (003); external indexes for other languages (022); Emberdoor's own artefacts as nodes (012) | model-read documents, PDFs, images, transcripts (023, 024); several roots (025); grouping (020) |
| **Keep fresh** | content-hash incremental rebuild; a stale answer is withheld (004, 009) | dirty marking, a printed git-hook snippet, a foreground watcher (026) | — |
| **Ask** | CLI lookups with exit codes and a token budget (007) | MCP tools (008); impact (013); tests and traceability (017); report (019) | exports (021); viewer (018) |
| **Act on the answer** | `context-broker` uses the graph when it is fresh (010) | review scoping (016); the kernel blast-radius gate (014) | lateral probe (015) |
| **Trust it** | a measured token comparison, no claim before a run (011); no network path (029); published limits (031); clean-room rule (033) | measured size and time budgets (030) | — |
| **Share it** | the artefact is derived, canonical and untracked by default (028) | a tracked graph with a CI drift check (028, tracked mode) | a machine-level list of roots (025) |

A cell with "—" is a deliberate gap, not an omission.

#### 4.0.2 Decision 1 — stay inside the zero-dependency rule; ask for no exception

`AUTHORING.md` §0.5 and `fact-0002` say all executable code is Node standard library. The rule is
written for every plugin, not only the kernel. An exception for `emberdoor-graph` would be an
`AUTHORING.md` change and an ADR, and it would buy a parser library at the price of the property
`AUTHORING.md` §0.5 states ("No `npm install` is ever required to use Emberdoor"). This document therefore proposes **no
exception** and designs three tiers instead:

| Tier | How edges are obtained | Dependencies | Basis recorded on the edge | Priority |
|---|---|---|---|---|
| 1. Standard-library extractors | lexers and patterns written in Node for JS/TS, JSON, Markdown and YAML (YAML through the existing `plugins/emberdoor-core/lib/parse/yaml.mjs`) | none | `matched`, or `declared` for manifests | P0 (files and imports), P1 (symbols) |
| 2. External indexes | Emberdoor **reads** an index produced by a tool the user already has. The tool is detected, never installed, and run only when the project turns that importer on | none shipped | `parsed` | P1 |
| 3. Host-session reading | documents, PDFs and images are read by subagents of the host session and returned as fragments | none shipped; costs tokens | `inferred` | P2 |

**Capability lost by staying in tier 1** (stated, not hidden): no syntax tree, so no method
resolution, no inheritance edges, no call edges inside a file's functions with certainty, and no
language other than JS/TS at symbol level. Tier 1 answers "which files depend on this file" for
JS/TS projects and "what is in this repository" for all projects. It does not answer "who calls
this method" with parser certainty in any language. The maintainer can still choose the exception;
it is Q2 in §7.

The Node version on this machine is `v26.13.1`. The floor in `AUTHORING.md` is Node 22. Any API
the implementation relies on has to be checked against the floor on the M04 matrix; this document
names none as available at the floor.

#### 4.0.3 Decision 2 — what lives in the kernel and what lives in the plugin

| Piece | Home | Why |
|---|---|---|
| `graph.v1` schema | `plugins/emberdoor-core/schemas/graph.v1.schema.json` | `fact-0015`: a schema is validated only from the kernel schemas directory. M66 kept its event format plugin-local because it had one producer and one consumer. The graph has consumers outside its producer from the first release: `context-broker` (a kernel agent), the kernel gate of REQ-GRAPH-014, and `emberdoor-pmo` traceability (REQ-GRAPH-017) |
| A read-only graph reader | `plugins/emberdoor-core/lib/graph-read.mjs` (new) | the gate must not disappear when a vertical is disabled (roadmap §3.4, the engagement-gate precedent), so the code that reads a graph for a gate cannot live in the plugin |
| The blast-radius gate | `plugins/emberdoor-core/hooks/guard-write.mjs` | same reason |
| Builder, extractors, importers, query engine, CLI, MCP server, viewer, skill | `plugins/emberdoor-graph/` | opt-in; a project that does not enable it pays nothing |

#### 4.0.4 Decision 3 — the graph is a derived cache, not a fifth memory tier

`AUTHORING.md` §3 allows four memory tiers and forbids a fifth. The graph is computed from the
tree and can be deleted and rebuilt with no loss, so it is none of them. It lives in
`.emberdoor/graph/`. Links between facts and files are **edges in the graph** (REQ-GRAPH-012);
`fact.v1` is not edited (`fact-0003`), and facts are still retrieved through `memory_search`.

#### 4.0.5 Decision 4 — nothing eager

Pain cluster #3 of Track V is the token cost of added layers, and V12 measures it. The plugin adds
no session-start context, no prompt injection and no always-on reminder. The one unavoidable eager
cost is the description of the MCP tools when the plugin is enabled, which is why those tools sit
in a plugin-local server (a user who has not enabled the plugin pays nothing) and why their
description size is measured (REQ-GRAPH-008).

#### 4.0.6 Overlaps with requirements already in the parity register

Read on branch `roadmap/parity-2026-12-08` at `1e023b2`.

| Existing requirement | Relation |
|---|---|
| REQ-ECCA-015(b) — a token-bounded architecture map with a drift check (cluster CL-09) | **Same need.** REQ-GRAPH-019 (`report --map`) and REQ-GRAPH-028 (`build --check`) are its implementation. One of the two should own the box; this document proposes that REQ-ECCA-015(b) point at REQ-GRAPH-019 |
| REQ-EXT-CFG-001 — global / team / local configuration layers with team locks (CL-55) | REQ-GRAPH-027 and REQ-GRAPH-028 place the graph's keys and its artefact in those layers and add nothing to the layer model |
| CL-52 — "code-level impact ledger", deferred | REQ-GRAPH-013 is the structural half of it |
| CL-53 — runtime cost measured and gated, a bench command | REQ-GRAPH-030 uses that bench surface and does not create a second one |
| CL-38 — agent-office extensions | REQ-GRAPH-018 adds one row to it (a project map), with an open privacy question |
| CL-25 — learning within the one memory model | the reason `save-result` and `reflect` are declined |

### Domain A — The graph itself

#### REQ-GRAPH-001 · One versioned contract for a project graph

- **Derives from:** G040, G043, G050, G051, G064 (Appendix A).
- **User problem:** a graph that only its producer can read cannot feed a gate, an agent or a
  viewer, and one whose ids collide gives a wrong answer with no error.
- **Requirement:** the kernel ships `graph.v1` (JSON Schema 2020-12) describing one file:
  - `roots[]` — each with an id and a root-relative label, never an absolute path;
  - `build` — the extractors that ran (id, version, tier, files covered), counts of files skipped
    by reason, `complete` (boolean), and a digest of the sorted path-and-hash pairs of the tree;
  - `nodes[]` — `id`, `kind` (`file`, `directory`, `package`, `symbol`, `heading`, `test`,
    `fact`, `runbook`, `adr`, `requirement`, `asset`, `concept`), `path`, optional `line`, `name`;
  - `edges[]` — `from`, `to`, `kind` (`contains`, `imports`, `exports`, `defines`, `references`,
    `calls`, `tests`, `depends-on`, `documents`, `constrains`, `member-of`), `basis`, `evidence`
    (`path`, `line`), `extractor`;
  - `groups[]` — named sets of node ids.

  The graph is directed in every case. A node id is `<kind>:<root id>/<root-relative POSIX
  path>` with `#<name>` appended for symbols and headings, so two files cannot share an id.
  The file holds no timestamp, no absolute path, no host or user name, and no file content.
- **Difference from the source:** the source validates fragments inside its own package and
  builds ids from one directory level, which lets two files collide (§6.1, W3). Here the contract
  is a kernel schema any consumer can validate, breaking changes add `graph.v2` and never edit
  `v1` (`fact-0003`), and ids are unique by construction.
- **Configuration:** none. A contract has no settings.
- **Acceptance criteria:**
  - Given the fixture `js-small` built with `emberdoor graph build`, when
    `emberdoor validate graph.v1 .emberdoor/graph/graph.json` runs, then it exits 0.
  - Given a graph file in which one edge has no `evidence` (rejection path), when the same command runs, then it
    exits 1 and names the index of that edge.
  - Given a fixture containing `a/util/x.mjs` and `b/util/x.mjs` (boundary: same stem, same
    parent name), when it is built, then the graph holds two `file` nodes with different ids, and
    a test asserting that count exits 0.
  - Given any built fixture, when a test scans every string value of the graph, then none starts
    with `/`, a drive letter or `~`, and the test exits 0.
- **Proposed home:** `plugins/emberdoor-core/schemas/graph.v1.schema.json` plus its test; a new
  milestone for the graph plugin (§5.5).
- **Depends on:** nothing.
- **Priority:** P0 — every other requirement reads or writes this file.

#### REQ-GRAPH-002 · Standard-library extractors, each with a statement of what it cannot see

- **Derives from:** G001, G002, G015, G027, G028, G089, G134 (Appendix A).
- **User problem:** a user of a zero-dependency framework cannot be asked to install a parser
  toolchain before the first answer, and a graph that silently misses edges is worse than none.
- **Requirement:** tier 1 ships these extractors, written in Node standard library:

  | Extractor | Sees | Declares that it does not see |
  |---|---|---|
  | `fs` | files, directories, `contains` edges, byte size | anything inside a file |
  | `js-imports` (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.tsx`) | `import … from`, `export … from`, `import('<literal>')` and `require('<literal>')`, after comments, strings and template literals have been masked by a lexer; relative specifiers resolved to a file (extension and index resolution); bare specifiers recorded as `package` nodes; type-only imports flagged | computed specifiers; path aliases unless mapped in configuration; bundler-specific resolution; code generated at build time |
  | `json-manifest` | `package.json` (dependencies by group, workspaces, entry points) and Claude Code `plugin.json` dependencies, as `declared` edges | manifests of other ecosystems until a standard-library parser for their format exists |
  | `markdown` | headings with the line range each one opens; relative links; inline paths that resolve to an existing file | meaning; links built by a site generator |
  | `yaml` | the file, and string values that resolve to an existing path in the tree (for example a CI workflow that runs a script) | values assembled at run time |

  An import that cannot be resolved becomes an entry in `build.unresolved` with its reason
  (`computed`, `alias`, `missing`); it is never dropped. `emberdoor graph status` prints, per
  extractor, the files covered, the files of that type skipped and the extractor's declared blind
  spots. A file the lexer cannot tokenise keeps its `file` node, is counted in
  `build.extractorErrors`, and sets `build.complete` to `false`.
- **Difference from the source:** the source parses the languages its README counts as "~40" through 26 required
  parser packages and, per its own README, parses a file under the wrong language with no error
  when an extension is ambiguous. Here the first tier needs nothing installed, says per
  extractor what is missing, and counts what it could not resolve.
- **Configuration:** `graph.include`, `graph.exclude`, `graph.aliases` (specifier prefix → path).
- **Acceptance criteria:**
  - Given a fixture file with three static imports, one `import('./x.mjs')` and one
    `import(name)`, when it is built, then the graph holds four `imports` edges from that file,
    `build.unresolved` holds one entry with reason `computed`, and the build exits 0.
  - Given a fixture file whose only `import` text is inside a comment and inside a string
    (rejection path), when it is built, then the graph holds zero `imports` edges from that file.
  - Given a fixture file with an unterminated template literal (boundary: one unreadable file must
    not fail the build), when it is built, then the build
    exits 0, `build.complete` is `false` and `build.extractorErrors` is 1.
  - Given a fixture workflow file that runs `scripts/check.mjs`, when it is built, then an edge
    from the workflow to that script exists with basis `matched`.
- **Proposed home:** `plugins/emberdoor-graph/lib/extract/`; reuses `plugins/emberdoor-core/lib/parse/`
  (M10). A TOML parser, if wanted, is an M10 extension and not part of P0.
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-005, REQ-GRAPH-006.
- **Priority:** P0 — the thinnest graph that answers "which files depend on this file".

#### REQ-GRAPH-003 · Symbol tier: definitions, exports and labelled heuristic call edges

- **Derives from:** G029, G086, G142 (Appendix A).
- **User problem:** "where is this defined" and "which files use it" are the two lookups that
  today cost a Grep across the tree and a read of every hit.
- **Requirement:** for the JS/TS family the plugin records top-level declarations (functions,
  classes, bound constants, and for TypeScript interfaces, type aliases and enums) as `symbol`
  nodes with `defines` and `exports` edges, links a named import to the symbol it resolves to
  (`references`), and records a `calls` edge from a file to an imported symbol it invokes. Each of
  these edges has basis `matched`. The plugin does not claim method resolution, dynamic dispatch
  or calls through reassigned names, and `outline <file>` lists a file's symbols in line order.
- **Difference from the source:** the source asks subagents for call edges the parser did
  not find and needs a rule in its prompt forbidding cross-language calls. Here a call edge exists
  only where code matched it, carries its line, and says it is a match and not a parse.
- **Configuration:** `graph.tiers.symbols` (`on` | `off`).
- **Acceptance criteria:**
  - Given a fixture with `export function a(){}` in `m.mjs` and `import {a} from './m.mjs'; a()`
    in `n.mjs`, when it is built, then `emberdoor graph def a` exits 0 and prints `m.mjs:1`, and
    `emberdoor graph callers a` exits 0 and prints one line for `n.mjs` tagged `[matched]`.
  - Given a symbol name that two files define (rejection path), when `emberdoor graph def <name>`
    runs, then it exits 1 and lists both candidates with their paths.
  - Given a file with zero top-level declarations (boundary), when `outline` runs on it, then it
    exits 0 and prints no symbol line.
- **Proposed home:** `plugins/emberdoor-graph/lib/extract/js-symbols.mjs`.
- **Depends on:** REQ-GRAPH-002.
- **Priority:** P1 — file-level edges already carry the P0 measurement; symbols sharpen it.

#### REQ-GRAPH-004 · Incremental rebuild keyed by content hash, identical to a full build

- **Derives from:** G032, G095, G096, G097, G098, G099, G101 (Appendix A).
- **User problem:** a graph that takes a full rebuild after each edit is not kept current, and one
  that is kept current by a shortcut drifts from the tree without anyone noticing.
- **Requirement:** the build writes `.emberdoor/graph/manifest.json` holding, per included file, the
  SHA-256 of its bytes and the id and version of each extractor that read it. A later build
  re-extracts a file only when its hash or an extractor version changed, removes the nodes and
  edges of deleted files, and prints the difference (files added, changed, removed; nodes and
  edges added and removed). The decision is taken on the content hash, not on a modification
  time. The result of an incremental build is **byte-identical** to a full build of the same
  tree. The graph is written to a temporary file and renamed, so an interrupted build leaves the
  previous graph in place. `--full` ignores the manifest.
- **Difference from the source:** the source's incremental path is a sequence of shell
  blocks the model runs in order, with a hand-made backup of the old graph and a clean-up list;
  its code-only shortcut is decided from a list of extensions typed into the prompt. Here the
  whole path is one command with an equality property that a test checks.
- **Configuration:** none beyond scope (REQ-GRAPH-005).
- **Acceptance criteria:**
  - Given a built fixture, when the bytes of one file change and `emberdoor graph build` runs, then
    it exits 0, prints `changed 1`, and `cmp` between the result and a `build --full` of a fresh
    copy of the same tree exits 0.
  - Given a built fixture, when one file is deleted and the build runs, then no node has that
    path and the build exits 0.
  - Given a built fixture, when one file's modification time changes and its bytes do not
    (boundary), then the build prints `changed 0`.
  - Given a manifest that is not valid JSON (rejection path), when the build runs, then it prints
    a message of class `manifest unreadable — full build`, performs a full build and exits 0.
  - Given a build killed after extraction and before the rename, when `emberdoor graph status`
    runs, then it reports the previous graph, and the previous file is byte-identical to before.
- **Proposed home:** `plugins/emberdoor-graph/lib/build.mjs`.
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-002.
- **Priority:** P0 — without it the graph is stale after the first edit of a session.

#### REQ-GRAPH-005 · Scope, ignore and sensitive-file rules

- **Derives from:** G020, G021, G022, G024, G025, G026 (Appendix A).
- **User problem:** a tool that walks the tree will read build output, vendored packages and
  credential files unless something stops it, and the user has to be able to see what was left out.
- **Requirement:** a file is read only when it is inside a declared root, is not excluded by the
  repository's version-control ignore rules, is not matched by `graph.exclude`, is not under a
  built-in excluded directory (the list is a data file in the plugin), is a regular file reached
  without following a symbolic link out of the root, is not larger than `graph.maxFileBytes`, and
  does not have a name on the sensitive-name list (a data file; template files such as an example
  environment file are allowed). A binary file (a NUL byte in its first block) gets a `file` node
  and no extraction. `emberdoor graph status` prints the count of files skipped per reason. The
  names of skipped files are printed only with `--show-skipped`, and names in the sensitive
  category are not printed by that flag either. The graph directory itself and
  `.emberdoor/{scratch,metrics,blackboard}` are never scanned.
- **Difference from the source:** equivalent in intent to the source's detection step. The
  differences are that the lists are data files a team can extend and lock (REQ-GRAPH-027), and
  that a test proves a sensitive file was never opened instead of trusting the classifier.
- **Configuration:** `graph.include`, `graph.exclude`, `graph.maxFileBytes`, `graph.roots`.
- **Acceptance criteria:**
  - Given a fixture holding `.env` with a marker string, an ignored `dist/x.js`, one file one byte
    over the configured cap and a symbolic link to a file outside the root (rejection path: none of
    the four may be read), when it is built with
    `--json`, then the build exits 0, `build.skipped` reads `{ignored:1, sensitive:1, oversize:1,
    outside-root:1}`, the marker string is absent from the graph, and the build's standard output
    does not contain the string `.env`.
  - Given a file whose size equals the cap exactly (boundary), when it is built, then it is
    extracted; given one byte more, then it is counted under `oversize`.
  - Given `--show-skipped`, when the same fixture is built, then `dist/x.js` is printed and the
    sensitive file is not.
- **Proposed home:** `plugins/emberdoor-graph/lib/scope.mjs` and `plugins/emberdoor-graph/data/`.
- **Depends on:** REQ-GRAPH-029 for the rule about what is stored.
- **Priority:** P0 — it is the first half of the privacy answer.

#### REQ-GRAPH-006 · Each edge says how it was obtained and where; no model-assigned score

- **Derives from:** G041, G045, G047 (Appendix A). The numeric score (G046) is declined.
- **User problem:** an answer built on an edge nobody can check is a guess that looks like a fact.
- **Requirement:** each edge carries `basis`, one of:
  - `parsed` — produced by a syntax-level tool through an external index (tier 2);
  - `matched` — produced by a standard-library lexer or pattern (tier 1);
  - `declared` — stated by a person in a manifest, front matter or a fact;
  - `inferred` — produced by a model in the opt-in pass (tier 3);

  plus `evidence` (the path and line the edge was read from) and the id of the extractor. There
  is no numeric confidence. An edge without evidence fails validation. Edges with basis
  `inferred` are left out of query answers unless `--include-inferred` is passed, are tagged in
  the output when included, and are never read by a gate (REQ-GRAPH-014) or by the baseline
  measurement (REQ-GRAPH-011). A later tier never overwrites an edge of an earlier tier: both are
  kept, each with its basis.
- **Difference from the source:** the source's audit trail is three classes and a score
  that the extracting model assigns to its own output, with a rubric added because the scores
  collapsed into two clusters. Here the trail records a fact that can be re-checked — which code
  produced the edge and from which line.
- **Configuration:** `--include-inferred` per query; `graph.semantic` (REQ-GRAPH-023) decides
  whether such edges exist at all.
- **Acceptance criteria:**
  - Given any built fixture, when `emberdoor graph importers <file> --json` runs, then each edge in
    the output has `basis`, `evidence.path`, `evidence.line` and `extractor`, and a test asserting
    this exits 0.
  - Given a graph that contains one `inferred` edge into file F (rejection path), when
    `emberdoor graph importers F` runs without the flag, then that edge is not printed; with the
    flag it is printed with the tag `[inferred]`.
  - Given a graph with one `matched` and one `parsed` edge between the same two nodes
    (boundary), when it is validated, then validation exits 0 and both edges are present.
- **Proposed home:** part of `graph.v1` and of `plugins/emberdoor-graph/lib/query.mjs`.
- **Depends on:** REQ-GRAPH-001.
- **Priority:** P0 — it is what "audit trail" means once the model is taken out of the loop.

### Domain B — Asking the graph

#### REQ-GRAPH-007 · A command-line query surface with exit codes, a token budget and no invented matches

- **Derives from:** G078, G079, G080, G081, G082, G083, G086, G090, G091, G115 (Appendix A).
- **User problem:** an agent that wants one fact ("who imports this file") gets, from a general
  query, a subgraph of thousands of tokens — or, from a search, a list of files it then has to read.
- **Requirement:** the plugin provides these subcommands under `emberdoor graph`:

  | Subcommand | Answer |
  |---|---|
  | `build`, `status` | REQ-GRAPH-004, REQ-GRAPH-009 |
  | `importers <file>` / `imports <file>` | files with an `imports` edge into, or out of, the file |
  | `outline <file>` | headings of a Markdown file, or symbols of a code file when the symbol tier is on |
  | `find <text>` | nodes whose path or name matches |
  | `path <a> <b>` | one shortest directed path, each hop with its edge kind and evidence |
  | `neighbours <node> [--depth n] [--order breadth\|depth]` | nodes reachable within the depth, nearest first or along one chain |
  | `show <node>` | one node with its inbound and outbound edges, grouped by kind |
  | `stats` | counts of nodes and edges by kind and by basis |

  Output is one line per result — `path:line  kind  name  [basis]` — or JSON with `--json`.
  `--budget <n>` caps the answer at `n` tokens, counted with the same estimator `emberdoor tokens`
  uses and labelled `estimated`; a truncated answer ends with one line stating how many results
  were left out. `--no-tests` and `--exclude <glob>` filter the answer.

  A name is matched in this order: exact path; path suffix; case-folded name; name split on
  case and separators. Nothing else: no synonym, no stemming, no translation. When nothing
  matches, the command lists the nearest names **that exist in the graph**; when several nodes
  match, it lists them and answers none.

  Exit codes follow `fact-0012`: **0** answered; **1** no match or an ambiguous name; **2** could
  not measure (no graph, an unreadable or schema-invalid graph, or a stale graph for the files
  the answer cites — REQ-GRAPH-009). `--help` prints the table above and exits 0.
- **Difference from the source:** the source's skill makes the **model** choose expansion
  tokens from a vocabulary file and trusts it not to invent one; the answer is then written by the
  model "only from the graph", by instruction. Here matching is code, candidates come from the
  graph, the three outcomes are three exit codes a script can read, and the answer is lines with
  locations instead of prose.
- **Configuration:** `graph.queryBudget` (default tokens per answer), `graph.queryDepth`.
- **Acceptance criteria:**
  - Given the fixture `js-small` in which `b.mjs` and `c.mjs` import `a.mjs`, when
    `emberdoor graph importers a.mjs` runs, then it exits 0 and prints exactly two lines, each with
    a `path:line` that contains the import statement.
  - Given a name that matches no node (rejection path), when `emberdoor graph find <name>` runs,
    then it exits 1 and each suggested name it prints is the name of a node in the graph.
  - Given a file with 40 importers and `--budget 100` (boundary), when `importers` runs, then the
    printed answer is at most 100 estimated tokens and its last line states the number omitted.
  - Given no `.emberdoor/graph/graph.json`, when any query subcommand runs, then it exits 2 and
    prints the command that builds the graph.
- **Proposed home:** `plugins/emberdoor-graph/bin/graph.mjs`. Reaching it as `emberdoor graph …`
  needs the kernel CLI to dispatch a subcommand to an enabled plugin, which it does not do today
  (Q5 in §7); until then the command is `node plugins/emberdoor-graph/bin/graph.mjs …`.
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-006, REQ-GRAPH-009.
- **Priority:** P0 — it is the interface every consumer in Domain C calls.

#### REQ-GRAPH-008 · MCP tools in a plugin-local server, with their description cost measured

- **Derives from:** G093, G094 (Appendix A).
- **User problem:** a subagent calling a shell command meets permission prompts and shell gates; a
  typed tool call does not, but each tool description is paid for in every session.
- **Requirement:** the plugin ships its own stdio MCP server, registered by the plugin and absent
  when the plugin is disabled. It exposes read-only tools for lookup (importers, imports, outline,
  find), impact (REQ-GRAPH-013), path and status. Each tool takes a `budget`, returns lines with
  `path:line`, and returns a field `fresh` with the value `true`, `false` or `unknown`. No tool
  writes a file. The combined size of the tool descriptions is measured in tokens, published on
  the plugin's documentation page, and compared in CI against `graph.mcpDescriptionBudget`.
- **Difference from the source:** the source's server exposes seven tools in `0.8.25` and
  thirteen in `0.9.128` with no stated description cost. Here the eager cost is a published,
  CI-checked figure, in line with M88.
- **Named decision:** the tools are **not** added to the kernel server
  (`plugins/emberdoor-core/mcp/server.mjs`), because their descriptions would then be loaded for
  users who never enabled the graph.
- **Configuration:** `graph.mcp` (`on` | `off`), `graph.mcpDescriptionBudget`.
- **Acceptance criteria:**
  - Given the plugin enabled, when `emberdoor doctor` runs, then its MCP probe lists the graph
    server's tools and it exits 0.
  - Given the plugin disabled, when the same probe runs, then no graph tool is listed.
  - Given no graph file (rejection path), when the lookup tool is called, then the response is an
    error of class `could-not-measure` that names the build command.
  - Given the tool list, when `node --test plugins/emberdoor-graph/test/mcp-budget.test.mjs` runs,
    then it exits 1 if the description size exceeds the configured budget and 0 otherwise
    (boundary: a size equal to the budget passes).
- **Proposed home:** `plugins/emberdoor-graph/mcp/server.mjs`.
- **Depends on:** REQ-GRAPH-007.
- **Priority:** P1 — the P0 slice works through the CLI; the tools remove friction afterwards.

#### REQ-GRAPH-009 · A stale or missing graph is "could not measure", never an answer

- **Derives from:** G061, G063, G125 (Appendix A).
- **User problem:** the worst graph is the one that answers confidently about a tree that changed
  ten minutes ago.
- **Requirement:**
  - `emberdoor graph status` reports the tree digest the graph was built from, the count of
    included files whose current hash differs, extractor coverage and the `complete` flag. It
    exits 0 when the graph is fresh, 1 when it is stale, 2 when there is no readable graph.
  - Before printing an answer, a query re-hashes the files that answer cites. If one differs, the
    answer is withheld, the command exits 2, names the changed files and prints the build
    command. With `--allow-stale` the answer is printed after a first line reading `STALE` and
    the exit code is 0.
  - A build that produces zero nodes exits 2 and writes no graph.
  - The reader refuses a graph path that resolves outside the project and a graph file larger
    than `graph.maxGraphBytes`; both are exit 2.
  - When the plugin is enabled, `emberdoor doctor` reports an absent or stale graph as
    could-not-measure and never as a failure.
- **Difference from the source:** the source's freshness depends on a watcher, a git hook or
  the model remembering to run an update; a query against an old graph returns normally. Here the
  check is in the query path, so a consumer cannot receive a stale answer without having asked for one.
- **Configuration:** `--allow-stale` per call; no project key turns the check off.
- **Acceptance criteria:**
  - Given a fresh graph, when `emberdoor graph status` runs, then it exits 0.
  - Given a built fixture in which `a.mjs` is then edited, when `emberdoor graph importers a.mjs`
    runs, then it exits 2 and its output contains `a.mjs` and the build command.
  - Given the same state and `--allow-stale` (boundary), when it runs, then the first output line
    is `STALE` and it exits 0.
  - Given a root in which every file is excluded (rejection path), when `build` runs, then it
    exits 2 and no `graph.json` exists afterwards.
- **Proposed home:** `plugins/emberdoor-graph/lib/fresh.mjs`; the shared check in
  `plugins/emberdoor-core/lib/graph-read.mjs`; a row in `lib/doctor-checks.mjs` (M07).
- **Depends on:** REQ-GRAPH-004.
- **Priority:** P0 — `fact-0012` requires every check to tell clean from could-not-measure.

### Domain C — How the graph feeds Emberdoor

#### REQ-GRAPH-010 · `context-broker` orients through the graph when it is fresh, and says which path it took

- **Derives from:** G106 (Appendix A).
- **User problem:** orienting in a codebase today costs the broker a round of Glob and Grep and
  then partial reads of the hits; the main conversation pays for what comes back.
- **Requirement:** the broker's procedure gains one rule: when a fresh graph exists
  (`emberdoor graph status` exits 0), the structural probes of its first message are graph lookups
  (importers, imports, outline, find) instead of Glob and Grep; otherwise the procedure is
  unchanged. Each entry of the `CODE:` line is marked with how it was found (`graph` or
  `search`), and an absent or stale graph is named on the `UNKNOWNS:` line. The 300-token cap and
  the five-reference cap stay. The broker is a kernel asset and must work with the plugin
  disabled: it names the command, not a file inside the plugin. Each lookup appends one
  counts-only event (`graph_lookup`) to `.emberdoor/metrics/events.jsonl`, so the share of briefings
  that used the graph can be reported without recording the question.
- **Difference from the source:** the source gets used through a skill description, a
  `CLAUDE.md` section or a reminder hook — prose the model may ignore, plus an optional block on
  raw reads. Here the graph enters through the one agent whose job is retrieval, the fallback is
  explicit, and usage is counted.
- **Configuration:** `graph.broker` (`on` | `off`).
- **Acceptance criteria:**
  - Given the tree, when `node scripts/validate-assets.mjs` runs, then it exits 0 and a validator
    rule confirms that `context-broker.md` contains the graph rule and the fallback sentence and
    cites no path under `plugins/emberdoor-graph/`.
  - Given the plugin disabled (rejection path), when `emberdoor doctor` runs, then it exits 0 and
    reports no missing reference from the broker.
  - Given a fixture run recorded under REQ-GRAPH-011, when `node evals/graph/report.mjs <run>`
    runs, then it exits 0 and prints the number of `graph_lookup` events per briefing (boundary: a
    briefing with zero lookups is printed as `search`, not dropped).
- **Proposed home:** `plugins/emberdoor-core/agents/context-broker.md`; a validator rule in
  `scripts/validate-assets.mjs`.
- **Depends on:** REQ-GRAPH-007, REQ-GRAPH-009.
- **Priority:** P0 — it is the consumer through which the token effect is produced and measured.

#### REQ-GRAPH-011 · The token effect is measured against the real alternative, and no claim precedes a run

- **Derives from:** G048, G112 (Appendix A).
- **User problem:** every tool in this space prints a token-saving figure; the user cannot tell
  which were measured and against what.
- **Requirement:**
  - **Question set.** A frozen file `evals/graph/questions.v1.jsonl`. Each item holds a
    question, the fixture repository and commit it is asked about, and the set of files a correct
    orientation must name. The expected files are written before any run.
  - **Arms.** A0: `context-broker` with the plugin disabled (today's Glob / Grep / Read path).
    A1: the same broker with a fresh graph. Same model, same Claude Code version, same items.
  - **Measured quantity.** Input, output and cache tokens of the broker run, taken from measured
    usage events (`emberdoor usage ingest`, M69) and labelled `measured`. An item with no usage
    event is `could-not-measure`, is excluded and is counted.
  - **Correctness.** Per item, the share of expected files present on the `CODE:` line, and
    whether the line stayed within five references. A saving obtained with lower correctness is
    reported as such.
  - **Build cost.** The deterministic build spends no model tokens; its wall time is reported by
    REQ-GRAPH-030. If the opt-in pass (REQ-GRAPH-023) is ever measured, it is a third arm and its
    extraction tokens are added to its side.
  - **Report.** Per arm: the distribution of tokens per item; the paired difference with an
    interval; correctness per arm; the count of excluded items; model, Claude Code version, date.
  - **Claim rule.** No README, site page, plugin description or release note states a token
    effect of the graph until a run file exists under `evals/runs/`. After that, the only
    permitted wording is the run's own figures with its date. If A1 is not lower than A0, that
    is published and the plugin's description says nothing about tokens.
  - **Estimates.** A figure obtained by dividing characters by four may be shown only with the
    label `estimated` beside it, as `emberdoor tokens` already does.
- **Difference from the source:** the source's benchmark divides character counts by four
  and compares a query answer with reading the whole corpus — a baseline no agent uses — and does
  not check whether the answer was right. Its README publishes third-party benchmark figures;
  they are recorded here as the source's claims (`BENCHMARKS.md` is not in the sdist and was not read).
- **Configuration:** `--dry-run`; the question-set path; `graph.eval.maxExcludedShare`.
- **Acceptance criteria:**
  - Given the question set, when `node evals/graph/run.mjs --dry-run` runs, then it exits 0,
    prints the item count and an estimated cost labelled `estimated`, and starts no session.
  - Given a run file, when `node evals/graph/report.mjs <run>` runs, then it exits 0 and each
    printed token figure carries the label `measured` or `estimated`.
  - Given a run in which the share of items without usage events is above the configured maximum
    (rejection path), when the report runs, then it exits 2 with the verdict `could-not-measure`.
  - Given the repository with no file under `evals/runs/graph-*`, when
    `node --test plugins/emberdoor-graph/test/claims.test.mjs` runs against a README containing
    "fewer tokens with the graph", then it exits 1 and names the line; with a run file present and
    the sentence linking to it (boundary), it exits 0.
- **Proposed home:** `evals/graph/` beside `evals/outcome/` and `evals/lateral-strike/`; the claim
  patterns join `guard-claims`. The sessions cost money: a dry-run estimate first, then the
  maintainer's approval, as agreed for the outcome eval.
- **Depends on:** REQ-GRAPH-010; M69 (usage ingest, shipped in `lib/usage.mjs`).
- **Priority:** P0 — the task states the saving must be measured, and the harness and the claim
  rule have to exist before the first sentence about it is written.

#### REQ-GRAPH-012 · Emberdoor's own records are nodes: facts, runbooks, ADRs, requirements, assets

- **Derives from:** G016, G038, G039 (Appendix A).
- **User problem:** a decision recorded as a fact is found only if the agent searches memory with
  the right words; nothing says "this file is governed by fact-0015" when the file is opened.
- **Requirement:** the builder adds nodes for facts (`.emberdoor/memory/facts/`), runbooks
  (`.emberdoor/runbooks/`), ADRs (`docs/adr/`), requirement files (`docs/requirements/`), MCP
  server entries of the project's MCP configuration and, in a repository that ships Claude Code
  plugins, each agent, skill, hook and schema. It adds these edges:
  - `constrains` from a fact, runbook or ADR to each existing path its text or its `links` field
    names (basis `declared`);
  - `references` between records that cite each other (`[[fact-id]]`, `supersedes`, `adr-NNNN`);
  - `documents` from a record to a code file whose comments cite that record's id — a fact id,
    an ADR number or a requirement id — (basis `matched`).

  The builder reads front matter and path mentions only. It does not change `fact.v1`, writes
  nothing under `.emberdoor/memory/`, and is not a retrieval path for fact text: an agent still
  gets the text through `memory_search`. `emberdoor graph facts <path>` prints the ids of the
  records that constrain a path. A record that names a path which no longer exists is listed in
  the report (REQ-GRAPH-019) for `memory-curator`.
- **Difference from the source:** the source asks a model to extract "rationale" from prose
  and stores it as node attributes. Emberdoor already holds rationale in governed records with ids,
  owners and expiry; the graph links to them and adds nothing of its own to maintain.
- **Configuration:** `graph.records` (`on` | `off`).
- **Acceptance criteria:**
  - Given a fixture fact whose body names `src/pay.mjs`, when it is built, then
    `emberdoor graph facts src/pay.mjs` exits 0 and prints that fact's id.
  - Given a fixture fact that names `src/gone.mjs`, which does not exist (rejection path), when
    `emberdoor graph report` runs, then the section "records pointing at missing paths" lists that
    fact id and the path.
  - Given a build with `graph.records: on`, when `git status --porcelain .emberdoor/memory` runs
    afterwards (boundary: the builder must leave memory untouched), then it prints nothing.
- **Proposed home:** `plugins/emberdoor-graph/lib/extract/records.mjs`.
- **Depends on:** REQ-GRAPH-002.
- **Priority:** P1 — valuable once the file graph exists; not needed for the first measurement.

#### REQ-GRAPH-013 · Impact of a change: the files, tests and records that depend on it

- **Derives from:** G088 (Appendix A).
- **User problem:** before changing a shared file nobody can list what else has to be looked at,
  so the list is discovered by a failing build or not at all.
- **Requirement:** `emberdoor graph impact <path>…`, `--diff <git range>` or `--staged` prints the
  reverse closure of the given files over `imports`, `references`, `calls`, `tests`,
  `constrains` and `documents`, to `graph.impactDepth`, grouped by distance and by kind: dependent
  files, tests (REQ-GRAPH-017), records (REQ-GRAPH-012) and matches of `protectedPaths`. The
  output ends with one line stating how many unresolved imports lie in the traversed set, and
  calls the result a **lower bound** when that number is above zero. When `change-impact.v1`
  exists (M15), `--as change-impact` writes a draft manifest marked as a draft; a person owns it.
- **Difference from the source:** the source's `affected` (0.9.x) traverses a fixed list of
  relation kinds over a graph that includes model-inferred edges. Here inferred edges are
  excluded, the unresolved count is printed with the answer, and the output feeds an Emberdoor contract.
- **Configuration:** `graph.impactDepth`.
- **Acceptance criteria:**
  - Given the fixture chain `a.mjs ← b.mjs ← c.mjs` and a test file importing `b.mjs`, when
    `emberdoor graph impact a.mjs --depth 2` runs, then it exits 0 and lists `b.mjs` at distance 1,
    and `c.mjs` and the test at distance 2.
  - Given `--depth 1` (boundary), when it runs, then `c.mjs` is not listed.
  - Given a path that is not in the graph (rejection path), when it runs, then it exits 1.
  - Given a traversed set containing one unresolved import, when it runs, then the last line
    contains `lower bound` and the count `1`.
- **Proposed home:** `plugins/emberdoor-graph/lib/impact.mjs`; relates to M15 and to cluster CL-52.
- **Depends on:** REQ-GRAPH-007, REQ-GRAPH-009.
- **Priority:** P1 — the first consumer beyond orientation; it needs no new extraction.

#### REQ-GRAPH-014 · A kernel gate escalates a write whose blast radius reaches a protected path

- **Derives from:** no source row. Emberdoor's `protected-path` gate (`hooks/guard-write.mjs`) is the starting point.
- **User problem:** the protected-path gate fires on the workflow file, not on the script the
  workflow runs; editing `scripts/validate-assets.mjs` changes what CI checks without touching a
  protected path.
- **Requirement:** when `graph.gate` is `warn` or `escalate`, the kernel write gate looks up the
  file being written in a fresh graph. If a file matching `protectedPaths` depends on it, or its
  direct dependents number at least `graph.gateDependents`, the gate warns or escalates to the
  user and lists the dependents that triggered it. The lookup uses the kernel reader and edges of
  basis `parsed`, `matched` or `declared` only. If the graph is absent, stale or unreadable, the
  gate records `could_not_measure` in the metrics log and takes no decision; the existing
  protected-path gate is unchanged in every case. The gate works whether or not the plugin is
  enabled, as long as a fresh graph file exists. Its time per invocation is measured on the three
  operating systems before it ships.
- **Difference from the source:** the source has no gate; its one blocking mechanism blocks
  reads to promote itself. This gate widens an existing Emberdoor rule to the files that rule was
  written to protect.
- **Configuration:** `graph.gate` (`off` | `warn` | `escalate`, default `off` while the plugin is
  incubating), `graph.gateDependents`. Both are team-lockable (REQ-GRAPH-027); `fact-0009` applies:
  an enforcement level never turns off a gate whose own flag is on.
- **Acceptance criteria:**
  - Given a fixture in which `.github/workflows/ci.yml` runs `scripts/check.mjs`, a fresh graph
    and `graph.gate: escalate`, when the write-gate test writes to `scripts/check.mjs`, then the
    hook returns an escalation naming `ci.yml`, and the test exits 0.
  - Given the same fixture with a stale graph (rejection path), when the same write happens, then
    the hook returns no decision and the metrics log gains one `could_not_measure` event for gate
    `graph-radius`.
  - Given `graph.gate: off` (boundary), when the same write happens, then no graph file is opened.
  - Given the plugin disabled and a fresh graph file present, when the write happens, then the
    escalation is returned as in the first criterion.
- **Proposed home:** `plugins/emberdoor-core/hooks/guard-write.mjs` and
  `plugins/emberdoor-core/lib/graph-read.mjs`; after M82, the same lookup for judged shell writes.
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-009; M82 for shell writes.
- **Priority:** P1 — it changes gate behaviour, so it waits for the graph to be measured first.

#### REQ-GRAPH-015 · The lateral protocol may use one graph lookup as its probe

- **Derives from:** no source row. `plugins/emberdoor-core/references/lateral-strike.md` allows at most one cheap probe in the scan.
- **User problem:** the "scan wide" step asks what else a change touches and has no cheap way to find out.
- **Requirement:** the lateral reference names `emberdoor graph impact` as a permitted probe for the
  scan and as an executable inversion check recorded in `strike.v1` (`invertChecks[].check` is a
  free string of at most 300 characters, so no schema change is needed). Because the protocol
  changes only through its eval ("no eval, no change", roadmap §4.1), this ships as an arm of the
  lateral eval and reaches the Card only if that arm is non-inferior on the rigor metrics.
- **Difference from the source:** not applicable; the source has no counterpart.
- **Configuration:** `lateral.graphProbe` (`on` | `off`).
- **Acceptance criteria:**
  - Given a `strike.v1` artifact whose `invertChecks[0].check` is `emberdoor graph impact src/a.mjs`,
    when `emberdoor validate strike.v1 <file>` runs, then it exits 0.
  - Given a change to the reference, when `node scripts/sync-lateral-card.mjs --check` runs, then
    it exits 0 only if every agent's block equals the Card (rejection path: one stale block makes
    it exit 1).
  - Given the lateral eval dataset, when the arm with the probe is run, then its result is
    written to a run file beside the other arms; with no such run file (boundary),
    `git diff --exit-code plugins/emberdoor-core/references/lateral-strike.md` exits 0.
- **Proposed home:** an extension of M14 or M67, decided after the lateral eval.
- **Depends on:** REQ-GRAPH-013; M13.
- **Priority:** P2 — bound to an eval that has its own schedule.

#### REQ-GRAPH-016 · Review scope computed from the diff

- **Derives from:** G124 (Appendix A).
- **User problem:** a reviewer given only the changed files misses the unchanged file that the
  change breaks; a reviewer given the whole repository spends tokens on nothing.
- **Requirement:** `emberdoor graph scope --diff <git range>` prints four lists: the changed files;
  their direct dependents; the tests that import a changed file; the records that constrain one.
  Review agents (`appsec-reviewer`, the `security-review` skill, `test-strategist`) accept that
  list as their scope, and the `review.v1` they emit names it in `target` and `summary` (no schema
  change). With `--pr <n>` the changed files come from `gh`; if `gh` is absent the command exits 2.
  `--conflicts` lists pairs of open pull requests whose changed files share a dependent.
- **Difference from the source:** the source ranks a review queue with a model and reports
  which communities a pull request touches. Here the scope is a list a reviewer agent is bound to
  and records, and it is built from non-inferred edges only.
- **Configuration:** `graph.scopeDepth`.
- **Acceptance criteria:**
  - Given a fixture commit that changes `a.mjs`, with `b.mjs` importing it and `a.test.mjs`
    testing it, when `emberdoor graph scope --diff HEAD~1..HEAD` runs, then it exits 0 and prints
    `a.mjs` under changed, `b.mjs` under dependents and `a.test.mjs` under tests.
  - Given a machine without `gh` (rejection path), when `--pr 1` is passed, then it exits 2 and
    says the pull request could not be read.
  - Given a diff that changes only a file with no dependents (boundary), then the dependents list
    is printed empty and the command exits 0.
- **Proposed home:** `plugins/emberdoor-graph/lib/scope-review.mjs`; one sentence in each consuming
  agent's input contract.
- **Depends on:** REQ-GRAPH-013, REQ-GRAPH-017.
- **Priority:** P1 — review cost is where a bounded scope pays most after orientation.

#### REQ-GRAPH-017 · Tests and requirement ids are in the graph, so traceability is computed

- **Derives from:** G087 (Appendix A).
- **User problem:** "which tests exercise this file" and "which requirement has no test" are
  answered today by a grep recipe that somebody has to remember to run.
- **Requirement:** a file matched by the project's test patterns is a `test` node with a `tests`
  edge to each file it imports. A test name or tag containing a requirement id (`@REQ-NNNN` or a
  prefixed id such as `REQ-GRAPH-001`) yields a `tests` edge to that `requirement` node.
  `emberdoor graph tests <path>` lists the tests of a file. `emberdoor graph trace` prints the
  requirements with zero test edges (coverage gaps) and the ids found in tests that match no
  requirement file (orphans), with both counts, and exits 1 when `graph.traceFailOn` is met.
- **Difference from the source:** the source's `tests` lookup stops at "tests that reach a
  symbol". Here the same edge closes Emberdoor's requirement-to-test chain, which
  `write-requirements` step 7 currently checks with shell one-liners.
- **Configuration:** `graph.testPatterns`, `graph.traceFailOn` (`never` | `must-gap` | `any-gap`).
- **Acceptance criteria:**
  - Given a fixture with `REQ-0001` tagged in one test and `REQ-0002` in none, when
    `emberdoor graph trace` runs with `graph.traceFailOn: any-gap`, then it prints `REQ-0002` as a
    gap, reports `gaps 1 · orphans 0` and exits 1.
  - Given a test tagged `@REQ-0099` with no such requirement file (rejection path), then it is
    reported as an orphan.
  - Given `graph.traceFailOn: never` (boundary), then the same run exits 0 and prints the same counts.
- **Proposed home:** `plugins/emberdoor-graph/lib/trace.mjs`; the `write-requirements` skill in
  `emberdoor-pmo` calls it when the plugin is enabled and keeps its grep recipe otherwise.
- **Depends on:** REQ-GRAPH-002, REQ-GRAPH-012.
- **Priority:** P1 — it replaces a manual check that the requirements skill already demands.

### Domain D — Outputs for people

#### REQ-GRAPH-018 · A local viewer that makes no request and has a text equivalent

- **Derives from:** G066, G067, G068, G069 (Appendix A).
- **User problem:** a person joining a project wants to see its shape, and a graph of thousands of
  nodes drawn at once shows nothing.
- **Requirement:** `emberdoor graph view` writes one self-contained HTML file into the graph
  directory. The page embeds the graph data, loads no script, style, font or image from another
  origin, and makes no network request. It offers a graph view, a collapsible tree by directory,
  a search box and a **text panel that lists the same nodes and edges**, so the canvas is not the
  only channel (WCAG 2.2, the rule M66 already applies to the office). Above
  `graph.viewNodeLimit` nodes it opens on the group-level view (REQ-GRAPH-020) and says so at the
  top of the page. The viewer is produced only by this command; a build never writes it. No
  server is started and no port is opened.
- **Link to M66.** The agent office could show the project map as its floor plan (one area per
  group). A **live** overlay of which agent touches which file is not proposed: M66's event
  allowlist deliberately records no file path. Changing that is a privacy decision (Q8 in §7).
- **Difference from the source:** the source's page is generated on every run unless a flag
  suppresses it and warns above 5,000 nodes because the prompt says so. Here the viewer is
  explicit, its "no request" property is a test, and it has a non-visual equivalent.
- **Configuration:** `graph.viewNodeLimit`.
- **Acceptance criteria:**
  - Given a built fixture, when `emberdoor graph view` runs, then it exits 0, and
    `node --test plugins/emberdoor-graph/test/view.test.mjs` confirms the file contains no `http:`
    or `https:` URL, no `src=` or `href=` pointing outside the file, and a node count equal to
    the graph's.
  - Given a fixture with one node more than the configured limit (boundary), when the page is
    generated, then its initial view attribute is `groups` and the notice element is present.
  - Given no graph (rejection path), when the command runs, then it exits 2 and writes no file.
  - Given a `build`, when it completes, then no `view.html` exists unless `view` was run.
- **Proposed home:** `plugins/emberdoor-graph/lib/view.mjs`; the floor-plan idea is one more row for
  cluster CL-38 (M66 extensions).
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-020.
- **Priority:** P2 — useful to people, used by no agent and no gate.

#### REQ-GRAPH-019 · A report and a token-bounded map, computed and cited

- **Derives from:** G056, G057, G058, G062, G065, G072 (Appendix A).
- **User problem:** the first question about an unfamiliar repository is "where do I start", and
  the honest answer is a short list with reasons, not a tour.
- **Requirement:** `emberdoor graph report` prints Markdown with these sections, each line citing a
  path: counts by node and edge kind and by basis; the files with the most dependents (top
  `graph.reportTop`); import cycles, each listed once; files with no inbound edge that are not
  declared entry points; unresolved imports by reason; edges that cross groups; extractor
  coverage and blind spots; records pointing at missing paths; and "places to inspect" (the
  union of the first entries of the sections above). `--map --budget <n>` prints an architecture
  map — groups, their entry points and the edges between groups — of at most `n` estimated
  tokens. The report contains no sentence written by a model.
- **Same need as REQ-ECCA-015(b).** That requirement asks for a token-bounded map with a drift
  check. This is the map; REQ-GRAPH-028 is the drift check. One implementation serves both.
- **Difference from the source:** the source's report mixes computed sections with names
  and questions a model wrote, and its wiki output is one article per community with no size
  bound. Here each line is derived from edges with evidence and the map has a stated budget.
- **Configuration:** `graph.reportTop`, `graph.entryPoints`, the map budget.
- **Acceptance criteria:**
  - Given a fixture with one import cycle `a → b → a`, when `emberdoor graph report` runs, then it
    exits 0 and the cycles section lists that cycle exactly once.
  - Given `--map --budget 300` on a fixture with 40 groups (boundary), when it runs, then the
    output is at most 300 estimated tokens and its last line states how many groups were left out.
  - Given a stale graph (rejection path), when it runs, then it exits 2.
  - Given the report, when a test checks each bullet under "most dependents", then each names a
    path that exists in the fixture.
- **Proposed home:** `plugins/emberdoor-graph/lib/report.mjs`.
- **Depends on:** REQ-GRAPH-007, REQ-GRAPH-009; REQ-GRAPH-020 for the group sections.
- **Priority:** P1 — it is the human-readable output and the codemap another requirement already asks for.

#### REQ-GRAPH-020 · Grouping into subsystems that is the same on each run

- **Derives from:** G037, G052, G053, G054, G055, G059, G060, G100, G131, G137 (Appendix A).
- **User problem:** groups that reshuffle between runs cannot be named, compared or referred to
  in a review.
- **Requirement:** nodes are grouped by declared boundaries first — workspace packages from
  manifests, then directories to `graph.groupDepth`, then, in a plugin repository, plugins. An
  optional refinement may split a group along its internal edges, with ties broken by sorted node
  id. The same tree gives the same groups and the same group ids. Each group has a cohesion
  figure printed as a raw number (edges inside the group divided by edges inside plus edges
  crossing its boundary) and a name taken from its directory or package. Regrouping runs on an
  existing graph without re-extraction. A group is an n-ary membership recorded in `groups[]`.
  Model-written names exist only in the opt-in pass (REQ-GRAPH-023) and are stored beside, not
  instead of, the deterministic name.
- **Difference from the source:** the source clusters with a third-party algorithm, falls
  back to another one when an optional package is missing — its README says switching reshuffles
  every community — and keeps model-written labels alive through a membership signature. Here
  grouping follows boundaries people already declared and is reproducible, at the cost of not
  discovering a subsystem that cuts across directories (a published limit, REQ-GRAPH-031).
- **Configuration:** `graph.groupDepth`, `graph.groupRefine` (`on` | `off`), `graph.hubExclude`
  (nodes left out of cohesion figures).
- **Acceptance criteria:**
  - Given a fixture built twice from clean checkouts, when the two `groups[]` arrays are compared
    with `cmp`, then it exits 0.
  - Given a fixture with two workspace packages, when it is grouped, then there are two groups
    named after the packages, and `emberdoor graph stats --groups` prints a cohesion number for each.
  - Given a group with zero edges (boundary), then its cohesion is printed as `n/a`, not as 0 or 1.
  - Given `emberdoor graph regroup --depth 2`, when it runs on an existing graph, then the manifest
    hashes are unchanged and the extracted-files count is 0.
  - Given `emberdoor graph regroup --depth 0` (rejection path), then it exits 1 and prints the
    accepted range.
- **Proposed home:** `plugins/emberdoor-graph/lib/group.mjs`.
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-002.
- **Priority:** P2 — the report and the viewer read it; the P0 lookups do not.

#### REQ-GRAPH-021 · Text exports: GraphML, DOT, Mermaid, SVG

- **Derives from:** G070, G076, G077 (Appendix A).
- **User problem:** a team that already uses a graph tool wants the data there, not a new viewer.
- **Requirement:** `emberdoor graph export --format graphml|dot|mermaid|svg [--groups]` writes a
  text serialisation produced by standard-library code. GraphML and DOT carry node kind, edge
  kind and basis as attributes. Mermaid and SVG default to the group level above
  `graph.viewNodeLimit`. The SVG layout is computed from sorted ids, so the same graph gives the
  same file. Loading the data into a database is left to that database's own import of GraphML.
- **Difference from the source:** the source needs optional packages for SVG and for each
  database, and pushes to a running database with credentials. Here exports are files, need
  nothing installed, and no credential is ever asked for.
- **Configuration:** format and level per call.
- **Acceptance criteria:**
  - Given a built fixture, when it is exported as GraphML, then the count of `<node>` and
    `<edge>` elements equals the graph's node and edge counts, and the command exits 0.
  - Given the same fixture exported as SVG twice, when the files are compared with `cmp`, then it
    exits 0.
  - Given an unknown format (rejection path), then the command exits 1 and lists the four formats.
  - Given a graph one node over the limit and `--format mermaid` (boundary), then the output is
    the group-level diagram and its first line is a comment saying so.
- **Proposed home:** `plugins/emberdoor-graph/lib/export/`.
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-020.
- **Priority:** P2 — exchange with other tools, no Emberdoor consumer.

### Domain E — Wider inputs, all opt-in

#### REQ-GRAPH-022 · Other languages and parser-grade edges through indexes the user's tools produce

- **Derives from:** G001, G018, G029, G030, G135 (Appendix A).
- **User problem:** a Java, Go or Python project gets a file graph from tier 1 and nothing at
  symbol level, and a JS/TS project gets matched edges where it wants parsed ones.
- **Requirement:** an **importer** reads an index file, or the output of a tool found on `PATH`,
  and adds nodes and edges with basis `parsed`. An importer never installs a tool, and runs one
  only when `graph.importers.<id>` is `on`. The tool name and its arguments come from a data file
  in the plugin and are fixed; a time limit applies. Each importer declares the tool it needs,
  the version it detected, the node and edge kinds it adds, and what is lost without it.
  `emberdoor graph status` prints, per language present in the tree, the tier available, the tier
  active and the capability lost. With no importer, files of other languages remain `file` nodes
  and the report says how many have no symbol edges. Which index formats to read first (tag
  files, code-intelligence indexes, a language's own module-listing command) is a `tech-scout`
  decision recorded as an ADR; this document does not choose.
- **Difference from the source:** the source bundles parsers for the languages its README counts as "~40" as
  required packages and has one external-index reader its own docstring calls a skeleton that is
  not wired to its CLI. Here nothing is bundled, the user decides which tool may run, and the gap
  left by an absent tool is printed.
- **Configuration:** `graph.importers.<id>` (`off` | `on`), team-lockable.
- **Acceptance criteria:**
  - Given a fixture index file in an importer's format and the importer turned on, when the build
    runs, then it exits 0 and the added edges have basis `parsed` and that importer's id.
  - Given the importer turned on and its tool absent from `PATH` (rejection path), when the build
    runs, then it exits 0, `emberdoor graph status` names the importer as `unavailable` with its
    capability-loss line, and no process was started.
  - Given the importer `off` (boundary: the tool is present), then no process is started; a test
    with a stub tool that records its invocations exits 0 with zero invocations.
  - Given a stub tool that runs longer than the time limit, then the build exits 0, the importer
    is reported as `timed-out` and `build.complete` is `false`.
- **Proposed home:** `plugins/emberdoor-graph/lib/import/`; language data relates to cluster CL-30
  (stack packs as data).
- **Depends on:** REQ-GRAPH-006, REQ-GRAPH-027.
- **Priority:** P1 — it is how the plugin serves projects that are not JS/TS, which is most of
  Emberdoor's stated audience (Java, Python, Go, .NET).

#### REQ-GRAPH-023 · An opt-in reading pass by the host session: concepts and inferred edges

- **Derives from:** G002, G031, G035, G036, G042, G132, G139, G140, G141 (Appendix A).
- **User problem:** design intent lives in prose that no lexer can turn into edges.
- **Requirement:** the skill `emberdoor-graph:enrich` dispatches a plugin agent that has a write
  tool, in chunks, over the documents the user selects. Before any dispatch it prints the number
  of documents, the number of chunks and a token estimate labelled `estimated`. Each chunk writes
  a fragment file; the file on disk is the success signal, a missing file is reported and
  counted, and the pass stops when the share of missing fragments exceeds
  `graph.semanticMaxMissing`. A
  fragment is validated against a plugin-local schema before merging, and adds `concept` nodes
  and edges of basis `inferred` only. Results are cached by the document's content hash and the
  prompt version. Token cost comes from measured usage events, not from numbers a subagent
  writes. The pass reads no API key and opens no connection; the model is the host session's. A
  "deep" setting asks for more inferred edges. Near-duplicate concept nodes are merged only when
  their normalised labels are equal; other candidate merges are listed for a person. Group names
  written by the model are stored as an alternative name. Inferred content never reaches a gate
  (REQ-GRAPH-014) or the baseline arms of REQ-GRAPH-011.
- **Difference from the source:** in the source this pass is the default for every
  non-code file, uses a general-purpose subagent, trusts self-reported token counts and merges
  near-duplicates automatically. Here it is off unless asked for, uses a named agent, takes its
  cost from measurement, and its output is quarantined by basis.
- **Configuration:** `graph.semantic` (`off` | `on`, default `off`, team-lockable),
  `graph.semanticDepth` (`normal` | `deep`), the chunk size.
- **Acceptance criteria:**
  - Given `graph.semantic: off`, when the skill is invoked (rejection path), then it stops with a
    message naming the key and no agent is dispatched.
  - Given a fragment whose edge has basis `matched`, when it is merged, then the merge exits 1
    naming the edge (a fragment may add `inferred` edges only).
  - Given a document unchanged since the last pass (boundary), when the pass runs again, then
    that document is not sent and the run reports `cached 1`.
  - Given the plugin sources, when `grep -rE "API_KEY|node:https?|fetch\(" plugins/emberdoor-graph`
    runs, then it prints nothing.
- **Proposed home:** `plugins/emberdoor-graph/skills/enrich/` and one agent in
  `plugins/emberdoor-graph/agents/`.
- **Depends on:** REQ-GRAPH-006, REQ-GRAPH-027; M69 for cost.
- **Priority:** P2 — it costs tokens, needs a model and is the part of the source that cannot be
  made deterministic.

#### REQ-GRAPH-024 · Papers, images, office files, audio and video through the host's reading and text sidecars

- **Derives from:** G003, G004, G005, G012, G013 (Appendix A).
- **User problem:** part of what explains a project is not text: a PDF specification, a diagram,
  a recorded design review.
- **Requirement:**
  - PDFs and images are read by the pass of REQ-GRAPH-023 with the host's own file reading and
    yield `concept` nodes of basis `inferred`, with a page or region in the evidence when the
    host provides one.
  - Office documents, audio and video enter through a **text sidecar**: a Markdown file whose
    front matter names the original (`derivedFrom`), the tool that produced it and the SHA-256 of
    the original, so a changed original marks the sidecar stale. The plugin reads sidecars; it
    ships no converter and no transcription model, and starts none.
  - A document saved from elsewhere carries `source_url`, `captured_at`, `author` and
    `contributor` in its front matter; these are copied onto its node. The plugin fetches nothing.
  - A media file with no sidecar is a `file` node, and `emberdoor graph status` reports how many
    such files there are.
- **Difference from the source:** the source needs optional packages for PDF, office, audio
  and video, downloads a speech model, and fetches URLs itself behind a guard it had to write.
  Here the same inputs enter with nothing installed and nothing fetched, and the link between a
  sidecar and its original is checked by hash.
- **Configuration:** `graph.sidecarDir`, and the keys of REQ-GRAPH-023.
- **Acceptance criteria:**
  - Given `talk.mp4` and a sidecar whose `derivedFrom` names it and whose hash matches, when the
    build runs, then a `documents` edge joins the sidecar's node to the file node, and the build
    exits 0.
  - Given the same sidecar after `talk.mp4` changed (rejection path), when
    `emberdoor graph status` runs, then it lists the sidecar as stale and exits 1.
  - Given three media files and one sidecar (boundary), then status reports `2 media files
    without a text sidecar`.
  - Given a Markdown file with `source_url` in its front matter, then its node carries that
    value, and the plugin's test for network imports (REQ-GRAPH-029) still exits 0.
- **Proposed home:** `plugins/emberdoor-graph/lib/extract/sidecar.mjs`.
- **Depends on:** REQ-GRAPH-023.
- **Priority:** P2 — required for "all inputs", needed by no Emberdoor mechanism.

#### REQ-GRAPH-025 · Several roots and several repositories in one graph

- **Derives from:** G007, G009, G010, G120, G121 (Appendix A).
- **User problem:** a monorepo, or a service and the library it depends on, is one system spread
  over several trees.
- **Requirement:** `graph.roots[]` declares the roots of one project (packages of a monorepo, or
  sibling checkouts the user made). Each node id carries its root id. An import that names a
  package another root declares resolves to that root (basis `matched`, with the manifest line as
  evidence). `emberdoor graph merge <a> <b> --out <c>` combines graph files into one valid
  `graph.v1` and refuses two inputs that use the same root id for different trees. A list of
  roots across projects on one machine belongs in the **global** configuration layer
  (REQ-GRAPH-027) and holds paths only. The plugin clones nothing: a remote repository is graphed
  after the user's own `git clone`, which Emberdoor's existing shell gates already see.
- **Difference from the source:** the source writes each sub-build into the same output
  directory unless the user takes extra steps, and keeps a per-user cache of clones. Here roots are
  declared, ids cannot collide across roots, and a merge of incompatible inputs fails.
- **Configuration:** `graph.roots[]`; the machine-level list in the global layer.
- **Acceptance criteria:**
  - Given two roots where `app` imports package `lib` that the second root declares, when the
    build runs, then an `imports` edge joins a file of `app` to the entry file of `lib`.
  - Given two graph files that both use root id `main` for different trees (rejection path), when
    `merge` runs, then it exits 1 and names the root id.
  - Given a merge of one graph with itself (boundary), then the output has the same node and edge
    counts as the input and validates.
- **Proposed home:** `plugins/emberdoor-graph/lib/roots.mjs`.
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-002, REQ-GRAPH-027.
- **Priority:** P2 — single-root projects are the measured case.

### Domain F — Operating it: freshness, configuration, privacy, team use, limits

#### REQ-GRAPH-026 · Freshness without a daemon and without touching the user's git hooks

- **Derives from:** G102, G103, G104 (Appendix A).
- **User problem:** nobody remembers to rebuild; a background process that rebuilds on each write
  is one more thing running, and a tool that edits git hooks has changed the repository's behaviour.
- **Requirement:** four mechanisms, in this order of reliance:
  1. the query-time check of REQ-GRAPH-009 (always on; it also covers writes made through the
     shell, which Write and Edit hooks do not see — `fact-0027`);
  2. a record-only hook after Write and Edit that appends the written path to a dirty list in
     the graph directory. It returns no decision, prints nothing, exits 0 and fails open. It
     never rebuilds. The next query or build extracts the listed files first;
  3. `emberdoor graph hook --print` prints a post-commit and post-checkout snippet. The plugin
     never writes under `.git/`;
  4. `emberdoor graph watch`, a foreground command that rebuilds after a quiet interval
     (`graph.watchDebounceMs`). It ships only for the operating systems on which its file
     watching passes the M04 matrix; elsewhere it is listed as a limit.
- **Difference from the source:** the source appends itself to existing git hooks and
  offers a background watcher; documents still need a manual update. Here correctness never
  depends on a trigger having fired.
- **Configuration:** `graph.dirtyHook` (`on` | `off`), `graph.watchDebounceMs`.
- **Acceptance criteria:**
  - Given the dirty hook enabled, when a Write to `a.mjs` completes, then the dirty list contains
    `a.mjs`, the hook's output is empty and its exit code is 0.
  - Given a hook input that is not valid JSON (rejection path), then the hook exits 0, writes
    nothing and returns no decision.
  - Given `emberdoor graph hook --print`, when it runs, then it exits 0 and
    `git status --porcelain .git` shows no change (boundary: printing must not install).
  - Given a validator rule, when `node scripts/validate-assets.mjs` runs, then it fails if a
    `emberdoor-graph` hook emits `permissionDecision` or `decision`.
- **Proposed home:** `plugins/emberdoor-graph/hooks/`; the validator rule mirrors the one M66
  defines for `emberdoor-office`.
- **Depends on:** REQ-GRAPH-004, REQ-GRAPH-009.
- **Priority:** P1 — the P0 slice is already correct through mechanism 1; these reduce rebuild work.

#### REQ-GRAPH-027 · Graph settings live in the global, team and local layers, with team locks

- **Derives from:** G019, G117 (Appendix A).
- **User problem:** in a team, one person turning on a model pass or widening the scan changes
  what leaves everyone's repository into a model's context.
- **Requirement:** the keys named in this section live under `graph` in Emberdoor's configuration
  and follow REQ-EXT-CFG-001: framework defaults, then global (per machine), then team (per
  project, tracked), then local (per user, untracked).
  - A team may lock `graph.semantic`, `graph.importers.*`, `graph.exclude`, `graph.gate`,
    `graph.gateDependents` and `graph.artifact`.
  - A local layer may add to `graph.exclude` and may raise `graph.gate`; it may not remove a team
    exclusion, lower the gate, or turn on a pass the team locked off. `fact-0026` (the strictest
    setting wins) decides conflicts.
  - `emberdoor config show --origin` prints the origin layer of each `graph` key.
  - An unknown key under `graph` is reported by `emberdoor doctor`; it is not ignored.
  - `graph.languages` maps an extension to a language for projects where the default is wrong.

  Until the layer model ships, the keys live in `.emberdoor/config.json` and move with it.
- **Difference from the source:** the source has one project file of `key=value` lines and
  environment variables; a typo is reported once on standard error and the run continues on
  defaults; nothing can be locked. Here the graph inherits Emberdoor's layer model and its locks.
- **Configuration:** this requirement is the configuration surface.
- **Acceptance criteria:**
  - Given a team layer with `graph.semantic: off` locked and a local layer with
    `graph.semantic: on` (rejection path), when `emberdoor config show --origin` runs, then the
    effective value is `off`, its origin is `team (locked)`, and `emberdoor doctor` reports the
    local attempt.
  - Given a team exclusion `secrets/**` and a local `exclude: []`, when the build runs, then no
    file under `secrets/` is read.
  - Given `graph.querybudget` (a misspelt key, boundary), when `emberdoor doctor` runs, then it
    names the key as unknown.
- **Proposed home:** the configuration milestone that carries REQ-EXT-CFG-001 (cluster CL-55);
  the key list in the plugin's reference page.
- **Depends on:** REQ-EXT-CFG-001.
- **Priority:** P1 — the keys exist from P0; the layers and locks arrive with the layer model.

#### REQ-GRAPH-028 · The graph artefact is derived, canonical, untracked by default and checkable when tracked

- **Derives from:** G118, G119 (Appendix A).
- **User problem:** a team has to decide whether the graph is committed. Committed, it conflicts
  on merge; uncommitted, two people may be looking at different graphs.
- **Requirement:**
  - **Place.** `.emberdoor/graph/` holds `graph.json`, `manifest.json`, the dirty list and, when
    produced, the report and the viewer. It is not a memory tier and can be deleted with no loss.
  - **Canonical form.** Nodes sorted by id, edges by (`from`, `kind`, `to`, evidence), keys in a
    fixed order, LF line endings, POSIX separators, no timestamp, host, user or absolute path.
    The same tree gives a byte-identical file on Linux, macOS and Windows.
  - **Default: untracked** (`graph.artifact: ignored`). `emberdoor init` adds the directory to the
    ignore block it already maintains, and `emberdoor doctor` warns when the setting says ignored
    and version control does not ignore the directory. Because the build is deterministic, two
    people on the same commit have the same graph without sharing a file.
  - **Option: tracked** (`graph.artifact: tracked`, a team-layer key). `emberdoor graph build
    --check` rebuilds in memory and exits 1 when the committed graph differs, naming the first
    differing path; it is meant for CI. A merge conflict in the graph is resolved by rebuilding.
    No merge driver is installed.
  - **Removal.** `emberdoor uninstall` (M06) lists and removes the directory when it is untracked.

  | | Untracked (default) | Tracked |
  |---|---|---|
  | First query after a clone | pays one full build | no build |
  | Merge conflicts | none | resolved by rebuild |
  | What is published to repository readers | nothing new | file and symbol names (already in the repository) |
  | Drift | impossible to commit | caught by `build --check` |
- **Difference from the source:** the source recommends committing its graph and ships a
  git merge driver to live with the consequence. Here the default avoids the problem and the
  tracked mode has a check instead of a driver.
- **Configuration:** `graph.artifact` (`ignored` | `tracked`), team-lockable; `graph.dir` to move the
  directory to another place inside the project (a path outside the project is refused).
- **Acceptance criteria:**
  - Given the same fixture built on the three operating-system legs of the M04 matrix, when the
    SHA-256 of `graph.json` is compared across legs, then the three digests are equal.
  - Given `graph.artifact: tracked` and a committed graph older than the tree (rejection path),
    when `emberdoor graph build --check` runs, then it exits 1 and prints one path.
  - Given a committed graph equal to a rebuild (boundary), then `--check` exits 0 and writes no file.
  - Given `graph.artifact: ignored` and a repository whose ignore rules do not cover the
    directory, when `emberdoor doctor` runs, then it prints a warning naming the directory.
- **Proposed home:** `plugins/emberdoor-graph/lib/write.mjs`; an entry in `emberdoor init`'s ignore
  block and in the install record (M06).
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-004; REQ-GRAPH-027 for the lock.
- **Priority:** P0 — where the file goes and whether it is byte-identical across machines must be settled before the first build.

#### REQ-GRAPH-029 · Nothing leaves the machine, and the graph holds names, not contents

- **Derives from:** G126, G128 (Appendix A).
- **User problem:** trust and privacy is the first pain cluster in the Track V evidence; a tool
  that maps a whole repository is exactly what a user will suspect.
- **Requirement:**
  1. **No network path.** No source file of the plugin imports a networking module or calls a
     fetch API. The viewer is a file, not a server.
  2. **Bounded child processes.** The plugin starts only `git` and the tools named in the
     importer data file (REQ-GRAPH-022), with fixed arguments.
  3. **Names, not contents.** The graph stores paths, names, kinds and line numbers. It stores no
     file content, no string literal, no comment text and no configuration value.
  4. **Redaction.** A name that matches a credential shape in `plugins/emberdoor-core/lib/secrets.mjs`
     is replaced by `[redacted]` and counted.
  5. **Local counts only.** The plugin records counts-only events (`graph_build`, `graph_lookup`,
     `graph_stale`) with an allowlist of keys in `.emberdoor/metrics/events.jsonl`. It never records
     a query's text and writes nothing outside the project directory.
  6. **Stated destinations.** The limits page says what the graph directory contains; that a
     tracked graph exposes nothing the repository does not already expose; and that the opt-in
     pass (REQ-GRAPH-023, REQ-GRAPH-024) puts document content into the host session's context,
     the same destination as a file the session reads.
- **Difference from the source:** the source states "no telemetry" and, in the same README
  section, a query log written under the user's cache directory by default, eight selectable
  model backends, and a hosted product linked from its first screen. Here the claim is a test.
- **Configuration:** none of the six points can be turned off.
- **Acceptance criteria:**
  - Given the plugin sources, when
    `grep -rEn "node:(http|https|net|tls|dgram|dns)|fetch\(|WebSocket" plugins/emberdoor-graph --include='*.mjs'`
    runs, then it prints nothing (grep exits 1), and a test asserting that exits 0.
  - Given a fixture whose files contain a marker string in a literal, in a comment and in a JSON
    value, when it is built, then the marker is absent from every file in `.emberdoor/graph/`.
  - Given a fixture symbol whose name has the shape of an access key (boundary), when it is
    built, then the node's name is `[redacted]` and `build.redacted` is 1.
  - Given a query run with home-directory writes observed by the test harness (rejection path:
    any write outside the project fails the test), then the test exits 0.
- **Proposed home:** `plugins/emberdoor-graph/test/privacy.test.mjs`; one entry on the limits page (M89).
- **Depends on:** REQ-GRAPH-005.
- **Priority:** P0 — it is the condition under which the plugin may exist at all.

#### REQ-GRAPH-030 · Size and time are measured on three operating systems, with a stated behaviour past the limit

- **Derives from:** G021, G023, G044, G136 (Appendix A).
- **User problem:** the user wants to know before enabling it whether the build takes a second or
  a coffee break on a repository of their size, and what happens when the repository is larger
  than the tool was tested on.
- **Requirement:** for fixture repositories of declared sizes, on the Linux, macOS and Windows
  legs of M04, these are measured and published with the method, the date and the Node version:
  full-build wall time, no-change rebuild time, peak resident memory, graph file size, and the
  time of a lookup. Budgets for those figures are pre-registered before the measurement and then
  enforced in CI. Past `graph.maxFiles` the build stops adding files, sets `build.complete` to
  `false` and records the count left out; queries then carry a `partial` notice. A document
  larger than the extractor's window is processed in line-bounded slices; no part of a file is
  dropped silently. The build does not stop to ask the user to narrow the scope.
- **Difference from the source:** the source warns above 2,000,000 words or 500 files and
  has the model ask which folder to keep; its measured figures are about retrieval quality, not
  about build cost on the user's machine. Here the limits are tested numbers and exceeding them
  degrades to a labelled partial graph.
- **Configuration:** `graph.maxFiles`, `graph.maxFileBytes`; the budget file.
- **Acceptance criteria:**
  - Given the bench fixtures, when the bench command runs with `--budget`, then it exits 1 if a
    measured figure is over its budget and 0 otherwise, and prints each figure with its unit.
  - Given `graph.maxFiles: 10` and a fixture of 11 files (boundary), when it is built, then
    `build.complete` is `false`, `build.skipped.over-limit` is 1 and the build exits 0.
  - Given a query on that partial graph (rejection path for a silent answer), then its output
    contains the word `partial`.
  - Given a Markdown file larger than the slice size, then the number of heading nodes equals
    the number of headings counted by `grep -c '^#'` on the file.
- **Proposed home:** the bench surface proposed by cluster CL-53; figures on the plugin page.
- **Depends on:** REQ-GRAPH-004; M04.
- **Priority:** P1 — the P0 slice states its fixtures' sizes; budgets come with measurement.

#### REQ-GRAPH-031 · The graph's limits are published, each tied to a test

- **Derives from:** no source row. Modelled on M89 (published limits).
- **User problem:** a structural graph looks authoritative; the user has to know what it cannot
  see before relying on it for an impact answer.
- **Requirement:** the plugin's documentation page (English and Italian), the M89 limits page and
  the footer of each report list at least these limits, each linked to a fixture or test that
  demonstrates it:
  1. structure only — the graph proves nothing about behaviour;
  2. imports with computed specifiers, reflection, dependency injection and dispatch by string are not seen;
  3. code generated at build time and absent from the tree is not seen;
  4. path aliases are resolved only when configured;
  5. no edge crosses a language boundary;
  6. `matched` edges can be wrong in both directions; their precision and recall on a labelled
     fixture are reported as measured numbers;
  7. an impact answer is a lower bound whenever unresolved imports are in scope;
  8. names are matched exactly, by suffix, by case and by split — not by meaning, and not across scripts;
  9. grouping follows declared boundaries and does not discover a subsystem that cuts across them;
  10. between a write and the next query the graph on disk is stale (the query-time check covers answers, not the file);
  11. symbol-level edges exist for the JS/TS family only, unless an importer is enabled;
  12. Claude Code only.
- **Difference from the source:** the source's limits are scattered through a README
  ("Labeling and rendering limits", notes inside "Project configuration") and several are
  admissions inside code comments. Here the list is one page with a test behind each line.
- **Configuration:** none.
- **Acceptance criteria:**
  - Given the limits section, when `node --test plugins/emberdoor-graph/test/limits.test.mjs` runs,
    then it exits 0 only if each numbered limit links to a file that exists (rejection path: a
    limit with no link makes it exit 1).
  - Given the labelled fixture for limit 6, when the precision test runs, then it prints
    precision and recall of `matched` import edges as two numbers and writes them to the page's
    data file.
  - Given a report, when its footer is read, then it contains the count of limits (boundary: the
    count in the footer equals the count on the page).
- **Proposed home:** the plugin's docs page in `site/src/content/docs/{en,it}/`; one entry in M89.
- **Depends on:** REQ-GRAPH-002.
- **Priority:** P0 — "no weak points" is met by publishing them, and the page costs little.

#### REQ-GRAPH-032 · The plugin is added by the author-new-plugin runbook, opt-in and incubating

- **Derives from:** G113 (Appendix A).
- **User problem:** a plugin that is half listed, wrongly pinned to the kernel or on by default
  costs every user something.
- **Requirement:** `plugins/emberdoor-graph/` is created by following
  `.foundry/runbooks/author-new-plugin.md` (`fact-0018`): manifest and marketplace entry first; a
  dependency on `emberdoor-core` pinned to the kernel's minor at the time (trap 7);
  `metadata.emberdoor.status: incubating`; `defaultEnabled: false`; tests under
  `plugins/emberdoor-graph/test/*.test.mjs` so the single glob runs them (`fact-0010`), within the
  3-second subprocess budget and accepting both path separators (`fact-0030`); a page in both
  languages; an entry in `profiles/full.json`; the plugin count updated in the thirteen places of
  trap 5; the roadmap's plugin map (§3.3) gaining one row.
  It ships one skill, `map-codebase`: build, then print a bounded summary — counts, the files
  with the most dependents, cycles, places to inspect — and end with the one lookup command that
  answers the user's stated question. The skill does not start an open-ended tour.
  Owner test (roadmap §3.1): the owner is whoever has to know what a change touches before making
  it. It is a separate plugin and not part of `emberdoor-dev` because it is opt-in, owns an
  artefact directory and an MCP server, and serves every stack plugin equally.
- **Difference from the source:** the source installs itself, its package and optionally a
  `CLAUDE.md` section and git hooks. Here installation is the marketplace's, nothing is on by
  default, and the plugin's presence changes no gate.
- **Configuration:** enabling the plugin; `graph.enabled`.
- **Acceptance criteria:**
  - Given the new plugin, when the runbook's gate list runs — `node scripts/validate-assets.mjs`,
    `node --test 'plugins/*/test/*.test.mjs'`, `node plugins/emberdoor-core/bin/emberdoor.mjs doctor`,
    `claude plugin validate plugins/emberdoor-graph`, `claude plugin validate .`,
    `(cd site && npm run build)` — then each exits 0 and the validator prints no warning it did
    not print before.
  - Given a project that has not enabled the plugin (rejection path), when a session starts, then
    no file under `.emberdoor/graph/` is created and no graph hook runs; a test with the plugin
    disabled asserts both.
  - Given the manifest (boundary), when its dependency range is compared with the kernel's
    version, then the range includes that version; a test asserts it.
  - Given the skill run on `js-small`, then its printed summary is at most the configured
    handoff budget in estimated tokens.
- **Proposed home:** a new milestone (§5.5).
- **Depends on:** REQ-GRAPH-001, REQ-GRAPH-007.
- **Priority:** P0 — nothing else can ship without the plugin existing.

#### REQ-GRAPH-033 · Clean-room rule: no text, code or data structure is taken from graphify

- **Derives from:** no source row. `AUTHORING.md` §0.2 and the licence finding of §1.1.
- **User problem:** the source changed licence between the version installed here and the current
  one; a contributor who copies a function or a prompt imports obligations nobody tracked.
- **Requirement:** no file of the plugin, the kernel additions or the site is derived from
  graphify's source, skill text or data files. Identifiers, the contract, the basis vocabulary
  and the algorithms are Emberdoor's own. The downloaded copies used for this analysis stay in the
  session scratch directory and are never committed. graphify is credited as prior art in one
  place (the plugin's documentation page), in the manner M66 credits its inspiration. If any
  later proposal wants to reuse source text, it goes to `emberdoor-legal:licence-analyst` first.
- **Difference from the source:** not applicable.
- **Configuration:** none.
- **Acceptance criteria:**
  - Given the repository, when `git grep -il graphify -- plugins site README.md README.it.md NOTICE`
    runs, then the only matches are the credit on the plugin's page in each language (boundary:
    exactly the allowed files), and a test asserting the allowed list exits 0.
  - Given the repository, when `git ls-files | grep -i graphifyy` runs (rejection path: a
    committed copy of the package), then it prints nothing.
  - Given the plugin's pull request, when `emberdoor validate review.v1 <artifact>` runs on its
    review, then it exits 0 and the artifact's `summary` states that the implementation was
    compared with this document's requirements and not with the source.
- **Proposed home:** a rule in the plugin's contributing note and a test.
- **Depends on:** nothing.
- **Priority:** P0 — it has to hold from the first commit; it cannot be added afterwards.

### 4.9 Summary of the requirements

| # | Title | Priority | Home |
|---|---|---|---|
| 001 | One versioned contract for a project graph | P0 | kernel schema |
| 002 | Standard-library extractors with stated blind spots | P0 | plugin |
| 003 | Symbol tier with labelled heuristic call edges | P1 | plugin |
| 004 | Incremental rebuild keyed by content hash | P0 | plugin |
| 005 | Scope, ignore and sensitive-file rules | P0 | plugin |
| 006 | Edge basis and evidence; no model-assigned score | P0 | contract + plugin |
| 007 | Command-line query surface | P0 | plugin (+ kernel dispatch, Q5) |
| 008 | MCP tools in a plugin-local server | P1 | plugin |
| 009 | Stale or missing graph is could-not-measure | P0 | plugin + kernel reader + doctor |
| 010 | `context-broker` orients through the graph | P0 | kernel agent |
| 011 | Measured token effect; no claim before a run | P0 | `evals/graph/` |
| 012 | Emberdoor records as nodes | P1 | plugin |
| 013 | Impact of a change | P1 | plugin |
| 014 | Kernel blast-radius gate | P1 | kernel hook |
| 015 | Lateral probe | P2 | M14 / M67 extension |
| 016 | Review scope from the diff | P1 | plugin + reviewer agents |
| 017 | Tests and requirement traceability | P1 | plugin + `emberdoor-pmo` |
| 018 | Local viewer | P2 | plugin; CL-38 |
| 019 | Report and token-bounded map | P1 | plugin; serves REQ-ECCA-015(b) |
| 020 | Deterministic grouping | P2 | plugin |
| 021 | Text exports | P2 | plugin |
| 022 | External-index importers | P1 | plugin |
| 023 | Opt-in reading pass | P2 | plugin skill + agent |
| 024 | Non-code inputs through sidecars | P2 | plugin |
| 025 | Several roots | P2 | plugin |
| 026 | Freshness without a daemon | P1 | plugin hook |
| 027 | Settings in the three layers | P1 | configuration milestone (CL-55) |
| 028 | Derived, canonical artefact; tracked or untracked | P0 | plugin + `emberdoor init` |
| 029 | Nothing leaves the machine | P0 | plugin test + M89 |
| 030 | Measured size and time | P1 | bench surface (CL-53) |
| 031 | Published limits | P0 | site + M89 |
| 032 | Packaging by the runbook | P0 | new milestone |
| 033 | Clean-room rule | P0 | repository rule + test |

Priority totals: **P0 14, P1 12, P2 7** (recount with the last command of §3.4). P0 is 42% of the
requirements by count. That is a count, not an effort share: nobody has estimated these, and
estimation belongs to `backlog-manager` and the implementing team.

---

## 5. Puzzle fit

### 5.1 How the graph interlocks with the kernel that exists today

| Kernel piece (file read for this analysis) | What the graph takes from it | What the graph gives it | Requirement |
|---|---|---|---|
| **Contracts** — `plugins/emberdoor-core/schemas/`, `emberdoor validate`, `fact-0015`, `fact-0003` | one more schema, validated by the existing validator; versioning by filename | a typed, citable structure that other contracts can point into (`review.v1` scope, `strike.v1` checks, a draft `change-impact.v1`) | 001, 006 |
| **`context-broker`** — `agents/context-broker.md` (haiku, 12 turns, 300-token briefing) | its briefing shape and its caps, unchanged | lookups in place of a Glob and Grep round; a marked `CODE:` line | 010 |
| **Memory** — four tiers, `fact.v1`, `memory_search`, the token-capped index | fact ids and the paths facts name | the reverse question "which facts govern this path", and a list of facts that point at paths which no longer exist, for `memory-curator` | 012 |
| **Gates** — `hooks/guard-write.mjs`, `protectedPaths` in `.emberdoor/config.json` | the protected-path list and the escalation mechanism | reach: a write to a file that a protected path depends on is escalated too | 014 |
| **Token accounting** — `lib/usage.mjs`, `emberdoor tokens`, `emberdoor usage ingest`, the `estimated` / `measured` labels (M69) | measured usage events and the labelling rule | the first consumer that uses those events to compare two ways of doing the same job | 011 |
| **Token overhead budget** — M88, test V12 | the principle that eager context is budgeted and CI-checked | one more budgeted figure: MCP description size when the plugin is enabled | 008 |
| **Checks and doctor** — `lib/doctor-checks.mjs`, `fact-0012` (clean is not could-not-measure) | the 0 / 1 / 2 exit convention | a doctor row for graph state | 007, 009 |
| **Standard-library parsers** — `lib/parse/` (M10): YAML, XML, INI, CSV and others | YAML and XML parsing for manifests and workflows | a second consumer for those parsers, and a reason to add TOML | 002 |
| **Credential shapes** — `lib/secrets.mjs` | the patterns | a third consumer (after the write gate and correction capture) | 005, 029 |
| **Metrics log** — `.emberdoor/metrics/events.jsonl`, `emberdoor gates report` | the counts-only, allowlisted event pattern | three event kinds | 010, 029 |
| **Install record and uninstall** — M06 | the list-and-remove mechanism | one more directory to list | 028 |
| **Operating-system matrix** — M04 | the three legs | byte-equality of the graph across them, and measured build times | 028, 030 |
| **Lateral protocol** — `references/lateral-strike.md`, `strike.v1`, the eval rule of roadmap §4.1 | the "at most one cheap probe" slot and the executable-check field | a probe that answers "what else does this touch" | 015 |
| **Runbooks** — `.foundry/runbooks/author-new-plugin.md` | the procedure for adding the plugin | after the first measurement run, a runbook for repeating it (written by `runbook-author` from the commands actually run) | 032, 011 |
| **Orchestration** — playbooks, waves, `handoff.v2` | nothing new | a bounded scope list a wave can hand to its reviewers; a way to check that two parallel lots do not depend on each other's files before dispatch | 016, 013 |
| **Configuration** — `.emberdoor/config.json`, `fact-0026`, REQ-EXT-CFG-001 | the layer model and the "strictest wins" rule | nothing; the graph is a tenant | 027 |

The last cell of the orchestration row is worth spelling out. The author-new-plugin runbook's
step 2 demands a table of **disjoint write perimeters** before parallel agents are dispatched, and
records that the one measured collision came from two agents sharing two files. `emberdoor graph
impact` on each lot's paths shows whether one lot's files import another's — a check that today is
done by reading.

### 5.2 How the requirements interlock with each other

```
                         ┌── 005 scope ──┐
033 clean-room           │               ▼
032 plugin ──► 001 contract ──► 002 extractors ──► 004 incremental ──► 009 freshness
                   │                 │                                      │
                   └── 006 basis ────┤                                      ▼
                                     │                            007 CLI ──► 008 MCP
                                     │                               │
                 003 symbols ◄───────┤                               ├──► 010 broker ──► 011 measurement
                 012 records ◄───────┤                               ├──► 013 impact ──► 014 gate
                 022 importers ◄─────┤                               │              ├──► 015 lateral probe
                 020 grouping ◄──────┘                               │              └──► 016 review scope ◄── 017 tests
                    │                                                └──► 019 report (serves REQ-ECCA-015)
                    ├──► 018 viewer
                    └──► 021 exports          023 reading pass ──► 024 sidecars      025 roots

Across all of them: 028 artefact form · 029 privacy · 031 limits · 027 settings · 030 measured size · 026 freshness triggers
```

Three properties hold the pieces together.

1. **One file, one basis vocabulary.** Every consumer reads `graph.v1`, and every consumer that
   decides something (a gate, a measurement, a review scope) reads only edges whose basis is not
   `inferred`. That single rule is what lets the opt-in model pass exist without weakening
   anything deterministic.
2. **Freshness is checked where the answer is produced.** Because the check is in the query path
   (009), no consumer has to trust a trigger, and the dirty hook, the printed git snippet and the
   watcher (026) are optimisations that can be absent.
3. **A missing graph changes nothing.** The broker falls back to search, the gate records
   could-not-measure and leaves the existing gate alone, the requirements skill keeps its grep
   recipe. Disabling the plugin returns Emberdoor to today's behaviour, which is what "incubating,
   opt-in" has to mean.

### 5.3 The consumers the task named, one by one

| Named consumer | Mechanism | State if the graph is absent | Requirement |
|---|---|---|---|
| `context-broker` retrieval at lower token cost | graph lookups replace the first Glob and Grep round | today's procedure | 010, measured by 011 |
| Memory index linking facts to files | `constrains` edges from records to paths; the index itself and `fact.v1` are untouched | `memory_search` only | 012 |
| Lateral-strike "scan wide" impact analysis | the impact command as the one permitted probe and as an inversion check | the scan runs without a probe | 015, 013 |
| Gates: protected-path blast radius | the kernel write gate reads dependents of the written file | the protected-path gate as it is; a could-not-measure event | 014 |
| M66 agent-office visualisation | the project map as a floor plan; no live file overlay without a privacy decision | the office as specified in M66 | 018 |
| Review scoping | changed files, direct dependents, tests, records | the reviewer scopes by hand | 016, 017 |

### 5.4 Team use and the three configuration layers

| Layer (REQ-EXT-CFG-001) | What a graph user puts there |
|---|---|
| Framework defaults | plugin off; `artifact: ignored`; `semantic: off`; `gate: off`; no importer on |
| Global (per machine) | which external tools this machine has; the machine-level list of roots; a personal query budget |
| Team (per project, tracked) | `include` and `exclude`; roots; entry points; which importers may run; whether the artefact is tracked; the gate mode; locks on `semantic`, `importers`, `exclude`, `gate`, `artifact` |
| Local (per user, untracked) | additional exclusions; a stricter gate; viewer limits |

The artefact itself follows the same split: **untracked by default** (each machine builds its
own; determinism makes them equal), **tracked by team choice** with a CI drift check (028).

### 5.5 Milestones

**No milestone in `ROADMAP.md` builds a project graph** (§3.1), so the plugin needs new ones. This
document does not mint milestone ids: `ROADMAP.md` on `phase1/integration` ends at M91, and the
parity register on branch `roadmap/parity-2026-12-08` (at `1e023b2`) names M92–M106 as proposed
homes whose text is not yet in that branch's `ROADMAP.md`. The ids belong to `roadmap-planner`.

| Proposed milestone | Requirements | Natural place | Depends on |
|---|---|---|---|
| **G-A · Graph walking skeleton** (new) | 001, 002, 004, 005, 006, 007, 009, 010, 011 (harness and claim rule; the paid run needs approval), 028, 029, 031, 032, 033 | beside the P0 parity milestones, in parallel with Track V | M04 (matrix), M06 (uninstall), M07 (doctor), M10 (parsers), M69 (usage ingest, present in `lib/usage.mjs`) |
| **G-B · Graph consumers** (new) | 003, 008, 012, 013, 016, 017, 026 | after G-A; breadth, so after the Track V gate unless the maintainer says otherwise | G-A; M15 for the `change-impact` draft |
| **G-C · Graph reach** (new) | 022 (other languages), 020, 021, 023, 024, 025 | breadth; after the Track V gate | G-A; an ADR from `tech-scout` for 022 |
| Existing: the milestone that will carry REQ-ECCA-015 (register cluster CL-09) | 019 | wherever the register places CL-09 | G-A |
| Existing: the milestone that will carry REQ-EXT-CFG-001 (CL-55) | 027 | with the layer model | G-A for the key list |
| Existing: the bench milestone (CL-53) | 030 | with the bench command | G-A |
| Existing: **M82** (shell writes judged like Write/Edit), then the gate work | 014 | after M82, and after G-A has a measured graph | G-A, M82 |
| Existing: **M14 / M67** (lateral rollout) | 015 | as one more arm of the lateral eval | G-B (013), M13 |
| Existing: **M66** (agent office; register cluster CL-38) | 018 | Phase 2, with M66 | G-A, 020 |
| Existing: **M88** (token overhead) | the MCP description figure of 008 joins its budget table when the plugin is enabled | Track V | G-B |
| Existing: **M89** (published limits) | one entry from 029, the list of 031 | Track V | G-A |

"G-A", "G-B" and "G-C" are labels for this table only.

#### Which part is P0, and why

The maintainer's decision recorded as D26 in the parity register starts a named list of P0 parity
work now (superpowers independence, verification receipts, the Claude Code version preflight, gate
fixes and telemetry) and leaves catalogue breadth behind the Track V gate. The graph plugin was
requested the same day and is **not on that list**. This document therefore proposes a split and
flags it for confirmation (Q3):

- **P0 — the walking skeleton (G-A, 14 requirements).** It is P0 for three reasons, each tied to
  Track V rather than to breadth:
  1. *It addresses pain cluster #3 with a mechanism and a measurement.* Track V's evidence ranks
     the token cost of added layers third, and V12 gates the launch on a measured budget. The
     skeleton adds nothing eager, and REQ-GRAPH-011 measures whether orientation costs fewer
     tokens with it. If it does, that is a figure Emberdoor can publish with a run behind it; if it
     does not, the plugin stays an unadvertised extension and the breadth work on it stops.
  2. *It addresses pain cluster #1 by construction.* Local, deterministic, no model, no network,
     and a test that proves the last point.
  3. *It is the part that other P0 work can stand on.* The codemap of REQ-ECCA-015 and the
     review and gate consumers all need the contract and the freshness rule first; getting
     `graph.v1` wrong is expensive to reverse because a published schema is never edited.

  Everything in the skeleton runs without a model, without a network, without an external tool
  and without a renderer. That is the discriminator used to draw the line.

- **Not P0 — everything that widens it.** Symbols, MCP tools, records, impact, review scope,
  traceability, the gate, other languages, the reading pass, media, several roots, the viewer and
  the exports are breadth in the sense of D24: more surface for users who have not yet been shown
  to want the first slice. They wait for the Track V gate, or for the measurement of
  REQ-GRAPH-011 to say the first slice earns its place — whichever the maintainer chooses.

- **A caution about the P0 label.** Nothing in V1–V12 depends on the graph. A launch (M91) does
  not need it, and the showcase stays at three plugins (D23). If maintainer time is the scarce
  resource, the skeleton competes with M82–M91 for it. Inside the skeleton, the contract (001)
  and the frozen question set of 011 come first: both have to be fixed before any data exists,
  and they are where a late mistake costs most.

---

## 6. Weaknesses — of the source, and of Emberdoor in this area

The maintainer asked for a product with "no weak points". The brief turns that into a register:
each weakness gets a requirement or a published limit, never a claim.

### 6.1 Weaknesses of graphify (each with where it was observed)

| # | Weakness | Observed in | Emberdoor's answer |
|---|---|---|---|
| W1 | **The audit trail is a model's opinion of its own output.** Confidence classes and scores are assigned by the extracting subagent; a rubric of five fixed values was added because scores collapsed into two clusters | skill lines 376–388 | REQ-GRAPH-006: basis and evidence line; no score |
| W2 | **The control flow is a prompt.** Nine steps and their order are instructions; the skill documents its own failure modes — with a subagent of the wrong type the chunk's results vanish with no error, and token counts are placeholders unless the model copies them in | skill lines 58, 314, 404–409 | the deterministic tiers are one command; the opt-in pass uses a named agent with a write tool and measured usage (REQ-GRAPH-023) |
| W3 | **Node ids are not unique by construction.** The id uses one parent directory level and the file stem, so `a/util/x` and `b/util/x` produce the same prefix; the skill warns of "ghost" duplicates when ids are built differently | skill line 390 (the format as stated there; no collision was reproduced, the package was not run) | REQ-GRAPH-001: ids from the full root-relative path |
| W4 | **It installs software without asking**, falling back to a flag that overrides the system package manager's protection; and it needs 31 required packages | skill lines 124–133; PyPI `requires_dist` | nothing is installed (REQ-GRAPH-032); no dependency (§4.0.2) |
| W5 | **Its token benchmark is an estimate against a baseline nobody uses.** Characters divided by four; the comparison is with reading the whole corpus; correctness is not checked | `graphify/benchmark.py` (`_CHARS_PER_TOKEN = 4`, module docstring) | REQ-GRAPH-011 |
| W6 | **The privacy statement and the defaults disagree.** "No telemetry" stands beside a query log written under the user's cache directory by default; the model backend is chosen by whichever API key happens to be set | README "Privacy" (`0.9.128`) | REQ-GRAPH-029; backends declined |
| W7 | **Communities are not stable.** Without an optional package the clustering silently uses another algorithm; the README says switching reshuffles every community | README "Labeling and rendering limits" | REQ-GRAPH-020 |
| W8 | **The matcher is literal and leans on the model.** No stemming, synonyms or cross-language match in the package; the skill asks the model to bridge the gap and not to invent tokens | skill lines 968–1004 | REQ-GRAPH-007: matching and candidates in code; the limit is published (REQ-GRAPH-031, limit 8) |
| W9 | **Answers are fed back into the corpus.** Each answer the model writes is saved and extracted as a node at the next update, so a wrong answer becomes source material. This is a risk read from the design, not an observed failure | skill lines 1017–1023 | declined (G084, G085); corrections go through Emberdoor's candidate path |
| W10 | **It changes how the repository behaves.** Git hooks are appended to existing ones, a section is written into `CLAUDE.md`, a merge driver is configured | skill lines 1118–1146; `graphify/hooks.py` | REQ-GRAPH-026 prints, never installs; no merge driver (REQ-GRAPH-028) |
| W11 | **Skill and package drift apart.** The skill on this machine is `0.8.25`; its first step runs an upgrade install, which today would fetch `0.9.128`. The prompt and the code it drives would then be one minor version apart, across a licence change | `.graphify_version`; skill line 126; PyPI | one repository, lockstep versions (ADR 0001) |
| W12 | **A wrong language is parsed without an error.** For an ambiguous extension the README says the file is parsed as the wrong language with no failure, leaving a graph that appears filled while the real symbols are absent | README "Project configuration" | REQ-GRAPH-002 blind-spot statements; `graph.languages` (REQ-GRAPH-027) |
| W13 | **Scale is handled by asking.** Above 500 files or 2,000,000 words the model asks the user to pick a folder | skill lines 173–179 | REQ-GRAPH-030: measured limits, a labelled partial graph |
| W14 | **Commercial prompts inside tool output.** The skill ends with a sponsorship link; the README's capability section links a hosted product | skill line 747; README | declined (G114, G129) |
| W15 | **Published benchmark figures could not be checked here.** The README reports retrieval and question-answering figures and points to a `BENCHMARKS.md` that is not in the sdist | README "Benchmarks" | recorded as the source's claims; Emberdoor makes none (REQ-GRAPH-011) |

### 6.2 Weaknesses of Emberdoor in this area (each with a requirement or a published limit)

| # | Weakness | Evidence | Requirement or limit |
|---|---|---|---|
| F1 | **Emberdoor has no structural model of a project.** `context-broker` orients with Glob and Grep; the protected-path gate matches path patterns only; nothing computes what a change touches | `agents/context-broker.md`; `hooks/guard-write.mjs`; no roadmap milestone (§3.1) | REQ-GRAPH-001…010, 013, 014 |
| F2 | **The zero-dependency rule rules out a real parser.** Tier-1 edges are pattern matches and can be wrong in both directions | `AUTHORING.md` §0.5; §4.0.2 | REQ-GRAPH-006 labels them; REQ-GRAPH-031 limit 6 publishes measured precision and recall; REQ-GRAPH-022; Q2 |
| F3 | **The first slice serves JS/TS best, and Emberdoor's stated audience is wider** (Java, Python, Go, .NET, mobile). Those projects get a file graph and manifest edges only | roadmap §3.2, the `emberdoor-dev` row (Go, .NET, JVM, Python) and the mobile plugin; §4.0.2 | limit 11; REQ-GRAPH-022 (P1) |
| F4 | **Measured token figures depend on a usage source Emberdoor does not control.** One source needs an OpenTelemetry file exporter; the other is a transcript shape the kernel's own comment calls undocumented | header of `lib/usage.mjs` | REQ-GRAPH-011: an item without usage is could-not-measure and is counted; the run verdict can itself be could-not-measure |
| F5 | **Hooks do not see writes made through the shell**, so a dirty list fed by a Write/Edit hook is incomplete | `fact-0027` | REQ-GRAPH-009 checks at query time; REQ-GRAPH-026 treats the hook as an optimisation |
| F6 | **The kernel CLI cannot dispatch a subcommand to a plugin.** `emberdoor graph …` does not exist as a route today | `emberdoor --help` lists no such route | Q5; the plugin's own entry point until then |
| F7 | **Whether the broker actually uses the graph is behaviour, not enforcement.** It is a low-effort agent following a procedure; nothing forces the lookup | `agents/context-broker.md` front matter | REQ-GRAPH-010 counts lookups per briefing; published as a limit. A hook that blocked raw reads was considered and rejected (the source's strict mode, G108) |
| F8 | **The gate fails open.** A missing or stale graph means no blast-radius decision; deleting the graph silences the gate | hooks fail open by design (M89 limit 5) | REQ-GRAPH-014 records the event; `emberdoor doctor` shows graph state; stated on the limits page |
| F9 | **The plugin's headline benefit is unproven until a paid run happens.** Until then nothing may be said about tokens | REQ-GRAPH-011 claim rule | accepted: the plugin ships described by what it does, not by what it saves |
| F10 | **Grouping by declared boundaries finds no cross-cutting subsystem** — the one thing the source's community detection is for | §4, REQ-GRAPH-020 | limit 9; the opt-in pass may add groups marked inferred |
| F11 | **Name matching has no notion of meaning.** A question phrased in other words than the code's finds nothing | REQ-GRAPH-007 | limit 8; candidates from the graph are printed |
| F12 | **Team locks do not exist yet.** Until the layer model ships, a project cannot lock the reading pass off | REQ-EXT-CFG-001 is a register row, not shipped code | REQ-GRAPH-027; the reading pass is P2 and off by default in the meantime |
| F13 | **A fourteenth plugin for one maintainer.** The count is written in thirteen places and each plugin adds tests, pages and release surface | runbook trap 5; M89 limit 9 | incubating and opt-in (REQ-GRAPH-032); not in the showcase |
| F14 | **Validation cost of a large graph is unknown.** The kernel validator has not been run on a file of this size | not measured | REQ-GRAPH-030 |
| F15 | **Paths that differ only by case** exist on Linux and cannot exist on a default macOS or Windows checkout, so one tree can yield different graphs | filesystem behaviour; `guard-write.mjs` already folds case for protected paths | REQ-GRAPH-028's cross-OS equality test must include such a fixture and state the outcome as a limit |

### 6.3 What neither does

Neither graphify nor the proposed plugin knows what code **does**. Both describe structure. An
impact list is a place to look, not proof that nothing else breaks; REQ-GRAPH-031 says so in each report.

---

## 7. Open questions for the maintainer

Each question blocks the requirement named beside it. None has been answered on the maintainer's
behalf; where this document had to proceed, it took the stricter reading and says which.

| # | Question | Blocks | Taken for now |
|---|---|---|---|
| Q1 | You asked for **all** of graphify's functionality. 29 of 143 capabilities are declined (§3.3), ten of them because they send content or requests off the machine. Do you confirm the declines, or should any of them — model backends by API key, the URL fetcher, the Neo4j push, the Obsidian vault — become requirements? | the scope of the plugin | declined, each with the route that gives the same outcome |
| Q2 | Should `emberdoor-graph` get an **exception to the zero-dependency rule** (for a parser library), through an `AUTHORING.md` change and an ADR? | REQ-GRAPH-002, 003, 022 | no exception; three tiers (§4.0.2) |
| Q3 | Is the walking skeleton (14 requirements) **P0 parity work that starts now** under D26, or breadth that waits for the Track V gate? It is not on D26's list and no V-test depends on it | every schedule in §5.5 | proposed as P0, with the caution in §5.5 |
| Q4 | For the token measurement: how many questions, on which repositories, and what paired difference — with what floor on correctness — may be described as "the graph reduces tokens"? Who approves the cost of the run? | REQ-GRAPH-011 | no wording is permitted until a run exists; no threshold assumed |
| Q5 | May the kernel CLI gain a generic dispatch so an enabled plugin can serve `emberdoor <name> …`, or does the plugin keep its own entry point? | REQ-GRAPH-007 | the plugin's own entry point |
| Q6 | Values for the keys that have none: `graph.maxFileBytes`, `graph.maxFiles`, `graph.maxGraphBytes`, `graph.queryBudget`, `graph.impactDepth`, `graph.mcpDescriptionBudget`, `graph.gateDependents`, `graph.viewNodeLimit`, `graph.reportTop`, `graph.watchDebounceMs`, `graph.semanticMaxMissing`; the fixture sizes and the time and memory budgets of REQ-GRAPH-030; the time budget of the dirty hook and of the gate lookup | REQ-GRAPH-005, 007, 008, 009, 013, 014, 018, 019, 026, 030 | keys named, no values; criteria use test inputs |
| Q7 | Should the graph artefact be **untracked by default**, with tracking a team choice? And for Emberdoor's own repository, tracked or not? | REQ-GRAPH-028 | untracked by default |
| Q8 | M66's event allowlist records no file path. A live overlay of agents on the project map would need one. Is that acceptable, and under what allowlist? (`privacy-engineer` first.) | part of REQ-GRAPH-018 | no live overlay; a static floor plan only |
| Q9 | Is `emberdoor-graph` the name? Plugin names are public surface and are not renamed (roadmap §3.1) | REQ-GRAPH-032 | `emberdoor-graph`, as proposed in the task |
| Q10 | REQ-ECCA-015(b) (token-bounded map with a drift check) and REQ-GRAPH-019 / 028 are one need. Which requirement owns the box? | REQ-GRAPH-019 | REQ-GRAPH-019 implements; REQ-ECCA-015(b) points at it |
| Q11 | Which languages first for external indexes, and which index formats may be read? (An ADR from `tech-scout`.) | REQ-GRAPH-022 | not chosen |
| Q12 | Does the blast-radius gate become one of the categories of the security-levels ADR (register cluster CL-16), or does it keep its own key? | REQ-GRAPH-014 | its own key, default off |
| Q13 | Below what measured precision or recall of `matched` edges should the symbol tier ship turned off by default? | REQ-GRAPH-003, limit 6 of REQ-GRAPH-031 | measured and published; no floor assumed |
| Q14 | May a kernel agent (`context-broker`) name a command of an incubating plugin, or must the broker change wait until the plugin is `stable`? | REQ-GRAPH-010 | the broker names the command and works without it |
| Q15 | Wording and place of the prior-art credit to graphify, and whether `licence-analyst` reviews this analysis given the MIT → Apache-2.0 change | REQ-GRAPH-033 | one credit on the plugin's page; review recommended |

### 7.1 State of this analysis

- **Not emitted as artifacts.** The brief asks for one Markdown file. No `requirement.v1` was
  written to the blackboard and no file was rendered under `docs/requirements/`; that follows the
  maintainer's answer to Q1–Q3, since ids and scope depend on it.
- **Existing requirements and ADRs checked.** `docs/adr/0001`–`0004` exist and none concerns a
  graph. The parity register on `roadmap/parity-2026-12-08` was checked for overlap (§4.0.6). No
  contradiction with an existing requirement was found; one duplicate need was found (Q10).
- **Traceability, measured.** `grep -rEo 'REQ-GRAPH-[0-9]{3}'` over test files under `plugins/` and
  `scripts/` returns 0 matches: nothing is built, so the coverage gap is 33 of 33 and there are 0
  orphan tests. Every `tracesTo` is one-directional for now.
- **Issue tracker.** `gh` is authenticated on this machine but the backlog was not searched; this
  document does not say whether any of this is already tracked as an issue.
- **Not verified.** The release in which graphify's licence changed; graphify's benchmark
  figures; any behaviour of the package at run time (it was read, not run); the availability, at
  the Node 22 floor, of any specific API the implementation might use; the exact wiring of
  `hook-guard` beyond the comment in `cli.py`.

---

## Appendix A — Inventory: one row per capability, one verdict per row

Layer **S** = described by the installed skill `0.8.25` (line numbers of `SKILL.md`). Layer **P** =
present only in the `0.9.128` package (file in the sdist, or README section).

| # | Layer | Group | Capability | Observed in | Verdict | Reference | Note |
|---|---|---|---|---|---|---|---|
| G001 | S | Inputs | Code files (structural parsing, about 40 languages claimed) | SKILL 244-268; README "What files it handles" | **GAP** | REQ-GRAPH-002, REQ-GRAPH-022 | JS/TS/JSON/Markdown/YAML in the stdlib tier; other languages through external indexes |
| G002 | S | Inputs | Documents (.md, .txt) as concept sources | SKILL 270-397 | **GAP** | REQ-GRAPH-002, REQ-GRAPH-023 | headings and links are deterministic; concepts need the opt-in semantic pass |
| G003 | S | Inputs | Papers (PDF) as concept and citation sources | SKILL 161-165, 348 | **GAP** | REQ-GRAPH-024 | read by the host session, never by a bundled PDF parser |
| G004 | S | Inputs | Images read with vision (screenshot, chart, diagram, whiteboard) | SKILL 350-356 | **GAP** | REQ-GRAPH-024 | host session reads the image; edges are marked inferred |
| G005 | S | Inputs | Video and audio transcribed locally with Whisper | SKILL 182-225 | **GAP** | REQ-GRAPH-024 | transcript sidecar produced by a tool the user already has; no bundled model |
| G006 | S | Inputs | Whisper model size selection (--whisper-model) | SKILL 22, 225 | **DECLINE** | - | Emberdoor ships no transcription model; the choice belongs to the external tool (REQ-GRAPH-024 reads its output) |
| G007 | S | Inputs | GitHub URL cloned into a per-user cache | SKILL 60-66 | **GAP** | REQ-GRAPH-025 | the user's own git clones; Emberdoor builds any local path and adds no network client |
| G008 | S | Inputs | Branch selection for a cloned repository (--branch) | SKILL 17 | **DECLINE** | - | a git argument; the user checks out the branch before building |
| G009 | S | Inputs | Several repositories merged into one cross-repository graph | SKILL 68-81 | **GAP** | REQ-GRAPH-025 |  |
| G010 | S | Inputs | Monorepo subfolders built separately and merged | SKILL 83-101 | **GAP** | REQ-GRAPH-025 | roots are declared, not clobbered |
| G011 | S | Inputs | add <url>: fetch a web page, tweet, arXiv abstract, PDF, image or video into the corpus | SKILL 1063-1093 | **DECLINE** | - | a built-in fetcher is a network client and an SSRF surface in a plugin whose promise is that nothing leaves the machine; a file the host's own fetch tool saved is graphed with its source URL (REQ-GRAPH-024) |
| G012 | S | Inputs | Author and contributor tags on ingested sources | SKILL 35-36, 373 | **GAP** | REQ-GRAPH-024 | front-matter provenance copied onto document nodes |
| G013 | P | Inputs | Office files (docx, xlsx) converted to Markdown | detect.py (docx_to_markdown, xlsx_to_markdown); extra "office" | **GAP** | REQ-GRAPH-024 | sidecar text only; no bundled converter |
| G014 | P | Inputs | Google Workspace shortcut files exported through an external CLI | google_workspace.py | **DECLINE** | - | needs a Google account and an outward call; connectors are M17/M70, not the graph |
| G015 | P | Inputs | Package manifests ingested deterministically (several ecosystems) | manifest_ingest.py | **GAP** | REQ-GRAPH-002 | package.json and plugin.json at P0; XML manifests through lib/parse/xml.mjs; TOML needs a new stdlib parser |
| G016 | P | Inputs | MCP server configuration files as nodes | mcp_ingest.py | **GAP** | REQ-GRAPH-012 |  |
| G017 | P | Inputs | Live PostgreSQL schema introspection | pg_introspect.py; extra "postgres" | **DECLINE** | - | needs credentials and a database connection; revisit if emberdoor-dev database work asks for it. SQL files are REQ-GRAPH-022 |
| G018 | P | Inputs | External code index ingestion (simplified SCIP JSON) | scip_ingest.py | **GAP** | REQ-GRAPH-022 | the source's own module says it is a skeleton not wired to the CLI |
| G019 | P | Inputs | Extension-to-language overrides for ambiguous extensions | README "Project configuration"; rcfile.py | **GAP** | REQ-GRAPH-027 |  |
| G020 | S | Detection | File classification into code, document, paper, image, video | SKILL 145-166 | **GAP** | REQ-GRAPH-005 |  |
| G021 | S | Detection | Word and file counts of the corpus | SKILL 159-166 | **GAP** | REQ-GRAPH-005, REQ-GRAPH-030 |  |
| G022 | S | Detection | Sensitive files skipped; count reported, names withheld | SKILL 172 | **GAP** | REQ-GRAPH-005 | reuses the credential shapes of lib/secrets.mjs for content, and path patterns for names |
| G023 | S | Detection | Corpus-size gate: warn and ask to narrow above 2,000,000 words or 500 files | SKILL 173-179 | **GAP** | REQ-GRAPH-030 | limits are measured and published, not asked about mid-run |
| G024 | P | Detection | Ignore rules: VCS ignore files, a project ignore file, --exclude, --no-gitignore | README "Ignoring files" | **GAP** | REQ-GRAPH-005 |  |
| G025 | P | Detection | Report of paths skipped by ignore rules | README "Ignoring files" | **GAP** | REQ-GRAPH-005 |  |
| G026 | P | Detection | Noise-directory and build-output detection | detect.py (_is_noise_dir, _has_build_output_markers) | **GAP** | REQ-GRAPH-005 |  |
| G027 | S | Extraction | Structural extraction without a model call | SKILL 231, 244-268 | **GAP** | REQ-GRAPH-002 |  |
| G028 | S | Extraction | Import edges | SKILL 346 | **GAP** | REQ-GRAPH-002 |  |
| G029 | S | Extraction | Call edges with caller-to-callee direction, never across languages | SKILL 349 | **GAP** | REQ-GRAPH-003, REQ-GRAPH-022 | heuristic in the stdlib tier and labelled so; parsed only through an external index |
| G030 | P | Extraction | Inheritance and mixin edges resolved across files | README "What it does" | **GAP** | REQ-GRAPH-022 |  |
| G031 | S | Extraction | Semantic extraction by parallel subagents, 20-25 files per chunk | SKILL 270-397 | **GAP** | REQ-GRAPH-023 | opt-in, never part of a gate |
| G032 | S | Extraction | Extraction cache checked before any dispatch | SKILL 282-304 | **GAP** | REQ-GRAPH-004 |  |
| G033 | S | Extraction | Semantic backend through a Gemini API key | SKILL 233-238 | **DECLINE** | - | sends project content to a third-party API from inside the plugin; contradicts REQ-GRAPH-029 |
| G034 | P | Extraction | Other model backends (Kimi, Claude API, OpenAI, DeepSeek, Azure, Bedrock, Ollama) and a provider registry | README "Privacy"; cli.py "provider" | **DECLINE** | - | same reason; the host session is the only model REQ-GRAPH-023 uses |
| G035 | S | Extraction | Deep mode: more aggressive inferred edges | SKILL 19, 358-359 | **GAP** | REQ-GRAPH-023 | a setting of the opt-in pass |
| G036 | S | Extraction | Semantic-similarity edges between unlinked concepts | SKILL 361-365 | **GAP** | REQ-GRAPH-023 |  |
| G037 | S | Extraction | Hyperedges: groups of three or more nodes | SKILL 367-371 | **GAP** | REQ-GRAPH-020 | groups are deterministic memberships in graph.v1 |
| G038 | S | Extraction | Rationale (why a decision was made) attached to concept nodes | SKILL 348 | **GAP** | REQ-GRAPH-012 | Emberdoor already records rationale in ADRs and facts; the graph links to them |
| G039 | P | Extraction | Rationale comments and ADR/RFC citations as nodes linked to code | README "What it does" | **GAP** | REQ-GRAPH-012 |  |
| G040 | S | Extraction | Deterministic node id scheme (parent directory + file stem + symbol) | SKILL 390 | **GAP** | REQ-GRAPH-001 | ids use the full root-relative path, so two files cannot collide |
| G041 | S | Extraction | Merge of structural and semantic fragments, structural first | SKILL 478-510 | **GAP** | REQ-GRAPH-006 | tiers never overwrite each other; each edge keeps its basis |
| G042 | P | Extraction | Entity deduplication (fuzzy merge of near-identical nodes) | dedup.py | **GAP** | REQ-GRAPH-023 | only meaningful for model-produced nodes |
| G043 | P | Extraction | Validation of an extraction fragment's shape | validate.py | **GAP** | REQ-GRAPH-001 | a kernel contract validated by the existing validator |
| G044 | P | Extraction | Slicing of oversized documents instead of silent truncation | file_slice.py | **GAP** | REQ-GRAPH-030 |  |
| G045 | S | Audit trail | Three confidence classes: EXTRACTED, INFERRED, AMBIGUOUS | SKILL 341-344 | **GAP** | REQ-GRAPH-006 | replaced by a basis that names how the edge was obtained |
| G046 | S | Audit trail | Numeric confidence score on every edge | SKILL 376-388 | **DECLINE** | - | a number a model assigns to its own output is not evidence; REQ-GRAPH-006 records basis and location instead |
| G047 | S | Audit trail | Source file and location on nodes and edges | SKILL 393 | **GAP** | REQ-GRAPH-006 |  |
| G048 | S | Audit trail | Token cost of extraction shown in the report | SKILL 409, 533, 1154 | **GAP** | REQ-GRAPH-011 | read from measured usage, never typed in by a model |
| G049 | S | Audit trail | Cumulative cost file per project | SKILL 709-731 | **EXISTS** | plugins/emberdoor-core/lib/usage.mjs; `emberdoor usage ingest` | usage events are recorded per session, agent, wave and workflow |
| G050 | S | Build and analysis | Graph build, undirected by default | SKILL 514-530 | **GAP** | REQ-GRAPH-001 |  |
| G051 | S | Build and analysis | Directed graph on request (--directed) | SKILL 21, 514 | **GAP** | REQ-GRAPH-001 | always directed; direction is never discarded |
| G052 | S | Build and analysis | Community detection | SKILL 531 | **GAP** | REQ-GRAPH-020 | deterministic grouping; a third-party clustering library is not available |
| G053 | P | Build and analysis | Leiden clustering with a silent Louvain fallback | README "Labeling and rendering limits"; cluster.py | **GAP** | REQ-GRAPH-020 | same input must give the same groups |
| G054 | P | Build and analysis | Cluster resolution and hub-exclusion options | README "Common commands" | **GAP** | REQ-GRAPH-020 |  |
| G055 | S | Build and analysis | Cohesion score per community, shown as a raw number | SKILL 532, 1155 | **GAP** | REQ-GRAPH-020 |  |
| G056 | S | Build and analysis | Most-connected nodes ("god nodes") | SKILL 534 | **GAP** | REQ-GRAPH-019 |  |
| G057 | S | Build and analysis | Surprising connections across communities | SKILL 535 | **GAP** | REQ-GRAPH-019 | reported as cross-group edges with their evidence |
| G058 | S | Build and analysis | Suggested questions | SKILL 538, 591 | **GAP** | REQ-GRAPH-019 | kept as a list of places to inspect, not as prompts |
| G059 | S | Build and analysis | Community names written by the model | SKILL 564-602 | **GAP** | REQ-GRAPH-020 | deterministic names by default; model names only in the opt-in pass |
| G060 | P | Build and analysis | Label persistence keyed by a membership signature | README "Labeling and rendering limits" | **GAP** | REQ-GRAPH-020 |  |
| G061 | S | Build and analysis | Empty-graph stop | SKILL 552-560 | **GAP** | REQ-GRAPH-009 | could-not-measure, exit 2 |
| G062 | P | Build and analysis | Import-cycle detection | cli.py "cycles"; serve.py import_cycles | **GAP** | REQ-GRAPH-019 |  |
| G063 | P | Build and analysis | Graph diagnostics subcommand | diagnostics.py; cli.py "diagnose" | **GAP** | REQ-GRAPH-009 |  |
| G064 | S | Outputs | graph.json | SKILL 542 | **GAP** | REQ-GRAPH-001 |  |
| G065 | S | Outputs | GRAPH_REPORT.md | SKILL 540-541 | **GAP** | REQ-GRAPH-019 |  |
| G066 | S | Outputs | Interactive HTML graph | SKILL 617-622 | **GAP** | REQ-GRAPH-018 |  |
| G067 | S | Outputs | Community-level aggregation above 5,000 nodes, with a warning | SKILL 620, 1156 | **GAP** | REQ-GRAPH-018 |  |
| G068 | S | Outputs | --no-viz | SKILL 24 | **GAP** | REQ-GRAPH-018 | the viewer is a separate command and is never produced by a build |
| G069 | P | Outputs | Collapsible tree page | tree_html.py | **GAP** | REQ-GRAPH-018 |  |
| G070 | P | Outputs | Call-flow page (Mermaid) | callflow_html.py | **GAP** | REQ-GRAPH-021 | Mermaid text export |
| G071 | S | Outputs | Obsidian vault, one file per node | SKILL 604-615 | **DECLINE** | - | a third-party note format with one file per node; the report (REQ-GRAPH-019) and the exports (REQ-GRAPH-021) cover reading the graph |
| G072 | S | Outputs | Wiki: an index and one article per community | SKILL 624-632 | **GAP** | REQ-GRAPH-019 | same need as the token-bounded map of REQ-ECCA-015 |
| G073 | S | Outputs | Cypher file for Neo4j | SKILL 636-640 | **DECLINE** | - | a single database vendor's import format; GraphML (REQ-GRAPH-021) is the neutral exchange |
| G074 | S | Outputs | Direct push to a running Neo4j | SKILL 642-648 | **DECLINE** | - | a network write with credentials from inside the plugin; contradicts REQ-GRAPH-029 |
| G075 | P | Outputs | FalkorDB export | cli.py export "falkordb" | **DECLINE** | - | same reason as the Neo4j rows |
| G076 | S | Outputs | SVG export | SKILL 650-654 | **GAP** | REQ-GRAPH-021 |  |
| G077 | S | Outputs | GraphML export | SKILL 656-660 | **GAP** | REQ-GRAPH-021 |  |
| G078 | S | Query | query: breadth-first traversal | SKILL 959-966 | **GAP** | REQ-GRAPH-007 |  |
| G079 | S | Query | query --dfs: depth-first traversal | SKILL 966 | **GAP** | REQ-GRAPH-007 |  |
| G080 | S | Query | query --budget: answer capped at N tokens | SKILL 39, 1012 | **GAP** | REQ-GRAPH-007 |  |
| G081 | S | Query | Query expansion restricted to the graph's own vocabulary | SKILL 968-1004 | **GAP** | REQ-GRAPH-007 | done by code (candidate list), not by a prompt |
| G082 | S | Query | path: shortest path between two nodes | SKILL 1027-1041 | **GAP** | REQ-GRAPH-007 |  |
| G083 | S | Query | explain: one node and its connections | SKILL 1045-1059 | **GAP** | REQ-GRAPH-007 |  |
| G084 | S | Query | save-result: answers written back into the corpus | SKILL 1017-1023 | **DECLINE** | - | a second memory inside the graph would be a fifth tier (AUTHORING.md section 3); corrections already have a path (`emberdoor memory candidates`) |
| G085 | P | Query | reflect: a lessons file built from saved answers | reflect.py | **DECLINE** | - | same reason as save-result |
| G086 | P | Query | Terse lookups: def, callers, callees, chain, importers, outline | terse.py; cli.py _TERSE_COMMANDS | **GAP** | REQ-GRAPH-007, REQ-GRAPH-003 | importers and outline at P0; the call-based ones need the symbol tier |
| G087 | P | Query | tests: test functions that exercise a symbol | terse.py | **GAP** | REQ-GRAPH-017 |  |
| G088 | P | Query | affected: reverse traversal (blast radius) | affected.py | **GAP** | REQ-GRAPH-013 |  |
| G089 | P | Query | section: the text of one Markdown section | sections.py | **GAP** | REQ-GRAPH-002 | heading nodes carry line ranges so a caller reads exactly that range |
| G090 | P | Query | Query exit codes (answer, ambiguous, no match) | README "Using the graph directly" | **GAP** | REQ-GRAPH-007 | Emberdoor's 0/1/2 convention (fact-0012) |
| G091 | P | Query | Query filters: no tests, exclude by pattern, document demotion | README "Project configuration" | **GAP** | REQ-GRAPH-007 |  |
| G092 | P | Query | Query log under the user's cache directory, on by default | README "Privacy"; querylog.py | **DECLINE** | - | records questions outside the project by default; REQ-GRAPH-029 allows counts only, inside the project |
| G093 | S | Query | MCP stdio server with seven tools | SKILL 662-680 | **GAP** | REQ-GRAPH-008 |  |
| G094 | P | Query | Additional MCP tools (affected, sections, cycles, pull requests) | serve.py | **GAP** | REQ-GRAPH-008 | only the tools whose description cost is measured |
| G095 | S | Incremental | --update: re-extract only new and changed files | SKILL 786-809 | **GAP** | REQ-GRAPH-004 |  |
| G096 | S | Incremental | Deleted files pruned from the graph | SKILL 804-805, 876-884 | **GAP** | REQ-GRAPH-004 |  |
| G097 | S | Incremental | Code-only changes skip the model | SKILL 829-847 | **GAP** | REQ-GRAPH-004 | the deterministic tiers never call a model at all |
| G098 | S | Incremental | Graph diff after an update | SKILL 915-943 | **GAP** | REQ-GRAPH-004 |  |
| G099 | S | Incremental | Manifest saved for the next run | SKILL 701-707 | **GAP** | REQ-GRAPH-004 |  |
| G100 | S | Incremental | --cluster-only: regroup without re-extracting | SKILL 947-955 | **GAP** | REQ-GRAPH-020 |  |
| G101 | P | Incremental | --force full rebuild | cli.py extract/update "--force" | **GAP** | REQ-GRAPH-004 |  |
| G102 | S | Freshness | --watch: background rebuild with a debounce | SKILL 1097-1114 | **GAP** | REQ-GRAPH-026 | freshness by dirty marking and lazy re-hash; no daemon |
| G103 | S | Freshness | Post-commit git hook, appended to an existing hook | SKILL 1118-1130 | **GAP** | REQ-GRAPH-026 | a snippet is printed; Emberdoor never edits the user's git hooks |
| G104 | P | Freshness | Post-checkout hook | hooks.py | **GAP** | REQ-GRAPH-026 | same |
| G105 | P | Freshness | Git merge driver for a committed graph | hooks.py; cli.py "merge-driver" | **DECLINE** | - | REQ-GRAPH-028 makes it unnecessary: the artefact is derived, canonical and rebuilt on conflict |
| G106 | S | Activation | Skill trigger and the fast path to query when a graph exists | SKILL 3, 52 | **GAP** | REQ-GRAPH-010 |  |
| G107 | S | Activation | claude install: a section written into CLAUDE.md | SKILL 1134-1146 | **DECLINE** | - | prose a model may ignore is the pain decision D22 names; the graph reaches work through context-broker (REQ-GRAPH-010) |
| G108 | P | Activation | hook-guard: reminder, and an opt-in one-time block, before raw reads | cli.py "hook-guard" | **DECLINE** | - | blocking a read to advertise a tool is not a rule the user wrote; REQ-GRAPH-010 measures whether the graph path is used instead |
| G109 | P | Activation | Installers for other assistants (16 named) | install.py; pyproject description | **DECLINE** | - | this plugin targets Claude Code (M89 limit 8); multi-harness work is gated by D24 and has no milestone in ROADMAP.md yet (section 5.13, Track V gate box 4). The CLI and the graph file of REQ-GRAPH-007 and REQ-GRAPH-001 are harness-neutral by construction |
| G110 | S | Operations | Automatic installation of the package, including --break-system-packages | SKILL 124-133 | **DECLINE** | - | unsafe and unnecessary: the plugin is Node standard library only and installs nothing |
| G111 | S | Operations | Interpreter discovery and persistence | SKILL 105-143, 768-784 | **DECLINE** | - | no second runtime to discover |
| G112 | S | Operations | Token-reduction benchmark | SKILL 682-690 | **GAP** | REQ-GRAPH-011 | measured against the real alternative, with correctness |
| G113 | S | Operations | Final report pasted in chat and an offer to explore | SKILL 737-764 | **GAP** | REQ-GRAPH-032 | the map-codebase skill prints a bounded summary |
| G114 | S | Operations | Sponsorship link in the final message | SKILL 747 | **DECLINE** | - | not a capability |
| G115 | S | Operations | --help prints the usage block | SKILL 50 | **GAP** | REQ-GRAPH-007 |  |
| G116 | P | Operations | check-update | cli.py "check-update" | **DECLINE** | - | a network call to look for a newer version; Emberdoor plugins update through the marketplace |
| G117 | P | Operations | Project configuration file and environment variables | rcfile.py; README "Environment variables" | **GAP** | REQ-GRAPH-027 |  |
| G118 | P | Operations | Output directory override | README "Project configuration" (GRAPHIFY_OUT) | **GAP** | REQ-GRAPH-028 |  |
| G119 | P | Operations | Sharing one committed graph across a team | README "Team setup" | **GAP** | REQ-GRAPH-028 |  |
| G120 | P | Operations | Cross-project global graph (add, remove, list) | global_graph.py | **GAP** | REQ-GRAPH-025 |  |
| G121 | P | Operations | Cross-repository call completion | cross_repo_calls.py | **GAP** | REQ-GRAPH-025 |  |
| G122 | P | Operations | Pull-request dashboard: CI and review state | prs.py | **EXISTS** | plugins/emberdoor-oss/agents/issue-triager.md (lines 31-32) | `gh pr list` with review decision, mergeable state and check status; no graph needed |
| G123 | P | Operations | Pull-request triage ranked by a model | prs.py (--triage) | **EXISTS** | plugins/emberdoor-oss/agents/issue-triager.md | a protocol with severity and priority, not a ranking call |
| G124 | P | Operations | Pull-request graph impact and shared-subsystem conflicts | prs.py (<number>, --conflicts) | **GAP** | REQ-GRAPH-016 |  |
| G125 | P | Security | Graph path validation and size cap | security.py | **GAP** | REQ-GRAPH-009 | the kernel reader refuses a path outside the project and a file over the size cap |
| G126 | P | Security | Label sanitising and secret redaction | security.py | **GAP** | REQ-GRAPH-029 |  |
| G127 | P | Security | Fetch guard against private addresses and file redirects | security.py | **DECLINE** | - | no fetcher exists to guard (see the add <url> row) |
| G128 | P | Security | No telemetry | README "Privacy" | **GAP** | REQ-GRAPH-029 | proved by a test, not stated |
| G129 | P | Operations | Hosted product for continuous multi-repository graphs | README tip box | **DECLINE** | - | a hosted service; outside a local plugin |
| G130 | P | Query | Non-Latin tokenisation (extra "chinese") | pyproject extras | **DECLINE** | - | needs a segmentation dependency; the limit is published (REQ-GRAPH-031) |
| G131 | P | Build and analysis | label subcommand: hub-derived community names without a model, and batched model labelling of unnamed communities | cli.py "label"; README "Labeling and rendering limits" | **GAP** | REQ-GRAPH-020 | deterministic names by default |
| G132 | P | Extraction | cache-check, merge-chunks, merge-semantic: package subcommands for the cache lookup and fragment merging that the 0.8.25 skill does with inline scripts | cli.py, comments at each branch | **GAP** | REQ-GRAPH-023 | the opt-in pass does these steps in code |
| G133 | P | Activation | hook-check: a no-op kept so that hooks installed for another assistant do not fail | cli.py, comment at "hook-check" | **DECLINE** | - | a compatibility stub with no behaviour to adopt |
| G134 | P | Extraction | extract --code-only: index code and skip the inputs that need a model | README "Privacy"; cli.py | **GAP** | REQ-GRAPH-002 | the deterministic tiers are the default; the reading pass is a separate command |
| G135 | P | Inputs | extract --cargo: workspace-internal crate dependencies | cargo_introspect.py docstring | **GAP** | REQ-GRAPH-022 | a language's own module listing, read as an external index |
| G136 | P | Extraction | extract --allow-partial: accept an incomplete extraction into the manifest | cli.py, comments near the stamping logic | **GAP** | REQ-GRAPH-030 | a partial build is labelled in each case, never accepted silently |
| G137 | P | Build and analysis | extract --no-cluster: build without clustering | cli.py; SKILL 178 | **GAP** | REQ-GRAPH-020 | grouping is a separate step |
| G138 | S | Outputs | --html flag, documented as a no-op | SKILL 25 | **DECLINE** | - | a flag with no effect |
| G139 | S | Extraction | Failed chunks are warned about and skipped; the run stops when more than half fail | SKILL 401-407 | **GAP** | REQ-GRAPH-023 | a missing fragment is reported and counted |
| G140 | S | Extraction | Time estimate printed before subagents are dispatched | SKILL 276-280 | **GAP** | REQ-GRAPH-023 | documents, chunks and tokens, labelled estimated, before any dispatch |
| G141 | P | Extraction | A setting that disables every model backend | README "Privacy" | **GAP** | REQ-GRAPH-023 | off is the default and a team can lock it |
| G142 | P | Query | callers cross-checked against a text search | README "Using the graph directly" | **GAP** | REQ-GRAPH-003 | the symbol tier is itself a text match; its measured precision is published (REQ-GRAPH-031, limit 6) |
| G143 | P | Extraction | Prompt-caching and model-selection settings of the command-line backends | README "Environment variables" | **DECLINE** | - | belongs to the declined backends (G033, G034) |
