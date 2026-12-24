---
title: foundry-accounting
description: "Checks your bookkeeping before the accountant sees it: balanced entries, closed periods, accounts that tie out. It files nothing. Incubating."
sidebar:
  order: 7.1
last_reviewed: "2026-12-24"
---

`foundry-accounting` is **incubating** and off by default. It checks a double-entry journal the way an accountant
would start: does every entry balance, is there a document behind it, and did anything change after it was final?

It is a preparation, not the books of record. It knows no country's rules, ships no tax rate, files nothing and does
not say that an entry is right. Your accountant does.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `foundry-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/foundry
/plugin install foundry-accounting@foundry
/plugin enable foundry-accounting@foundry
```
<!-- gen:enable:end -->

## Keep the journal

```text title="Claude Code prompt"
/foundry-accounting:keep-journal invoices/2026-01
```

The skill copies facts from your documents into registers, in JSON or in a spreadsheet saved as CSV:

| Register | What it holds |
|---|---|
| `chart-of-accounts` | the accounts, each an asset, a liability, equity, income or an expense |
| `accounting-periods` | the first and the last day of each period |
| `journal` | one row for each line of an entry: day, account, debit or credit, document, people |
| `journal-seals` | which entries and periods are final. The script writes it, you do not |

Choose the currency once, in `.foundry/config.json`:

```json title=".foundry/config.json"
{ "accounting": { "currency": "EUR", "decimals": 2, "tolerances": { "reconciliation": "0" } } }
```

Then the check adds up:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-journal.mjs"
```

Amounts are written as text, `1234.50`, and added as whole cents: nothing is rounded, and no sum is made by the
model. An entry that is one cent off is named with its difference.

An entry that follows no outside document (kind `manual`, `correction`, `opening` or `closing`) needs a second person.

## Corrections are new entries

When you have read the entries, seal them:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/seal-journal.mjs" entries --by "Ada Example"
```

From then on the check names any sealed entry that was edited or deleted. A mistake is corrected by a new entry of kind
`correction` that names the wrong one, dated in an open period.

Each seal contains the one before it. Send the last one to your accountant: with `--kept-seal`, the check shows whether
somebody took seals out, or wrote them again, after that day. Without a copy kept elsewhere nothing shows it: take out
the last seal of a closed period, and the period looks open again. The name on a seal is the one typed with the
command. It is not a signature.

## Close a period

```text title="Claude Code prompt"
/foundry-accounting:close-period 2026-01
```

The order is fixed, and it stops at the first step that does not hold:

1. the journal check answers 0, and every entry up to the last day is sealed;
2. the earlier periods are closed, and this one is over;
3. the `trial-balance` you copied from the accounting program agrees with the journal, account by account;
4. every asset, liability and equity account with entries has a row in `account-reconciliations`: a statement from outside
   the books, the balance of the last day, and a difference no larger than the one **you** accept;
5. a person, by name, closes the period.

There is no command that opens it again. An entry added later with a day inside it is a finding.

## Planned invoices

The register `invoice-intents` holds the invoices you mean to send, with the columns no country has to define. A tax rate
is accepted only with the official table or the letter it was copied from. `check-invoice-intents.mjs` adds net and tax.
An intent is not an invoice: nothing is issued.

## The three results

| Exit | Meaning |
|---|---|
| `0` | every rule holds; read the closing sentence, which says what this does not prove |
| `1` | findings, each with its entry or account |
| `2` | could not measure: a register is missing, or nobody chose the currency or the accepted difference |

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|

| Agent | Use it when | Writes |
|---|---|---|
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `close-period` | `/foundry-accounting:close-period <period, for example 2026-01>` | `/foundry-accounting:close-period 2026-01` |
| `keep-journal` | `/foundry-accounting:keep-journal [folder of documents, or an export]` | `/foundry-accounting:keep-journal invoices/2026-01` |

| Skill | Use it when | Input → output |
|---|---|---|
| `close-period` | Use when someone asks "close January", "is the month ready for the accountant", "reconcile the bank", or "why does the trial balance differ". Every sum is made by a tested script, never by the model. | journal + trial-balance + account-reconciliations registers -> a closed period in journal-seals |
| `keep-journal` | Use when someone asks "record these invoices", "check my bookkeeping before I send it to the accountant", "why does this not balance", "correct this entry", or hands over a pile of receipts. Every sum is made by a tested script, never by the model. | documents or an export -> journal + chart-of-accounts + accounting-periods registers |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `close-period` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Disallowed tools: `mcp__*` |  | no |
| `keep-journal` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- A clean check says the figures agree with each other. It does not say an entry is right, complete or allowed.
- No country's invoice rules, tax rates or dates ship with the plugin: no EU, Italian, UK or US tax pack exists yet.
- One journal, one currency. Amounts are read as `1234.50`; an export that writes `1.234,50` has to be prepared first.
- The balance of an account is the sum of all its lines, so the journal must start from an opening entry.
- Lines of a bank export are not matched with entries yet: you write the open items yourself.
- A business of one person needs somebody else, for example the accountant, for the entries that follow no document.
- The files name people and hold amounts. Keep them out of git unless you decide otherwise: see
  [Files that name people](/foundry/en/reference/registers/#files-that-name-people).
