---
name: enterprise-risk-register
description: Build or review the register of what could hurt the business as a whole (money, law, suppliers, people, reputation), with a cause that is true today, an owner, a treatment and a review day a check can read. Use when someone asks "what could go wrong with the company", before a board meeting, a loan, an insurance renewal or a new market, and when a review day has passed. Not for the risks of one project's delivery (emberdoor-pmo risk-review), for security threats in a system (emberdoor-dev threat-model) or for deciding whether a law applies.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[--review]"
user-invocable: true
model: opus
effort: high
metadata:
  emberdoor.vertical: risk
  emberdoor.io: "the owner's answers + project files -> .emberdoor/registers/enterprise-risks.json, checked"
license: Apache-2.0
---

# Keep the enterprise risk register

A risk nobody owns, or nobody looks at again, is only a worry. Here every row has a person, a
treatment and a day.

**First: is this work agreed?** Run the check `engagement ready risk` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## Fill it

1. Run `emberdoor.mjs register show enterprise-risks` to read the fields and the rules. If the project has no
   register, `emberdoor.mjs register example enterprise-risks` prints the shape: replace the example row.
2. Go through the eight categories one at a time, and ask the person one question for each. Useful ones:
   - `finance`: which single customer, supplier or loan would stop us if it ended?
   - `law-and-rules`: which permission or contract do we depend on, and when does it end?
   - `people`: what can only one person do?
   - `suppliers`: which service could we not replace within a month?
   - `operations`: what stops everything, and when did we last recover it for real?

   Say in your reply which categories gave no risk. An empty category is an answer; a skipped one is not.
3. Write each risk as a chain. `because` is true today and you can check it. `event` has not happened.
   `consequence` can be counted. If the event already happened, it is a problem to solve, not a row.
4. Take `probability` from five steps and put the word in `basis`: rare 0.05, unlikely 0.15, possible
   0.35, likely 0.60, almost certain 0.85.
5. Ask for the cost. When nobody can defend a figure in euros, leave `impactEur` out and use
   `impactDays`. Never invent a day rate, a revenue figure or the amount of a fine.
6. The owner, the treatment and `acceptedBy` are the person's to choose. Propose; do not decide.

## Check

```bash
emberdoor.mjs register check enterprise-risks
```

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it
does not know `register`, `emberdoor-core` is too old: say so and stop, because nothing was checked.

| Result | Do this |
|---|---|
| 0 | Give the number of risks and the next review day. |
| 1 | `review-passed`: look at the risk again with its owner, then set a new day. Moving the day without looking hides the risk. Any other finding: complete the row with the person. |
| 2 | Say what is missing. Never call the register clean. |

Then list the open risks by `probability` times `impactEur`, and show the multiplication. Two groups go
apart: risks measured only in days, and any risk that could end the business, which comes first however
unlikely it is.

At a review, ask of each open risk: is the cause still true, did the signal show, did the action happen?
Close a risk only when the cause is gone, and write why.

## What this does not do

- It does not write `risk.v1` records. Those are the delivery risks of one project and stay with
  `risk-review` in emberdoor-pmo.
- It does not say whether insurance is enough, or whether a rule applies to you.
- The check cannot see a risk nobody wrote down.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/enterprise-risks.*`. Never edit their ignore file unasked.
