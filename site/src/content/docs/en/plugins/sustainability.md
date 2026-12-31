---
title: emberdoor-sustainability
description: "Records which environmental topics matter, sets targets from a baseline, and computes an emissions inventory from your data. Incubating."
sidebar:
  order: 10.2
last_reviewed: "2026-12-31"
---

`emberdoor-sustainability` is **incubating** and off by default. It ties an environmental figure to the data behind it.

It never says that you comply with a standard or a law, never calls a project carbon neutral, and ships no emission factor.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-sustainability@emberdoor
/plugin enable emberdoor-sustainability@emberdoor
```
<!-- gen:enable:end -->

## Topics and targets

`set-sustainability-targets` keeps two registers. `materiality-topics` says which topics matter, to whom, and what shows it.
`reduction-targets` holds the numbers to change. A target with no baseline is refused, and one whose day passed without reaching its
value is reported.

## The inventory

```text title="Claude Code prompt"
/emberdoor-sustainability:inventory-emissions data/activity-2026.csv
```

```bash
node scripts/emissions-inventory.mjs data/activity-2026.csv --factors data/factors.json
```

Your data are a CSV with `activity`, `quantity`, `unit`, `period` and `source`. You choose the factors. Each one has a source, the day it was
read and the day it expires.

| Result | Meaning |
|---|---|
| 0 | every row was computed |
| 1 | a row could not be computed, is there twice, is below zero or can be read two ways (`1.200`), or a factor expired or has no dated source. The total says "partial: n of m rows" |
| 2 | there is no factors file, no activity file or no rows, so there is no total |

With `--json` the answer is an inventory file. When public copy says "carbon neutral" or something like it, the gate of
[`emberdoor-growth`](/en/plugins/growth/) asks, unless the copy points at an inventory that is not partial.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `sustainability-analyst` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `sustainability-analyst` | Use when a funder, a tender or a site needs a project's footprint or an environmental target: turn activity data into an inventory with its boundary and missing rows. Do not use for cloud cost (finops-analyst), a control or a law (compliance-engine), or to word the claim (content-editor). | `handoff.v2` → `.emberdoor/blackboard/<wave>/sustainability-analyst.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `inventory-emissions` | `/emberdoor-sustainability:inventory-emissions <activity.csv> [--factors <factors.json>]` | `/emberdoor-sustainability:inventory-emissions data/activity-2026.csv` |
| `set-sustainability-targets` | `/emberdoor-sustainability:set-sustainability-targets [--check]` | `/emberdoor-sustainability:set-sustainability-targets --check` |

| Skill | Use it when | Input → output |
|---|---|---|
| `inventory-emissions` | Use when somebody asks for the footprint of a project, a service or a year, or before a climate claim goes into public copy. Ships no factor, converts no unit and fills no gap. Not for cloud cost (emberdoor-economics finops-analyst), for targets (set-sustainability-targets), or for the claim itself (emberdoor-growth). | activity CSV + dated factors -> an inventory with its missing rows named |
| `set-sustainability-targets` | Use when a funder, a tender or a customer asks what you do for the environment, or before anybody writes a public target. Never says that a project follows a framework or a law. Not for the emissions figures (inventory-emissions), for a management system standard (emberdoor-standards), or for public copy (emberdoor-growth). | what the project does + evidence -> materiality-topics and reduction-targets registers, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `inventory-emissions` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `set-sustainability-targets` | `sonnet` | `medium` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- It multiplies your data by your factors. It does not know whether they are the right ones, or which activities you left out.
- It converts no unit and estimates no missing month.
- Whether a claim may be printed is a legal question. A person answers it.
