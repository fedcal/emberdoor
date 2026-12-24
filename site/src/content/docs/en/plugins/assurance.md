---
title: foundry-assurance
description: "Prepares work for an examination: the documents an examiner asked for, the control tests and the audit plan. It gives no opinion."
sidebar:
  order: 15
last_reviewed: "2026-12-24"
---

`foundry-assurance` is **incubating** and off by default. Use it when somebody is going to examine your
work, or when you want to examine it yourself first. It keeps three lists and checks them.

:::caution[It gives no assurance]
It never issues an audit opinion, a certificate or a conclusion, and it never chooses a sample. Those
belong to the auditor or the person who answers for the test.
:::

Each list is a file in your project, `.foundry/registers/<name>.json`, or a `.csv` from a spreadsheet.
Every check ends the same way: **0** every rule holds, **1** there is something to look at, **2** it could
not be measured. A 2 is never a pass.

The name on your PATH is `foundry.mjs`. [How to run the command](/foundry/en/start/installation/#running-the-foundry-command)
shows the path and the alias.

## The documents an examiner asked for

Skill `/foundry-assurance:prepare-audit-file`, list `audit-requests`.

```bash
foundry.mjs register check audit-requests
```

One row for each item of the request list. The check names an item that has no file, an item set aside
without a reason and a name, a day that has passed, and a document that changed after you recorded it (when
the row holds its fingerprint).

```text
.foundry/registers/audit-requests.json:16  pbc-07  file  ready-without-file: is empty. Ready means the file is here.
```

## Did a control really run?

Skill `/foundry-assurance:test-controls`, list `control-tests`. One row is one test of one control over one
period. The check refuses a tester who owns the control, a sample larger than the number of cases, and a
result that does not agree with its count of exceptions. The person who chose the sample is recorded by
name, and the name of an agent is refused.

## What to examine, and when

Skill `/foundry-assurance:plan-internal-audit`, list `audit-units`. One row for each part of the business that
can be examined. The check names a part with no risk rating, an examiner who answers for that part, a
planned day that has passed, and a part left out of the plan without a reason and a name.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `foundry-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/foundry
/plugin install foundry-assurance@foundry
/plugin enable foundry-assurance@foundry
```
<!-- gen:enable:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `plan-internal-audit` | `/foundry-assurance:plan-internal-audit [year]` | `/foundry-assurance:plan-internal-audit 2027` |
| `prepare-audit-file` | `/foundry-assurance:prepare-audit-file [request list file]` | `/foundry-assurance:prepare-audit-file audit/request-list.csv` |
| `test-controls` | `/foundry-assurance:test-controls [control]` | `/foundry-assurance:test-controls "payments are approved by a second person"` |

| Skill | Use it when | Input → output |
|---|---|---|
| `plan-internal-audit` | Use for a yearly internal audit plan, when someone asks "what should we check first", or when a planned examination is late. Not for testing one control (test-controls), for the documents an examiner asked for (prepare-audit-file) or for a review of code (foundry-core audit sweep). | the owner's answers + project files -> .foundry/registers/audit-units.json, checked |
| `prepare-audit-file` | Use when someone sends a request list ("prepared by client", PBC list, documents for the audit, documents for the grant check) or when an examination has a date. It sends nothing and gives no opinion. Not for testing whether a control works (test-controls), for deciding what to examine (plan-internal-audit) or for checking code against a law (foundry-legal compliance-scan). | request list + project files -> .foundry/registers/audit-requests.json, checked |
| `test-controls` | Use when someone asks "does this approval really happen", "test our controls", or before an examiner tests them. The person chooses the sample; this skill never picks or sizes one. Not for collecting requested documents (prepare-audit-file), for deciding what to examine (plan-internal-audit) or for testing software (foundry-quality test-plan). | one control + its records -> .foundry/registers/control-tests.json, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `plan-internal-audit` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Disallowed tools: `mcp__*` |  | no |
| `prepare-audit-file` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Disallowed tools: `mcp__*` |  | no |
| `test-controls` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|

| Agent | Use it when | Writes |
|---|---|---|
<!-- gen:agents:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## What it does not do

- It does not judge whether a document is right, a sample large enough or a rating correct.
- It sends nothing to the examiner. You do.
- It has no role agents yet, and it does not write review or workpaper records.
- A file recorded without its fingerprint passes, and later changes to it are not seen.
