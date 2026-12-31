---
title: emberdoor-support
description: "Satisfaction figures computed from raw answers, each with its number of answers, period and response rate. Incubating."
sidebar:
  order: 7.8
last_reviewed: "2026-12-31"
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

This table is for `experience-metrics.mjs`. When another check of this plugin has both findings and something it could not measure, it exits 1 and says what it did not measure.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `journey-designer` | `sonnet` | `medium` | 40 | all tools except `NotebookEdit` |  |
| `support-analyst` | `sonnet` | `medium` | 40 | all tools except `NotebookEdit` |  |

| Agent | Use it when | Writes |
|---|---|---|
| `journey-designer` | Use when a customer journey map or service blueprint is created or revised across departments, each stage with an owner, a metric and graded evidence, each step with a failure path. Do not use for the flow inside an interface (ux-architect) or to learn an unfamiliar business domain (domain-researcher). | `review.v1` → `.emberdoor/blackboard/<wave>/journey-designer.json` |
| `support-analyst` | Use when a support-ticket export needs triage, ticket service levels checking, or customer replies drafting from a versioned policy. Do not use for repository issues and pull requests (issue-triager) or public social replies (social-manager). | `review.v1` → `.emberdoor/blackboard/<wave>/support-analyst.json` |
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

## More checks

Each script is in the plugin’s `scripts/` folder, runs with `node`, writes no file and answers 0, 1 or 2. Its header says which files and columns it reads.

| Script | What it checks |
|---|---|
| `check-policy-refs.mjs --path <dir>` | a price or refund period cites `policy: <file>@<version>` |
| `sla-breaches.mjs --tickets <csv> --calendar <json>` | breaches in business hours, holidays included |
| `health-score.mjs --accounts <csv> --weights <json>` | a score with every component shown |
| `staffing.mjs --arrivals <csv> --model <json>` | people per interval with Erlang C |
| `check-journey.mjs --departments <json>` | each journey stage has an owner, a metric and graded pain points |
| `check-blueprint.mjs` | each step has a failure path that something covers |
| `check-ui-states.mjs` | each screen has empty, loading and error states |
| `check-knowledge-base.mjs --export <csv>` | overdue articles and categories with no article |
| `check-loyalty-terms.mjs` | each rule cites a clause; a change reaches three departments |
| `check-assistant.mjs` | an assistant declaration is live only with an eval run whose recorded conversations show the handover to a person within the set turns; it runs no assistant |

## What the department never does

It never speaks to a customer, promises a refund or gives a loyalty balance a value.
These lines are instructions and the limits of the scripts, not a gate, so a person still checks the output.
