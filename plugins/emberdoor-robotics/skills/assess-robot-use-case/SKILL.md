---
name: assess-robot-use-case
description: Follow a robot use case through its four steps, assessment, simulation, test on the hardware and rollout, and show what holds each one. Use at the start of a robot project, before buying hardware, or to see what is missing before the next step. Not for estimating cost (cost-engineer).
allowed-tools: Read Grep Glob Write Bash(emberdoor.mjs robotics assess *) Bash(emberdoor.mjs industry decisions *)
disallowed-tools: mcp__*
argument-hint: "<use case file>"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: robotics
  emberdoor.io: "use case + records -> plan.v1"
license: Apache-2.0
---

# Assess a robot use case

1. The use case is a file: Markdown with the headings `Success measure` and `Scenarios` (a list), or JSON with
   `title`, `successMeasure` and `scenarios`. If there is none, ask for the three and write what you were told. Never
   write a success measure of your own: ask "how will you know that it worked?" and leave it empty until somebody
   answers.
2. Run `emberdoor.mjs robotics assess <file>`. It writes a `plan.v1` with four steps.

| Step | Closed when |
|---|---|
| Assessment | the success measure and the scenarios are written, the place is recorded (decision d1), a person said yes (d7) |
| Simulation | every scenario passed on the control code as it is now, and a person said yes (d8) |
| Hardware test | the person who was present said yes and named the log (d5) |
| Rollout | the change record and the evidence index are complete, and a person said yes (d9) |

3. For each line it prints, say who answers it. `emberdoor.mjs industry decisions new robotics <id>` makes the empty
   form; the person fills it in.

A later step is never ready while an earlier one is open. Exit code 0 means that all four are closed, 1 that something
is open, 2 that the file could not be read.

## What this does not do

It never says that a robot is safe or that a step is good enough: a closed step is somebody's answer. The decisions
come with the robotics pack of `emberdoor-industry`.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `robotics`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
