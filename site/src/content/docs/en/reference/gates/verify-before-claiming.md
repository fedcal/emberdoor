---
title: verify-before-claiming
description: "Blocks a Stop or SubagentStop whose turn claims the work is done or passing when no verification receipt backs the claim."
sidebar:
  order: 18
last_reviewed: "2026-12-24"
---

Blocks a Stop or SubagentStop whose turn claims the work is done or passing when no verification receipt backs the claim.

## At a glance

| | |
|---|---|
| Hook script | `stop-verify.mjs` |
| Registered on | `SubagentStop` (matcher `-`, 25 s); `Stop` (matcher `-`, 25 s) |
| Decision | block (strike-check: add context at `warn`) |
| Override id | none |
| Config switch | `verifyOnStop: false` |

## When it fires

The hook rebuilds a `receipt.v1` from the end of the transcript (the last 64 KiB, and up to 4 MiB before it blocks) and from git; the agent cannot assert a command it did not run. A turn is a completion claim when its last message matches a known claim (tests pass, build green, lint clean, types clean, fixed, ready to merge), or, whatever its wording or language, when it edited a file that is not documentation (`verify.unrecognised: "claim"`, the default). For each kind claimed, the gate looks at the commands of a required kind (`verify.claims`; by default each claim needs its own kind and "done" needs `test`) that ran after the last edit of the turn, edits made through the shell included. It blocks when none started, whatever the wording, and when one failed while the message claims that kind in words. One that exited 0 verifies the claim. What a verification command is does not depend on a list of known stacks: the commands the project declares in `verify.profiles` come first, then a recognised stack (one the project adds under `verify.stacks`, or one of `data/stacks.json`), then, with neither, the commands the project's CI workflows run. `verifyOnStop` is on and `enforcement` is not `off`.

## Example

Input:

```text
Stop with last message "Fixed the bug, all tests pass." and no test run in the transcript
```

Result (exit 0, stdout):

```text
{"decision":"block","reason":"Foundry gate `verify-before-claiming`: this turn states the work is complete or passing, but no verification receipt backs it — claim \"test\": no test command ran in this turn; claim \"done\": no test command ran in this turn.\nRun `npm test` now, after your last edit, and report its real output — including failures.\nIf the work is not verified, say so plainly instead of claiming it: state what was not run and why."}
```

## Does not catch

A run counts only on positive evidence: the gate reads the command in full (one simple command, or a list whose exit status is the check's: `a && b`, the last command under `set -e`, a pipeline after `set -o pipefail`; without it, `npm test | tail -20` counts only when the summary of a known test runner is shown in full and reports no failure, and the receipt then says `provedBy: output`), no other command of the line can have printed that summary, it ran in the project and not in another directory or a sibling worktree, it finished (a result interrupted, timed out or empty is not a pass, and one in the background counts only with the exit code the runtime recorded when it ended), it carries no option that skips tests, filters them to nothing or ignores failures, and its output does not contradict a pass (a failed count above 0, no test run, every test skipped, nothing at all from a runner that always prints). The latest conclusive run decides: a failure after the last edit stands until the same command, or one that runs all of what failed, passes. Two cases are not verified and not blocked: the user sees a warning that names the run and what is missing, and the receipt says `not-verified`. A check that certainly started and shows no failure, but whose result cannot be read (behind a pipeline, a loop, a directory the line does not name), is one, with a `gate_could_not_measure` metric. A failed run beside a message that claims nothing in words is the other, so an agent that stays silent about a failure is reported, not stopped. Anything else is blocked, and the refusal says why and what would count. A file whose directory the line does not name (`$D/a.js`) is no claim by itself, and leaves earlier passes stale. A CI step that is not a check (`terraform init`, `./configure`) never backs a claim. It cannot see a write made by a child process the command line does not name, nor an edit another agent made through the Agent tool. A large output is judged on the preview the transcript keeps. An option with no rule in the general pattern or in `data/stacks.json` is not recognised, and the output check is the only net. A turn with no edit and wording in no list is not checked; a claim about another place ("the build on main is green") in a turn that edited and ran nothing is a report. A turn that states plainly that the work is not verified ("Not verified: …", or the same in the language of the reply) is accepted with a `not-verified` receipt that quotes the statement, with secret values masked. The statement must be about the checks or this work: "the handler did not run" waives nothing. A reported failure is accepted the same way only beside a run that failed after the last edit. A step of several ("Step 1 of 3") or a closing question waives nothing. Rerun the tests after the last subagent returns: edits made by it are not seen. The gate refuses a stop at most twice in a turn, counted from its own feedback in the transcript and from the stored receipt of the same turn: after that the stop is released with a `completed` receipt, a warning to the user and a `gate_blocks_exhausted` metric; it is never called `verified`. Where no command is declared, no stack is recognised and no CI step exists, an unbacked claim is not blocked: the user sees a warning, the receipt is `completed` and a `gate_could_not_measure` metric is recorded. An agent that can edit a CI workflow or a manifest script can also change what counts as a check; `.foundry/config.json` is the only write-gated source. A claim whose run lies beyond the 4 MiB read is recorded as could-not-measure, not blocked. An unreadable transcript means no opinion and a `gate_could_not_measure` metric. It does not judge whether the tests that ran cover the change. `verify.gate: "phrase"` selects the phrase-matching gate this one replaced, which has none of these rules.
