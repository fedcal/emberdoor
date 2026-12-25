---
title: command-too-long
description: "Denies a Bash or PowerShell command longer than 100000 characters without checking it."
sidebar:
  order: 11
last_reviewed: "2026-12-25"
---

Denies a Bash or PowerShell command longer than 100000 characters without checking it.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny |
| Override id | none |
| Config switch | `enforcement: "off"` |

## When it fires

The command string is over `MAX_COMMAND_CHARS` (100000). Every rule is linear in length, and the cap keeps the check inside the 15 s hook timeout, because a gate that times out lets the call through.

## Example

Input:

```text
echo aaaa... (100001 characters)
```

Result (exit 2, stderr):

```text
Emberdoor gate `guard-bash` denied this command without checking it: it is 100006 characters long, above the 100000-character limit a gate can check inside its timeout.
Write the commands to a script file, read it, and run the script instead.
This limit has no override: an override would let through a command no rule has read.
```

## Does not catch

Nothing is judged for such a command, so the way out is to write the commands to a script file, read it, and run the script. It is a gate without an override, as `secrets` and `verify-before-claiming` are: the metric records the gate id `command-too-long`, and `guard-bash.mjs` does not consult `overrides.json` for it, because an override would let through a command no rule has read. An entry naming `command-too-long` in `overrides.json` has no effect.
