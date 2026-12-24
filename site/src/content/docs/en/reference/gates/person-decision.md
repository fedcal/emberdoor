---
title: person-decision
description: "Asks you before a shell command runs emberdoor decide, which records your decision, and shows the question and the chosen answer."
sidebar:
  order: 16
last_reviewed: "2026-12-24"
---

Asks you before a shell command runs `emberdoor decide`, which records your decision, and shows the question and the chosen answer.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | ask at `gate` and at `warn` |
| Override id | none |
| Config switch | `enforcement: "off"` |

## When it fires

A Bash or PowerShell command holds the word `decide` right after the `emberdoor` command, or together with the id of an item (`d-…`) or `--choose`; or `--choose` with the command or an id; or a call of `decide` from `lib/decisions.mjs`. The words are looked for anywhere: inside `bash -c`, behind `npx` or `script`, in a heredoc given to Python. You are not asked when every command of the line is one that only reads, prints, searches or stores text (`cd`, `ls`, `grep`, `rg`, `cat`, `sed -n 1,80p`, `sort`, `uniq`, `wc`, `echo`, `find … -exec grep`, `git add`, `git commit` and a few more), or is `emberdoor decide --help`; in doubt, you are. The question comes from `emberdoor decisions --json`, stopped after 3 seconds; if it cannot be read, you are asked without it. If the same command also writes a protected path, one prompt holds both questions. A command a skill injects while loading cannot prompt, so there it is a deny.

## Example

Input:

```text
emberdoor decide d-3f9a1c20be --choose sign --by "Ada Example"
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `person-decision`: `emberdoor decide` records the decision of a person, and here a program would answer in their place.\nquestion: May we publish these terms?\nabout: docs/terms.md\nprepared by: compliance-engine\nanswer: sign\nSay no, and run the command yourself in a terminal of your own if this is your decision."}}
```

## Does not catch

A command whose words are put together while it runs, and a script that makes the call from a file. The command itself is the second barrier: it refuses a shell opened by Claude Code, and any input or output that is not a terminal. Neither is a lock: a program that runs under your account can pass both, and the record does not show it afterwards. A needless question can still come up: a line that holds the words together with a program that is not on that list, a comment or an unusual expansion is asked. In headless mode (`claude -p`) the ask is a denial. There is no override.
