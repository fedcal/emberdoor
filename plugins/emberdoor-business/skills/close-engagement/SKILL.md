---
name: close-engagement
description: Prepare the end of an engagement — list what still stands open, collect what was learned as facts and runbooks, look for causes that came back in several engagements, and give the person the exact line that closes it. Use when the deliverables are finished. Not for accepting the work in the person's place, and not for abandoning it.
allowed-tools: Read Grep Glob Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" close * --check) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" learn *) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" causes) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" causes *) Agent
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

   Exit 2: nothing stands in the way, and something could not be measured: show the person which. Exit 1 lists it: a hand-over that nobody answered, a signal with no disposition, a review that stops the
   closing, a deliverable that is not there or has no notice, an artifact that is not valid. Each line is
   work: do it, or ask the person. Reviews that do not stop the closing are listed too, and the person sees
   them again when they close.
2. **Write the missing notices** on Markdown and plain text deliverables:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" stamp eng-0001
   ```

3. **Collect what was learned.** This lists the candidates, each from a record, and what was already kept:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" learn eng-0001
   ```

   They are accepted decisions, corrections the person made, an action done twice that no runbook names, and a kind of
   finding in several waves. Give a decision or a correction worth keeping to `emberdoor-core:memory-curator`, and a
   procedure to `emberdoor-core:runbook-author`, then commit what they write: what was kept is read from git. If
   nothing is worth keeping, write why in one sentence for `--nothing-learned`: silence is not an answer.
4. **Look for what comes back:**

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" causes
   ```

   A cause that is listed was in several closed engagements. Propose one change that would remove it. Exit 2 with
   "recurrence threshold not set" means that the project has not said how many: ask the person, do not choose.

## What to give back

What is still open; or, if nothing is, the line that `close --check` printed, as it has to be typed on this machine,
with `--nothing-learned` and the reason when nothing was kept. The person who decides runs it in a terminal of their own, and adds
`--outcome` with what came of the expected result if they know it.

## Limits

Closing keeps the fingerprints of the artifacts, not the artifacts: the blackboard is not in git. The files themselves
are copied beside the record only where the project's rules say `"copyArtifacts": "on"`, as scale `enterprise` does.
They may hold private text: tell the person before they are committed.
