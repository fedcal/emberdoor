---
name: run-premortem
description: Assumes a plan has failed and finds the assumptions that would explain it. Use before committing to a plan, launch or budget. Not for known risks (risk-review) or a past incident (postmortem).
argument-hint: "<plan or ADR> [--check]"
user-invocable: true
model: opus
effort: high
metadata:
  emberdoor.vertical: business
  emberdoor.io: "a plan -> assumptions register and risk.v1 files, checked"
license: Apache-2.0
---

# Look for what would make the plan fail

`--check` runs step 4 only and writes nothing.

## What it covers and when to use it

Assume a plan has already failed, find the assumptions that would explain it, and write each one with what would prove it false, who looks, where and on which day; an assumption on weak evidence also becomes a risk. Use before committing to a plan, a launch, a price or a budget, or when a plan rests on something nobody checked. Never says that a plan will work. Not for a security threat model (emberdoor-dev threat-model), for the regular review of known risks (emberdoor-pmo risk-review), or for an incident that happened (emberdoor-quality postmortem).

## 1. Set the scene

Ask for the plan and for a day: "It is that day, and the plan has failed. What happened?" Take the causes from the user, the
plan and the project's own records first. A cause that you add is marked as yours.

## 2. From causes to assumptions

Each cause hides something that had to be true. Write it in `assumptions`, one row each
(`emberdoor.mjs register show assumptions`):

- `statement`: what must be true, in one sentence.
- `falsifiedBy`: what somebody would see if it were false. If you cannot say, it cannot be tested: tell the user so, leave the
  field empty and let the check name the row. Never fill it with words that nobody could observe.
- `measuredBy`, `owner`, `checkOn`: where, who, which day. They are the user's.
- `grade`: from `grade-evidence`. A model's text is no evidence.

Five assumptions that decide the plan are worth more than thirty. Ask which ones would stop it.

## 3. Weak ones become risks

An open assumption with evidence of grade D or E (`business.killCriterionGrades` changes the list) needs a `risk.v1` file. The
probability and the amount are the user's estimates: ask for them, and never invent them. Validate the file with the
`contract_validate` tool, write its path in `risk`, and write in the decision what would make you stop.

## 4. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/assumption-lint.mjs --plan ADR-0042
```

| Exit | Meaning |
|---|---|
| 0 | each assumption can be proved false, has a day, and the weak ones are risks |
| 1 | a row is named: nothing would show it is false, its day has passed, or it has no valid risk |
| 2 | could not measure: no list, no row for that plan, or a risk file that cannot be read |

On the day, write `measured` and `measuredOn`. If the assumption was false, the decision goes back to the person who took it:
`decision-steward` opens a new one. `review-due.mjs` lists every row whose day has passed.
