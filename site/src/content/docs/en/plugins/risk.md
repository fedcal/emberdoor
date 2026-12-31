---
title: emberdoor-risk
description: "Risks, obligations and continuity of the whole business, as records with an owner and a date that a check can read."
sidebar:
  order: 16
last_reviewed: "2026-12-24"
---

`emberdoor-risk` is **incubating** and off by default. It looks at the business as a whole. The risks of
delivering one project stay with [emberdoor-pmo](/en/plugins/pmo/).

Each list is a file in your project, `.emberdoor/registers/<name>.json`, or a `.csv` from a spreadsheet.
Every check ends the same way: **0** every rule holds, **1** there is something to look at, **2** it could
not be measured. A 2 is never a pass.

The name on your PATH is `emberdoor.mjs`. [How to run the command](/en/start/installation/#running-the-emberdoor-command)
shows the path and the alias.

## What could hurt the business

Skill `/emberdoor-risk:enterprise-risk-register`, list `enterprise-risks`.

```bash
emberdoor.mjs register check enterprise-risks
```

Each risk says what is true today, what may happen and what it would cause. It has an owner, a treatment
and a day to look at it again. The check names a risk whose day has passed, a treatment with no work behind
it, and a risk accepted by nobody. If nobody can defend a figure in euros, the cost is written in days.

## Which rules apply, and what you do about each

Skill `/emberdoor-risk:map-obligations`, list `obligation-controls`. Each row ties one rule to its source, its
owner, the control and what shows that the control runs. A rule with no control is a finding, and so is a
control with nothing to show. Whether a rule applies is answered by a person, by name. Due dates stay in
the one obligations calendar, which [emberdoor-core](/en/plugins/core/) ships.

The skill also asks in which countries you work, and names each one for which no pack is installed as not covered. It never uses the
pack of another country in its place.

This is not legal advice, and a clean check never means that you comply.

## What must keep running

Skill `/emberdoor-risk:plan-continuity`, list `critical-activities`. Each activity has the hours within which it must
come back, what it depends on, and the last time somebody tried. You choose how often to try, and there
is no default:

```json title=".emberdoor/config.json"
{ "risk": { "exerciseIntervalDays": 180 } }
```

Until you write a number the check answers 2. The 180 above only shows the shape.

## Do the payment checks work

Skill `/emberdoor-risk:keep-screening-rules`, list `financial-crime-rules`. Each rule in the code that stops or marks a payment is
tied to its obligation, to the person who chose its limit and to a test. A rule with no passed test is a finding. A
person decides whether such obligations apply to you.

## When something may be wrong with money or records

Skill `/emberdoor-risk:open-investigation-file`, list `investigation-findings`. It keeps apart what was alleged, what was collected and
what was found.

```bash
node <plugin>/scripts/evidence-log.mjs add <case folder> <file> --collector "<person>" --source "<where from>" --last <fingerprint>
node <plugin>/scripts/evidence-log.mjs check <case folder> --last <fingerprint>
```

Each line of the log holds the fingerprint of the line before it, so a changed file shows, and a changed line too, except the last.
Whoever can write to the folder can also rebuild the whole log. So note the last fingerprint somewhere else each time you add a file,
and give it to both commands (the first file has none): without it the answer is 2, not measured. A file that nobody logged is named. A finding needs an attempt to refute it,
and a row with personal data needs a person's decision before it leaves.

## Can we trust this model

Skill `/emberdoor-risk:review-quant-model`, list `model-assumptions`. Each assumption has a source, or a person and a reason.
`check-model-runs.mjs` compares two runs with the same seed and inputs. Somebody who did not build the model computes the
result again by another route.

## What it never does

It never says that you comply, that a person committed an act, or that a figure of a model is an actuarial or regulatory
one. These are instructions to the agents, and a person still reads the result.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-risk@emberdoor
/plugin enable emberdoor-risk@emberdoor
```
<!-- gen:enable:end -->

With `emberdoor-business` enabled, the skills of this plugin start only on work that a person accepted: `/emberdoor-business:open-engagement`
writes down who asked, what for and until when. Without it they go on, and say in one line that the work is not tied to an engagement.

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `enterprise-risk-register` | `/emberdoor-risk:enterprise-risk-register [--review]` | `/emberdoor-risk:enterprise-risk-register --review` |
| `map-obligations` | `/emberdoor-risk:map-obligations [law, contract or area]` | `/emberdoor-risk:map-obligations contracts/example-customer.pdf` |
| `plan-continuity` | `/emberdoor-risk:plan-continuity [activity]` | `/emberdoor-risk:plan-continuity "taking orders"` |

| Skill | Use it when | Input → output |
|---|---|---|
| `enterprise-risk-register` | Use when someone asks "what could go wrong with the company", before a board meeting, a loan, an insurance renewal or a new market, and when a review day has passed. Not for the risks of one project's delivery (emberdoor-pmo risk-review), for security threats in a system (emberdoor-dev threat-model) or for deciding whether a law applies. | the owner's answers + project files -> .emberdoor/registers/enterprise-risks.json, checked |
| `map-obligations` | Use when someone asks "which rules apply to us and are we doing something about each", before an inspection, a big customer's questionnaire or a new market, or when a law or a contract changed. Not for assessing code against a packaged law (emberdoor-legal compliance-scan), for due dates (the obligations calendar) or for deciding what a law requires. Not legal advice. | sources read today + the owner's answers -> .emberdoor/registers/obligation-controls.json, checked |
| `plan-continuity` | Use when someone asks "what happens if the supplier, the server or the only person who knows goes away", for a continuity plan a customer asked for, or when a recovery exercise is old. Not for service targets of software (emberdoor-quality define-slo), an incident that is happening now, or backup configuration. | the owner's answers + exercise records -> .emberdoor/registers/critical-activities.json, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `enterprise-risk-register` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `map-obligations` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `plan-continuity` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `obligations-analyst` | `sonnet` | `medium` | 40 | all tools |  |
| `resilience-planner` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `obligations-analyst` | Use to tie each rule a business must follow to a control, an owner and evidence, and list the rules with nothing behind them. Do not use to decide what a law requires, assess code against a packaged law (compliance-engine) or keep due dates. | `handoff.v2` → `.emberdoor/blackboard/<wave>/obligations-analyst.json` |
| `resilience-planner` | Use to record what a business cannot stop doing, how fast each activity must return, what it depends on and when a recovery was last tried. Do not use for software service targets (sre-planner), a live incident or backup configuration. | `handoff.v2` → `.emberdoor/blackboard/<wave>/resilience-planner.json` |
<!-- gen:agents:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## What it does not do

- It cannot see a risk, a rule or an activity that nobody wrote down.
- It does not say that you comply, that a control is enough or that you would recover in time.
- It does not multiply or rank: the skill shows probability times cost, the check does not.
