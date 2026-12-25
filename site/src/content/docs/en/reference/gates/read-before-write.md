---
title: read-before-write
description: "Asks you to confirm the first write to an existing file this session has not read."
sidebar:
  order: 17
last_reviewed: "2026-12-25"
---

Asks you to confirm the first write to an existing file this session has not read.

## At a glance

| | |
|---|---|
| Hook script | `guard-write.mjs (ledger: track-read.mjs)` |
| Registered on | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s) |
| Decision | ask at `gate` and at `warn` |
| Override id | `read-before-write` in `.emberdoor/overrides.json`, with a reason and an expiry date |
| Config switch | `readBeforeWrite: false` |

## When it fires

The file exists, `readBeforeWrite` is not `false`, the payload has a `session_id`, and the session ledger holds no entry for the file. `track-read.mjs` fills the ledger on PostToolUse: a Read of the file, a Grep whose `path` is that file, or a successful Write, Edit or NotebookEdit of it. The ledger stores only a sha256 of the normalised path, at `.emberdoor/scratch/<session>/read-ledger.txt`.

## Example

Input:

```text
Write src/app.js (file exists, session demo-session never read it)
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`src/app.js` already exists and has not been read in this session, so this write would replace content that was never seen.\nRead the file first, or confirm the overwrite. To switch this check off for a while, add an expiring override for the gate `read-before-write` in .emberdoor/overrides.json."}}
```

## Does not catch

A new file is never gated, and without a session id the gate stays silent. A Grep over a directory does not mark its files as read. A file read through Bash (`cat`) is not recorded.
