---
title: verify-before-claiming
description: "Blocks a Stop whose final message claims the work is done or passing when no verification command succeeded in the turn."
sidebar:
  order: 18
last_reviewed: "2026-12-17"
---

Blocks a Stop whose final message claims the work is done or passing when no verification command succeeded in the turn.

## At a glance

| | |
|---|---|
| Hook script | `stop-verify.mjs` |
| Registered on | `Stop` (matcher `-`, 25 s) |
| Decision | block (strike-check: add context at `warn`) |
| Override id | none |
| Config switch | `verifyOnStop: false` |

## When it fires

The last message matches a claim ("all tests pass", "fixed the bug", "build is green", "ready to merge", "done and tested" and similar), `verifyOnStop` is on, `enforcement` is not `off`, `stop_hook_active` is not set, and the last 400 transcript lines since the user message that opened the turn hold no successful Bash call running a runner (`npm|pnpm|yarn|mvn|gradle|cargo|make` with `test|verify|check|build|lint|e2e|ci`, or `pytest`, `go test`, `dotnet test`, `ng test`, `bun test`, `node --test`, `./gradlew`, `./mvnw`, `npx jest|vitest|playwright`).

## Example

Input:

```text
Stop with last message "Fixed the bug, all tests pass." and no test run in the transcript
```

Result (exit 0, stdout):

```text
{"decision":"block","reason":"Foundry gate `verify-before-claiming`: this turn states the work is complete or passing, but no test, build or lint command completed successfully in it.\nRun the project verification command and report its real output — including failures — or restate the claim as unverified."}
```

## Does not catch

A runner it does not know (bazel, tox, rspec, `swift test`) never counts, so use a wrapper script named with one of the listed words. It blocks once per turn (`stop_hook_active` short-circuits). An unreadable transcript means no opinion. A command that only echoes or greps the runner name is not evidence.
