---
title: Forecast your cash
description: See week by week how long the money in the bank lasts, and how much of the receipts may be missing, from a bank export and the payments you expect.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Use this page when you need to know how long your money lasts, or whether you can pay for something in
March. You need the `emberdoor-economics` plugin, Node.js 22 or later, and a CSV export from your bank with
a date column and a balance column. Nothing is sent over the network.

This is not financial advice, and it never says that anyone is solvent.

## Ask for it

```text title="Claude Code prompt"
/emberdoor-economics:cash-forecast --weeks 13
```

The skill asks for the bank export, what will come in and what will go out, and writes them to
`.emberdoor/economics/cash-plan.json`. Every line needs a **driver**: the reason the money moves, and where
that is written. A script does the sums; the model does not.

Bank exports and plans name people and amounts. The skill checks whether git ignores them and tells you if
it does not.

## Read the answer

This is the start of the real output for the example that ships with the tests:

```text
Opening balance: 6187.50 EUR, the last balance of the bank export (2026-12-31).

Lowest week: week 13, ending 2027-04-04, closes at 2677.73 EUR.

If all receipts came in 42.1% lower, cash would be used up in week 13.
```

1. **The lowest week** is the one to look at, not the last one.
2. **The percentage** says how wrong you may be about your clients. When it is small, make sure of the
   largest receipt before that week: a call, a deposit, a signed order.
3. Below it, a table by week, then every line with its day and its driver.

## Check it again

```bash
node <plugin>/scripts/cash-forecast-check.mjs
```

| Result | Meaning |
|---|---|
| 0 | every week opens where the one before closed, every total is the sum of its lines, and week 1 opens at the bank balance |
| 1 | something does not add up, a line has no driver, or the plan or the bank export changed since |
| 2 | could not measure: a file is missing, or the opening differs from the bank and you chose no limit |

A week that closes below zero does not fail the check. It is a fact, and the last line names it. Here the same
example with a salary of 4000 instead of 2400:

```text
signal negative-week: week 13, ending 2027-04-04, closes at -2122.27
```

## Settings

Both live in `.emberdoor/config.json`, and neither has a default.

| Key | What it is |
|---|---|
| `finance.treasury.horizonWeeks` | how many weeks ahead to look; `--weeks` does the same once |
| `finance.tolerances.bankBalance` | the largest difference you accept between the opening balance and the bank |

## Who is owed what

The `creditors` register holds one row per debt: amount, due date, document.

```bash
emberdoor register example creditors
emberdoor register check creditors
```

It does not rank anyone. A priority class is accepted only with the page or letter that gives it.

## What it does not do

It computes what the plan says. It does not know a tax or a renewal you forgot, it does not convert
currencies, and it does not move late clients by itself: write the day you really expect the money.

When the bank export names another currency than the plan, the answer is `2`, nothing is written, and the message says where the
mark stands and which key of `bank`, in the plan, settles it:

| Key | What you say with it |
|---|---|
| `currencyColumn` | this column holds the currency of each line; only it and the balance are then looked at |
| `ignoreColumns` | these columns say nothing about the balance: the original currency of a card payment, a reason code |
| `ignoreOutsideTable` | the rows above and below the table are about something else |
| `currency` | the statement is in this currency; it has to be the one of the plan |

The currency of the plan counts as shown only on the balance itself, in a column about the currency or in `currencyColumn`: a line
such as "Fees: 2.00 EUR" proves nothing. Without that proof the export is taken to be in the currency of the plan, and every run
prints a note that says so, until you write `currency`. When a setting leaves out a mark of another currency, every run names it
and says where it is.
