---
title: emberdoor-accounting
description: "Checks your bookkeeping before the accountant sees it: balanced entries, closed periods, accounts that tie out. It files nothing. Incubating."
sidebar:
  order: 7.1
last_reviewed: "2026-12-31"
---

`emberdoor-accounting` is **incubating** and off by default. It checks a double-entry journal the way an accountant
would start: does every entry balance, is there a document behind it, and did anything change after it was final?

It is a preparation, not the books of record. The journal checks know no country's rules; a short list of invoice and
record rules for some jurisdictions is [described below](#planned-invoices). It ships no tax rate, files nothing and does
not say that an entry is right. Your accountant does.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-accounting@emberdoor
/plugin enable emberdoor-accounting@emberdoor
```
<!-- gen:enable:end -->

With `emberdoor-business` enabled, the skills of this plugin start only on work that a person accepted: `/emberdoor-business:open-engagement`
writes down who asked, what for and until when. Without it they go on, and say in one line that the work is not tied to an engagement.

## Keep the journal

```text title="Claude Code prompt"
/emberdoor-accounting:keep-journal invoices/2026-01
```

The skill copies facts from your documents into registers, in JSON or in a spreadsheet saved as CSV:

| Register | What it holds |
|---|---|
| `chart-of-accounts` | the accounts, each an asset, a liability, equity, income or an expense |
| `accounting-periods` | the first and the last day of each period |
| `journal` | one row for each line of an entry: day, account, debit or credit, document, people |
| `journal-seals` | which entries and periods are final. The script writes it, you do not; no gate stops an edit |

Choose the currency once, in `.emberdoor/config.json`:

```json title=".emberdoor/config.json"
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

The name must be the one of a person: the name of an agent is refused. From then on the check names any sealed entry that
was edited or deleted, as long as its seal is there. A mistake is corrected by a new entry of kind
`correction` that names the wrong one, dated in an open period.

Each seal contains the one before it. Send the last one to your accountant: with `--kept-seal`, the check shows whether
somebody took seals out, or wrote them again, after that day. Without a copy kept elsewhere nothing shows it: take out
the last seal of a closed period, and the period looks open again. The name on a seal is the one typed with the
command. It is not a signature.

## Close a period

```text title="Claude Code prompt"
/emberdoor-accounting:close-period 2026-01
```

The order is fixed. The check stops after the journal if that does not hold, then reports the rest together:

1. the journal check answers 0, and every entry up to the last day is sealed;
2. the earlier periods are closed, and this one is over;
3. the `trial-balance` you copied from the accounting program agrees with the journal, account by account;
4. every asset, liability and equity account with entries has a row in `account-reconciliations`: a statement from outside
   the books, the balance of the last day, and a difference no larger than the one **you** accept;
5. a person, by name, closes the period.

There is no command that opens it again. An entry added later with a day inside it is found as long as the last seal is still
there, or a copy of it was kept somewhere else and is given with `--kept-seal`. A clean close also prints the day it used
and each difference you accepted.

For a bank account, `reconcile-account` compares the export with the journal line by line:

```bash
node scripts/match-statement.mjs 2026-01 --account 1000 --file bank/january.csv --root /path/to/project
```

It lists what is only on the statement and what is only in the journal. Two payments that could be either are shown, not chosen. How your bank
writes days and amounts, the currency of the account, and how many days may pass between the two, is yours to say in `accounting.statements`.
An export that names another currency than the books answers 2: nothing is converted, and nothing is paired. The
message says where that currency stands and which setting to add when it is about something else, such as the original currency
of a card payment: `currencyColumn`, `ignoreColumns` or `ignoreOutsideTable`. When the export does not show its currency on the amounts
or in a column about it, every run prints a note: the amounts are taken to be in the one you declared. A mark of another currency
that a setting leaves out is named at every run, with its place.

`check-close.mjs 2026-01 --workpaper` keeps the close file: the figures, and the fingerprint of every file they come from. If one of them
changes, `close-file-check.mjs 2026-01` exits 1, and so does the check of whatever was drawn from it.

## Planned invoices

The register `invoice-intents` holds the invoices you mean to send, with the columns no country has to define. A tax rate
is accepted only with the official table or the letter it was copied from. `check-invoice-intents.mjs` adds net and tax,
and finds two rows with the same issuer, series, number and rate, also when the series or the rate was left out.
An intent is not an invoice: nothing is issued.

For what the EU, Italy, the United Kingdom and the United States add, see [Prepare invoices and tax facts](/en/how-to/prepare-invoices-and-tax-facts/).
For any other country the answer is "not covered" with exit 2 and the questions for an adviser there. The rules of a neighbour are never
used instead.

## A draft for the accountant

Three optional checks, each with its own register:

| Script | Register | It names |
|---|---|---|
| `close-checklist-check.mjs <period>` | `close-checklist` | a step still open before one that is done |
| `statements-tie-check.mjs <period>` | `statement-lines` | an account on no line of the draft, or a line that is not the sum of its accounts |
| `policy-pointer-check.mjs` | `accounting-policies` | an accounting choice with no paragraph or source, or more than 25 words quoted from a standard |

`draft-statements` puts the second together with the close file and keeps the draft, with the notice that it is not a review or a
compilation report. Without a close file it stops. `record-accounting-policy` writes a choice in the register and as a decision record.

Choose the difference you accept in `accounting.tolerances.statements`; without it the draft is not measured. You or your
accountant choose the layout.

## Never

It never issues financial statements, an accountant's report or an invoice. It never calls the books correct or audited, and it
never closes a period that a person has not told it to close.

## The three results

| Exit | Meaning |
|---|---|
| `0` | every rule holds; read the closing sentences, which say what was compared and what this does not prove |
| `1` | findings, each with its entry or account |
| `2` | could not measure: a register is missing, has a strange name or is [over a limit](#limits), or nobody chose the currency or the accepted difference |

When a run has both findings and something it could not measure, it exits 2 and the findings are still printed.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `close-controller` | `sonnet` | `medium` | 40 | all tools |  |
| `ledger-preparer` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `close-controller` | Use to close a month, quarter or year in order: journal, trial balance, then each account against its statement, stopping at the first failed check. Do not use to record entries (ledger-preparer) or to produce financial statements. | `handoff.v2` → `.emberdoor/blackboard/<wave>/close-controller.json` |
| `ledger-preparer` | Use when invoices, receipts, bank lines or an accounting export must become journal entries that balance and point to their document. Do not use to close a period (close-controller), for tax questions (tax-position-analyst), or to plan cash (treasury-analyst). | `handoff.v2` → `.emberdoor/blackboard/<wave>/ledger-preparer.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `close-period` | `/emberdoor-accounting:close-period <period, for example 2026-01>` | `/emberdoor-accounting:close-period 2026-01` |
| `keep-journal` | `/emberdoor-accounting:keep-journal [folder of documents, or an export]` | `/emberdoor-accounting:keep-journal invoices/2026-01` |

| Skill | Use it when | Input → output |
|---|---|---|
| `close-period` | Use when someone asks "close January", "is the month ready for the accountant", "reconcile the bank", or "why does the trial balance differ". Every sum is made by a tested script, never by the model. | journal + trial-balance + account-reconciliations registers -> a closed period in journal-seals |
| `keep-journal` | Use when someone asks "record these invoices", "check my bookkeeping before I send it to the accountant", "why does this not balance", "correct this entry", or hands over a pile of receipts. Every sum is made by a tested script, never by the model. | documents or an export -> journal + chart-of-accounts + accounting-periods registers |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `close-period` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `keep-journal` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- A clean check says the figures agree with each other. It does not say an entry is right, complete or allowed.
- Four tax lists ship with the plugin: EU, Italy, United Kingdom and United States. No tax rate does, and no US state is covered.
- Each list carries the day by which somebody must read it again. After that day it is not used: every check that needs it, the
  invoice checks included, exits `2` and names the list and the day. Nothing is said about your invoices until the list is compared
  with its sources again, or a newer version of the plugin brings one.
- The maintainer reports that an Italian commercialista read the four lists on 31 December 2026.
  Corrections made after that reading were not reread. The reading is not a legal or tax opinion and does not cover your own case.
  For the United Kingdom and the United States, note that the reader is qualified in Italy.
- One journal, one currency. Amounts are read as `1234.50`; an export that writes `1.234,50` has to be prepared first.
- The balance of an account is the sum of all its lines, so the journal must start from an opening entry.
- `match-statement.mjs` pairs the lines of a bank export with entries, and lists those that it cannot pair. You write the open items yourself.
- A business of one person needs somebody else, for example the accountant, for the entries that follow no document.
- A register over one of these limits is not judged, and the answer is `2`: 16 MiB for CSV and 64 MiB for JSON; 10,000
  characters in a value; 100 columns in a row or fields in an object; 200,000 rows; 2,500,000 cells; 12 points in the
  column names of a CSV, as in `document.path`; 20 levels in JSON. Of many findings the first 1,000 are listed, and the rest
  is counted.
- A document with a `sha256` is read again for each row that names it, so many rows on one large file take longer.
- A register that is a link is read where the link leads, also outside the project.
- The files name people and hold amounts and bank balances. Keep them out of git unless you decide otherwise.
  `scripts/ignore-lines.mjs` prints the lines, which cover every register; the documents themselves, exports and the page for
  the accountant are not covered, because only you know where they lie. See
  [Files that name people](/en/reference/registers/#files-that-name-people).
