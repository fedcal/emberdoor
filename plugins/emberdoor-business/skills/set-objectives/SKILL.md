---
name: set-objectives
description: Writes objectives and key results (OKRs) that can be measured, and computes the grades. Use when setting or reviewing goals. Not to choose a direction (frame-strategy) or rate people.
argument-hint: "[--period <name>] [--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "goals in words -> objectives and key-results registers, checked, with computed grades"
license: Apache-2.0
---

# Set objectives somebody can measure

`--check` runs step 3 only and writes nothing. The two registers are in `.emberdoor/registers/`:

| Register | One row is |
|---|---|
| `objectives` | what must be true at the end of a period, whom it serves, who answers, the day you look again |
| `key-results` | the number that says it was reached: from, to, by when, measured where |

## What it covers and when to use it

Write the objectives of a period and their key results so that each can be measured - a number today, a number to reach, a day, a person, the source - then check them and compute the grades. Use when a team sets or reviews goals or OKRs, when a goal has no number, or when nobody can say which goal a piece of work serves. Never chooses a goal, and never types a grade. Not for choosing a direction (frame-strategy), for defining a metric (compute-metrics), for a delivery plan (emberdoor-pmo roadmap), or for rating people.

## 1. Objectives

Ask what must be true at the end of the period. An objective that serves another one names it in `parent`; a top one says
`top: true`. The names, the numbers and the days are the user's. Write no value they did not give you.

## 2. Key results

One row for each number. `baseline` is measured now, with the command or the export in `measuredBy`: run it, or ask for the
export. If there is no value today, the first work is to measure it, so leave the row out and say so.

An activity is not a result. For "Assess customer satisfaction", ask: what will be different when you have done it, and which
number shows it? When the number already has a definition in `metric-registry`, write its name in `metric`.

## 3. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/okr-lint.mjs --period 2027-Q1
```

| Finding | What to ask |
|---|---|
| `activity` | What will have changed? |
| `key-results/required` on `measuredBy` | Where does the number come from? |
| `objective-count`, `key-result-count` | Which one would you give up? |
| `nobody-serves-it`, `objectives/no-parent` | Does this work belong to another goal, or to none? |
| `unknown-metric` | Define it first with `compute-metrics`. |
| `objectives/review-overdue` | What did the numbers say on that day? |

`2` means that it could not measure: no list, or no range. How many objectives and key results you allow is
`business.okrRange`, and it has no default. The script prints what Google re:Work advises, with its year and the day it was read.
That is one company's advice, not a rule.

## 4. At the review

Measure again, write `actual` and `measuredOn`, and run the check. It computes each grade by proportion between the two
numbers, from 0 to 1, and each objective as the plain mean. Report the grade with the two numbers beside it. A low grade is a
question about the goal or the work, never a score for a person. `review-due.mjs` lists an objective whose day has passed.
