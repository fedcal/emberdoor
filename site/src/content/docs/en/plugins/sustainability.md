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
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
<!-- gen:hooks:end -->

## Limits

- It multiplies your data by your factors. It does not know whether they are the right ones, or which activities you left out.
- It converts no unit and estimates no missing month.
- Whether a claim may be printed is a legal question. A person answers it.
