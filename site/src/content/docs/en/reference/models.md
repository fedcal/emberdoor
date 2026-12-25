---
title: Models and routing
description: The model registry, the routing rules for each alias, the effort levels each model accepts, and the audit that checks every agent against them.
sidebar:
  order: 9
last_reviewed: "2026-12-24"
---

Emberdoor declares a `model:` and an `effort:` on every agent. The facts behind those two words live
in one data file, `plugins/emberdoor-core/data/models.json`, read from the vendor pages on
**2026-12-24** (Claude Code 2.1.358); entries not re-read that day keep their own older date. It holds no price: prices live only in `pricing.json`, owned by
`emberdoor-economics`. Where a source did not settle a fact, the file says `[UNVERIFIED]`.

<!-- gen:models:start -->

## Registry contents

Generated from `plugins/emberdoor-core/data/models.json` (schema `models.v1`, checked 2026-12-24, Claude Code 2.1.358). **The registry expires on 2027-02-28**: after that date `emberdoor models audit` reports it as expired and exits 2 until someone re-reads the sources and bumps both dates.

### Aliases

| Alias | Resolves to | Since Claude Code | Note |
|---|---|---|---|
| `opus` | `claude-opus-5-6` | 2.1.354 | Claude Code before 2.1.354 gives Opus 5.5 or earlier. Exceptions that give an earlier version (model-config and changelog 2.1.354): on the Bedrock Invoke API some regions keep an older one until the account lists 5.6 under a regional prefix (model-config says EU and Asia Pacific, the changelog says EU, Japan and Australia); the changelog says 5.6 is not on Bedrock Mantle yet, although the model-config table lists Mantle with 5.6; a Claude apps gateway serves 5.6 only after an admin lists it; on Enterprise plans 5.6 is off until an admin turns it on; an organisation allowlist without it. A saved `opus` with fast mode on can stay on Opus 5.5. Opus 5.6 needs 30-day data retention unless the organisation is eligible for zero data retention with it. |
| `best` | `claude-opus-5-6` | 2.1.354 | Uses the same model as `opus` (from 2.1.321), with the same exceptions. |
| `sonnet` | `claude-sonnet-5-6` | 2.1.354 | Claude Code before 2.1.354 gives Sonnet 5.5 or earlier. Exceptions that give an earlier version (model-config and changelog 2.1.354): on the Bedrock Invoke API some regions keep an older one until the account lists 5.6 under a regional prefix (model-config says EU and Asia Pacific, the changelog says EU, Japan and Australia); the changelog says 5.6 is not on Bedrock Mantle yet, although the model-config table lists Mantle with 5.6; a Claude apps gateway serves 5.6 only after an admin lists it; on Enterprise plans 5.6 is off until an admin turns it on; an organisation allowlist without it. In EU and Asia Pacific regions the Bedrock Invoke API can keep claude-sonnet-4-5-20250929, which Anthropic retired on its own platforms on 2026-11-30 and which Bedrock serves as a deprecated model: pin an id or set ANTHROPIC_DEFAULT_SONNET_MODEL there. |
| `haiku` | `claude-haiku-5-5` | 2.1.293 | Haiku 4.5 has no effort parameter, so `effort: low` on a `haiku` agent takes effect only where haiku is Haiku 5.5 (Anthropic API). |
| `fable` | `claude-fable-5-2` | 2.1.321 | Requires 30-day data retention; not available under Legacy zero data retention without Anthropic's express authorisation (S6). Returns 400 on forced tool use (tool_choice any or tool) (S6). |
| `inherit` | - | - | Not a model: the agent takes its caller's model. A subagent started from a workflow resolves it against that workflow's model; this is not documented separately and is unverified. |
| `opusplan` | - | - | Session alias: opus in plan mode, sonnet for execution. Not an agent frontmatter value. |

### Models

| Id | Status | Context | Max output | Effort | Alias | Retires / retirement floor |
|---|---|---|---|---|---|---|
| `claude-fable-5-2` | active | 1000000 | 128000 | low, medium, high, xhigh, max | fable | 2027-11-09 |
| `claude-opus-5-6` | active | 1000000 | 128000 | low, medium, high, xhigh, max | opus | 2027-12-21 |
| `claude-opus-5-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-09-22 |
| `claude-sonnet-5-6` | active | 1000000 | 128000 | low, medium, high, xhigh, max | sonnet | 2027-12-21 |
| `claude-sonnet-5-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-09-28 |
| `claude-haiku-5-5` | active | 1000000 | 128000 | low, medium, high, xhigh, max | haiku | 2027-10-07 |
| `claude-mythos-5-2` | active | 1000000 | 128000 | - | - | 2027-11-09 |
| `claude-mythos-5-1` | active | 1000000 | 128000 | - | - | 2027-09-01 |
| `claude-mythos-5` | active | 1000000 | 128000 | - | - | 2027-06-09 |
| `claude-opus-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-07-24 |
| `claude-sonnet-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-06-30 |
| `claude-fable-5-1` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-09-01 |
| `claude-fable-5` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-06-09 |
| `claude-opus-4-8` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-05-28 |
| `claude-opus-4-7` | legacy | 1000000 | 128000 | low, medium, high, xhigh, max | - | 2027-04-16 |
| `claude-opus-4-6` | legacy | 1000000 | 128000 | low, medium, high, max | - | 2027-02-05 |
| `claude-sonnet-4-6` | legacy | 1000000 | 128000 | low, medium, high, max | - | 2027-02-17 |
| `claude-haiku-4-5-20251001` | legacy | 200000 | 64000 | - | - | 2026-10-15 |
| `claude-opus-4-5-20251101` | deprecated | 200000 | 64000 | - | - | 2027-01-22 |
| `claude-mythos-preview` | deprecated | - | - | - | - | - |

Retired ids still listed (a pinned agent on one fails the audit): `claude-sonnet-4-5-20250929`, `claude-opus-4-1-20250805`, `claude-opus-4-20250514`, `claude-sonnet-4-20250514`, `claude-3-haiku-20240307`, `claude-3-5-haiku-20241022`, `claude-3-7-sonnet-20250219`, `claude-3-opus-20240229`, `claude-3-5-sonnet-20241022`, `claude-3-5-sonnet-20240620`, `claude-3-sonnet-20240229`.

Agent frontmatter `effort` accepts `low`, `medium`, `high`, `xhigh`, `max`; the `effortLevel` setting accepts `low`, `medium`, `high`, `xhigh`.

### Agent classes

102 agents are classified in `data/agent-classes.json`: 38 architecture, 41 implementation, 2 extraction, 1 adversarial-verification. The blind second labelling (`independentClass`) agrees with `class` for 63 of the 81 labelled that way and differs for 18.

<!-- gen:models:end -->

## Opus 5.6 and Sonnet 5.6

From Claude Code 2.1.354, `opus` is Opus 5.6 and `sonnet` is Sonnet 5.6 on most plans and providers, so
every agent that declares one of the two aliases moved without a change in Emberdoor. The table above lists
who still gets an older model. Three things to check:

- **Effort.** Both 5.6 models default to `medium` (Sonnet 5.5 defaulted to `high` on the API). Agents
  declare `effort`, so theirs does not change, but a level does not mean the same amount of thinking on
  a newer model. No Emberdoor agent's level was re-measured on 5.6.
- **Data retention.** Opus 5.6 needs 30-day retention unless your organisation is eligible for zero data
  retention with it. To stay on Opus 5.5, set `ANTHROPIC_DEFAULT_OPUS_MODEL`.
- **Your own API code.** Moving an application to 5.6 can return new `400` errors: thinking cannot be
  disabled, forced tool use is refused and earlier turns must not be edited. See the
  [Opus 5.6](https://platform.claude.com/docs/en/models/opus-5-6/migration-guide) and
  [Sonnet 5.6](https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide) migration guides,
  read 2026-12-24.

## Routing rules

The four rows of `AUTHORING.md` §2 are unchanged in substance: `haiku`/`low`, `sonnet`/`medium`,
`opus`/`high`, and `opus`/`xhigh` for adversarial verification. New rules, a correctable maintainer
decision:

- `fable` is assigned to **no** agent by default. Declare it per agent with a one-line justification.
- `inherit` is never allowed for adversarial verification.
- A pinned `claude-…` id needs a registry entry; a retired one fails the audit.
- `CLAUDE_CODE_SUBAGENT_MODEL` does **not** override an agent's own `model:`. Only
  `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` does. The order is: the Agent tool's `model` parameter, the
  agent's `model:`, `CLAUDE_CODE_SUBAGENT_MODEL`, the caller's model.
- `effort: max` is valid in agent frontmatter; the `effortLevel` setting accepts only `low`,
  `medium`, `high` and `xhigh`.

## The audit

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs models audit [--json] [--agents <dir>]
```

Exit `0` clean, `1` findings, `2` could-not-measure (a missing, invalid or expired registry, an agent
with no entry in `agent-classes.json`, or no agents found). A deviation from the class is clean only
when the agent body carries its one-line justification; each is listed by name. Borderline
classifications are listed, never changed without an `llm-evaluator` eval.

## Scale overrides (M16)

`profiles/scales.json` may give each scale a `models` block that maps a work class to
`{ model, effort, why }`, for example to lower cost under `solo`. None ships: lowering a class needs an
`llm-evaluator` eval first. Two rules hold whatever the block says:

1. **No entry may name the adversarial-verification class**, even with the values it already has.
   `emberdoor models audit` exits `1` on such an entry (`--scales <file>` audits another file), and
   `emberdoor doctor` fails and does not show it as in effect.
2. **Every override in effect is shown by `emberdoor doctor`** with the scale profile that set it, next
   to the adversarial class's model and effort.

Overrides are declarative: no agent file or setting is rewritten. The session-start context states
every override in effect in one line (a scale profile's override, or `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`
with its model), and states nothing when there is none.

## Machine-readable output and the diff gate

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs models audit --json
node plugins/emberdoor-core/bin/emberdoor.mjs models audit --diff <base> [--evals <file>] [--json]
```

`--json` prints a `check-result.v1`: `pass` (exit 0), `fail` (exit 1) or `could-not-measure` with reason
`exit-2` (exit 2). Each finding is one `measurement` entry in `evidence`.

`--diff <base>` compares every agent's `model:` and `effort:` with the file at git ref `<base>`. A change
on an agent whose class is in `gatedClasses` of `plugins/emberdoor-core/data/model-change-evals.json`
(`adversarial-verification` and `architecture`) exits `1` unless that file records a run for the same
agent and the same change, with a run id and a dataset version. The file only records evals; Emberdoor
runs none, and none is recorded yet. An unknown base ref, or a changed agent with no class, exits `2`.

## Independent class

Each agent in `agent-classes.json` also carries `independentClass`, a blind second labelling made
without the model and effort lines and before the declarations were read (62 of 81 agree with the
declared model and effort, Cohen's kappa 0.57, one labeller, not ground truth). The audit reports how
many differ from `class`; it never gates on it. A planning row for the table was
decided on 2026-12-08 and is not applied yet (`docs/proposals/m68-planning-row.md`).

## Caching and tokens

Minimum cacheable prompt lengths differ by model (512 tokens for the 5.x generation up to 4,096 for
older ones), cache-read multipliers differ, and Claude 4.7 and later models use a tokenizer that
produces about 30% more tokens for the same text. Count against the model you will use.
