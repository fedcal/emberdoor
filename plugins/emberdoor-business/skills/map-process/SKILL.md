---
name: map-process
description: Maps recurring work step by step, with who does it and minutes of work and of waiting. Use when a task stalls or before automating it. Not to write the runbook (runbook).
argument-hint: "\"<process>\" | <process-id> [--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "a recurring task as people describe it -> processes and process-steps, checked"
license: Apache-2.0
---

# Map a recurring process

Two registers in `.emberdoor/registers/` hold the map:

| Register | One row is |
|---|---|
| `processes` | one piece of recurring work: what starts it, what it ends with, who answers for it |
| `process-steps` | one step: who does it, what it leaves behind, how long it takes and waits, what is lost |

Map one process at a time. `--check` runs step 5 only and writes nothing.

## What it covers and when to use it

Map one piece of recurring work step by step - who does it, what each step leaves behind, minutes of work and minutes of waiting, each marked measured or estimated - name the waste in it, and say whether it needs a runbook. Use when a recurring task stalls, takes longer than anyone can explain, depends on one person's memory, or before automating it. Not for writing the runbook itself (emberdoor-core runbook), measuring a delivery board (emberdoor-pmo flow-analyst), or designing agent roles (design-role-fleet).

## 1. Learn the fields

```bash
emberdoor.mjs register show processes
emberdoor.mjs register show process-steps
```

If a file is missing, start it from `emberdoor.mjs register example <id>` and replace every example row.

## 2. Ask about the last time, not about the rule

Ask the person who does the work:

1. When did it last run, and what started it?
2. What did you do first? What did you have in hand when that was done? Then what?
3. Where did it wait, for whom, and for how long?
4. What did you type or check a second time?
5. Who answers for the whole of it, by name? `owner` is a person. For `actor`, in the steps, a role is
   enough: do not collect names you do not need.
6. If `business.processRunbookAbove` is not set in `.emberdoor/config.json`: above how many times a month
   do you want a process to be written down? The person sets this number.

Map what happened last time. What should have happened goes in `notes`.

## 3. Write the steps

- A step starts with a verb and leaves an `output`. If you cannot name one, ask. The step may be
  needless, and that is a finding worth having.
- `touchMinutes` is work. `waitMinutes` is the time the work lay still before the step began.
- `timeBasis` is `measured` only when a record shows it (a tracker export, a log, two dated files), and
  `timeEvidence` points at that record. A person's memory is `estimated`. Never upgrade one to the other.
- `runbook` is the path of a file that exists. An Emberdoor runbook in `.emberdoor/runbooks/` counts.

## 4. Name the waste

Each step has one `waste`, and `wasteNote` says what shows it: `waiting`, `rework`, `typed-twice`,
`needless-step`, `needless-hand-off`, `needed-wait` for a wait with a purpose, or `none`. When a step
has two, record the one that costs more minutes and put the other in `notes`.

Mark a step `automation: "candidate"` only with an `estimate` file beside it.
`emberdoor-economics:estimate-project` makes one. Removing a step comes before automating it.

## 5. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/process-lint.mjs
```

| Result | Do this |
|---|---|
| 0 | say how many rows were read and repeat the boundary sentence the command prints |
| 1 | go through each finding with the person. Never edit a row only to silence a rule |
| 2 | say what could not be measured and ask for it. It is not a pass, even with no findings |

`no-runbook` is fixed by writing the runbook (`/emberdoor-core:runbook`), never by lowering the frequency.

## 6. Tell the person what you see

- The steps in order, with work and waiting for each.
- The two totals the check prints, work and waiting, with measured and estimated minutes apart. Never add
  the two into one figure without saying how much of it is an estimate.
- The one waste that costs the most minutes a month, and the smallest change that would remove it.

The person decides whether to change the process. Do not rewrite it, and do not judge the people in it.

## What it does not do

- It does not follow `handsTo` to prove that the steps form one chain. Read them in order.
- It does not say that a process meets a standard. A map is a description.
- It does not watch the process. `reviewBy` is the day somebody walks through it again.

## Exit criteria

- [ ] Both checks answer 0, or each finding and each missing measure is named in your reply.
- [ ] Every step has an output, or the finding was shown to the person.
- [ ] No time is called measured without a record, and no row of the example is left.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/processes.*` and `.emberdoor/registers/process-steps.*`. Never edit their ignore file unasked.
