# Measuring the project graph

| Script | Model | What it gives |
|---|---|---|
| `size.mjs` | none | estimated size of the graph's answer against what `git grep` returns, over the frozen questions |
| `run.mjs` | none without `--execute` | the plan and a cost envelope; with `--execute`, the measured sessions (maintainer only) |
| `freeze.mjs --check` | none | rebuilds the question set with its oracle and compares |
| `report.mjs <run>` | none | tokens per arm, paired difference with an interval, expected files found, `graph_lookup` events per briefing |

`questions.v1.jsonl` holds 30 questions about the tree of commit `d4b66933`: the files with at least
one importer, sorted, every one at an equal step. The expected files were written from a line pattern
that shares no code with the graph, before any measurement, and the set is pinned by its SHA-256.

One question type only, in one repository. Nothing here says what a whole session spends.

The two arms of `run.mjs` are the agent `context-broker` with the kernel alone, searching with Glob and
Grep, and the same agent with `emberdoor-graph` and a built graph. No session has been run: the
maintainer approves the envelope first.

`size.mjs` on 2026-12-31, estimated tokens (characters / 4), 30 questions, 81 expected files:

| Answer | Median | Expected files found | Other files returned |
|---|---|---|---|
| graph, `importers` with its notes | 88.5 | 81 | 0 |
| `git grep` with an import pattern written for the question | 65 | 81 | 24 |
| `git grep` of the file name | 508.5 | 81 | 182 |

For one step, a search with a good pattern is as complete and smaller. The expected files come from
import lines too, so an import that neither the oracle's pattern nor the graph can read is missing
from both.
