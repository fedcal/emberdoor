---
name: test-controls
description: Test whether a control really ran over a period, and record it so that a second person can repeat the test - the full list of cases, the cases a person chose, what each one showed, and every exception. Use when someone asks "does this approval really happen", "test our controls", or before an examiner tests them. The person chooses the sample; this skill never picks or sizes one. Not for collecting requested documents (prepare-audit-file), for deciding what to examine (plan-internal-audit) or for testing software (emberdoor-quality test-plan).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[control]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: assurance
  emberdoor.io: "one control + its records -> .emberdoor/registers/control-tests.json, checked"
license: Apache-2.0
---

# Test a control and record the test

One row is one test of one control over one period. Someone who was not there must be able to repeat it.

**First: is this work agreed?** Run the check `engagement ready assurance` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## Before testing

1. Run `emberdoor.mjs register show control-tests` to read the fields and the rules.
2. Ask: which control, in whose words, who runs it, and who answers for this test as `tester`. The tester
   and the owner must be two people. If there is only one person in the business, say that the test
   cannot be independent and stop: do not write a second name to pass the rule.
3. Ask which period. Then get the **whole** list of times the control should have run in it, from the
   system that holds it: an export, a log, `git log` for a review rule. Count it with a command and
   record that file or command as `populationSource`. A list that somebody already filtered is not the population.

## The sample is a person's choice

Show the person the number and the shape of the population. They decide how many cases and which ones.
Write their words in `selection` and their name in `sampleChosenBy`. If they ask you to choose, say that
this skill does not: how many cases are enough is a judgement the examiner is answerable for.

## Look at each case

Write a working file, for example `audit/<control>-cases.csv`, with one line for each chosen case: which
one, the record you opened, what the control asks for, what you saw. Then fill the row:

- `exception`: at least one case did not follow the control. Say which in `detail`. A late approval
  is an exception; so is a record you cannot find.
- `no-exception`: every chosen case followed it. This speaks of those cases only.
- `not-determined`: you could not finish. Say why in `detail`. Use it whenever you did not see the record.

Do not drop a case and take another because its record is missing.

## Check

```bash
emberdoor.mjs register check control-tests
```

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it
does not know `register`, `emberdoor-core` is too old: say so and stop, because nothing was checked.

| Result | Do this |
|---|---|
| 0 | Give, for each control, the cases looked at out of the population, and the exceptions. |
| 1 | Complete the row with the tester. `tester-owns-the-control` needs another person, not another spelling. |
| 2 | Say what is missing. Nothing was tested. |

Close with the boundary sentence and the notice the command prints. Give each exception to the owner of
the control; whether it is serious is for them and the examiner to say.

## What this does not do

- It does not say that a control works, or that the business can rely on it.
- It does not correct the exceptions it finds.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/control-tests.*`. Never edit their ignore file unasked.
