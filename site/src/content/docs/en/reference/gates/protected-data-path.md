---
title: protected-data-path
description: "Keeps files declared as real personal data out of the conversation."
sidebar:
  order: 21
last_reviewed: "2026-12-31"
---

Keeps files declared as real personal data out of the conversation.

## At a glance

| | |
|---|---|
| Hook script | `guard-read.mjs`, `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Read\|Grep`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny |
| Override id | none |
| Config switch | `industry.protectedDataPaths` unset (default) |

## When it fires

A person listed folders or globs in `industry.protectedDataPaths`, and a Read, a Grep that shows lines, or a shell command would open one of them: by name, through a link, by a glob, as a folder that a search or a recursive copy reads through, or in what a git command would print (`git show`, `git diff`, `git log -p`). A name that holds an unknown variable or a pattern (`data/$F/list.csv`, `[a].csv`) is refused when a part that is written out fits a declared name, and the refusal asks to write the name out in full. Listing names, sizes or digests is allowed. The list of every state folder above the working directory counts, `enforcement: "warn"` does not soften it, and a mistake in another part of the `industry` block does not switch it off. When `config.json` cannot be read as a whole, the folders are taken from its text, and the start of the session says so. With no list the gate is silent.

## Example

Input:

```text
cat data/patients/list.csv
```

Result (exit 2, stderr):

```text
Emberdoor gate `protected-data-path` kept what this shell command reads out of the conversation: `data/patients` is declared as real personal data in `industry.protectedDataPaths`.
Work on synthetic or de-identified records instead: a fixture with the same fields and made-up values, or the structure only (column names, counts), which the person can paste.
To search the rest of the project, leave the folder out, for example `rg --glob '!<folder>/**'`. Only a person changes the list; this rule has no override.
```

## Does not catch

A program that opens the file by itself, a script, a comparison of whole folders (`diff -r data other`), a file you mention with `@` in the prompt, an MCP server, and data you did not declare. `enforcement: "off"` switches it off with the other gates. There is no override. Several variables of the same command that together have more than 400 combinations of values are read with each value once, not in every combination.
