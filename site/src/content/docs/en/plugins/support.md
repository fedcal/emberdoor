---
title: foundry-support
description: "Satisfaction figures computed from raw answers, each with its number of answers, period and response rate. Incubating."
sidebar:
  order: 7.8
last_reviewed: "2026-12-24"
---

`foundry-support` is **incubating** and off by default. Its first slice answers one question: what
may be said from the answers customers gave?

It never speaks to a customer, and never reports a figure from fewer answers than you set.

## Use it

```bash
node plugins/foundry-support/scripts/experience-metrics.mjs --study study.json --root .
```

`study.json` names a CSV of raw answers with exactly three columns (`date`, `question`, `score`),
the window, how many people were asked, and each question's scale. Three computations exist: the
share of answers at or above a level, the share at the top minus the share at the bottom, and the
average. Each printed line carries its definition, the number of answers, the window and the
response rate.

The minimum is `support.experience.minResponses` in `.foundry/config.json`. It has no default.

| Exit | Meaning |
|---|---|
| 0 | every figure printed |
| 1 | a defect: a figure typed by hand, a score off the scale, more answers than people asked, or a column that could hold personal data. Nothing is printed |
| 2 | a figure was withheld or could not be computed. It is not a pass. It wins over 1, and defects are still printed |

## Limits

- One window at a time; no comparison between windows and no test of a difference.
- The number of people asked is what you declare.
- Not built: the knowledge-base check, loyalty terms, the journey map and service blueprint, the
  interface state check and the customer-facing assistant.
