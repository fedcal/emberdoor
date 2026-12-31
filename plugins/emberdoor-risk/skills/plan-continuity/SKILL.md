---
name: plan-continuity
description: Record what a business cannot stop doing, how fast each activity must come back, what it depends on, what people do meanwhile, and when somebody last tried a real recovery. Use when someone asks "what happens if the supplier, the server or the only person who knows goes away", for a continuity plan a customer asked for, or when a recovery exercise is old. Not for service targets of software (emberdoor-quality define-slo), an incident that is happening now, or backup configuration.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[activity]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: risk
  emberdoor.io: "the owner's answers + exercise records -> .emberdoor/registers/critical-activities.json, checked"
license: Apache-2.0
---

# Plan for the day something stops

**First: is this work agreed?** Run the check `engagement ready risk` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## Fill it

1. Run `emberdoor.mjs register show critical-activities` to read the fields and the rules.
2. Ask what the business cannot do without for a day, for a week, for a month. Those are the rows. If the
   person names none, stop: there is nothing to plan yet. Do not make up a list.
3. For each one, ask:
   - By what hour must it work again before real harm starts? Who says so? That is `backWithinHours` and
     `objectiveSetBy`. A number from a template is worse than an empty cell.
   - What does it need? Go through people, suppliers, systems, places and money. A person who is the only
     one who knows how is a dependency.
   - What do people do meanwhile? "Wait" is an honest answer; write it.
4. `lastExercise` is a day when somebody brought the activity back for real, or tried. A backup that ran is not
   an exercise; restoring from it is. Record how long it took and the file that says so. If nobody ever tried,
   leave it empty and let the check say it.

## Choose how often to exercise

The check needs `risk.exerciseIntervalDays` in `.emberdoor/config.json`. There is no default. Ask the person
for a number and who decided it, and write it:

```json
{ "risk": { "exerciseIntervalDays": 180 } }
```

180 is only an example of the shape, not advice.

## Check

```bash
emberdoor.mjs register check critical-activities
```

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it
does not know `register`, `emberdoor-core` is too old: say so and stop, because nothing was checked.

| Result | Do this |
|---|---|
| 0 | Give each activity, its objective and the day of its last exercise. |
| 1 | `never-exercised` and `exercise-too-old`: propose the smallest exercise that would prove something, with an owner and a day. `slower-than-the-objective`: the plan does not hold today; say it first. |
| 2 | Say what is missing, usually the interval. The plan was not checked. |

Close with the boundary sentence.

## What this does not do

- It runs no exercise and touches no system.
- It does not say that you would recover in time. Only an exercise shows that.

Here a restore is a date a person wrote. For the backups themselves, where only a restore somebody tried counts and the
log of the backup job is refused as proof, use `emberdoor-infra:prove-backups`, when that plugin is installed.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/critical-activities.*`. Never edit their ignore file unasked.
