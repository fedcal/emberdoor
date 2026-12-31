---
name: plan-capacity
description: Finds the skills nobody holds, or only one person, and the periods with too few hours. Use before committing to a milestone. Not to forecast a date (forecast-delivery).
argument-hint: "[--plan <path>] [--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: people
  emberdoor.io: "a plan + what holders can show -> skill-needs, skill-holders and skills-held, checked"
license: Apache-2.0
---

# Plan skills and capacity

You compare a plan with what the project can do. You do not assess anybody. Three registers in
`.emberdoor/registers/`:

| Register | One row is |
|---|---|
| `skill-needs` | one thing the plan needs somebody to be able to do, in one period, with its hours |
| `skill-holders` | one person or one agent the plan counts on. The only file that lists people |
| `skills-held` | one need that one holder says they can meet, with work that shows it |

`--check` runs step 5 only and writes nothing.

## What it covers and when to use it

Compare what a plan needs people and agents to be able to do with what they can show, and with the hours the project has - name each skill nobody holds, each one a single holder carries, and each period that asks for more hours than there are. Use before committing to a milestone, when a plan leans on one person, or when someone asks what is missing to deliver it. Never rates, ranks or compares people, and never says who to hire, keep or let go. Not for finding a collaborator (emberdoor-growth find-collaborators), forecasting a date (emberdoor-pmo forecast-delivery), or designing agent roles (emberdoor-business design-role-fleet).

## 1. Learn the fields

```bash
emberdoor.mjs register show skill-needs
emberdoor.mjs register show skill-holders
emberdoor.mjs register show skills-held
```

If a file is missing, start it from `emberdoor.mjs register example <id>` and replace every example row.

## 2. Take the needs from the plan

Read the plan named by `--plan`, or the project's roadmap. For each milestone write what somebody must
be able to do, at which level, in which period and for how many hours a week. The level describes the
**work**, not a person. Record only what this plan asks for. A general list of what people know is
not needed here, and it is more personal data than the job requires.

## 3. Ask what only the person knows

1. If `people.hoursPerWeek` is not set in `.emberdoor/config.json`: how many hours a week can the whole
   project count on?
2. If `people.maxPeople` is not set: how many people may these files name before somebody must review
   them for privacy and employment law?
3. For each need: who says they can meet it, and what work shows it?

The person sets both numbers. Do not propose one as if it were a rule.

## 4. Write as little about people as possible

- In `skill-holders` the `id` is initials or a role. Full names, ages, health, pay and opinions about
  a person do not belong in these files, not even in `notes`.
- `toldOn` is the day the person saw their rows. If they have not seen them, leave it empty and say so.
- A row of `skills-held` is the holder's **own** statement. Never write one for somebody from their
  commits, messages or profile. Ask them, or ask the user to ask.
- Never put `.emberdoor/registers/` of a project with more than one person in a public repository.
  Check with `git remote -v` and `git check-ignore`, and tell the user before writing.

## 5. Check

```bash
emberdoor.mjs register check skill-needs
emberdoor.mjs register check skill-holders
emberdoor.mjs register check skills-held
```

| Result | Do this |
|---|---|
| 0 | say how many rows were read and repeat the boundary sentence the command prints |
| 1 | go through each finding with the person. Never edit a row only to silence a rule |
| 2 | say what could not be measured and ask for it. It is not a pass, even with no findings |

On `ask-for-a-review`, stop. Add nobody else, and tell the user that a person who knows privacy and
employment law should read the files. `emberdoor-legal:privacy-review` prepares that reading and does not
replace it.

## 6. Report the gaps, not the people

- **Nobody holds it** (`skill-gap`): the need, the milestone it stops, and the period.
- **One holder only**: the check does not report this, so read `skills-held` and count the rows of each
  need. For each need with one row, offer to record a `risk.v1` with category `people` through
  `mcp__plugin_emberdoor-core_emberdoor__blackboard_write`. Its probability, its cost and its owner come
  from the user. The risk names the skill and the milestone, never a fault of the holder.
- **Too many hours** (`more-hours-than-available`): the period, the hours asked and the hours there are.

For each gap give the options and let the person choose: somebody learns it, somebody is found
(`emberdoor-growth:find-collaborators`), the milestone moves, or it is dropped.

## What it does not do

- It does not rate, rank or compare people, and no field exists to do it.
- It gives no opinion on hiring, pay, promotion or dismissal. If asked, say that a person decides that,
  with the advice of somebody who knows employment law, and offer nothing further.
- It does not compare the level a need asks for with the evidence. Whether the work shown is enough is
  for the user and the holder to say.
- It writes no learning plan. For one gap that somebody chose to close, `/emberdoor-people:plan-learning <id>` does.

## Exit criteria

- [ ] The three checks answer 0, or each finding and each missing measure is named in your reply.
- [ ] Every need comes from a line of the plan, and no row of the example is left.
- [ ] Each need with one holder is named in your reply.
- [ ] No row about a person was written without that person's own statement.

## Names of people

After writing them, run `node ${CLAUDE_PLUGIN_ROOT}/scripts/check-names.mjs --root .`. It exits 1 while git would
take one of these files, and 2 when git cannot say: neither is a pass. It does not read ids or notes, so it cannot
see a full name or a judgement written there: keep ids to initials or roles, and put no judgement in `notes`.

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/skill-needs.*` and `.emberdoor/registers/skill-holders.*` and `.emberdoor/registers/skills-held.*`. Never edit their ignore file unasked.
