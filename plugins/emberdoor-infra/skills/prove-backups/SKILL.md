---
name: prove-backups
description: Keeps a register of backups where only a restore really tried counts. Use when someone says we have backups, before a risky upgrade, or when asked for restore evidence. It runs no backup.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[system]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: infra
  emberdoor.io: "restore records + the owner's answers -> .emberdoor/registers/backups.json, checked"
license: Apache-2.0
---

# Prove that the backups can be restored

## What it covers and when to use it

Keep a register of backups in which only a restore somebody really tried counts, together with a copy an intruder cannot delete and a failure alert that reached a person. Use when someone says "we have backups", before a risky migration or upgrade, when a customer or an auditor asks for restore evidence, or when the last restore is old. The log of the backup job, named in jobRecord of the same row, is never accepted as proof. It runs no backup and no restore. Not for recovery objectives of a whole business (emberdoor-risk plan-continuity).

## Fill it

1. Run `emberdoor.mjs register show backups` to read the fields and the rules. With no file yet, start from
   `emberdoor.mjs register example backups` and replace every example row.
2. Ask what would hurt to lose: databases, files, whole machines, configuration, the service that holds the accounts.
   One row each. Ask also what has no backup at all, and say it: the register cannot.
3. For each one ask when somebody last restored it. If nobody did, leave `lastRestoreOn` empty and let the check say it.
   Never infer a restore from a job log, a dashboard or a green icon. `jobRecord` keeps that log, and it proves nothing.
4. A restore row needs who did it, where, how long it took, and a file with the commands, their output and what was
   compared. `data-compared` means a person compared rows, files or totals with the original. A service that
   started is `started-only`.
5. `protection`: could somebody with full control of the live system delete this copy? If yes, it is `neither`. A second
   folder, a mirrored disk or a synchronised bucket is `neither`.
6. `alertRecord` is the alert as it arrived to a person, after a failure caused on purpose. An alert that was sent is not
   an alert that arrived.
7. A `directory-service` row, such as Active Directory, also needs `directoryPlan`: the written plan for losing every replica
   at once. Microsoft asks to practise that plan
   [at least once a year](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-devise-a-plan)
   (read on 2026-12-24).

## Choose how old a restore and a copy may be

The check needs `infra.backups.maxRestoreAgeDays` and `infra.backups.maxCopyAgeDays` in `.emberdoor/config.json`. Neither has a
default. Ask the person for the numbers, and let them write them in their own editor:

```json
{ "infra": { "backups": { "maxRestoreAgeDays": 90, "maxCopyAgeDays": 7 } } }
```

90 and 7 only show the shape. They are not advice.

## Check

```bash
emberdoor.mjs register check backups
```

If the command does not know `register`, `emberdoor-core` is too old: say so and stop, because nothing was checked.

| Exit | Do this |
|---|---|
| 0 | Give each backup, the day of its last restore and how long it took. |
| 1 | Say `never-restored` and `restore-failed` first: today those are not backups. Propose the smallest restore that proves something. |
| 2 | Say what is missing, usually the register or the limit. Never call it clean. |

Close with the boundary sentence.

## Propose a restore, do not run it

Write the steps for the person: into an empty place on another machine, never over the live data; with the network
to production closed; the time at the start and at the end; what will be compared. If the copy holds personal data, the test
place needs the same protection as the original, and the restored data is deleted afterwards. The person runs it and
brings back the output for `restoreRecord`.

Why each rule is there: CISA asks for [offline backups, tested regularly](https://www.cisa.gov/stopransomware/ransomware-guide), and in
[GitLab's outage of January 2017](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/) the messages about failed
backups were rejected by the mail server and nobody owned the test (both read on 2026-12-24).

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/backups.*`. Never edit their ignore file unasked.
