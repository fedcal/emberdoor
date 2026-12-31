---
name: reconcile-account
description: Compare one account of the journal with the export of its bank, line by line, and list what is left on each side with its day, amount and text. Use when someone asks "why does the bank balance differ", "which payments are not booked yet", or before a month is closed. Two payments that could be either are shown, never chosen. Every sum is made by a tested script, never by the model.
user-invocable: true
argument-hint: "<period> <account> <export.csv>"
model: sonnet
effort: medium
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
metadata:
  emberdoor.vertical: accounting
  emberdoor.io: "bank export + journal register -> workpaper.v1"
license: Apache-2.0
---

# Reconcile an account

You read how the bank writes, the script finds the pairs, a person explains what is left. Never add, subtract or round an
amount yourself.

**First: is this work agreed?** Run the check `engagement ready accounting` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## 1. How this bank writes

Open the export with the person and copy its headings exactly. Keep the answers in the `config.json` of the state folder, under
`accounting.statements`, by the code of the account:

```json
{ "accounting": { "statements": { "1000": {
  "dateColumn": "Data", "amountColumn": "Importo", "textColumn": "Descrizione",
  "dateFormat": "DD/MM/YYYY", "decimal": ",", "currency": "EUR", "matchDays": 3
} } } }
```

- Two columns for money in and money out: `inColumn` and `outColumn` in the place of `amountColumn`.
- `03/04/2026` fits two formats and `1.234` two amounts. If the file does not settle it, ask.
- `currency` is the one of the account. Ask; do not take it from the books. An account in another currency than the books, or an
  export that names another one, answers 2: nothing is converted. The message says where the mark stands and which key settles it: `currencyColumn` (the column
  that holds the currency of each line), `ignoreColumns` (such as the original currency of a card payment) or `ignoreOutsideTable`.
  Ask the person before you add one. When the export does not say its currency, every run prints a
  note: show it to the person.
- `matchDays` is how many days may pass between an entry and its bank line. The person chooses. Never propose a figure, and never raise
  it to make a line find a partner.

The export and the documents name other people. Before anything is written, run
`node "${CLAUDE_PLUGIN_ROOT}/scripts/ignore-lines.mjs"`, then the `git check-ignore` line it prints, with the export added at the end. If a path does not
come back, say so and offer the lines.

## 2. Compare

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/match-statement.mjs" 2026-01 --account 1000 --file bank/january.csv
```

| Result | Meaning | Do |
|---|---|---|
| 0 | every line was compared; what is left is listed | go on, also when something is left |
| 1 | the journal has findings | `/emberdoor-accounting:keep-journal` first |
| 2 | could not measure | ask the question it prints |

## 3. What is left

For each line ask the person, and look for the document. Never write an entry to make a line go away.

| Left | It can be |
|---|---|
| on the statement only | a fee, a receipt nobody booked, a payment nobody knows: that one first |
| in the journal only | a payment still on its way, or an entry that is wrong or double |
| "may be" more than one | the reference on the bank line decides, or the person does |

A missing entry is written with `/emberdoor-accounting:keep-journal`, from its document. Then compare again.

## 4. Keep it

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/match-statement.mjs" 2026-01 --account 1000 --file bank/january.csv --workpaper --by "<who prepares it>"
```

The document it names is the list of open items that `account-reconciliations` asks for in `openItemsList`. Its last line is the
difference those lines make. If items of an earlier month are still open, they are not in it: add their list.

## Done when

- [ ] `match-statement.mjs` answered 0 in this session, or what stopped it is stated.
- [ ] Each line that is left has an explanation with a name, or is reported as not explained.
- [ ] Nothing says that the account is right: `check-close.mjs` compares the balance.
