---
title: unreadable-input
description: "Denies a tool call whose hook payload cannot be read."
sidebar:
  order: 13
last_reviewed: "2026-12-24"
---

Denies a tool call whose hook payload cannot be read.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s); `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `mcp__.*`, 15 s) |
| Decision | deny at `gate` and at `warn` |
| Override id | none |
| Config switch | `enforcement: "off"` |

## When it fires

stdin is empty, is not valid JSON, is not a JSON object, or lacks the field the gate reads (`tool_input.command` for Bash, `tool_input.file_path` and the text field for Write, `tool_name` for connectors). A gate that throws is denied the same way, naming only the error type.

## Example

Input:

```text
{"tool_name":"Bash","tool_input":{}}
```

Result (exit 2, stderr):

```text
Emberdoor gate `guard-bash` denied this tool call because its hook input was unreadable: tool_input.command is missing or not a string.
A gate that cannot see what it is gating fails closed instead of letting the call through.
Top-level fields received: tool_name, tool_input.
Claude Code sends a JSON object carrying every field this gate reads. If this session runs in another tool that imports .claude/ hooks (its payload is not the Claude Code shape), Emberdoor's gates do not support that tool yet. Tell the person running this session; what they can do is described at https://emberdoor.federicocalo.dev/en/reference/hooks/.
```

## Does not catch

It never fires before `emberdoor init`, under `enforcement: "off"`, or (for the connector gate) under `connectors.gate: false`. `enforcement: "warn"` does not soften it. No override id exists. A payload from a tool that is not Claude Code is outside what the gates support. An unreadable payload names no working directory, so the project is looked for at `CLAUDE_PROJECT_DIR` and then at the hook process's own working directory. When neither is inside an initialised project the gate stays silent, by design: no project is found whose rules could apply. Inside a project, or with `CLAUDE_PROJECT_DIR` naming one, every unreadable payload is denied.
