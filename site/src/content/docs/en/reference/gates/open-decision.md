---
title: open-decision
description: "Asks you before the listed commands that prepare a release while a decision that holds releases is open."
sidebar:
  order: 22
last_reviewed: "2026-12-31"
---

Asks you before the listed commands that prepare a release while a decision that holds releases is open.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | ask at `gate` and at `warn` |
| Override id | none |
| Config switch | `industry.packs` unset (default) |

## When it fires

The project names an industry pack in `industry.packs`, that pack has a question only a person answers (for health software: what is it intended for?), nobody has recorded an answer with a name and a day (an answer that takes the other questions away also needs what it is based on), and the command creates a tag, a release or a published package: `git tag v1.0.0`, `git push --tags`, `gh release create`, `npm publish`, `docker push`, a script called `release` or `publish`, and the like. A recorded answer that says no holds it too, and so does a profile that says the opposite of the decision.

## Example

Input:

```text
git tag v1.0.0
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `open-decision`: This command prepares a release, and a question that holds releases is open:\n- healthcare d1: What is this software intended for? Is it a medical purpose: diagnosis, prevention, monitoring, prediction, prognosis, treatment or alleviation of disease; the same, or compensation, for an injury or a disability; the study or change of the body or of a process in it; information from samples of the body? For the product owner. Nobody has recorded an answer.\nThe person named there writes the answer in .emberdoor/industry/decisions/ (`emberdoor industry decisions new <pack> <decision>` makes the empty form). Emberdoor never answers it."}}
```

## Does not catch

A release made on a web page or by a pipeline, and a publishing command it does not know. It reads the name in the record and cannot prove who typed it. `enforcement: "off"` switches it off. In headless mode (`claude -p`) the ask is a denial.
