---
title: foundry-risk
description: "Risks, obligations and continuity of the whole business, as records with an owner and a date that a check can read."
sidebar:
  order: 16
last_reviewed: "2026-12-24"
---

`foundry-risk` is **incubating** and off by default. It looks at the business as a whole. The risks of
delivering one project stay with [foundry-pmo](/foundry/en/plugins/pmo/).

Each list is a file in your project, `.foundry/registers/<name>.json`, or a `.csv` from a spreadsheet.
Every check ends the same way: **0** every rule holds, **1** there is something to look at, **2** it could
not be measured. A 2 is never a pass.

The name on your PATH is `foundry.mjs`. [How to run the command](/foundry/en/start/installation/#running-the-foundry-command)
shows the path and the alias.

## What could hurt the business

Skill `/foundry-risk:enterprise-risk-register`, list `enterprise-risks`.

```bash
foundry.mjs register check enterprise-risks
```

Each risk says what is true today, what may happen and what it would cause. It has an owner, a treatment
and a day to look at it again. The check names a risk whose day has passed, a treatment with no work behind
it, and a risk accepted by nobody. If nobody can defend a figure in euros, the cost is written in days.

## Which rules apply, and what you do about each

Skill `/foundry-risk:map-obligations`, list `obligation-controls`. Each row ties one rule to its source, its
owner, the control and what shows that the control runs. A rule with no control is a finding, and so is a
control with nothing to show. Whether a rule applies is answered by a person, by name. Due dates stay in
the one obligations calendar, which [foundry-core](/foundry/en/plugins/core/) ships.

This is not legal advice, and a clean check never means that you comply.

## What must keep running

Skill `/foundry-risk:plan-continuity`, list `critical-activities`. Each activity has the hours within which it must
come back, what it depends on, and the last time somebody tried. You choose how often to try, and there
is no default:

```json title=".foundry/config.json"
{ "risk": { "exerciseIntervalDays": 180 } }
```

Until you write a number the check answers 2. The 180 above only shows the shape.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `foundry-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/foundry
/plugin install foundry-risk@foundry
/plugin enable foundry-risk@foundry
```
<!-- gen:enable:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `enterprise-risk-register` | `/foundry-risk:enterprise-risk-register [--review]` | `/foundry-risk:enterprise-risk-register --review` |
| `map-obligations` | `/foundry-risk:map-obligations [law, contract or area]` | `/foundry-risk:map-obligations contracts/example-customer.pdf` |
| `plan-continuity` | `/foundry-risk:plan-continuity [activity]` | `/foundry-risk:plan-continuity "taking orders"` |

| Skill | Use it when | Input → output |
|---|---|---|
| `enterprise-risk-register` | Use when someone asks "what could go wrong with the company", before a board meeting, a loan, an insurance renewal or a new market, and when a review day has passed. Not for the risks of one project's delivery (foundry-pmo risk-review), for security threats in a system (foundry-dev threat-model) or for deciding whether a law applies. | the owner's answers + project files -> .foundry/registers/enterprise-risks.json, checked |
| `map-obligations` | Use when someone asks "which rules apply to us and are we doing something about each", before an inspection, a big customer's questionnaire or a new market, or when a law or a contract changed. Not for assessing code against a packaged law (foundry-legal compliance-scan), for due dates (the obligations calendar) or for deciding what a law requires. Not legal advice. | sources read today + the owner's answers -> .foundry/registers/obligation-controls.json, checked |
| `plan-continuity` | Use when someone asks "what happens if the supplier, the server or the only person who knows goes away", for a continuity plan a customer asked for, or when a recovery exercise is old. Not for service targets of software (foundry-quality define-slo), an incident that is happening now, or backup configuration. | the owner's answers + exercise records -> .foundry/registers/critical-activities.json, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `enterprise-risk-register` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Disallowed tools: `mcp__*` |  | no |
| `map-obligations` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Disallowed tools: `mcp__*` |  | no |
| `plan-continuity` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|

| Agent | Use it when | Writes |
|---|---|---|
<!-- gen:agents:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## What it does not do

- It cannot see a risk, a rule or an activity that nobody wrote down.
- It does not say that you comply, that a control is enough or that you would recover in time.
- It does not multiply or rank: the skill shows probability times cost, the check does not.
- The programme file for financial-crime rules, the investigation file and the model registers are not built yet,
  and there are no role agents.
