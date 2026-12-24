---
name: request-review
description: Send a commit range to a fresh reviewer with what was asked for. Use after finishing a task or feature and before merging it.
argument-hint: "[base-ref]"
metadata:
  foundry.vertical: workflow
  foundry.io: "commit range -> review.v2"
---

# Request a review

Not for a security audit or for code you have not committed.

1. **Run the tests** and keep the output. Do not ask for a review of a red branch without saying so.
2. **Pick the range.** `base` is where this work started (usually
   `git merge-base <default-branch> HEAD`), or the last reviewed commit for a re-review. When the
   work was committed straight onto the default branch, that command returns `HEAD`: use the commit
   you started from. A repository's first commit has no base: review the files and say so.
3. **Build the package**:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/review-package.mjs" <base> HEAD
   ```

   It prints the file it wrote. Exit 3 means `base` is not an ancestor or the range is empty: fix
   the range, do not review something else.
4. **Dispatch `foundry-workflow:code-reviewer`** with: the package path; what was asked (design,
   plan or the request itself); constraints and review focus points; the test output; and a wave of its own for this round, `<branch>-<head, 7 characters>`, with the branch part cut
   at 60 characters and `/` replaced by `-`. If that wave already holds a review of this commit,
   record its dispositions first and number the new ids `<head, 7 characters>-r2-<n>` (then `r3`).
   Give it the material, not your opinion of the code.
5. Hand its `review.v2` to `foundry-workflow:receive-review`.

Without subagents, review the package yourself after re-reading the request, and say the review
was not independent.

## Done when

- [ ] The `review.v2` names the same `head` as the branch, or you list the commits it missed.
