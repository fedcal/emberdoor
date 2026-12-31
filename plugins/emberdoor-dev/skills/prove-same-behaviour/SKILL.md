---
name: prove-same-behaviour
description: Show with recorded inputs that rewritten or migrated code gives the same results as the old code, case by case, with every accepted difference named. Use before replacing a module, porting to another language or framework, or when someone says "does the new one do the same". Not for a change that is meant to alter behaviour.
user-invocable: true
argument-hint: "<comparison.json>"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "old code + new code + recorded inputs -> a verdict per case"
license: Apache-2.0
---

# Compare a rewrite with the old code

This shows the cases that were recorded, and nothing about the others.

New tests pass because they were written for the new code. The old code is the only record of what it did.

1. **Record before you change.** Collect real inputs, with personal data taken out, one file for each case: the usual ones,
   the empty one, the largest, the odd one somebody once complained about. Commit them with the old code still in place.
2. **Make both sides runnable** as a command that reads one input and prints one result. If the old code cannot run any
   more, use the outputs it left, in the folder `old`: the answer then says that it rests on them.
3. **Write `comparison.json`** as the header of the script shows, and read its commands before you run them:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/compare-behaviour.mjs" <comparison.json>
   ```

   What the commands print goes to a new folder `comparison-run-...` beside the file, and recorded outputs are only read. To keep
   what the old code did, copy its part of that folder to the place that `old` names, and commit it.

4. **Go through each difference** with the owner. A defect of the old code that somebody relies on is still a
   difference. Leave a field out only for a reason that has nothing to do with the result, such as a clock. A person
   accepts a difference, by name and day; you never do.

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings; a line "could not measure" beside them says what was not looked at | go through them with the owner; never change a state to silence one; do not call the rest clean |
| 2 | nothing was found and something could not be measured | supply what it asks for; never report it as clean |

Then break the new code on purpose in one place. If the comparison still answers 0, the inputs do not reach that place: add
a case.

## Done when

- [ ] The script exits 0, and the number of cases, exclusions and accepted differences is in the answer.
- [ ] A change made on purpose was caught, and taken back.
