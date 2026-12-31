---
name: record-decision
description: Make the empty form for a question an industry pack leaves to a person: what a product is for, whether it is a device or a machine, which route it follows, whether a risk that is left is acceptable. Use when a release or a hardware command is held by an open decision. Not for technical decisions (write-adr) or business ones (emberdoor-business).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs industry decisions *)
disallowed-tools: mcp__*
argument-hint: "<pack> <decision> [--about <id>]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: industry
  emberdoor.io: "pack + decision id -> an empty form in .emberdoor/industry/decisions/"
license: Apache-2.0
---

# Record a decision only a person takes

1. Run `emberdoor.mjs industry decisions`. It lists each question, its owner and what it holds.
2. Explain the question and what follows from each answer. Give the facts of the project that bear on it. Do not
   recommend an answer, and do not say which one is easier.
3. Run `emberdoor.mjs industry decisions new <pack> <decision>`. Where the decision is taken once for each hazard, add
   `--about <hazard id>`.
4. The person opens the file and writes `answer`, `decidedBy` (their own name), `decidedOn` and `basis` (what they looked at). Then
   run the list again.

Never write in the form yourself. If the person dictates the answer, tell them which file and which lines. The
check refuses the name of an agent and a day in the future, but it cannot know who typed a name: that is why this
rule matters.

| Result | Do this |
|---|---|
| 0 | The form was made, or every decision has an answer. |
| 1 | The form exists already, or a decision is open. Name it and its owner. |
| 2 | No pack is chosen, or the pack has no such decision. |

## What this does not do

It does not decide, and a recorded answer is not proof that it is right.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `industry`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
