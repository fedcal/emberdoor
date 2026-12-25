---
title: emberdoor-ai
description: "LLM systems and retrieval-augmented generation: agent design, RAG pipelines, evaluation suites that measure quality, and prompt hardening for production."
sidebar:
  order: 2.1
last_reviewed: "2026-12-08"
---

`emberdoor-ai` is for engineers who build LLM features and have to prove they work: a RAG pipeline measured on a labelled query set, an agent whose topology and tool permissions are designed before the model sees a prompt, an eval suite that gates CI, and prompts stored and versioned like source. It ships 4 agents and 4 skills.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-ai@emberdoor
/plugin enable emberdoor-ai@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- A RAG system returns wrong or missing answers and you must find out whether retrieval or generation is broken.
- You are designing an LLM agent and want topology, budgets, tools and termination conditions fixed first.
- A prompt or model change is about to ship and you need a measured before/after, not an impression.
- A production incident should become a permanent regression test.

## Choose the agent

| If the question is… | Use | Not |
|---|---|---|
| should this be an agent at all; loops, stalled runs, runaway cost | `agent-architect` (`adr.v1`) | `prompt-engineer` (a second agent does not fix the first) |
| answers wrong or missing from retrieval; chunking, embeddings, reranking | `rag-engineer` | `prompt-engineer` (editing the prompt does not fix retrieval) |
| a production prompt: structure, structured output, injection resistance, versioning | `prompt-engineer` | `llm-evaluator` |
| is the change an improvement; a judge score about to gate a release | `llm-evaluator` (`finding.v1`) | `prompt-engineer` |

`prompt-engineer`, `agent-architect` and `harden-prompt` follow the current Claude API: they do not suggest a forced tool call, a reasoning field in the response or a fixed `temperature`, and they say when earlier turns must not be rewritten. No eval compares this guidance with the earlier one.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `agent-architect` | `opus` | `high` | 80 | all tools | memory: project |
| `llm-evaluator` | `opus` | `high` | 80 | all tools | memory: project |
| `prompt-engineer` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `rag-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |

| Agent | Use it when | Writes |
|---|---|---|
| `agent-architect` | Use before building an agent, when an agent loops, stalls, burns budget or corrupts state, or when someone proposes adding a second agent to fix the first. | `adr.v1` → `.emberdoor/blackboard/<wave>/agent-architect.json` |
| `llm-evaluator` | Use before claiming a model, prompt or pipeline change is an improvement, when quality is discussed anecdotally, when a judge score is about to be trusted, or when a release needs a quality gate. | `finding.v1` → `.emberdoor/blackboard/<wave>/llm-evaluator.json` |
| `prompt-engineer` | Use when writing or changing a production prompt, when output parsing fails intermittently, when a prompt is embedded as a string literal in application code, or before A/B testing a prompt change. | `review.v1` → `.emberdoor/blackboard/<wave>/prompt-engineer.json` |
| `rag-engineer` | Use when answers are wrong or missing from a RAG system, when designing an index, when choosing or changing an embedding model, or when someone proposes fixing retrieval quality by editing the prompt. | `review.v1` → `.emberdoor/blackboard/<wave>/rag-engineer.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `build-eval-suite` | `/emberdoor-ai:build-eval-suite [suite-name] [--from-traces path]` | `/emberdoor-ai:build-eval-suite support-bot --from-traces .emberdoor/traces/support-2026-11.jsonl` |
| `build-rag-pipeline` | `/emberdoor-ai:build-rag-pipeline [corpus-path] [--diagnose]` | `/emberdoor-ai:build-rag-pipeline docs/handbook --diagnose` |
| `design-agent-tools` | `/emberdoor-ai:design-agent-tools [agent-or-module-path]` | `/emberdoor-ai:design-agent-tools src/agents/billing` |
| `harden-prompt` | `/emberdoor-ai:harden-prompt [prompt-path-or-name]` | `/emberdoor-ai:harden-prompt prompts/summarise-ticket.md` |

| Skill | Use it when | Input → output |
|---|---|---|
| `build-eval-suite` | Use before claiming a prompt, model or pipeline change is an improvement, when quality is argued anecdotally, before a first release of an AI feature, or when a judge score is about to be trusted as a gate. Produces evals/<suite>/ and a CI job. | requirement.v1 -> plan.v1 + evals/<suite>/ |
| `build-rag-pipeline` | Use when starting a RAG feature, when a RAG system returns wrong or empty answers, before changing an embedding model or chunker, or when someone proposes fixing retrieval by editing the prompt. Produces docs/rag/<index>.md, a versioned query set and a CI retrieval gate. | requirement.v1 -> plan.v1 + docs/rag/<index>.md |
| `design-agent-tools` | Use before giving an agent its first tool, when an agent loops, retries, misuses arguments or takes an action nobody authorised, or when adding a write capability to an existing agent. | requirement.v1 -> plan.v1 + docs/agents/<agent>-tools.md |
| `harden-prompt` | Use before changing a live prompt, when output parsing fails intermittently, when a prompt lives inline in application code, or when a model upgrade is planned. | requirement.v1 -> review.v1 + prompts/<name>/v<N>.md |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `build-eval-suite` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `build-rag-pipeline` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `design-agent-tools` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `harden-prompt` | `sonnet` | `medium` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Worked example 1: diagnose a handbook RAG system

```text title="Claude Code prompt"
/emberdoor-ai:build-rag-pipeline docs/handbook --diagnose
```

The skill runs with the tools `Read Grep Glob Bash Write Edit` on model `sonnet`. `--diagnose` takes the path for an existing system that gives wrong answers. Steps:

1. Audit the corpus before designing anything.
2. Write the labelled query set before the index: at least 50 queries phrased the way users phrase them, stratified (single-fact, multi-document, comparison, temporal, identifier lookup, unanswerable), with at least 15% unanswerable. Ground truth is document ids, so the set survives a rechunk.
3. Build a lexical BM25 baseline over the raw documents and measure the query set.
4. Chunk, then embed and index. The reindex procedure is written at this step, to `.emberdoor/runbooks/<index>-reindex.md`.
5. Add hybrid fusion and reranking, measuring each configuration against the same set.
6. Define the generation contract: every claim cites a chunk id, and cited ids are validated against the ids actually retrieved.
7. Add a CI job that fails on `recall@10` below the recorded baseline minus the stated tolerance, on any stratum regressing past tolerance even when the aggregate improved, on more than one `embedding_model` in the index, or on any row returned by a cross-tenant leak test.

Output: `docs/rag/<index>.md` (corpus audit with dates, query set version, baseline, every configuration tried with its metrics, shipped configuration hash, review date at most 90 days out) and a `plan.v1` at `.emberdoor/blackboard/<wave>/build-rag-pipeline.json` whose `outOfScope` is non-empty. The `--diagnose` path applies Emberdoor's debugging discipline.

## Worked example 2: an eval suite from support traces

```text title="Claude Code prompt"
/emberdoor-ai:build-eval-suite support-bot --from-traces .emberdoor/traces/support-2026-11.jsonl
```

The skill runs on model `opus`. Steps:

1. Read 30 to 50 real interactions yourself, before any model summarises them, and count failures per class.
2. Build the dataset from those classes.
3. Write deterministic checks first (JSON parses, enums are members, numbers in range).
4. Write rubrics for what remains.
5. Calibrate the judge: two humans label at least 100 items; inter-human agreement first; then judge-versus-human Cohen's kappa. kappa of 0.8 or more can block a release, 0.6 to 0.8 is directional and labelled so in every report, below 0.6 the judge must not be quoted as a measurement. Judge model id, prompt hash, calibration set version, kappa and date go in the suite header; re-validate at least every 90 days.
6. Run each case k times.
7. Wire CI in three tiers: fast on every pull request touching prompts, tools, retrieval or model config; full nightly and on release candidates; red team before release and after any tool or permission change. A per-stratum regression blocks even when the aggregate improved.
8. Report with uncertainty.

Output: `evals/support-bot/README.md` (what the suite measures and what it does not, taxonomy with counts and dates, judge calibration record, owner, review date) and a `plan.v1` at `.emberdoor/blackboard/<wave>/build-eval-suite.json`.

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Hooks and gates that touch this plugin's work

This plugin registers no hooks. `emberdoor-core` acts on it ([hook reference](/en/reference/hooks/)): `validate-contract` checks each `plan.v1` written under `.emberdoor/blackboard/`; `subagent-firewall` denies a reply over 3 times `handoffSummaryTokenBudget` (900 tokens at the default 300); `guard-write` asks before a write to a `protectedPaths` match such as a CI workflow.

## Configuration

No key is specific to this plugin. It follows the core keys `enforcement`, `protectedPaths` and `handoffSummaryTokenBudget` ([configuration reference](/en/reference/configuration/)).

## What else it ships

Each skill bundles `references/`: chunking strategies per document family (contracts, API docs, support tickets, tables, transcripts), rubric templates for groundedness and instruction adherence, judge-bias controls (position, verbosity, self-preference) and injection test cases.

## Limits

- It does not generate predictions or fine-tune a model; it designs, measures and gates.
- If the corpus fits in the context window, put it in the prompt; `build-rag-pipeline` exists for the case where it does not.
- Retrieval metrics are only as good as the labelled query set. 20 hand-written queries over a 10 GB corpus is guessing; the skill requires at least 50 and real user phrasing.
- An eval built only from items you invented measures your imagination, not the system's risk.
- A prompt change cannot fix a retrieval failure; `rag-engineer` says so.
- Latency and cost budgets belong to `emberdoor-quality:performance-engineer`.
- It does not teach prompt writing by example or rank instruction styles.
