---
name: set-sustainability-targets
description: Records which environmental and social topics matter and sets targets from a baseline. Use when a funder or customer asks what you do. Not for emission figures (inventory-emissions).
argument-hint: "[--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: sustainability
  emberdoor.io: "what the project does + evidence -> materiality-topics and reduction-targets registers, checked"
license: Apache-2.0
---

# Topics first, then targets from a baseline

`--check` runs step 3 only.

## What it covers and when to use it

Write down which environmental and social topics matter for a project, to whom and with what evidence, and set targets that start from a measured baseline. Use when a funder, a tender or a customer asks what you do for the environment, or before anybody writes a public target. Never says that a project follows a framework or a law. Not for the emissions figures (inventory-emissions), for a management system standard (emberdoor-standards), or for public copy (emberdoor-growth).

## 1. The topics

Ask what the project uses, buys and changes for people: energy, hardware, travel, waste, access, work. One row of
`materiality-topics` for each that matters (`emberdoor.mjs register show materiality-topics`): why it applies here, who is affected,
what shows it. The person puts them in order. List what you left out and why, in your reply.

If the user works from a framework, write its name and edition as a pointer. Do not copy its text, and do not write that the project
complies with it: that is for somebody who may say so.

## 2. The targets

One row of `reduction-targets` for each number to change. Measure the baseline before you write the target. With no baseline there
is no target yet: say what to measure, where, by when. `measuredBy` names a command or a source that somebody can open.
`direction` says whether it goes down or up: once the day has passed, a value on the wrong side of the target is reported.

## 3. Check

```bash
emberdoor.mjs register check materiality-topics
emberdoor.mjs register check reduction-targets
```

`2` means that it could not measure, and it is not a pass. A clean answer does not say that the target is enough.
