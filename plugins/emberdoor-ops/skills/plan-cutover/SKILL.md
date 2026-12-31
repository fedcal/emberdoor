---
name: plan-cutover
description: Plan the move of a live system in waves that can each be undone, rehearse the switch with timed steps, and check both before the day. Also checks that a repository still uses your shared pipeline and container files as given. Use when someone says "we are moving to another server", "migrate the database" or "what if the switch fails". Not for a normal release (deploy-strategy).
user-invocable: true
argument-hint: "<migration.json>"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: ops
  emberdoor.io: "system to move -> migration.json with rehearsals"
license: Apache-2.0
---

# Plan and rehearse a cut-over

**You prepare and rehearse; a person switches.** Never run a step against the live system.

## 1. The waves

Ask what must keep working, how long it may stop, and who decides to go back, by when. Then write `migration.json` as the header
of `check-cutover.mjs` shows. Each wave has `cutover`, `verify` and `rollback`, and `data-reconcile` when it moves data: the
count or sum that must be equal on both sides. Say how data written after the switch come back on a rollback; that is the
step people forget.

Where there is no way back, write `irreversible` with the reason, the backup and its day, and check that somebody restored that
backup once.

## 2. The rehearsal

On a copy, run each step, the rollback too, and write when it started and ended, with the zone. Use the times the
commands print, never an estimate.

## 3. Check

The owner sets how old a rehearsal may be: `migration.rehearsal.maxAgeDays` in the project configuration, which they edit themselves.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-cutover.mjs" <migration.json>
```

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings; a line "could not measure" beside them says what was not looked at | go through them with the owner; never change a record to silence one; do not call the rest clean |
| 2 | nothing was found and something could not be measured | supply what it asks for; never report it as clean |

## Shared files

To keep several repositories on one pipeline, list its files in `paved-path.json` and check each repository that uses them:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-paved-path.mjs" --provider <folder> --consumer <folder>
```

## Done when

- [ ] The check exits 0 on the day before the switch, not only on the day of the plan.
- [ ] The person who may call the rollback is named, with the last minute at which it still works.
