---
name: grant-cost-statement
description: Prepare the statement of costs of one reporting period of a funded project: each cost with its entry in the ledger, its document and its category in the call, and the hours by project. Use when a report to a funder is due, when someone asks "what can we claim for this quarter", or before an audit of a grant. Keeps the result as a workpaper and gathers the files behind it. Every sum is made by a tested script. Never submits anything.
user-invocable: true
argument-hint: "<first day> <last day>"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: economics
  emberdoor.io: "grant-call-rules + grant-costs + grant-timesheets + journal registers -> workpaper.v1 + evidence pack"
license: Apache-2.0
---

# Statement of costs for a funder

**Whether a cost is accepted is for the funder.** You show that it is in the books, in a category of the call, once, with its
document. Never add, convert or round an amount yourself.

Timesheets name people. Before the first row is written, run
`git check-ignore .emberdoor/registers/grant-timesheets.json .emberdoor/economics/papers`. If a path is not printed, say so and ask
whether to add it to `.gitignore`.

## 1. The records

Ask for the first and the last day of the period, as the agreement gives them. Then fill, with
`emberdoor.mjs register show <id>`:

1. `grant-call-rules`: the categories the agreement pays for, with its words and its page.
2. `grant-timesheets`: one row for each person and day, approved by somebody else. Copy what was recorded then. Never write hours for
   days nobody recorded: a gap stays a gap, and the person decides what to tell the funder.
3. `grant-costs`: each cost with its entry number in the journal and its document.

## 2. Three checks

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/call-rules-check.mjs"
node "${CLAUDE_PLUGIN_ROOT}/scripts/timesheet-check.mjs"
node "${CLAUDE_PLUGIN_ROOT}/scripts/cost-statement-check.mjs"
```

All three must answer 0. After a 1, correct the record with the person, from the document; never move a cost to another category to make
it fit. After a 2, ask the question that is printed.

## 3. Keep the statement

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/cost-statement-check.mjs" --workpaper --from 2026-01-01 --to 2026-03-31 \
  --by "<who prepares it>" --engagement <id>
```

It checks the costs and the hours of the period once more, and writes nothing unless both are clean. `--engagement` is the id of the
agreed work; without it no evidence pack can be made. A statement is for one call: with costs of
several in the period it answers 2 until `--call <name>` says which. The timesheets give it hours and no names, and the description of
each cost is copied as it is written: before it goes out, look for names there. Costs dated outside the period are left out, and it
says how many.

## 4. The files behind it

With the scripts of `emberdoor-core`:

```bash
node <emberdoor-core>/scripts/evidence-pack.mjs --engagement <id> --out <new folder>
```

It copies the files the kept workpapers of that engagement name, with the fingerprint of each. The folder holds invoices and
timesheets: the person decides where it goes.

## 5. Hand over

Say the total, what was left out, and what the funder must still be asked. Tell the person that submitting on the portal is theirs to do.
If a tool of this session could submit, do not call it.

## Done when

- [ ] The three checks answered 0 in this session, or what stopped them is stated.
- [ ] The workpaper covers the days of the agreement, and what was left out is named.
- [ ] Nothing was submitted, and nothing says that a cost is accepted.
