---
name: keep-technology-registers
description: Records a project's systems and technical debt in two registers. Use when there are several, or a shortcut is accepted. For one decision use write-adr, for a plan by month technology-roadmap.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "repository and owner answers -> landscape and tech-debt registers"
license: Apache-2.0
---

# Keep the landscape and debt registers

Two registers in `.emberdoor/registers/`: `landscape` (one row per system) and `tech-debt` (one row per shortcut).
`emberdoor.mjs register show <id>` prints fields and rules; `emberdoor.mjs register example <id>` prints a starting file.
Replace every example row and keep none.

## What it covers and when to use it

Record the systems a project runs (owner, lifecycle, disposition, interfaces) and its technical debt (evidence, monthly cost, review date) in two registers that a check keeps honest. Use when somebody maintains more than one system, before modernising or retiring one, or when a shortcut is being accepted. Not for choosing a new technology (use evaluate-technology) or for one architecture decision (use write-adr).

## Landscape

1. Find what is deployed: container files, deploy workflows, infrastructure files. Propose the globs. The check reads
   them from the key `architecture.deployableUnits`, which the user sets in their own editor: do not edit Emberdoor's
   configuration for them. Without it the check answers 2.
2. One row per system. Each `disposition` points at evidence: a file, or a command with its output and the day.
   The user chooses it; you may recommend, and say so.
3. `runsOn` holds what the repository declares. For end of support dates use `emberdoor.mjs eol` when `emberdoor.mjs help` lists
   it (`emberdoor.mjs eol check`, `emberdoor.mjs eol query node 22`) and copy the date, the source address and the day it was read
   into `supportEnds` and `supportSource`. Without it, read the vendor's own page today or leave both empty.
4. `emberdoor.mjs register check landscape`

## Debt

One row per shortcut the team knows about. `hoursPerMonth` is an estimate: `basis` says where it comes from.
Then `emberdoor.mjs register check tech-debt`.

## Read the result

| Exit | Meaning | What to do |
|---|---|---|
| 0 | the rows keep every rule | say so, with the number of rows and the boundary sentence |
| 1 | findings, one per line | fix the row with the user, or report it. Never edit a row or a date to silence a rule |
| 2 | could not measure | say what is missing and ask. Never call it clean |

A disposition is a recommendation with its evidence, never a guarantee that a migration is safe.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/landscape.*` and `.emberdoor/registers/tech-debt.*`. Never edit their ignore file unasked.
