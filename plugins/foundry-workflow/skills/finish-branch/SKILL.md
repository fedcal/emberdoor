---
name: finish-branch
description: Verify a branch and let the human choose merge, pull request, keep or discard. Use when the work on a branch looks complete.
argument-hint: "[base-branch]"
metadata: { foundry.vertical: workflow, foundry.io: "branch + reviews -> verdict" }
---

# Finish a branch

1. **Verify now**: run the project's tests, build and lint on the committed tree. Earlier output
   does not count. List anything uncommitted.
2. **Close the review**, passing every `review.v2` of this branch (`.foundry/blackboard/<branch>-*/`), each review
   before the dispositions that answer it:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/review-status.mjs" --head "$(git rev-parse HEAD)" <review.json>...
   ```

   Exit 1 means open findings or unreviewed commits: report them and offer no merge. Exit 2 means
   it could not tell, which is not a pass. A small change at `solo` scale may have had no review:
   say "not reviewed".
3. **Test the merged result**: merge into the base in a temporary detached worktree and run the
   tests there. If you cannot, say so.
4. **State the verdict**: `READY` or `NOT READY`, with each command and its result.
5. **List what was decided without the human**: parked and rejected findings, `decidedBy: agent`
   choices, what the reviewer declined to judge. Offer to save the lasting ones as `decision`
   facts with `memory_write`; save only what they confirm.
6. **Offer**: merge locally, push and open a pull request, or keep the branch. Wait for the choice.
   Never force-push.

**Discard** only when the human asks for it. First show the commits and
`git status --porcelain --ignored` (removing a worktree deletes ignored files too), then wait for
them to type `discard`.

## Done when

- [ ] The verdict rests on output produced in this run.
- [ ] Nothing was merged, pushed or deleted that the human did not choose.
