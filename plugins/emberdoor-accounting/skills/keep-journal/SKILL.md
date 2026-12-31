---
name: keep-journal
description: Turn invoices, receipts, bank lines or an export of the accounting program into a double-entry journal and check it to the last cent. Every entry balances, points to its document and lies in an open period, and a mistake is corrected by a new entry, never by an edit. Use when someone asks "record these invoices", "check my bookkeeping before I send it to the accountant", "why does this not balance", "correct this entry", or hands over a pile of receipts. Every sum is made by a tested script, never by the model.
user-invocable: true
argument-hint: "[folder of documents, or an export]"
model: sonnet
effort: medium
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
metadata:
  emberdoor.vertical: accounting
  emberdoor.io: "documents or an export -> journal + chart-of-accounts + accounting-periods registers"
license: Apache-2.0
---

# Keep the journal

**A preparation for your accountant, not the books of record.** You copy facts from documents into rows; a
script does the sums; a person answers for each entry. Never add, subtract, round or convert an amount
yourself, and never say that an entry is right, that a tax is due or that a cost can be deducted.

**First: is this work agreed?** Run the check `engagement ready accounting` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## When not to use it

- The month is recorded and must be closed: `/emberdoor-accounting:close-period`.
- What is due and when, or how something is taxed: a question for the tax adviser.
- How long the money lasts: a cash forecast, not a journal.

## 1. Ask

1. **The currency** of the journal and how many decimals it has. Keep them as `accounting.currency` and
   `accounting.decimals` in the `config.json` of the state folder (`.emberdoor/`; an older project keeps its own). One journal holds one currency.
2. **The chart of accounts.** Take the one the accountant or the accounting program uses. If there is none,
   ask the accountant for it; do not invent one.
3. **Who answers** for the entries, by name, and who is the second person for those that follow no document.
4. **Where the journal starts.** A company that already has a history starts with an entry of kind `opening`,
   copied from the last balance the accountant gave.

These files hold names, amounts and bank balances. Before writing, run
`node "${CLAUDE_PLUGIN_ROOT}/scripts/ignore-lines.mjs"`: it prints the lines for the ignore file, which cover every register
under each name of the state folder, and a `git check-ignore` line. Run that one too. If a path does not come back, say so
and offer the lines. They leave out the folder of the documents, exports and the page for the accountant: ask where those
lie and offer a line for each. Never edit the ignore file unasked, and send none of this to a web page.

## 2. Record

```bash
emberdoor.mjs register show chart-of-accounts
emberdoor.mjs register show accounting-periods
emberdoor.mjs register show journal
emberdoor.mjs register example journal --csv     # a starting file; replace every example row
```

- One row is one line of an entry. The lines of one entry share `entry`, the date, the kind, the document and the people.
- An amount is copied from the document as text, with a point before the decimals: `1234.50`. When a document
  writes `1.234,50`, write `1234.50` and show the person both.
- `document` is the file itself. Prefer `{ "path", "sha256" }` in JSON, or the columns `document.path` and
  `document.sha256`: then a replaced file is found too.
- You cannot read an amount, or do not know the account? Leave the entry out and list it as a question. An
  account called "other" that hides a doubt is worse than a gap.
- An export: rename its columns to the names of the register and remove the others. If it has one amount with
  a sign, ask which sign is debit.
- A document in another currency: ask the person which amount was booked and which document shows the rate.

## 3. Check

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-journal.mjs"
```

| Result | Meaning | Do |
|---|---|---|
| 0 | every entry balances, and what has a seal is as it was sealed | say how many entries, how many have no seal, and the sentences and the notice it prints |
| 1 | findings, each with its entry | go back to the document with the person; never change an amount to make it balance |
| 2 | could not measure | ask the question it prints; never call the journal clean |

## 4. Make it final

When the person has read the entries, and says so, seal them:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/seal-journal.mjs" entries --by "<the person>"
```

Ask first, each time, and use the name the person gives. The name of an agent is refused. The command prints the last seal: the person sends it
to the accountant, because only a copy kept elsewhere shows that the seals themselves were written again.

## 5. Correct

A sealed entry is never edited or deleted. To correct it:

1. Write a new entry of kind `correction`, with `corrects` naming the wrong one, its own document (the right
   invoice, or a signed note that says what was wrong) and a second person in `approvedBy`.
2. Date it in an open period. If the wrong entry lies in a closed one, the correction still goes in the open one.
3. Check again. Which accounts it moves is a question for the accountant when you are not sure.

If the check says `sealed-entry-changed`, put the entry back as it was. Never seal again to silence it, and never
edit `journal-seals.json`. No gate protects that file: only a last seal kept somewhere else, given back with `--kept-seal`,
shows that seals were taken out or written again.

## Planned invoices

`emberdoor.mjs register show invoice-intents` describes the file for invoices still to be issued. No tax rate ships
with this plugin: `taxRate` needs the official table or the adviser's letter, read today. Then
`node "${CLAUDE_PLUGIN_ROOT}/scripts/check-invoice-intents.mjs"`. An intent is not an invoice, and nothing is issued.

For a seller in the European Union, `check-invoice-rules.mjs --jurisdiction eu` also compares each row with what the VAT
Directive lists. It needs `circumstances`: ask who owes the tax and whether the sale is special, and never fill it from
the amounts. Exit 2 means a question is open. Pass the question on; do not answer it.
For a seller in Italy use `--jurisdiction it`; it also says which FatturaPA schema is valid on the day. With the register
`invoice-statuses` filled, `check-invoice-statuses.mjs` finds a program that calls an invoice issued too early.
For a business registered for VAT in the United Kingdom, describe in `records-chain` how a figure travels to the return,
and run `check-records-chain.mjs --jurisdiction uk`: it names every step that somebody types or pastes.
For a seller into the United States, collect in `sales-tax-nexus` what each state's statute says and what was sold there,
and run `check-nexus-facts.mjs --jurisdiction us`. No state is covered: read the statute, never fill it from memory.

## Done when

- [ ] `check-journal.mjs` was run after the last change, and its result is stated.
- [ ] Every entry has a document that exists in the project.
- [ ] What was left out is listed, with one question each.
- [ ] No figure in your answer was computed by you.
