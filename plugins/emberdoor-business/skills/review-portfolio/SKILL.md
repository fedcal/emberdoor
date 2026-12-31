---
name: review-portfolio
description: Compares projects with the hours they take and decides invest, hold, stop or hand over. Use when there are more projects than hours. Not for one question's options (frame-strategy).
argument-hint: "[--ideas] [--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "projects + hours + ideas -> portfolio and idea-funnel registers, checked"
license: Apache-2.0
---

# Decide where the hours go

`--check` runs the two checks and writes nothing. Look at the fields first: `emberdoor.mjs register show portfolio`.

## What it covers and when to use it

Put every project beside the hours it takes and decide, on a fixed day, whether to invest, hold, stop or hand over; keep the list of ideas under test with the result that stops each one. Use when somebody has more projects than hours, when a project continues out of habit, or when an idea is being built and nobody tested it. Never decides, and never ranks people. Not for choosing between options of one question (frame-strategy), for a delivery backlog (emberdoor-pmo groom-backlog), or for the design of an experiment (emberdoor-data run-experiment).

## 1. The projects

One row each, also for the ones nobody mentions. Ask how many hours a week there are for all of them together
(`business.portfolioHours`) and how many each one takes. If the project keeps a time record, read it first.

For each project ask for one decision, `invest`, `hold`, `stop` or `hand-over`, the person who takes it, and the day they decide
again. `invest` needs a number that shows it works and where that number comes from. Read the number now, and show it beside the
decision. Never fill in a decision yourself.

```bash
emberdoor.mjs register check portfolio
```

`overcommitted` gives both figures. Ask which project gives up hours; do not lower an estimate to make the sum fit.

## 2. The ideas

One row each in `idea-funnel`. An idea goes to `test` with what must be true, the result that stops it and the day somebody looks.
When there is an experiment, `registration` points at its file, which holds the criterion. `build` needs evidence that the test
passed.

```bash
emberdoor.mjs register check idea-funnel
```

`stop-date-passed` means that the day to decide came and nobody did. Ask for the result, then for the decision. A stopped idea
stays in the list: it is why nobody tests it twice.

`2` on either check means that it could not measure. It is not a pass.
