---
title: foundry-config
description: "Always asks before a Write, Edit or NotebookEdit touches a Foundry configuration file, in .foundry/ or outside the project."
sidebar:
  order: 17
last_reviewed: "2026-12-24"
---

Always asks before a Write, Edit or NotebookEdit touches a Foundry configuration file, in `.foundry/` or outside the project.

## At a glance

| | |
|---|---|
| Hook script | `guard-write.mjs` |
| Registered on | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s) |
| Decision | ask at `gate` and at `warn` |
| Override id | none |

## When it fires

The path is `.foundry/config.json`, the local layer file beside it, `overrides.json` or `approvals.json` in any `.foundry/` directory, or it is the global or the managed configuration file, matched as written, through symbolic links and by device and inode (a hard link). It is checked on its own, so a project's custom `protectedPaths` cannot drop it and a `protected-path` override cannot silence it. It stays on under `enforcement: "off"`, whichever layer set it, and a write to the local, the global or the managed file is asked in every session, also in a project that never ran `foundry init`. See [the configuration layers and their gate](/foundry/en/concepts/gates/#configuration-layer-files-are-always-gated).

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

It asks; it does not deny. In headless mode (`claude -p`) the ask cannot be answered. Bash writes to the same files are denied by `foundry-config-write`. No override and no config key switches it off, `enforcement: "off"` included. It does not see a write made outside a Claude Code session (another terminal, an editor, another program). A connector call that names one of these files is asked by the connector gate, with the same reason. In a project that never ran `foundry init` nothing is recorded for the question it asks: recording would create `.foundry/`.
