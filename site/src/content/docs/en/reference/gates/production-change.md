---
title: production-change
description: "Asks you before a command that changes your production, as your project has listed it, when no agreed change covers it now."
sidebar:
  order: 29
last_reviewed: "2027-01-01"
---

Asks you before a command that changes your production, as your project has listed it, when no agreed change covers it now.

## At a glance

| | |
|---|---|
| Hook script | `guard-test-authorization.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | ask, whatever `enforcement` says (a skill-injected command: deny) |
| Override id | none |
| Config switch | `service.changeGate.enabled: false` (default) |

## When it fires

It is off until `service.changeGate` in `.emberdoor/config.json` has `"enabled": true` and a list of your own commands, each with its target. A Bash, Monitor or PowerShell command that runs one of them is then compared with the register `production-changes`. With an agreed change, or an open emergency with a reason, that names the target and is inside its time, the command goes on without a question from this gate, and one line with the id of the change goes to `.emberdoor/audit/actions.jsonl`. Without one you are asked, and the question says what is missing. You are also asked when the word that decides is in a variable, when the run starts later, and when the command is too long to be read and holds the words of a listed one. A setting that cannot be used asks on every shell command until it is put right.

A command a skill injects while loading cannot prompt, so there it is a deny; in headless mode (`claude -p`) the ask is a denial. `enforcement` and `overrides.json` do not change this gate. [The service plugin](/en/plugins/service/#ask-before-a-change-in-production) explains the list and the register.

## Example

Input:

```text
npm run deploy:prod
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `production-change`: this changes production, as this project has written it (\"npm run deploy:prod\" on shop), and no agreed change covers it now.\n- no change is recorded: the register production-changes does not exist\nWhat to do: write the change in the register production-changes (`emberdoor register show production-changes`) and let a person agree to it, or say yes here if this change is meant now. For an emergency, write a row of the kind \"emergency\" with its reason."}}
```

## Does not catch

A command you did not list, what a script or a task runs inside, a renamed program, a name put together from pieces, and the context a tool has chosen before, unless you leave out `when`. It judges the moment the command is given. It compares what is written: whoever can write in the project can write a change.
