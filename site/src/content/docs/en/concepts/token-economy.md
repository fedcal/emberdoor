---
title: Token economy
description: "Seven mechanisms built to reduce what a session costs (the saving has not been measured), each with the code behind it, and how the estimate is computed."
sidebar:
  order: 3
last_reviewed: "2026-12-24"
---

Cost control is an engineering problem with measurable levers, not an attitude. Emberdoor implements
seven of them in code. The seventh only reminds the agent, and this page says so. How much they save in
a real session has not been measured: every figure here is an estimate.

## The seven mechanisms, in the order of impact we expect

### 1. Context firewall

A subagent has its own context window. If it returns a wall of text, the parent pays for everything
the child read and the isolation bought nothing.

**Mechanism:** the `SubagentStop` hook `subagent-firewall.mjs` estimates the tokens in the
subagent's final message. Over three times `handoffSummaryTokenBudget` — 900 tokens with the default
of 300 — the return is denied and the agent is told to write a blackboard artifact and reply with
the path, a summary within budget, and any blocking question.

The gate is active at every enforcement level except `off` — it denies at `warn` exactly as it does
at `gate`. It is tuned with `handoffSummaryTokenBudget`, not with `enforcement`, so a profile that
lowers enforcement (such as `startup-mvp`) keeps what we expect to be the largest saving.

### 2. Index-first memory

**Mechanism:** `buildIndex()` writes one line per fact into `.emberdoor/memory/INDEX.md`, capped at
`indexTokenBudget`. The `SessionStart` hook injects that file and nothing else from memory. Full
fact text is retrieved on demand through `memory_search`.

The saving grows with the project: the index is capped, the corpus is not. `emberdoor tokens` prints
both figures for your project — use those, not an average from someone else's.

### 3. Model and effort routing

Extraction, classification and lint triage do not need a frontier model; architecture and threat
modelling do.

**Mechanism:** every Emberdoor agent declares `model:` and `effort:` in its frontmatter, following the
routing table in `AUTHORING.md` §2 — `haiku`/`low` for extraction and formatting, `sonnet`/`medium`
for implementation and review, `opus`/`high` for architecture and legal analysis, `opus`/`xhigh` for
adversarial verification of a high-stakes finding. Workflows pass the same two options per `agent()`
call, so `audit-sweep.js` scopes with `haiku`, audits with `sonnet` and refutes with `opus`.

The aliases are not versions: `plugins/emberdoor-core/data/models.json` records what each one resolves
to, per provider and Claude Code version, and `emberdoor models audit` checks every agent against it.

An agent doing cheap work on an expensive model is a defect worth fixing, and
`scripts/validate-assets.mjs` checks that the declarations are present.

### 4. Summary-first blackboard reads

**Mechanism:** `blackboard_read` returns metadata plus a truncated summary line per artifact.
The whole artifact is returned only when the caller passes `full: true`. An orchestrator
synthesising six wave artifacts therefore reads six summaries, not six documents.

`blackboard_write` reports the artifact's size in tokens when it writes it, so an agent knows what
it would cost the parent to read it in full.

### 5. Progressive disclosure in skills

**Mechanism:** a `SKILL.md` body is capped at 500 lines by the authoring contract, and depth moves
to `references/*.md`, `scripts/` and `templates/`. The body is loaded when the skill fires; the
references are loaded only if the skill actually needs them.

### 6. Targeted prompt-time retrieval

**Mechanism:** the `UserPromptSubmit` hook `prompt-context.mjs` searches memory with the user's own
words and injects at most five facts scoring `memoryRetrieval.promptMinScore` (default 3) or higher, plus any runbook whose trigger appears in
the prompt. Words such as "the" or "for" are left out of the search, a word counts only from its beginning ("map" does
not match "roadmap"), and a word found in more than five facts counts less as the memory
grows from 10 facts to 40. So from about 20 facts on, a question whose only telling word is in many facts, and from 25 on in more than
five, can find nothing; one more word of the fact in the question, or `memory_search`, finds them. Prompts shorter than 12 characters are ignored, and when nothing scores high enough the
hook exits with no output at all.

The design choice here is restraint: injecting the five best facts is cheap and usually right;
injecting twenty would cost more than letting the agent call `memory_search` when it needs to.

### 7. Compaction discipline

Compaction summarises the transcript. Anything not written down as a fact is effectively forgotten,
and the next session pays to rediscover it.

**Mechanism:** the `PreCompact` hook `precompact-persist.mjs` injects a reminder naming the current
fact count and asking for `memory_write` calls before the transcript is summarised. It does not
block — it cannot know what is worth keeping — so this is the one mechanism whose value depends on
the agent acting on it.

### The practice with no mechanism: prompt cache alignment

The prompt cache is invalidated by changes near the start of the context. Editing `CLAUDE.md`
mid-session, switching models, or compacting each cost a full uncached turn. Batch instruction
changes rather than trickling them, and prefer a fresh session to fighting a polluted one.

Emberdoor does not enforce this and has no hook for it. It is listed because it is often the largest
single number on a bad day.

## Measuring

Two views on the same numbers.

```bash
emberdoor tokens
```

```text
Emberdoor token accounting

  memory index (always loaded)   ~51 tokens  (budget 4000) [estimated]
  facts, retrieved on demand     ~0 tokens across 0 facts [estimated]
  runbooks, retrieved on demand  ~0 tokens [estimated]
  blackboard artifacts           ~0 tokens (never loaded wholesale) [estimated]
  plugin surface (always loaded)  ~1279 tokens — 4 agent and 10 skill descriptions across 1 enabled plugin [estimated]

  eager loading would cost       ~0 tokens per session [estimated]
  index-first costs              ~51 tokens per session [estimated]

  The saving above is about memory only. Emberdoor also adds ~1279 tokens [estimated]
  of plugin surface to every session; disable the verticals you are not using.
  Claude Code's own estimate of the same text is 27% higher over all 35 plugins, 16% to 36% by plugin
  (2.1.358, 2026-12-31). Neither is the tokens billed.

Estimates use ~4 characters per token. For billed usage see /cost and /usage.

Measured usage (from OpenTelemetry metrics or transcripts you ingested)
  none recorded, so every figure above is [estimated]. Collect real counts with the file exporter in
  docs/reference/token-accounting, then run: emberdoor usage ingest <file>
```

In-session, the `token_report` tool of the `emberdoor` MCP server prints the same accounting plus a
count of recorded gate events. `/context` shows what is actually resident right now.

### The estimate is not a tokenizer

`estimateTokens()` is `Math.ceil(text.length / 4)`. That is the whole implementation, and it is
deliberate: a tokenizer would be a runtime dependency, and Emberdoor has none.

What that means in practice:

- It **overestimates** prose made of long common words, which a real tokenizer packs efficiently.
- It **underestimates** minified code, JSON with long keys, base64 and non-Latin scripts, where the
  real ratio is well below four characters per token.
- It is deterministic, so comparing two configurations with it is sound even where the absolute
  number is off.

Use it for budgets and comparisons. For money, use `/cost` and `/usage`; Emberdoor reports what this
project's configuration costs, never what Anthropic billed you.

## What Emberdoor itself adds, against a budget

The mechanisms above are built to save tokens; the saving has not been measured. The plugins also cost some, and this is the figure to read before you enable them all.

```bash
emberdoor tokens --budget
```

It measures two things and compares each with a ceiling:

| Figure | Ceiling | Measured on 2026-12-31 | Verdict |
|---|---:|---:|---|
| **Eager**: names and descriptions of every agent and skill, plus the session-start text, once per session | 5,000 | about 30,500 with all 35 plugins; about 800 with `emberdoor-core` alone | **over by about 25,500** with everything enabled; within with the kernel alone |
| **Recall**: what is added to a prompt that no recorded fact answers | 150 | about 131, the mean of 20 fixed prompts against this repository's 45 facts (534 with the scoring of 0.3.7) | within |

The exit code is `0` within both ceilings, `1` over one, `2` when a figure could not be measured. By default every
plugin found is counted; `--enabled` counts only the plugins your settings enable, and `--json` prints the figures as
data. Set your own ceilings with [`overheadBudget`](/en/reference/configuration/). A CI job of this repository
runs the command on every change. Because the eager figure was over its ceiling when the job was added, being over is a
warning there, not a failure.

To compare a **measured** figure with the ceiling, give the transcripts of two sessions of your own that differ only in
the plugins, with the same first prompt, model and version of Claude Code:

```bash
emberdoor tokens --budget --with with.jsonl --without without.jsonl
```

The figure is then the tokens the model received for the first reply of one, minus those of the other, and it is
labelled `[measured]`. It also holds anything else that differs, such as the MCP tools. If the two cannot be compared,
the command says why and exits `2`; the estimate does not take its place. Starting those sessions is a paid model call.
It **was not done for this page**, so every figure here is an estimate.

**With every plugin enabled the ceiling of 5,000 is not met**, and it has not been raised to fit. On 2026-12-31 the
descriptions of `emberdoor-core`, `emberdoor-dev` and `emberdoor-quality` were shortened, from about 8,980 tokens to about
3,740; the full text moved into the body of each file, which is read only when that agent or skill is used. The other
plugins still have the long ones. **Whether Claude still chooses the right agent or skill was not measured with a model**:
the [close pairs were compared by their words](https://github.com/fedcal/emberdoor/blob/main/docs/reviews/2026-12-31-short-descriptions.md), which does not show what a model chooses.

**The cost of each plugin**, so that you can enable only what you use, in the [two terms Claude Code shows](https://code.claude.com/docs/en/plugins/measure)
for a plugin of its marketplace. *Every turn* is there whether or not you use the plugin; Claude Code highlights it from 2,000
tokens up. *When invoked* is what one skill or agent adds when it is used, from the smallest to the largest of that plugin:

| Plugin | Every turn, Claude Code's estimate | When invoked, each, Claude Code's estimate | Every turn, `emberdoor tokens --budget` |
|---|---:|---:|---:|
| `emberdoor-business` | 3,801 | 450 to 6,300 | 3,024 |
| `emberdoor-pmo` | 3,694 | 2,100 to 6,500 | 2,819 |
| `emberdoor-growth` | 3,300 | 2,200 to 11,700 | 2,756 |
| `emberdoor-dev` | 3,372 | 610 to 7,800 | 2,488 |
| `emberdoor-legal` | 2,583 | 440 to 6,100 | 2,103 |
| `emberdoor-research` | 2,323 | 370 to 5,800 | 1,893 |
| `emberdoor-economics` | 2,001 | 420 to 6,900 | 1,575 |
| `emberdoor-data` | 1,987 | 830 to 5,300 | 1,571 |
| `emberdoor-ai` | 1,568 | 3,700 to 6,000 | 1,187 |
| `emberdoor-oss` | 1,373 | 3,400 to 7,200 | 1,059 |
| `emberdoor-marketing` | 1,264 | 450 to 1,400 | 1,053 |
| `emberdoor-ops` | 1,273 | 4,000 to 7,600 | 979 |
| `emberdoor-core` | 961 | 740 to 3,200 | 716 |
| `emberdoor-assurance` | 797 | 470 to 1,100 | 659 |
| `emberdoor-people` | 823 | 560 to 1,900 | 639 |
| `emberdoor-security` | 782 | 430 to 2,100 | 626 |
| `emberdoor-risk` | 698 | 450 to 1,100 | 559 |
| `emberdoor-quality` | 707 | 3,700 to 7,300 | 538 |
| `emberdoor-accounting` | 496 | 440 to 2,200 | 412 |
| `emberdoor-procurement` | 522 | 690 to 1,200 | 400 |
| `emberdoor-sustainability` | 455 | 420 to 820 | 362 |
| `emberdoor-workflow` | 452 | 580 to 1,400 | 358 |
| `emberdoor-sales` | 349 | 500 to 890 | 298 |
| `emberdoor-support` | 336 | 570 to 1,000 | 285 |
| `emberdoor-infra` | 369 | 1,100 to 1,300 | 281 |
| `emberdoor-mobile` | 329 | 850 to 890 | 260 |
| `emberdoor-platforms` | 325 | 490 to 570 | 256 |
| `emberdoor-deals` | 255 | 450 to 1,600 | 214 |
| `emberdoor-tax` | 244 | 500 to 1,700 | 194 |
| `emberdoor-service` | 193 | 510 to 740 | 166 |
| `emberdoor-office` | 183 | 1,400 to 1,400 | 152 |
| `emberdoor-graph` | 182 | 1,500 to 1,500 | 142 |
| `emberdoor-games` | 179 | 1,600 to 1,600 | 141 |
| `emberdoor-standards` | 171 | 1,300 to 1,300 | 138 |
| `emberdoor-delivery` | 176 | 1,200 to 1,200 | 137 |
| **All 35 plugins** | **38,523** | 370 to 11,700 | **30,440** |

*Method.* 2026-12-31, Emberdoor 0.3.10 plus the changes not yet released, Claude Code 2.1.358 on macOS. The first two columns are the `Always-on` line and the `on-invoke` figures of
`claude --plugin-dir <path>/plugins/<name> plugin details <name>`, run from an empty folder: in a folder where the plugin is
already enabled the command can read the installed copy instead; the last is names, `description` and `when_to_use` at four
characters per token. All are **estimates**: the tokens a real session is billed for were **not measured**. A session
can also carry less: Claude Code [shortens the skill list](https://code.claude.com/docs/en/skills#skill-descriptions-are-cut-short)
once it passes 1% of the model's context window. MCP tool names and schemas are in no column.
[`scripts/measure-plugin-cost.mjs`](https://github.com/fedcal/emberdoor/blob/main/scripts/measure-plugin-cost.mjs) reads them all in one run, on 2026-12-31, and a test keeps this table equal to its file.

*The two estimates differ.* They cover the same text, and Claude Code's comes out 27% higher in total, from 16% to 36% by
plugin. We count four characters per token; its documentation does not say how it counts, so we cannot say which is
nearer to the tokens billed. Our ceiling of 5,000 is compared with our figure, and both are over it.

## What is recorded

`.emberdoor/metrics/events.jsonl` gets one JSON line per event, and is gitignored. The kinds written are `memory_search`, `memory_write`, `blackboard_write`, `contract_valid`, `contract_violation`, `gate_blocked`, `gate_escalated`, `gate_override_used`, `subagent_return`, `model_switch`, `settings_change`, `strike_trace`, `usage` and `session_end`.

`tokenBudgets` in `.emberdoor/config.json` sets warn-only budgets per wave or workflow: `{ "<name>": { "tokens": 200000, "mode": "warn", "scope": "wave" } }`. `mode: "stop"` is rejected with a message, because no hook is verified to stop a running wave; an entry with a non-positive `tokens` is ignored and reported by `emberdoor doctor`.

Telemetry writes are wrapped so a failure can never break a session, which also means a full disk
loses metrics silently. Nothing leaves the machine, and nothing here is sent anywhere.

Counting subagent returns is the quickest way to see whether the firewall is doing anything:

```bash
grep -c '"kind":"subagent_return"' .emberdoor/metrics/events.jsonl
```

## Where the cost actually goes

Before optimising, check the order. The ranking we expect in an Emberdoor session, not measured, is: what subagents
return, what is resident at session start, which model ran which task, and only then everything
else. The first three are the ones with mechanisms behind them.
