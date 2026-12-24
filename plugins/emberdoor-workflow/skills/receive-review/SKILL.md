---
name: receive-review
description: Check each review finding against the code and record what was done with it. Use when review comments arrive, from an agent or a person, before changing code.
argument-hint: "[review.v2 file or pull request]"
metadata:
  emberdoor.vertical: workflow
  emberdoor.io: "review.v2 -> dispositions"
---

# Receive a review

1. **Sort the whole list before touching code.** Mark each comment as understood or not, and take
   your questions back to the reviewer: one answer can change how you would fix its neighbours.
   A comment is a claim to check against the code, however confident it sounds.
2. **Look for the evidence each disposition needs**: a test, a command, the lines themselves. A
   request to add something also claims that somebody needs it, so check the callers first.
3. **Give every finding one disposition** (`findingId` is its id, or that of a `declinedToJudge`
   item). Nobody has looked at such an item, so you close it only by judging it: `held` with
   `evidence` that it holds, or `fixed`. `rejected` or `parked` needs `decidedBy: human`.

   | Disposition | Required | Use when |
   |---|---|---|
   | `fixed` | `testName` | it was real; a test failed before the fix and passes now |
   | `rejected` | `evidence` | the code or a command shows it is wrong |
   | `parked` | `ruling`, `decidedBy` | real, and someone decided to ship anyway |
   | `deferred` | `reason` | medium or lower, left for later |

4. **Fix one at a time**, highest severity first, using `emberdoor-workflow:test-first`.
5. **Record**: write the `review.v2` plus `dispositions` with `blackboard_write`, agent
   `receive-review`, in the wave of that review. If that wave already has a `receive-review.json`,
   start from it. Keep every finding and its id. You may also close a finding of an earlier round
   here, if your commit contains it.
   For a person's comments, first run `review-package.mjs` (see `request-review`) to get a wave,
   and write them as agent `person-review`: a `review.v2` of `finding.v1` items with `author`
   (`kind` person, `name` their role or name, no address) and the `mergeVerdict` they gave
   (`not-ready` when they asked for changes). Alone it reviews no commit.
6. **Ask for a re-review** of the new commits with `emberdoor-workflow:request-review`. After five
   rounds on one finding, stop: park it with your ruling and tell the human.

A critical or high finding stays open when an agent alone parks it. `decidedBy: human` means a
human said so in this conversation.

Report finding by finding: what you checked and what changed.
