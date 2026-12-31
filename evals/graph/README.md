# Measuring the project graph

| Script | Model | What it gives |
|---|---|---|
| `size.mjs` | none | estimated size of the graph's answer against what `git grep` returns, over the frozen questions |
| `run.mjs` | none without `--execute` | the plan and a cost envelope; with `--execute`, the measured sessions (maintainer only) |
| `freeze.mjs --check` | none | rebuilds the question set with its oracle and compares |
| `report.mjs <run>` | none | tokens per arm, paired difference with an interval, expected files found |

`questions.v1.jsonl` holds 30 questions about the tree of commit `d4b66933`: the files with at least
one importer, sorted, every one at an equal step. The expected files were written from a line pattern
that shares no code with the graph, before any measurement, and the set is pinned by its SHA-256.

One question type only, in one repository. Nothing here says what a whole session spends.
