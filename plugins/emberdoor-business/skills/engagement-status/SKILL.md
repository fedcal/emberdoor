---
name: engagement-status
description: Say where the engagements of this project stand — the state, artifacts, open hand-overs and measured spend of one, everything that waits for the person, and what was forgotten across all of them. Use when somebody asks where the work is, what is blocked or what it has cost. Not for a status report to stakeholders on a delivery plan.
allowed-tools: Read Grep Glob Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" status) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" status *) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed *) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" sweep) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" sweep *)
disallowed-tools: Write Edit
argument-hint: "[engagement id]"
user-invocable: true
model: haiku
effort: low
metadata:
  emberdoor.vertical: business
  emberdoor.io: "an engagement id or none -> status text; no file"
license: Apache-2.0
---

# Where the engagements stand

## Procedure

With an id:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" status eng-0001
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed eng-0001
```

With none, the open ones, what waits for the person in all of them, and what was forgotten:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" status
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" sweep
```

`sweep` ends with 2 when there was nothing to count: say so, and not that nothing was forgotten. If the person
asks for figures, add `--indicators` to `status eng-0001`; for how far the work follows these rules, run `audit`.

## What to give back

First what waits for the person, with the command that answers it. The person who decides runs it: you never
answer in their place. Then what is late. Then the rest, in as few lines as it takes.

Say the figures as they are printed, with both numbers. "Could not measure" is an answer: never replace it with
an estimate, and never turn two numbers into a percentage when the second is small.

## Limits

Spend is the sum of the usage records that carry the name of one of its waves. Work that was not labelled is not
in it, and the line says how many records it read. No figure is about a person.
