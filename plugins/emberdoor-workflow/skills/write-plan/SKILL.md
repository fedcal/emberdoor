---
name: write-plan
description: Turn an agreed design into ordered tasks with files, interfaces and test steps. Use when a change takes more than one task or will be handed to another agent.
argument-hint: "[design record or requirement]"
metadata:
  emberdoor.vertical: workflow
  emberdoor.io: "design.v1 -> plan.v2"
---

# Write a plan

Not for a small change at `solo` scale (`scale` in `.emberdoor/config.json`; unset means `solo`): go to `emberdoor-workflow:test-first`. Not for sequencing
milestones or waves (`plan.v1`, the roadmap tools).

1. **Read the inputs**: the `design.v1`, requirement ids, and accepted decisions and glossary
   terms (`memory_search`). If the design carries an approval, `record-check.mjs --approved` must
   pass on it (see `shape-change`). Name any decision the design contradicts and stop on it.
2. **Search before building.** For each new helper or module, search the code and the dependencies
   already installed. Record query, what was found, and `reuse`, `extend` or `build`.
3. **Split into tasks** that each end in something testable. Give each one its files (create,
   modify, test) and the interfaces it consumes and produces, with signatures.
4. **Write the steps**: the failing test, the run that shows it fail, the implementation, the run
   that shows it pass, the commit. Where a step runs something, give the command as typed and say
   what on screen tells success from failure, so the reader need not guess.
5. **Name up to five review focus points**, each tied to a task and a test.
6. **Record a `plan.v2`** with `blackboard_write`, agent `write-plan`: `goal`, `spec`,
   `reuseSearch`, `tasks` (`id`, `title`, `files`, `interfaces`, `steps` with `kind`),
   `reviewFocus` and `closingChecks`. A task may carry `status` and `modelTier` (light, standard or
   deep, never a model name). Then run:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/record-check.mjs" <plan.json>
   node "${CLAUDE_PLUGIN_ROOT}/scripts/size-check.mjs" <plan.json>
   ```

   The first must pass. The second is advice: it names tasks too big, or not safe, to run side by
   side; split them, or say why not. `emberdoor plan lint <plan.json>` also compares the plan with
   the recorded decisions.

## Check the plan yourself before showing it

- [ ] No requirement in `spec` is left without a task id beside it.
- [ ] Every consumed interface is produced by an earlier task with the same name and signature.
- [ ] Someone holding only this plan could carry out each step: the inputs, rules, error cases and
      values it depends on are written there, with no decision left for later.
- [ ] Closing checks (the project's test, build and lint commands) are listed with expected output.

At `sme` or `enterprise` scale, ask a human to approve the plan before the first task.
