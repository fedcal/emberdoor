---
name: receive-review
description: Check each review finding against the code and record what was done with it. Use when review comments arrive, from an agent or a person, before changing code.
argument-hint: "[review.v2 file or pull request]"
metadata:
  foundry.vertical: workflow
  foundry.io: "review.v2 -> dispositions"
---

# Receive a review

1. **Sort the whole list before touching code.** Mark each comment as understood or not, and take
   your questions back to the reviewer: one answer can change how you would fix its neighbours.
   A comment is a claim to check against the code, however confident it sounds.
2. **Look for the evidence each disposition needs**: a test, a command, the lines themselves. A
   request to add something also claims that somebody needs it, so check the callers first.
3. **Give every finding one disposition**:

   | Disposition | Required | Use when |
   |---|---|---|
   | `fixed` | `testName` | it was real; a test failed before the fix and passes now |
   | `rejected` | `evidence` | the code or a command shows it is wrong |
   | `parked` | `ruling`, `decidedBy` | real, and someone decided to ship anyway |
   | `deferred` | `reason` | medium or lower, left for later |

4. **Fix one at a time**, highest severity first, using `foundry-workflow:test-first`.
5. **Record**: copy the `review.v2`, add `dispositions`, and write it with `blackboard_write`,
   agent `receive-review`, in the same wave as that review. Keep every finding and its id. For a person's comments, turn each into
   a `finding.v1` first, in a `review.v2` of its own whose `mergeVerdict` is the one the person gave
   (`not-ready` when they asked for changes).
6. **Ask for a re-review** of the new commits with `foundry-workflow:request-review`. After five
   rounds on one finding, stop: park it with your ruling and tell the human.

A critical or high finding stays open when an agent alone parks it. `decidedBy: human` means a
human said so in this conversation.

Report finding by finding: what you checked and what changed.
