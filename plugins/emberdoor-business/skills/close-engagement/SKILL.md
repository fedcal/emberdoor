---
name: close-engagement
description: Prepare the end of an engagement — list what still stands open, collect what was learned as facts and runbooks, look for causes that came back in several engagements, and give the person the exact line that closes it. Use when the deliverables are finished. Not for accepting the work in the person's place, and not for abandoning it.
allowed-tools: Read Grep Glob Bash Agent
argument-hint: "<engagement id>"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "an engagement id -> what is still open, or the close line"
license: Apache-2.0
---

# Close an engagement

## Procedure

1. **See what is open.** This writes nothing:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" close eng-0001 --check
   ```

   Exit 1 lists it: a hand-over that nobody answered, a signal with no disposition, a review that stops the
   closing, a deliverable that is not there or has no notice, an artifact that is not valid. Each line is
   work: do it, or ask the person. Reviews that do not stop the closing are listed too, and the person sees
   them again when they close.
2. **Write the missing notices** on Markdown and plain text deliverables:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" stamp eng-0001
   ```

3. **Collect what was learned.** List candidates from the artifacts: a decision that will bind later work, a
   constraint that was found, a procedure that will be needed again. Give the first two to
   `emberdoor-core:memory-curator`, and the third to `emberdoor-core:runbook-author`. If nothing was learned,
   write why in one sentence: silence is not an answer.
4. **Look for what comes back:**

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" causes
   ```

   A cause that is listed was in several closed engagements. Propose one change that would remove it.

## What to give back

What is still open; or, if nothing is, the line below with the ids of the facts and runbooks. The person who
decides runs it in a terminal of their own, and adds what came of the expected result if they know it:

```text
emberdoor engagement close eng-0001 --by "Their Name" --learned "fact-0050, runbook deploy"
```

`close --check` prints the line as it has to be typed on this machine.

## Limits

Closing keeps the fingerprints of the artifacts, not the artifacts: the blackboard is not in git. If a file has
to be kept, make it a deliverable.
