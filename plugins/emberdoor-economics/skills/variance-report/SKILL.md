---
name: variance-report
description: Compare what a month was planned to cost and to bring in with what the ledger holds, line by line, and keep the table as a workpaper with the files it comes from. Use when someone asks "did we stay inside the budget in November", "where did we spend more than planned", or prepares the monthly page for an owner or a board. Every sum is made by a tested script. Not for earned value on a project (budget-tracking), and not for the weeks ahead (cash-forecast).
user-invocable: true
argument-hint: "<month, for example 2026-11>"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: economics
  emberdoor.io: "budget-lines + journal registers -> workpaper.v1"
license: Apache-2.0
---

# Variance report

You collect the plan, the script reads the ledger, and a person says why the two differ. Never add, subtract or round an
amount yourself.

## 1. The budget

It needs the journal and the chart of accounts of `emberdoor-accounting`, and the register `budget-lines`
(`emberdoor.mjs register show budget-lines`). Each line has a month, an account, the planned amount and the document that
approved it. Never write a planned amount after seeing the actual one, and never fill a line nobody approved.

Ask which difference between the budget report and the ledger the person accepts, and keep it as
`finance.tolerances.ledgerBudget` in the `config.json` of the state folder.

## 2. Check, then keep

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/reconcile-ledger-budget.mjs" --period 2026-11
node "${CLAUDE_PLUGIN_ROOT}/scripts/reconcile-ledger-budget.mjs" --period 2026-11 --workpaper --by "<who prepares it>"
```

| Result | Meaning | Do |
|---|---|---|
| 0 | the report shows what the ledger holds | run the second line; it prints the path of the workpaper |
| 1 | a line does not agree with the ledger | correct the register or the journal with the person; no workpaper is written |
| 2 | could not measure: no budget, no journal, no accepted difference | ask the question it prints; there is no report |

With no budget there is nothing to compare with. Say so and stop: last year's figures are not a budget.

## 3. The reasons

Spending more than planned is not a mistake of the report. For the largest differences ask the person: a price, a quantity,
a cost of another month, or a plan that was wrong? Put their words, with their name, beside the figure in your answer. A
reason nobody gave is written as "not explained yet". Never invent one.

## 4. Answer

Three lines at most: the total planned and the total in the ledger, the largest difference with its reason, and what is not
explained. Then the path of the workpaper. The figures are the ones in the document, copied.

Before it leaves the project, a person reads it. If the books change afterwards,
`emberdoor-core`'s `workpaper-verify.mjs` says which file is no longer the same: make the report again, never correct it by hand.

## Done when

- [ ] `reconcile-ledger-budget.mjs` answered 0 in this session, or what stopped it is stated.
- [ ] Every figure in the answer stands in the workpaper's document.
- [ ] Each reason has the name of the person who gave it.
