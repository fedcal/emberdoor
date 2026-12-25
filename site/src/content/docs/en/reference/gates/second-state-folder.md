---
title: second-state-folder
description: "Refuses a write that would create a second state folder in a project that already has one, and names the folder to use."
sidebar:
  order: 17
last_reviewed: "2026-12-25"
---

Refuses a write that would create a second state folder in a project that already has one, and names the folder to use.

## At a glance

| | |
|---|---|
| Hook script | `guard-write.mjs`, `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny |
| Override id | none |

## When it fires

The project was started when the plugin had another name, so its state folder has that name, and a file tool or a shell command would create the folder under the present name beside it. The names are listed in `lib/names.mjs`. Once both folders exist this gate says nothing: both are read, and the stricter value of each setting applies.

## Example

Input:

```text
Write <the other name>/scratch/notes.md, in a project whose folder is <its folder>
```

Result (exit 2, stderr):

```text
This project keeps its state in `<its folder>/`, and this write would create a second folder, `<the other name>/`, beside it. Use the same path under `<its folder>/` instead. The two names stand for the same folder: `<its folder>/` is the one this project was started with.
```

## Does not catch

A shell path held in a variable or written after a `cd` that cannot be followed, a write made by a child process, a git command that brings the other folder, and a folder you create yourself. A second folder can only tighten a project, never loosen it. `enforcement: "off"` switches this gate off with the others.
