---
name: debug-root-cause
description: Find the cause of a failure before changing code. Use when a test, build or running program misbehaves, or when a fix has already failed once.
argument-hint: "[failing command or symptom]"
metadata:
  emberdoor.vertical: workflow
  emberdoor.io: "symptom -> debug.v1 + regression test"
---

# Debug to the root cause

This is advice: nothing counts your attempts but you.

1. **Reproduce.** Find one command that shows the failure and record what it printed. If it fails
   only sometimes, decide how many runs will prove a fix before changing anything.
2. **Narrow.** Read the whole error. Compare with a case that works. Check what changed
   (`git log`, `git bisect`). Trace the wrong value back to where it was first wrong.
3. **Test one hypothesis at a time.** State it so it can be false, run the cheapest experiment
   that could disprove it, record the result. Falsified hypotheses stay in the record.
4. **Fix the cause.** Write the failing regression test first, then one change. Check the other
   places that rely on the same assumption.

**After three failed fixes, stop.** Write what you know, question the design or the assumption
underneath, and ask the human before editing again.

**Build and type errors**: fix the first root error with the smallest edit and run again. Give up
on the same error after three attempts and report it. Never make a check pass by weakening it: no
suppression comment, loosened compiler or linter setting, or edited assertion without asking.

**Order-dependent test**: run the failing test alone, then with half of the tests before it, and
halve again until one test is left.

Record a `debug.v1` with `blackboard_write`, agent `debug-root-cause`: `symptom`, `reproduction`
(`command`, `observed`), `hypotheses` (`statement`, `experiment`, `result`) and `status`, which is `fixed`
only with a `rootCause` and a `regressionTest` that failed before the fix; a symptom stopped
without them is `mitigated`, and a failure you never saw is `not-reproduced`. Check it with
`node "${CLAUDE_PLUGIN_ROOT}/scripts/record-check.mjs" <debug.json>`. Skip the record only for a
cause found on the first look, and say what it was.

## Done when

- [ ] The reproduction failed before the fix and passes after it.
- [ ] You can name the cause, not only the change that made the symptom stop.
