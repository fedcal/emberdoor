---
name: shape-change
description: Settle what to build and why before editing source. Use when starting a feature or behaviour change whose design is not yet agreed.
argument-hint: "[what you want to change]"
metadata: { foundry.vertical: workflow, foundry.io: "request -> design.v1" }
---

# Shape a change

Not for a bug with a known expected behaviour (`foundry-workflow:debug-root-cause`) or a typo.
The whole pipeline is in `${CLAUDE_PLUGIN_ROOT}/references/pipeline.md`.

1. **Look first.** Read the code, docs and project memory the change touches. Do not ask what the
   repository already answers.
2. **On existing code, write down what it does today**: behaviour, evidence (`file:line`, a test
   name, command output), marked `observed`. It is not what anyone intended. Ask before keeping or
   removing anything surprising.
3. **Ask why**, then only the questions whose answers change the design, one topic at a time. Name
   what is out of scope and what outcome would make the change a mistake.
4. **Offer at least two approaches** with their trade-offs and recommend one. For a small change,
   one line each is enough.
5. **Re-read it as the person who must build it.** Ask only what would change the plan; decide the
   rest yourself and record it as `decidedBy: agent`.
6. **Record a `design.v1`** (`size: small` or `full`) with `blackboard_write`, agent
   `shape-change`.
7. **Get approval.** Show the design and wait for an explicit yes before editing source. Fill
   `approval` only with what a human actually said; never write it on their behalf. For a small
   change at `solo` scale you may skip this and say that you did.

A spike to answer a question is fine before approval: keep it out of the branch you will merge.

## Done when

- [ ] The record names intent, why, goals, at least two approaches and the chosen one.
- [ ] Every decision you made alone is marked `agent`, and open questions are listed.
- [ ] A human approved it, or you stated why the change is small enough to skip that.
