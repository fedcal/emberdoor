---
title: foundry-config
description: "Always asks before a Write, Edit or NotebookEdit touches .foundry/config.json, overrides.json, approvals.json or decisions.jsonl."
sidebar:
  order: 18
last_reviewed: "2026-12-24"
---

Always asks before a Write, Edit or NotebookEdit touches `.foundry/config.json`, `overrides.json`, `approvals.json` or `decisions.jsonl`.

## At a glance

| | |
|---|---|
| Hook script | `guard-write.mjs` |
| Registered on | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s) |
| Decision | ask at `gate` and at `warn` |
| Override id | none |
| Config switch | `enforcement: "off"` |

## When it fires

The path matches `**/.foundry/(config|overrides|approvals).json` or `**/.foundry/decisions.jsonl`, checked on its own so a project's custom `protectedPaths` cannot drop it and a `protected-path` override cannot silence it.

## Example

Input:

```text
Write .foundry/config.json
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`.foundry/config.json` is part of Foundry's own configuration, which decides whether every Foundry gate is on and what it lets through, so a change to it is always confirmed by a person.\nConfirm only if you asked for this change."}}
```

## Does not catch

It asks; it does not deny. In headless mode (`claude -p`) the ask cannot be answered. Bash writes to the same files are denied by `foundry-config-write`. No override and no config key switches it off other than `enforcement: "off"`.
