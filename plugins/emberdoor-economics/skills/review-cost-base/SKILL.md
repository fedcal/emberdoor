---
name: review-cost-base
description: Goes through every recurring cost and records keep, cut or renegotiate. Use when costs grew or money is short. Not for cloud detail (finops-analyst) or budget against actuals (budget-tracking).
argument-hint: "[--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: economics
  emberdoor.io: "a spend export -> cost-lines register, checked, with yearly totals by class"
license: Apache-2.0
---

# What are we paying for?

`--check` runs step 3 only.

## What it covers and when to use it

Go through everything that is paid for every month, quarter or year, say what each line is for, and record what a person decides - keep, cut, renegotiate, replace - with a day to look again. Use when costs grew and nobody knows why, before a budget, or when money is short. Totals stay apart by currency. Never cancels or cuts anything. Not for the cloud bill in detail (finops-analyst), for a budget against actuals (budget-tracking), or for the weekly cash position (prepare-cash-forecast).

## 1. The lines

Start from what was paid, not from memory: the bank or accounting export, or the spend that `keep-vendors` in
`emberdoor-procurement` adds up. One row of `cost-lines` for each (`emberdoor.mjs register show cost-lines`). Write figures as
plain numbers, 1234.5, and the currency as its code.

## 2. One question, one decision

For each line ask: what stops if you stop paying? If nobody knows, the class is `unclear`, and it cannot be kept: ask who might know,
by which day. Then the person decides. You may say what a line costs in a year. You do not say that it is too much.

A cut can be a cost too: a notice period, data to take out, somebody's work. Name what you know, and say what you do not.

## 3. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/cost-base-lint.mjs
```

It prints a yearly total for each class and currency, and never adds two currencies. `kept-without-purpose` names each line that
stays and that nobody can explain. `2` means no total: a line has no readable amount, currency or period.

Cancelling, renegotiating and paying are done by a person.
