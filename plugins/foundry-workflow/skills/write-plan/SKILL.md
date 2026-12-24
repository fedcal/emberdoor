---
name: write-plan
description: Turn an agreed design into ordered tasks with files, interfaces and test steps. Use when a change takes more than one task or will be handed to another agent.
argument-hint: "[design record or requirement]"
metadata: { foundry.vertical: workflow, foundry.io: "design.v1 -> plan.v2" }
---

# Write a plan

Not for a small change at `solo` scale: go to `foundry-workflow:test-first`. Not for sequencing
milestones or waves (`plan.v1`, the roadmap tools).

1. **Read the inputs**: the `design.v1`, requirement ids, and accepted decisions and glossary
   terms (`memory_search`). Name any decision the design contradicts and stop on it.
2. **Search before building.** For each new helper or module, search the code and the dependencies
   already installed. Record query, what was found, and `reuse`, `extend` or `build`.
3. **Split into tasks** that each end in something testable. Give each one its files (create,
   modify, test) and the interfaces it consumes and produces, with signatures.
4. **Write the steps**: the failing test, the run that shows it fail, the implementation, the run
   that shows it pass, the commit. Every run step has a command and the expected output.
5. **Name up to five review focus points**, each tied to a task and a test.
6. **Record a `plan.v2`** with `blackboard_write`, agent `write-plan`.

## Check the plan yourself before showing it

- [ ] Every requirement in `spec` is covered by a task.
- [ ] Every consumed interface is produced by an earlier task with the same name and signature.
- [ ] No step says "handle edge cases", "add validation" or "TBD" without saying which.
- [ ] Closing checks (the project's test, build and lint commands) are listed with expected output.

At `sme` or `enterprise` scale, ask a human to approve the plan before the first task.
