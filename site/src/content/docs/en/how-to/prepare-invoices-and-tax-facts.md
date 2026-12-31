---
title: Prepare invoices and tax facts
description: Compare planned invoices with the EU or Italian list, find typed steps before a UK VAT return, and collect the facts about US sales tax, for your accountant.
sidebar:
  order: 20
last_reviewed: "2026-12-31"
---

Use this page to prepare work for your accountant. The checks find what is missing in your own records. They issue no
invoice, send no return and give no tax advice, and a clean result does not say that anything is right.

Prerequisites: a project with `.emberdoor/`, and the plugin [`emberdoor-accounting`](/en/plugins/accounting/). Tell it whose
rules to use in `.emberdoor/config.json`:

```json title=".emberdoor/config.json"
{ "accounting": { "jurisdiction": "eu" } }
```

## What each country has

| Value | What is compared | Command |
|---|---|---|
| `eu` | the details and wording an invoice needs under the VAT Directive | `check-invoice-rules.mjs` |
| `it` | the same, the FatturaPA version valid on the day, and when an invoice counts as issued | `check-invoice-rules.mjs`, `check-invoice-statuses.mjs` |
| `uk` | how a figure travels from the records to the VAT return | `check-records-chain.mjs` |
| `us` | whether the facts about each state are there | `check-nexus-facts.mjs` |

Any other value answers `not covered` and exits 2. A country of the EU without a list of its own can have more rules than the
Directive: with `eu` they are not checked.

A software agent compared each list with the official page. Each carries the day on which somebody must read it again. After that day the check
exits 2 instead of using an old list.

The maintainer reports that an Italian chartered accountant (dottore commercialista) read the four lists on 31 December 2026.
Corrections made after that reading were not reread. The reading is not a legal or tax opinion and does not cover your own case.
For the United Kingdom and the United States, note that the reader is qualified in Italy.

## Planned invoices, in the EU and in Italy

1. Fill the register `invoice-intents`. In `circumstances` say what is special about the sale, with one of these words: `none`,
   `customer-owes-tax`, `customer-issues-invoice`, `tax-due-on-payment`, `exempt`, `goods-to-another-member-state`,
   `new-means-of-transport`, `margin-travel-agent`, `margin-second-hand-goods`, `margin-works-of-art`,
   `margin-collectors-items`, `tax-representative`. For a sale under the reverse
   charge write `customer-owes-tax`. Italy has two more: `customer-must-issue-invoice`, when the customer issues the invoice under a
   duty of its own, and `customer-without-number`, when the law names no number for the customer.
   The second cannot stand beside `customer-owes-tax` or `goods-to-another-member-state`, which need the number.
   In Italy every other row needs `customerTaxId`: the VAT number, or the codice fiscale of a private customer.
2. Copy each tax rate you use into the register `tax-rates`, with the page you read. No rate ships with the plugin.
3. Run the check from the folder of the plugin:

```bash
node scripts/check-invoice-rules.mjs --root /path/to/project --jurisdiction it
```

It names each missing detail, each missing wording and each gap in the numbers. It also finds tax on a sale you marked as exempt or
owed by the customer, and tax that does not follow from net and rate. In Italy it notes an invoice planned more than twelve days
after the supply.

In Italy an invoice counts as issued through the SdI, not when a program generates it. Describe the statuses of your program in
`invoice-statuses`; `check-invoice-statuses.mjs` finds a status that counts as issued before the receipt. The XML file is not
compared with its schema.

## The way to a VAT return, in the United Kingdom

Describe each step in the register `records-chain`: from where, to where, and how. A total that somebody types or pastes from a
spreadsheet into the filing software is a finding. Typing a record for the first time is not, and nor is
an adjustment worked out outside the software: the answer names those steps, so that you can look at each.

The check also prints what is announced and not law yet: VAT invoices as e-invoices from 1 April 2029.

## Sales tax in the United States

**No US state is covered.** The plugin holds no threshold, no rate and no form of any state. It gives you a place for the facts:
for each state, the statute somebody read with its day, what you sold there, and who decided what it means.

A state with no source, or with a source nobody dated, is a finding. Never copy a threshold from a court case or a chart: the law
of South Dakota changed after the case that made it known.

## Results

| Exit code | Meaning |
|---|---|
| `0` | nothing to correct was found in what was compared |
| `1` | findings, each with its row |
| `2` | could not measure: a register or a country is missing, or a list must be read again. This is not a pass |

## Not covered

- Tax rates, returns and deadlines, for any country.
- Simplified invoices, and the national rules of EU countries other than Italy.
- Accounting standards such as ASC 606, which was not researched.
