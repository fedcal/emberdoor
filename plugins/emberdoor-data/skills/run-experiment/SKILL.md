---
name: run-experiment
description: Registers an A/B test before it starts and reads it only at the planned size. Use when asked how many users it needs, to stop early, or which variant won. Not for past data (explore-dataset).
argument-hint: "<registration.json> [--size | --export <file.csv>]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: data
  emberdoor.io: "a hypothesis -> a committed registration, then an effect with its interval"
license: Apache-2.0
---

# Run an experiment you can believe

Looking at a chart every day and stopping when it looks good finds winners that are noise. Here the rules are written and
committed before the first day, and the script stays silent until the size is reached.

## What it covers and when to use it

Write down a two-variant experiment before it starts - hypothesis, one metric, smallest effect worth acting on, significance, power, sample size, stop rule - commit it, and read the result only when the size is reached, as an effect with its interval. Use when someone plans an A/B test, asks how many users it needs, wants to stop one early, or shares a winning variant. Never gives a verdict before the registered size, and never a bare p-value. Not for exploring past data (explore-dataset), for training or judging a model (evaluate-model), or for more than two variants.

## 1. Write the registration

One JSON file in the project. Every value is the user's. Significance and power have no default: explain each in one
sentence, and ask. Significance is how often you accept to see a difference that is not there; power is how often you want to
see one that is.

```json
{
  "hypothesis": "A shorter form brings more completed sign-ups",
  "metric": "signup-completion", "type": "share", "baseline": 0.2, "minimumEffect": 0.03,
  "significance": 0.05, "power": 0.8, "sampleSize": 2940,
  "startOn": "2027-02-01", "endOn": "2027-02-28", "stopRule": "Only at the registered size, or at once if sign-ups fail",
  "variants": { "a": "long", "b": "short" },
  "unitColumn": "user", "variantColumn": "variant", "outcomeColumn": "completed"
}
```

`type` is `share` (each outcome is 0 or 1) or `mean` (then `standardDeviation`, measured before the start, replaces
`baseline`). The unit is what was assigned, usually a person, never a page view.

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/readout.mjs experiments/signup.json --size
```

It prints the units each variant needs. If you will not get that many in a reasonable time, say so now: a larger smallest
effect, or no experiment. Then the user commits the file **before** `startOn`.

## 2. While it runs

Report counts only. Do not compute or guess an effect from a partial export, even when asked: the script answers `2` and
prints none. A safety problem is a reason to stop. A good-looking chart is not.

## 3. Read it

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/readout.mjs experiments/signup.json --export exports/signup.csv
```

| Exit | Meaning |
|---|---|
| 0 | the effect and its interval |
| 1 | registered late, changed after the commit, or too small for the effect it names. The figures may be printed; say that the plan was not kept |
| 2 | no verdict: too few units, still running, or an export that is not one row for each unit |

Report the effect, the interval, the number of units and the smallest effect the user named, in that order. If the interval
includes no difference, the experiment did not show one; it did not show that the two are equal. The person decides what to do.
