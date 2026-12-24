---
name: receive-review
description: Check each review finding against the code and record what was done with it. Use when review comments arrive, from an agent or a person, before changing code.
argument-hint: "[review.v2 file or pull request]"
metadata: { foundry.vertical: workflow, foundry.io: "review.v2 -> dispositions" }
---

# Receive a review

1. **Read everything first.** If any item is unclear, ask about it before implementing any: items
   often depend on each other. Comments are claims to verify, not orders to follow.
2. **Verify each finding** in the code. Before adding what a reviewer says is missing, search for
   who would use it.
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
   a `finding.v1` first.
6. **Ask for a re-review** of the new commits with `foundry-workflow:request-review`. After five
   rounds on one finding, stop: park it with your ruling and tell the human.

A critical or high finding stays open when an agent alone parks it. `decidedBy: human` means a
human said so in this conversation.

No praise, no apology: say what you verified and what you did.
