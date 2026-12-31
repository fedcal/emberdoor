---
name: close-period
description: Close a month, a quarter or a year in order: the journal balances, the trial balance ties out account by account, and every open account with entries is compared with a statement. Then a person closes the period, and a later entry is found as long as the last seal is kept somewhere else. Use when someone asks "close January", "is the month ready for the accountant", "reconcile the bank", or "why does the trial balance differ". Every sum is made by a tested script, never by the model.
user-invocable: true
argument-hint: "<period, for example 2026-01>"
model: sonnet
effort: medium
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
metadata:
  emberdoor.vertical: accounting
  emberdoor.io: "journal + trial-balance + account-reconciliations registers -> a closed period in journal-seals"
license: Apache-2.0
---

# Close a period

**A preparation for your accountant.** A closed period here means that its figures agree with each other and that a
later change is found, as long as the last seal is kept somewhere else. It does not mean the accounts are correct, and nothing is filed. Never add, subtract or
round an amount yourself.

**First: is this work agreed?** Run the check `engagement ready accounting` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## When not to use it

- Entries are still missing: `/emberdoor-accounting:keep-journal` first.
- A financial statement or a tax return is wanted. The closed period is what the professional starts from.

## 1. The journal

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-journal.mjs"
```

Anything but 0: stop and go back to `/emberdoor-accounting:keep-journal`. Entries that are not sealed yet are sealed there,
after the person has read them. If the person has the last seal from the time before, add `--kept-seal <it>`.

The next two registers hold bank balances and names. Before the first row is written, run
`node "${CLAUDE_PLUGIN_ROOT}/scripts/ignore-lines.mjs"`, then the `git check-ignore` line it prints. If a path does not
come back, say so and offer the lines. Never edit the ignore file unasked.

## 2. The trial balance

Ask for the trial balance of the accounting program on the last day of the period, and copy it row by row:
`emberdoor.mjs register show trial-balance`. The **balance** of each account, not its two totals. With no accounting
program there is nothing to compare with: say so, and the check answers 2. Never fill this register from the
journal, because then it proves nothing.

## 3. The reconciliations

`emberdoor.mjs register show account-reconciliations`. One row for each asset, liability and equity account with entries.

1. The statement comes from outside the books: the bank, a supplier, the loan plan, the list of assets, the deed.
2. The balance is the one of the last day of the period. What you own has no sign; what you owe, and capital, has a minus.
3. A difference you can explain goes in `openItems`, with the list of items in `openItemsList`. One you cannot
   explain stays a finding.
4. For a bank account, `/emberdoor-accounting:reconcile-account` compares the export line by line and writes the list.
5. Ask which unexplained difference the person accepts, and keep it as `accounting.tolerances.reconciliation` in
   the `config.json` of the state folder. Never propose a figure.

## 4. Check

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-close.mjs" 2026-01
```

It stops after the journal when that does not answer 0, then reports the trial balance and the reconciliations together.

| Result | Meaning | Do |
|---|---|---|
| 0 | ready to close | show the result, with the day it used and each difference that was accepted, and ask the person whether to close |
| 1 | findings, each with its account or entry | look for the missing or double entry with the person; never raise the accepted difference to pass |
| 2 | could not measure | ask the question it prints; the period stays open |

When it answers 0, keep the close file:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-close.mjs" 2026-01 --workpaper --by "<who prepares it>"
```

It names the files the close rests on, with their fingerprints. `close-file-check.mjs 2026-01` says later whether one of them changed, and
a draft of the statements is not made without it. After a change, check again and keep a new one: the first is not written over.

## 5. Close

Only when the person says so, and with their name:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/seal-journal.mjs" close 2026-01 --by "<the person>"
```

No command opens it again, but nothing prevents an edit of the files: no gate protects `journal-seals.json`. What is found
later is a correction in the next open period. Tell the person to send the printed seal to the accountant: without a copy
kept somewhere else, a seal that was taken out is not noticed.

## Three optional checks around the close

- `scripts/close-checklist-check.mjs <period>`: with the register `close-checklist` filled, names an open step before a done one.
- `scripts/statements-tie-check.mjs <period>`: compares a draft of the statements (`statement-lines`) with the trial balance.
  The person or the accountant gives the layout. You never write statements of your own.
- `scripts/policy-pointer-check.mjs`: each accounting choice in `accounting-policies` points to a paragraph read on a day.
  Never copy the text of a standard.

## 6. The page for the accountant

Write it where the person wants it: the period, the result of the check copied as printed, the differences explained and
the questions still open. Then:

```bash
emberdoor.mjs notice stamp close-2026-01.md --acts review-or-compilation-report
emberdoor.mjs notice check close-2026-01.md --acts review-or-compilation-report
```

The person sends the page; you do not.

## Done when

- [ ] `check-close.mjs` answered 0 in this session, or what stopped it is stated.
- [ ] The close file was written, or what stopped it is stated.
- [ ] A person, by name, decided to close.
- [ ] Every reconciliation names a statement from outside the books.
- [ ] No sentence says that the accounts are correct or that a tax is due.
