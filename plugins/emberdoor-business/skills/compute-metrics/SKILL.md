---
name: compute-metrics
description: Defines a business metric once and computes it from the raw export. Use for churn, conversion, revenue or activation, or when two documents disagree. Not for statistics on a dataset.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
argument-hint: "[<metric name>] [--root <project>]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "metric registry + CSV export -> value with window, row count and file hash"
license: Apache-2.0
---

# One definition per metric, computed from the export

## What it covers and when to use it

Keep one definition per business metric and compute its value from the raw CSV export, never from memory or a typed figure. Use when a report, review or key result names a number such as churn, conversion, revenue or activation, when two documents disagree on one, or when someone asks what a metric means here. Missing data is reported as not measured, never as zero. Not for statistics on a dataset (emberdoor-data) or for accounting figures that need a person's sign-off.

## The registry

1. `emberdoor.mjs register show metric-registry` gives the fields. One row is one use of a metric: the same
   metric used by two reports is two rows, and their definitions must be identical.
2. With no file yet, `emberdoor.mjs register example metric-registry`, then replace every example row.
3. Ask the person for what only they know: what the metric means, its owner, and for a rate which
   records each side counts over. Do not fill `numeratorSet` or `denominatorSet` by guessing from
   column names.
4. `emberdoor.mjs register check metric-registry`. 0: keep going. 1: fix the row with the person, never
   edit a definition just to silence a rule. 2: say what is missing.

## The value

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/metric-compute.mjs" --metric <name> --root "<project>"
```

| Exit | Meaning | What to write |
|---|---|---|
| 0 | computed | the value with its metric name, window, row count and export, as printed |
| 1 | two definitions, or a rate over two sets | no value; name the rows that differ |
| 2 | not measured | no value; repeat the reason (empty cell, missing column, partial export) |

Never replace "not measured" by 0, by last period's value or by an estimate. A figure in a report
that this command did not print is not a registered figure: say so.

## What this does not do

It adds, averages and divides columns. It does not filter the window, join two exports, convert
currencies or judge whether the export is complete: `rowLimit` catches only a source's known limit.
A rate is a sum over a sum, with no interval: with few rows, say how few.

End with: a clean check says every use of a metric carries one definition with an owner; it does not
say the definition is the right one, or that the export is complete or correct.
