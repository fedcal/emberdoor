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
foundry register check enterprise-risks
```

Each risk says what is true today, what may happen and what it would cause. It has an owner, a treatment
and a day to look at it again. The check names a risk whose day has passed, a treatment with no work behind
it, and a risk accepted by nobody. If nobody can defend a figure in euros, the cost is written in days.

## Which rules apply, and what you do about each

Skill `/foundry-risk:map-obligations`, list `obligation-controls`. Each row ties one rule to its source, its
owner, the control and what shows that the control runs. A rule with no control is a finding, and so is a
control with nothing to show. Whether a rule applies is answered by a person, by name. Due dates stay in
the one obligations calendar of [foundry-business](/foundry/en/plugins/business/).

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
<!-- gen:enable:end -->

## Skills

<!-- gen:skills:start -->
<!-- gen:skills:end -->

## Agents

<!-- gen:agents:start -->
<!-- gen:agents:end -->

## Hooks

<!-- gen:hooks:start -->
<!-- gen:hooks:end -->

## What it does not do

- It cannot see a risk, a rule or an activity that nobody wrote down.
- It does not say that you comply, that a control is enough or that you would recover in time.
- It does not multiply or rank: the skill shows probability times cost, the check does not.
- The programme file for financial-crime rules, the investigation file and the model registers are not built yet,
  and there are no role agents.
