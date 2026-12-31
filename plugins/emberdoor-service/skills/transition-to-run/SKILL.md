---
name: transition-to-run
description: Writes what a service promises and checks what it needs before people rely on it. Use before declaring a system in service. Not for objectives (define-slo) or deploying.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: service
  emberdoor.io: "landscape, runbooks and SLO files -> services and readiness registers"
license: Apache-2.0
---

# Take a service into operation

Needs the `landscape` register of `emberdoor-dev` (skill `keep-technology-registers`): a service names its system.

1. `emberdoor.mjs register show services`. Add the service to `.emberdoor/registers/services.json` with `state` set to
   `preparing`. Objectives are SLO files and the restore procedure is a runbook file, and both must exist: write what
   is missing first, or leave the row out and say why.
2. Add seven rows to `.emberdoor/registers/readiness.json`, one per `line`: `objectives`, `alert-route`,
   `restore-tested`, `rollback-rehearsed`, `runbook`, `owner-reachable`, `known-errors`.
3. A line is `evidence-present` only with a file, or a command and its output, that shows it happened. A document
   that says a restore works is not a tested restore: that line is `gap`.
4. A gap becomes `accepted-gap` only when a person accepts it, with a reason in `notes` and a date in
   `acceptedUntil`. You never accept one.
5. `emberdoor.mjs register check services` and `emberdoor.mjs register check readiness`. Set `state` to `in-service` only when
   the user says so and both answer 0.

## What it covers and when to use it

Define what a running service promises (owner, hours, objectives, support path, restore runbook) and review the seven things it needs before somebody relies on it. Use before declaring a system in service, or when a system others use has no written contract. Not for writing the objectives (use define-slo), deploying, or running an incident.

## Read the result

| Exit | Meaning | What to do |
|---|---|---|
| 0 | the rows keep every rule | say so, with the number of rows and the boundary sentence |
| 1 | findings, one per line | fix the row with the user, or report it. Never edit a row or a date to silence a rule |
| 2 | could not measure | say what is missing and ask. Never call it clean |

No availability figure is stated unless it was computed from the user's own records, and nothing is operated while
the user is away.

The `restore-tested` line takes the proof a person gives. It does not judge the backup behind it: for that, where the log
of the backup job is refused as proof, use `emberdoor-infra:prove-backups`, when that plugin is installed.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/services.*` and `.emberdoor/registers/readiness.*`. Never edit their ignore file unasked.
