---
name: cash-forecast
description: Forecast cash week by week from the balance your bank shows and the receipts and payments you expect, each with the reason it moves. Says which week is the lowest, how much of the receipts may be missing before cash is used up, and keeps the list of who is owed what. Use when asked "how long does our money last", "can we pay salaries in March", "what if a client pays less", or before a hire, a purchase or a loan talk. Every sum is made by a tested script, never by the model.
user-invocable: true
argument-hint: "[--weeks N]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: economics
  emberdoor.io: "bank export + cash-plan.json -> cash-forecast.json + cash-forecast.md"
license: Apache-2.0
---

# Cash forecast

Profit is spread over the year. Cash runs out in one week. This skill finds that week.

**Not financial advice.** You collect the facts, the script does the sums, a person decides. Never add,
subtract or round an amount yourself, and never say that anyone is solvent or insolvent: that is a
question for an insolvency professional.

## When not to use it

- Is the project worth its money over years: `/emberdoor-economics:business-plan`.
- Is a project inside its budget: `/emberdoor-economics:budget-tracking`.
- Closing the books or preparing a tax return. A forecast is not an account.

## 1. Collect

Ask for these. A missing one stays a question; never fill it with a usual value.

1. **A bank export** as CSV, with a date column and a balance column, that reaches the day before the
   first week. Open it and copy its two headings exactly. See how it writes a day and the cents. If the
   file does not settle it (`03/04/2027` fits two formats), ask.
2. **How many weeks ahead.** The person chooses. Keep it as `finance.treasury.horizonWeeks` in
   `.emberdoor/config.json`.
3. **What will come in**, and when it will really arrive: the contract or invoice, then how late this
   client paid the last times. The day on the invoice is not the day of the money.
4. **What will go out.** Read the last three months of the export with the person, then ask for what
   no recent month shows: taxes and contributions, insurance, yearly renewals, loan instalments, refunds.
   For a tax, take day and amount from the adviser or the payment notice. Never compute one.
5. **Money in several currencies**: one plan per currency. The script does not convert. When the export names another currency than
   the plan, anywhere, it stops with 2 and says where, and which key of `bank` settles it: `currencyColumn` (the column that holds
   the currency of each line), `ignoreColumns` (columns that say nothing about the balance, such as the original currency of a card
   payment) or `ignoreOutsideTable`. Ask the person before you add one. When the export does not say its currency, each run prints
   a note: show it, ask in which currency the account is, and write the answer as `bank.currency`.

A bank export names other people. Before writing anything, check that git will not take it:
`git check-ignore <the export> .emberdoor/economics/cash-plan.json .emberdoor/economics/cash-forecast.json .emberdoor/economics/cash-forecast.md`
(the two files the forecast writes repeat the client names). If a path is not printed, say so and
ask whether to add it to `.gitignore`. Send none of it to a web page.

## 2. Write the plan

`.emberdoor/economics/cash-plan.json`:

```json
{
  "currency": "EUR",
  "start": "2027-01-04",
  "bank": { "file": "bank/statement.csv", "dateColumn": "Data contabile", "balanceColumn": "Saldo", "dateFormat": "DD/MM/YYYY", "decimal": "," },
  "lines": [
    { "id": "rent", "name": "Office rent", "direction": "out", "amount": 800, "first": "2027-01-05", "every": "month", "driver": "lease, contracts/office.pdf" },
    { "id": "invoice-42", "name": "Invoice 42", "direction": "in", "amount": 950.10, "first": "2027-02-10", "driver": "invoice 42; this client paid 12 days late in October" }
  ]
}
```

- `every`: `once` (when left out), `week`, `two-weeks`, `month`, `quarter` or `year`; `until` is the last
  day it may come back. A line on the 31st falls on the last day of a shorter month.
- `dateFormat`: `YYYY-MM-DD`, `DD/MM/YYYY` or `MM/DD/YYYY`. Dots and dashes between the numbers are read too.
- `driver` is the reason the money moves and where that is written. A hope is not a driver: leave the
  line out, and list it as "not counted" in your answer.
- The opening balance is the last one before `start`. What the bank already shows from `start` on must
  be a line of the plan too.

## 3. Compute, then check

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/cash-forecast.mjs"
node "${CLAUDE_PLUGIN_ROOT}/scripts/cash-forecast-check.mjs"
emberdoor.mjs notice stamp .emberdoor/economics/cash-forecast.md --acts insolvency-appointment,financial-advice
```

When the check answers 0, keep the forecast as a workpaper, so that a later change in the bank export or the plan is noticed:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/cash-forecast-check.mjs" --workpaper --by "<who prepares it>"
```

It prints the path of the workpaper and of its document. The document holds the names of the plan: keep
`.emberdoor/economics/papers` out of git as well.

| Result | Meaning | Do |
|---|---|---|
| 0 | it adds up from the bank balance | go on, and read every `signal` line |
| 1 | the plan or the forecast has mistakes, or an input changed | correct the plan and run both again; never edit the forecast |
| 2 | could not measure | ask the question it prints; never call the forecast clean |

If `emberdoor.mjs` is not on the PATH, say that the notice was not added and put its meaning in your answer.

## 4. Who is owed what

When payments must wait, or the person asks whom they owe, keep the creditor register:

```bash
emberdoor.mjs register show creditors
emberdoor.mjs register example creditors      # a starting file; replace every example row
emberdoor.mjs register check creditors
```

It never ranks anyone. A `priorityClass` is written only when a law or an adviser gives it, with the page
or letter that says so. If a week closes below zero, do not advise which creditor to pay: write the
questions for a professional. The workpaper of such a forecast starts that list, and says that a professional has to read it.

When the forecast is part of a wave, two others must know: who works on the deals, and who prepares the decision.
`cash-forecast-check.mjs --signals` prints the two `signal.v1` rows; write them with `blackboard_write` as
`<your name>.signals`. `cash-forecast-check.mjs --wave <wave>` answers 1 until both are there.
The kernel's playbook `cash-forecast` has that check in its gate, so `playbook-gate.mjs` runs it whether or not you did. In a plan
of another shape, give the wave the gate key `cash_forecast_adds_up_and_is_passed_on`.

## 5. Answer

Short, with figures copied from `.emberdoor/economics/cash-forecast.md`:

1. The lowest week, the day it ends and its closing balance.
2. The sentence on how much lower receipts could be, as the table prints it.
3. The line that decides the answer: the largest receipt before the lowest week, its driver, and the
   cheapest way to make sure of it (a call to that client, a deposit, a signed order).
4. For a `negative-week` signal: name the first one, and what the person can still move before that day.
5. What is not counted, and what is still a question.

End with: the arithmetic holds; the plan may still miss something.

## Done when

- [ ] `cash-forecast-check.mjs` exits 0 on the file you quote.
- [ ] Every figure in the answer stands in the generated table.
- [ ] The workpaper was written, or what stopped it is stated.
- [ ] Taxes, yearly payments and "not counted" lines were asked about and are named.
