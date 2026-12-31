---
title: Leave a run unattended
description: Let Claude Code work on a schedule with nobody present, allow single actions in advance for one run, and read what was done and what waits for you.
sidebar:
  order: 22
last_reviewed: "2026-12-31"
---

Use this page to let a session run while you are away. Whatever is outward, paid, irreversible or part of a
regulated profession waits for you, unless you allowed that one action for that one run.

Prerequisites: the `emberdoor-core` and `emberdoor-ops` plugins, Node.js 22 or later, a project where you ran
`emberdoor init`, and a scheduler of your own (cron, launchd, a CI job). Emberdoor has no daemon.
`<emberdoor-core>` and `<emberdoor-ops>` are the folders of the installed plugins.

:::caution
This was tested with a program that plays Claude Code, not with a real `claude -p` session. Try it first on a project
where nothing can go wrong, and read [what it does not do](/en/start/limits/#what-a-run-with-nobody-present-does-and-does-not-do).
:::

## 1. Write the run sheet

Save it as `.emberdoor/run-sheets/weekly-review.json`:

```json
{
  "schema": "run-sheet.v1",
  "name": "weekly-review",
  "goal": "Review the open decisions and write reports/week.md",
  "tokenBudget": 50000,
  "schedule": "0 7 * * 1",
  "heartbeatSeconds": 900,
  "tools": ["Read", "Grep", "Write", "Bash"],
  "commands": ["npm test"],
  "actions": [
    {
      "tool": "mcp__mail__send_email",
      "input": { "to": "ann@example.com" },
      "free": ["subject", "body"],
      "howMuch": "once",
      "toWhom": "ann@example.com"
    }
  ],
  "regulated": [{ "path": "reports/vat.md", "act": "tax-return-filing" }]
}
```

- `commands` are whole shell commands the run may use. A command that sends something out is refused here: it belongs in `actions`.
- `actions` are requests, not permissions. `input` holds the exact values the call is held to; `free` names the values that are not checked. `toWhom` and `howMuch` must be written in `input`, so that what you read is what is checked. For a payment, `howMuch` is the amount.
- `regulated` names the files that are drafts for a professional.
- `schedule` is a note for you: your scheduler reads its own configuration.

```bash
node <emberdoor-core>/scripts/run-sheet-lint.mjs weekly-review
```

Exit code 0: it can be used. 1: something is wrong, for example a missing `tokenBudget`. 2: there is no such sheet.

## 2. Allow an action for the next run

In a terminal of your own, not through Claude Code:

```bash
node <emberdoor-core>/bin/emberdoor.mjs decisions
node <emberdoor-core>/bin/emberdoor.mjs decide d-0123456789 --choose allow --by "Your Name" --expires 2027-01-31
```

The question shows the run, the tool, the amount, the recipient and every value that is checked. The answer holds for that
run only, for one time, until the day you give. If the sheet changes, it no longer counts. The run after asks again.

## 3. Start it from your scheduler

```bash
cd /path/to/project
node <emberdoor-ops>/scripts/supervise-run.mjs \
  --heartbeat .emberdoor/unattended/weekly-review/heartbeat --seconds 900 --grace 10 \
  -- node <emberdoor-core>/scripts/unattended-run.mjs start weekly-review
[ $? -eq 124 ] && node <emberdoor-core>/scripts/unattended-run.mjs wrap-up weekly-review
```

When no tool call is made for 900 seconds, the supervisor ends the program and everything it started in its group, and
the last line writes the account of the stopped run. Give more seconds than your longest single command takes. To stop a
run yourself, send TERM to the supervisor.

## 4. Read what happened

The run prints its wrap-up and keeps it in `.emberdoor/unattended/weekly-review/wrap-up-1.json`: the files written, each
allowed action with the person who allowed it, what waits, the files awaiting a professional, and the tokens when Claude
Code reports them. Exit code 0: nothing needs you. 1: something does. 2: the run did not start.

What waits is also in `emberdoor decisions`. Do it yourself, or ask for it in a later sheet, then answer `noted`.
