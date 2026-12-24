---
name: shape-change
description: Settle what to build and why before editing source. Use when starting a feature or behaviour change whose design is not yet agreed.
argument-hint: "[what you want to change]"
metadata:
  emberdoor.vertical: workflow
  emberdoor.io: "request -> design.v1"
---

# Shape a change

Not for a bug with a known expected behaviour (`emberdoor-workflow:debug-root-cause`) or a typo.
The whole pipeline is in `${CLAUDE_PLUGIN_ROOT}/references/pipeline.md`.

1. **Look first.** Read the code, docs and project memory the change touches, so that the
   human's time goes only to what no file can tell you.
2. **On existing code, write down what it does today**: behaviour, evidence (`file:line`, a test
   name, command output), with `status` `observed`: it is not what anyone intended. Ask what happens
   to each, and put it in `mark`: keep, change or drop.
3. **Ask why**, then only the questions whose answers change the design, one topic at a time. Record what is
   out of scope and what the goals must not cost, such as a slower start or data a user can no
   longer get out.
4. **Offer at least two approaches** with their trade-offs and recommend one. If only one way is
   possible, set it against doing nothing, or the simplest thing, and say why that lost. A sentence
   per approach serves a small change.
5. **Find the holes before the plan does.** For each goal, check the record says enough to start
   on it. A hole that turns on taste, money or risk goes to the human; fill any other yourself and
   log it as `decidedBy: agent`.
6. **Record a `design.v1`** with `blackboard_write`, agent `shape-change`: `intent`, `why`, `size`
   (`small` or `full`), `goals`, `approaches` (`name`, `tradeoffs`, `chosen`), `nonGoals`,
   `antiGoals`, `decisions`, `openQuestions` and, on existing code, `observedBehaviour`. Exactly one
   approach is `chosen`. While that or a mark is still open, set `draft`.
7. **Get approval.** Show the design and wait for an explicit yes before editing source. Fill
   `approval` only with what a human actually said; never write it on their behalf. It names them
   (a name or role, no address), the date, the branch, and `contentHash` as printed by:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/record-check.mjs" --hash <design.json>
   ```

   Then run it with `--approved` on the written record. Any later edit to the content voids the
   approval: ask again. For a small
   change at `solo` scale you may skip this and say that you did. The scale is `scale` in
   `.emberdoor/config.json`; unset means `solo`.

A spike to answer a question is fine before approval: keep it out of the branch you will merge.

## Done when

- [ ] The record names intent, why, goals, at least two approaches and the chosen one.
- [ ] Every decision you made alone is marked `agent`, and open questions are listed.
- [ ] A human approved it, or you stated why the change is small enough to skip that.
