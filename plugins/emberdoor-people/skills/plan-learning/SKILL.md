---
name: plan-learning
description: Turns one skills gap into exercises in this repository, each with a command that proves it. Use when somebody chose to learn a missing skill. Not to find the gaps (plan-capacity).
argument-hint: "<id of the need>"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: people
  emberdoor.io: "one gap of skills-held -> plan.v1 with exercises and checks"
license: Apache-2.0
---

# Plan how to close one gap

## What it covers and when to use it

Turn one skills gap of the plan into a short learning plan whose every step is an exercise in this repository with a command that shows it done. Use when plan-capacity named a skill nobody holds and somebody has chosen to learn it. Stops when the skill has no recorded gap. It rates nobody and recommends no course as a requirement. Not for finding the gaps (plan-capacity) or a person who already has the skill (emberdoor-growth find-collaborators).

## 1. Is there a gap?

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/learning-plan-check.mjs --need <id>
```

| Result | Do this |
|---|---|
| 0 | go on |
| 1 | somebody already shows this. **Stop, say so, write no plan** |
| 2 | the registers are missing or do not name this need. Offer `/emberdoor-people:plan-capacity` and stop |

## 2. Ask

Who has chosen to learn it, and how many hours a week can they give? Never choose the person, and never explain
the gap with anything about them. The level and the date come from the row of `skill-needs`.

## 3. Write the plan

One `plan.v1`, two to four waves, small enough to finish. For each wave:

- `tasks[].agent` is the holder's id, not a full name.
- `gate.exercise` is a file or folder **of this repository** where the work happens. Pick real work the plan needs anyway.
- `gate.check` is a command that fails before the exercise and passes after it. Run it now: if it already passes, it
  proves nothing, so choose another one.
- `estimateHours` comes from the person.

The last wave also has `"updates": "skills-held:<id>"`: the holder adds their own row, with the exercise as evidence.
Reading material may be linked in a task, after you opened the page today. It is never the gate.

Write it with `mcp__plugin_emberdoor-core_emberdoor__blackboard_write`, then check it:

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/learning-plan-check.mjs --need <id> --plan <file>
```

## Exit criteria

- [ ] Both checks answered 0, or the reason they did not is in your reply.
- [ ] You ran each `gate.check` once and it failed, as it should before the exercise.
- [ ] If the hours do not fit before the date of the need, you said so and left the choice to the person.
