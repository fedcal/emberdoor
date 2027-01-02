---
name: plan-security-programme
description: Put the open security risks and serious findings of every department in one order, each with a decision (fix, make smaller, accept until a day), a person and a date. Use when security work is spread over several reviews, when somebody asks what to fix first or which risks we accept, and before a planning meeting. It decides nothing for the user and does not look for new problems.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *) mcp__plugin_emberdoor-core_emberdoor__blackboard_write
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: security
  emberdoor.io: "risk.v1, finding.v1, review.v1 on the blackboard -> register security-programme, ordered list with exit code, plan.v1"
license: Apache-2.0
---

# One order for open security work

1. Print what is open, and the order the numbers give:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/security-programme.mjs"
   ```

   Risks stand first, by probability times impact. Findings follow, by severity. **The two scales are different**: where a
   critical finding belongs among the risks is the user's decision. Say so and ask.
2. For each item ask the user: fix, make smaller, or accept? Who answers for it, and by which day? Suggest an order with one reason for each
   item. Never write a decision, a person or a day the user did not give.
   - To accept is a decision of a person who may take it. It needs that person, a reason and a last day.
   - A risk placed before a larger one needs `rankBecause`.
3. Write the rows in `.emberdoor/registers/security-programme.json` (`emberdoor.mjs register example security-programme`) and run the
   script again.
4. When the answer is 0, `--json` holds the programme as `plan`, a `plan.v1`: hand it over with the MCP tool `blackboard_write` when somebody
   else carries it out.

| Exit | Meaning | What to do |
|---|---|---|
| 0 | every open risk and every critical or high finding has a place, a decision and a person | show the list |
| 1 | something nobody planned, late, accepted for too long or out of order | ask the user about each line, and name each file that could not be read |
| 2 | nothing was found, and something is missing: no artifact, no programme yet, a file that cannot be read, or two versions of one item | say which. With `--wave` the user chooses the wave that counts |

The figures are estimates of their authors. The list does not say that every risk was found.
