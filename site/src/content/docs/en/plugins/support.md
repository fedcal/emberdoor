---
title: emberdoor-support
description: "Satisfaction figures computed from raw answers, each with its number of answers, period and response rate. Incubating."
sidebar:
  order: 7.8
last_reviewed: "2026-12-24"
---

`emberdoor-support` is **incubating** and off by default. Its first slice answers one question: what
may be said from the answers customers gave?

It never speaks to a customer, and never reports a figure from fewer answers than you set.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-support@emberdoor
/plugin enable emberdoor-support@emberdoor
```
<!-- gen:enable:end -->

## Use it

A level such as `satisfiedFrom` must split the scale: one that would count every answer, or none, answers 2.
The rows dated outside the window are counted and said.

```bash
node plugins/emberdoor-support/scripts/experience-metrics.mjs --study study.json --root .
```

`study.json` names a CSV of raw answers with exactly three columns (`date`, `question`, `score`),
the window, how many people were asked, and each question's scale. Three computations exist: the
share of answers at or above a level, the share at the top minus the share at the bottom, and the
average. Each printed line carries its definition, the number of answers, the window and the
response rate.

The minimum is `support.experience.minResponses` in `.emberdoor/config.json`. It has no default.

| Exit | Meaning |
|---|---|
| 0 | every figure printed |
| 1 | a defect: a figure typed by hand, a score off the scale, more answers than people asked, or a column that could hold personal data. Nothing is printed |
| 2 | a figure was withheld or could not be computed. It is not a pass. It wins over 1, and defects are still printed |

When a run has both findings and something it could not measure, it exits 2 and the findings are still printed.

## Agents

<!-- gen:agents:start -->
This plugin has no agents.
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `report-experience` | `/emberdoor-support:report-experience [study file]` | `/emberdoor-support:report-experience study.json` |

| Skill | Use it when | Input → output |
|---|---|---|
| `report-experience` | Use before quoting a satisfaction score in a report, a page or a message, after exporting survey answers, or when someone gives a score with no file behind it. It sends no survey and contacts no customer. Not for research with a brief and a sample (emberdoor-research report-survey). | raw answers and study -> figures with their base |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `report-experience` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- One window at a time; no comparison between windows and no test of a difference.
- The number of people asked is what you declare.
- Not built: the knowledge-base check, loyalty terms, the journey map and service blueprint, the
  interface state check and the customer-facing assistant.
