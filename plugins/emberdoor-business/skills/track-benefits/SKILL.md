---
name: track-benefits
description: Ties each initiative to its benefit and measures it after delivery. Use when a programme is approved, or when asked if it was worth it. Not for a status report (status-report).
argument-hint: "[--health] [--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "plan.v1 + key-results -> benefits and programme-checks registers, checked"
license: Apache-2.0
---

# Delivered is not the same as worked

`--check` runs the checks and writes nothing.

## What it covers and when to use it

Tie each initiative to the benefit it was paid for and to the number that shows it, measure after delivery, and check a status report against the commands that prove it. Use when a programme is approved, when a milestone is called done, or when somebody asks whether a finished project was worth it. Keeps delivered and worked as two facts. Never reports a benefit nobody measured as met. Not for writing a status report (emberdoor-pmo status-report), for goals with no initiative (set-objectives), or for the money model (emberdoor-economics business-plan).

## 1. When the initiative is approved

The numbers live once, in `key-results` (`set-objectives` writes them): from, to, by when, measured where. A row of `benefits` ties
one of them to the wave or task of the plan that should cause it, to the decision that paid for it, to the day it will be measured
after delivery, and to the person who answers for it then. That person is often not the one who delivers.

## 2. After delivery

Measure on the day, and write `actual` and `measuredOn` in the key result. Then:

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/benefits-lint.mjs
```

It computes the state of each benefit: `not-due`, `due`, `met`, `missed`, `unmeasured`. Nobody types it. A value from before the
day does not count. `missed` and `unmeasured` exit `1`: `decision-steward` takes the decision back to its owner. `orphan-benefit`
means that the plan has no such wave or task. Say that a met benefit does not prove the initiative caused it, and name what else
changed.

## 3. Is the report true? (`--health`)

This is done by somebody who did not write the report: start `emberdoor-business:programme-assurer`. Give it
the plan and the tracker export, and **not** the status report. It runs every command in the gate of each wave of the `plan.v1`, and
records each answer in `programme-checks`. Only then it reads the report, and records what that says about the wave.

Run only commands that read or test. One that deploys, sends or deletes is not a check: ask for another.

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/programme-record.mjs --plan plans/support.json --wave M2 --command "npm run test:e2e" --exit 0 --by programme-assurer --export-on 2026-12-30
node ${CLAUDE_PLUGIN_ROOT}/scripts/programme-record.mjs --plan plans/support.json --wave M2 --reported complete
node ${CLAUDE_PLUGIN_ROOT}/scripts/programme-health.mjs --plan plans/support.json
```

A failed gate exits `1` whatever the report says: `complete-and-failing` when the report says done, `gate-failing` otherwise.
`gate-not-checked` is a command of the plan with no row, and `no-verifiable-gate` a wave with no command at all: neither is healthy. `stale-export` means that the report was made from
old data; how old you allow is `business.healthMaxExportAgeDays`. The checker then writes one `review.v1` with
`dimension: "programme-health"` and the verdict the check prints: `block` when it found something, also beside something not measured;
`pass` when it measured everything and found nothing; no review otherwise. A plan with no command at all is a `block`. Give each one to the person who answers for the milestone.
