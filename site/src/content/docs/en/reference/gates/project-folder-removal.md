---
title: project-folder-removal
description: "Asks you before a shell command deletes or moves the folder that holds the project and its Emberdoor settings."
sidebar:
  order: 19
last_reviewed: "2027-01-01"
---

Asks you before a shell command deletes or moves the folder that holds the project and its Emberdoor settings.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | ask at `gate` and at `warn` (a skill-injected command: deny) |
| Override id | none |

## When it fires

A Bash or PowerShell command runs `rm -r`, `mv`, `Remove-Item -Recurse`, `Move-Item` or `Rename-Item` on a folder that holds the `.emberdoor/` of this project, or on a folder above it. `cd`, `~` and variables the command itself sets are followed. `rm -rf` is refused by [`rm-recursive-force`](/en/reference/gates/rm-recursive-force/) before this question.

In headless mode (`claude -p`) the question is a refusal: name what is to be removed inside the folder. There is no override, because the folder holds the files that decide which rules can be overridden.

## Example

Input:

```text
mv ../my-project /tmp/old
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `project-folder-removal`: It deletes or moves the folder that holds this project, with its Emberdoor settings and memory. Name what is to be removed inside the folder instead, or let the person do it.\nIn a session that nobody watches, this question is a refusal."}}
```

## Does not catch

A pattern (`rm -r ../*`), a variable the command does not set, `find … -delete` from a folder above, a program or script that deletes files, and the folder of another project.
