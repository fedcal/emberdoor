---
title: Keep the registers of your systems, debt and technology decisions
description: Three registers with a check, for the systems you run, the shortcuts you took and what you adopt, hold and retire.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Use this page when you maintain more than one system, or when decisions about technology are spread over many
records and nobody can say which are overdue.

You keep three registers in `.emberdoor/registers/`, as JSON or CSV.

| Register | Plugin | Skill | One row is |
|---|---|---|---|
| `landscape` | `emberdoor-dev` | `keep-technology-registers` | a system: owner, lifecycle, disposition, interfaces |
| `tech-debt` | `emberdoor-dev` | `keep-technology-registers` | a shortcut: evidence, hours a month, review date |
| `technology-roadmap` | `emberdoor-research` | `technology-roadmap` | a technology: adopt, hold or retire, month, decision |

## Check a register

```bash
emberdoor register example landscape   # a starting file; replace every example row
emberdoor register check landscape
```

| Exit code | Meaning |
|---|---|
| 0 | the rows keep every rule |
| 1 | at least one finding, such as `review-overdue` or `evidence-missing` |
| 2 | could not measure: no file, no rows, or a setting you have not chosen |

## One setting you choose

The `landscape` check compares the register with what you deploy. Say which files mark a deployed unit under the
key `architecture.deployableUnits` of your project configuration, as a list of globs such as `**/Dockerfile`. Edit
that file yourself. Every file that matches must be named in the `units` of a row. Without the key, or when nothing
matches, the check answers 2.

## What a clean check does not say

It does not say the list is complete, that a disposition is right or that a month will be met. A disposition is a
recommendation with its evidence, never a guarantee that a migration is safe.

Not there yet: the residency register, the behaviour baseline, migration plans and cut-over rehearsals, the data
product registers and the workstation check.
