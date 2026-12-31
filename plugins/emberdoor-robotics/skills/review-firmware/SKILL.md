---
name: review-firmware
description: Review microcontroller firmware: interrupt handlers that wait, shared variables that are not volatile, toolchains with no version, and what your static-analysis tool reports. Use before a firmware release, or when a board hangs now and then. Not for robot nodes (review-robot-package).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs robotics firmware *) Bash(emberdoor.mjs robotics firmware) Bash(emberdoor.mjs robotics build *)
argument-hint: "[path]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: robotics
  emberdoor.io: "firmware source -> review.v1"
license: Apache-2.0
---

# Review firmware

1. Run `emberdoor.mjs robotics firmware [path]`. It reads the source, then runs the tool in
   `robotics.staticAnalysis.command` (SARIF, cppcheck XML and compiler-style lines are understood).
2. If the tool is absent or not configured, say that first. Go on with the findings that need no tool, and mark the
   tool's part as could not be measured.
3. Open each place that was named, and keep what holds. Write `review.v1` with one `finding.v1` for each.
4. Before a release, record the build:
   `emberdoor.mjs robotics build <file> --config <file> --tool <compiler>`. It asks the compiler for its version and stores
   the digests of the configuration and of the result. Built twice from one commit, a different digest is reported as
   "build not reproducible".

Report the tool's counts in its own words, for example "3 warning, 1 error".

## What this does not do

It flashes nothing. It never says that MISRA C or another guideline is met, and it sets no budget for memory or time: it
asks for yours.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `robotics`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
