---
name: staff-engagement
description: Show who would work on an engagement — the agents of each department on it that are installed here, the departments that are missing, and those that the change manifest names and nobody listed — and compare it with the plan. Use after an engagement is proposed and before the first wave. Not for choosing models or for designing new roles.
allowed-tools: Read Grep Glob Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" staff *)
disallowed-tools: Write Edit
argument-hint: "<engagement id>"
user-invocable: true
model: sonnet
effort: low
metadata:
  emberdoor.vertical: business
  emberdoor.io: "an engagement id -> a staffing table with what is missing"
license: Apache-2.0
---

# Staff an engagement

## Procedure

1. Run

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" staff eng-0001
   ```

   Under `reviews` it lists each review that is needed, or may be, and who can do it. An agent that already
   worked on it is marked: give the review to another one. Exit 1: the change manifest names a department that is not on the engagement. Exit 2: the record could not
   be read.
2. **Read the plan** when the record names one (`plan`). Compare three things:
   - an agent of the plan whose department is not on the engagement: the scope is wider than what was agreed;
   - a department on the engagement with no task in the plan: nobody will do its part;
   - a wave whose id does not start with the id of the engagement: its work would not be found later.
3. **Say what is missing.** A department under `not available` is not a detail: either it is installed, or its
   part goes in `scope.out`.

Adding or removing a department after the acceptance changes what was agreed. The person who decides runs
that `change`, in a terminal of their own.

## What to give back

A table: department, agents, tasks in the plan. Under it, one line for each difference, with what you
propose. If there is no plan, say so: the table is then who could work, not who will.

## Limits

An agent that is installed is not an agent that fits: read its description. `change manifest: could not measure` means
that nobody looked at what the change touches, not that it touches nothing.
