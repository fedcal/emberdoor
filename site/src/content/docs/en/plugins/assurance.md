---
title: emberdoor-assurance
description: "Prepares work for an examination: the documents an examiner asked for, the control tests and the audit plan. It gives no opinion."
sidebar:
  order: 15
last_reviewed: "2026-12-24"
---

`emberdoor-assurance` is **incubating** and off by default. Use it when somebody is going to examine your
work, or when you want to examine it yourself first. It keeps three lists and checks them.

:::caution[It gives no assurance]
It never issues an audit opinion, a certificate or a conclusion, and it never chooses a sample. Those
belong to the auditor or the person who answers for the test.
:::

Each list is a file in your project, `.emberdoor/registers/<name>.json`, or a `.csv` from a spreadsheet.
Every check ends the same way: **0** every rule holds, **1** there is something to look at, **2** it could
not be measured. A 2 is never a pass.

The name on your PATH is `emberdoor.mjs`. [How to run the command](/en/start/installation/#running-the-emberdoor-command)
shows the path and the alias.

## The documents an examiner asked for

Skill `/emberdoor-assurance:prepare-audit-file`, list `audit-requests`.

```bash
emberdoor.mjs register check audit-requests
```

One row for each item of the request list. The check names an item that has no file, an item set aside
without a reason and a name, a day that has passed, and a document that changed after you recorded it (when
the row holds its fingerprint).

```text
.emberdoor/registers/audit-requests.json:16  pbc-07  file  ready-without-file: is empty. Ready means the file is here.
```

## Did a control really run?

Skill `/emberdoor-assurance:test-controls`, list `control-tests`. One row is one test of one control over one
period. The check refuses a tester who owns the control, a sample larger than the number of cases, and a
result that does not agree with its count of exceptions. The person who chose the sample is recorded by
name, and the name of an agent is refused.

## What to examine, and when

Skill `/emberdoor-assurance:plan-internal-audit`, list `audit-units`. One row for each part of the business that
can be examined. The check names a part with no risk rating, an examiner who answers for that part, a
planned day that has passed, and a part left out of the plan without a reason and a name.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-assurance@emberdoor
/plugin enable emberdoor-assurance@emberdoor
```
<!-- gen:enable:end -->

With `emberdoor-business` enabled, the skills of this plugin start only on work that a person accepted: `/emberdoor-business:open-engagement`
writes down who asked, what for and until when. Without it they go on, and say in one line that the work is not tied to an engagement.

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `plan-internal-audit` | `/emberdoor-assurance:plan-internal-audit [year]` | `/emberdoor-assurance:plan-internal-audit 2027` |
| `prepare-audit-file` | `/emberdoor-assurance:prepare-audit-file [request list file]` | `/emberdoor-assurance:prepare-audit-file audit/request-list.csv` |
| `test-controls` | `/emberdoor-assurance:test-controls [control]` | `/emberdoor-assurance:test-controls "payments are approved by a second person"` |

| Skill | Use it when | Input → output |
|---|---|---|
| `plan-internal-audit` | Use for a yearly internal audit plan, when someone asks "what should we check first", or when a planned examination is late. Not for testing one control (test-controls), for the documents an examiner asked for (prepare-audit-file) or for a review of code (emberdoor-core audit sweep). | the owner's answers + project files -> .emberdoor/registers/audit-units.json, checked |
| `prepare-audit-file` | Use when someone sends a request list ("prepared by client", PBC list, documents for the audit, documents for the grant check) or when an examination has a date. It sends nothing and gives no opinion. Not for testing whether a control works (test-controls), for deciding what to examine (plan-internal-audit) or for checking code against a law (emberdoor-legal compliance-scan). | request list + project files -> .emberdoor/registers/audit-requests.json, checked |
| `test-controls` | Use when someone asks "does this approval really happen", "test our controls", or before an examiner tests them. The person chooses the sample; this skill never picks or sizes one. Not for collecting requested documents (prepare-audit-file), for deciding what to examine (plan-internal-audit) or for testing software (emberdoor-quality test-plan). | one control + its records -> .emberdoor/registers/control-tests.json, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `plan-internal-audit` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `prepare-audit-file` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `test-controls` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `audit-file-preparer` | `sonnet` | `medium` | 40 | all tools |  |
| `controls-tester` | `sonnet` | `medium` | 40 | all tools |  |
| `internal-audit-analyst` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `audit-file-preparer` | Use when an auditor, grant examiner or customer sent a list of requested documents and each item needs its file and fingerprint, or a reason. Do not use to test a control (controls-tester), to plan examinations (internal-audit-analyst), or to send anything. | `handoff.v2` → `.emberdoor/blackboard/<wave>/audit-file-preparer.json` |
| `controls-tester` | Use to re-perform one control over one period from the records and write the test down so a second person can repeat it. Do not use to choose or size a sample (a person does), to plan what gets examined (internal-audit-analyst), or to test software. | `handoff.v2` → `.emberdoor/blackboard/<wave>/controls-tester.json` |
| `internal-audit-analyst` | Use to examine another team's work against a named written criterion that you did not help produce, or to plan which areas are examined. Do not use to test one control over a period (controls-tester), to assemble an examiner's request list (audit-file-preparer), or to review code. | `handoff.v2` → `.emberdoor/blackboard/<wave>/internal-audit-analyst.json` |
<!-- gen:agents:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## What it does not do

- It does not judge whether a document is right, a sample large enough or a rating correct.
- It sends nothing to the examiner. You do.
- It does not write review or workpaper records yet.
- A file recorded without its fingerprint passes, and later changes to it are not seen.
