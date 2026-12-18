---
title: verify-before-claiming
description: "Blocks a Stop or SubagentStop whose turn claims the work is done or passing when no verification receipt backs the claim."
sidebar:
  order: 18
last_reviewed: "2026-12-17"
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

The hook rebuilds a `receipt.v1` from the end of the transcript (the last 64 KiB, and up to 4 MiB before it blocks) and from git; the agent cannot assert a command it did not run. A turn is a completion claim when its last message matches a known claim (tests pass, build green, lint clean, types clean, fixed, ready to merge), or, whatever its wording or language, when it edited a file that is not documentation (`verify.unrecognised: "claim"`, the default). The claim is blocked unless, for each kind claimed, a command of a required kind (`verify.claims`; by default each claim needs its own kind and "done" needs `test`) exited 0 after the last edit of the turn, edits made through the shell included. What a verification command is does not depend on a list of known stacks: the commands the project declares in `verify.profiles` come first, then a recognised stack (one the project adds under `verify.stacks`, or one of `data/stacks.json`), then, with neither, the commands the project's CI workflows run. `verifyOnStop` is on and `enforcement` is not `off`.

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

It cannot see a write made by a child process, and it reads exit 0 from a recorded result that is not an error. A command whose exit code a pipe, `;`, `||` or `&` hides does not count: run it on its own or after `set -o pipefail`. A turn with no edit and wording in no list is not checked. A turn that states plainly that the work is not verified ("Not verified: …", or the same in the language of the reply) is accepted with a `not-verified` receipt that quotes the statement. The gate refuses a stop at most twice in a turn: after that the stop is released with a `completed` receipt, a warning to the user and a `gate_blocks_exhausted` metric; it is never called `verified`. Where no command is declared, no stack is recognised and no CI step exists, an unbacked claim is not blocked: the user sees a warning, the receipt is `completed` and a `gate_could_not_measure` metric is recorded. An agent that can edit a CI workflow or a manifest script can also change what counts as a check; `.foundry/config.json` is the only write-gated source. An unreadable transcript means no opinion and a `gate_could_not_measure` metric. It does not judge whether the tests that ran cover the change. `verify.gate: "phrase"` selects the phrase-matching gate this one replaced.
