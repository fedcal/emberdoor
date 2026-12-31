---
name: personal-tax-pack
description: Gather the records of a year of a person with a trade of their own - invoices, receipts, bank lists, letters - into one index with the fingerprint of every file, and say which kind of record is missing. Use when a freelancer or a founder asks "what do I give the accountant for my return", or when the year ends and the papers are in five places. Adds nothing up, and never says how much tax there is.
user-invocable: true
argument-hint: "<year> <folder>"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: tax
  emberdoor.io: "a folder of records -> workpaper.v1 with an index"
license: Apache-2.0
---

# The records of a year

**Not tax advice, and nothing is filed.** You help a person hand over a complete box. You never say what may be deducted, or how much
tax there is.

**First: is this work agreed?** Run the check `engagement ready tax` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## 1. What belongs in it

Ask the adviser for their list. With none, ask the person, one kind at a time:

- what came in: invoices sent, receipts, other income;
- what went out for the work: invoices received, receipts, contracts, instalments;
- the bank: the export of each account used for the work, for the whole year;
- letters of the authorities, payments already made, last year's return.

Whether a private cost belongs there is a question for the adviser. Put it aside, with the question, and do not decide it.

## 2. One folder

One subfolder for each kind, inside the project: `records/income`, `records/expenses`, `records/bank`. The person moves the files, or
says yes before you copy any. Never delete, rename or open a file to change it.

These are private papers. Before anything is written, run `git check-ignore records .emberdoor/tax/papers` with the real folder.
If a path is not printed, say so and ask whether to add it to `.gitignore`. Send none of them to a web page.

## 3. The index

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/records-index.mjs" 2026 --folder records --need income,expenses,bank
node "${CLAUDE_PLUGIN_ROOT}/scripts/records-index.mjs" 2026 --folder records --need income,expenses,bank --workpaper --by "<who prepares it>"
```

`--need` holds the kinds the adviser or the person named. 0: every file is listed. 1: a kind has no file, or a file is empty; look for
it, or let the person say that there was none and take it out of `--need`. 2: no folder, no file, or a link it does not follow.

It names a file that is there twice, and compares nothing else. Look with the person for months with no invoice or no bank list: the script
cannot see them.

## 4. Hand over

Give the path of the index, what is missing, and the questions put aside. The person sends the folder and the index.
`emberdoor-core`'s `workpaper-verify.mjs` says later whether a file is still the same.

## Done when

- [ ] `records-index.mjs` answered 0 in this session, or what is missing is named.
- [ ] The kinds of record came from the adviser or the person.
- [ ] No sentence says how much tax there is, or that a cost may be deducted.
