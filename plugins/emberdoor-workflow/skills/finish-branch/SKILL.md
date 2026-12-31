---
name: finish-branch
description: Verify a branch and let the human choose merge, pull request, keep or discard. Use when the work on a branch looks complete.
argument-hint: "[base-branch]"
metadata:
  emberdoor.vertical: workflow
  emberdoor.io: "branch + reviews -> verdict"
---

# Finish a branch

1. **Verify now**: run the project's tests, build and lint on the committed tree. Earlier output
   does not count. List anything uncommitted.
2. **Close the review**. Pass every `code-reviewer.json`, `person-review.json`,
   `receive-review.json` and `dispositions.json` (what the fix loop closed) under
   `.emberdoor/blackboard/<branch>-???????*/` (the branch part as the waves spell it):

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/review-status.mjs" --head "$(git rev-parse HEAD)" \
     --base "$(git merge-base <base-branch> HEAD)" <review.json>...
   ```

   On the default branch itself, give `--base` the commit the work started from. Exit 1 means open
   findings, commits or hand-made merges nobody reviewed (a self review counts only beside a
   person's), or something not judged: report them and
   offer no merge. For the last two, run `emberdoor-workflow:request-review` again, with the same
   `base` for what was not judged. Exit 2 means it could not tell, which is not a pass. With no
   review at all, offer `request-review` first; a small change at `solo` scale may go on as
   "not reviewed".
3. **Test the merged result**: merge into the base in a temporary detached worktree and run the
   tests there. If you cannot, say so.
4. **State the verdict**: `READY` or `NOT READY`, with each command and its result.
5. **List what was decided without the human**: parked and rejected findings, `decidedBy: agent`
   choices, what the reviewer declined to judge. Offer to save the lasting ones as `decision`
   facts with `memory_write`; save only what they confirm.
6. **Offer**: merge locally, push and open a pull request, or keep the branch. Wait for the choice.
   Never force-push.

**Discard** is never your idea. When the human asks for it, show what would be lost: the commits,
and `git status --porcelain --ignored` (removing a worktree takes ignored files with it). Delete
only after a reply that names the branch.

## Done when

- [ ] The verdict rests on output produced in this run.
- [ ] Nothing was merged, pushed or deleted that the human did not choose.
