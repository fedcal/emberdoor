---
name: request-review
description: Send a commit range to a fresh reviewer with what was asked for. Use after finishing a task or feature and before merging it.
argument-hint: "[base-ref]"
metadata:
  emberdoor.vertical: workflow
  emberdoor.io: "commit range -> review.v2"
---

# Request a review

Not for a security audit or for code you have not committed.

1. **Run the tests** and keep the output. Do not ask for a review of a red branch without saying so.
2. **Pick the range.** `base` is where this work started (usually
   `git merge-base <default-branch> HEAD`), or the last reviewed commit for a re-review. When
   something was not judged last time, reuse that round's `base`: only a review of the same commits
   clears it. Work committed straight onto the default branch makes `merge-base` return `HEAD`:
   use the commit you started from. A repository's first commit has no base: review the files and
   say so.
3. **Build the package**:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/review-package.mjs" <base> HEAD
   ```

   It prints the package file and `wave: <name>`, a directory no earlier round used. Exit 3 means
   `base` is not an ancestor or the range is empty: fix the range, do not review something else.
4. **Dispatch `emberdoor-workflow:code-reviewer`** with: the package path; that wave, unchanged;
   what was asked (design, plan or the request itself); constraints and review focus points; the
   test output. When a human accepted that something cannot be checked here, pass their words.
   Give it the material, not your opinion of the code.
5. Hand its `review.v2` to `emberdoor-workflow:receive-review`.

Without subagents, review the package yourself after re-reading the request and write it in that
wave with `author.kind` self. That reviews nothing on its own: ask a person to read the change, and
record their answer as `receive-review` describes for a person's comments, on the same commit.

## Done when

- [ ] The `review.v2` names the same `head` as the branch, or you list the commits it missed.
