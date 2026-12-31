---
name: keep-contracts
description: Records signed contracts with term, renewal and last day to give notice. Use for what renews soon, or if we can still cancel. Not to read a draft (review-contract) or for suppliers (keep-vendors).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[contract file] [--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: compliance
  emberdoor.io: "signed contracts -> contracts.json and rows of obligations.json, checked"
license: Apache-2.0
---

# Keep the contract register

> **Not legal advice.** This copies dates and names out of a text and counts days. What a clause means, and
> whether a notice is good, is for a lawyer.

`--check` runs only the last section.

## What it covers and when to use it

Record each contract with its term, renewal, last day to give notice, governing law and owner, and report the ones whose notice date passed or is close with no decision. Use when a contract is signed, when someone asks "what renews soon", "can we still cancel this" or "which law applies", and once a month as a sweep. It gives no notice, signs nothing and does not say what a clause means. Not for reading a draft against your positions (review-contract), for suppliers' data and prices (emberdoor-procurement keep-vendors), or for company filings (entity-register). Not legal advice.

## One row for each contract

1. `emberdoor.mjs register show contracts` prints the fields. For a new register, `register example contracts`
   prints the shape: replace the example row.
2. Read the signed text, not a draft or a summary. Copy the parties, the first and last day, what happens at
   the end, and the law it names. A detail you do not find stays empty; for the law write "not stated".
3. `noticeBy` is the day a person answers for. Show the clause and your count ("ninety days before 31 December
   is 2 October"), say whether the text counts calendar days, working days or the day of receipt, and ask the
   owner to confirm the day. Write the clause in `noticeClause`. If the clause is unclear, leave the day empty: the
   check then names the row, and the question goes to a lawyer.
4. Each dated duty in the text (a report, a payment, an audit) is one row of `obligations`, with this contract as
   its source. Put the ids in `obligations`. Do not start a second calendar.
5. `decision`, `decidedBy` and `decidedOn` come from the owner. Never fill them from a message you interpret. Copy the
   notice day it answers into `decisionFor`: when the contract renews and `noticeBy` moves, the old decision is reported
   instead of hiding the new day.

If `legal.noticeWindowDays` is not set in `.emberdoor/config.json`, ask how many days ahead the owner wants to hear
about a contract with no decision. Do not propose a number as if it were a rule.

## Check

```bash
emberdoor.mjs register check contracts
emberdoor.mjs register check obligations
```

| Result | Do this |
|---|---|
| 0 | say how many contracts were read and the nearest notice day |
| 1 | `notice-passed` goes to the owner and a lawyer today; `notice-near` asks the owner for a decision; name every other row |
| 2 | say what could not be read or was never chosen. It is not a pass, even with no findings |

Close with the boundary sentence and the notice the command prints.

## What this does not do

- It does not send a notice, sign, or renew. Prepare the facts for the person who does.
- It does not say that a contract is valid, that a term can be enforced, or that a late notice still works.
- It sees only the contracts somebody recorded. Compare with the payments of the last year and name what is missing.

## Names of people

These rows name people and the other party, so the file stays out of git unless the user decides otherwise. Say so
before writing it, and give them the line for their ignore file: `.emberdoor/registers/contracts.*`. Never edit their
ignore file unasked.
