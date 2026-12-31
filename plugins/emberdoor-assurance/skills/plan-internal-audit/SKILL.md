---
name: plan-internal-audit
description: List every part of a business that can be examined, rate how much each matters, and plan who examines what, against what and by when, with a person's reason for every part left out. Use for a yearly internal audit plan, when someone asks "what should we check first", or when a planned examination is late. Not for testing one control (test-controls), for the documents an examiner asked for (prepare-audit-file) or for a review of code (emberdoor-core audit sweep).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[year]"
user-invocable: true
model: opus
effort: high
metadata:
  emberdoor.vertical: assurance
  emberdoor.io: "the owner's answers + project files -> .emberdoor/registers/audit-units.json, checked"
license: Apache-2.0
---

# Plan the internal audit

A plan is a list of everything that could be examined, with a decision on each. What is left out needs a
reason and a name, the same as what is in.

**First: is this work agreed?** Run the check `engagement ready assurance` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## List the units

1. Run `emberdoor.mjs register show audit-units` to read the fields and the rules.
2. Build the list from what exists: how money comes in and goes out, how people are hired and paid, each
   system that holds customer data, each supplier the business depends on, each site. Look at the other
   registers this project keeps (`emberdoor.mjs register list` marks them) and at the repository.
3. Show the list to the person and ask what is missing. Do not start rating before they answer. With no
   list, stop: a plan over an unknown whole says nothing.

## Rate and plan

- `riskRating` comes with `ratingReason`, and the reason is a fact: how much money, how many people can
  do it alone, what went wrong before, how long since anyone looked. "Important" is not a reason.
- `examinedBefore` is `false` unless someone independent examined it and you have seen the report or its
  date. A self-check does not count.
- `examiner` is never the owner of the unit. In a business of one person nobody inside can examine:
  propose an outside person, or leave the unit out with that reason.
- `criterion` is what the unit is held against: the business's own policy, a contract, a control list.
  If nothing is written down, the first job is to write it, and the examination waits.
- The person decides what is planned and what is not. `decidedBy` is their name.

Propose the units rated `high` and never examined first. How many fit in a year depends on the hours the
examiners have: ask, and do not fill the calendar without that number.

## Check

```bash
emberdoor.mjs register check audit-units
```

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it
does not know `register`, `emberdoor-core` is too old: say so and stop, because nothing was checked.

| Result | Do this |
|---|---|
| 0 | Show the plan in date order, then the units left out with their reasons. |
| 1 | Complete the row with the person. `examination-overdue`: record the examination, or ask for a new day and write why in `notes`. |
| 2 | Say what is missing. There is no plan yet. |

Close with the boundary sentence.

## What this does not do

- It does not examine anything, and does not say how often a rule requires an examination.
- It keeps no second programme: if the project already has an audit programme, use its units and dates.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/audit-units.*`. Never edit their ignore file unasked.
