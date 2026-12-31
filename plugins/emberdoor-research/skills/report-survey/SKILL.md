---
name: report-survey
description: Computes survey percentages from raw answers, with sample and base, and checks a report against them. Use before quoting a share of users. Not for satisfaction scores (report-experience).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[study file]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: research
  emberdoor.io: "raw responses and study -> figures with n and base"
license: Apache-2.0
---

# Report a survey without going beyond its answers

## What it covers and when to use it

Compute survey percentages from the raw response file, each with its n and base, with synthetic answers excluded, small groups suppressed and the sampling method stated, then check that a written report quotes only computed figures. Use when reporting a user survey, a questionnaire or a poll, or before quoting "x% of users" anywhere. It sends no survey and contacts nobody. Not for satisfaction scores tracked over time (emberdoor-support report-experience).

## When not to use

Writing the questionnaire, inviting people, or reading free-text answers. A model's answer is never
reported as a person's.

## Prepare

1. The response file is CSV: an `origin` column (`human` or `synthetic`) and one column per closed
   question. Raw files stay outside the project or ignored by Git; remove names, addresses, ids,
   timestamps and free text first, and never read them into the conversation.
2. Write `study.json` next to it, asking the user how people were chosen:

```json
{ "responses": "responses.csv",
  "sampling": { "method": "link posted in the project's channel", "probability": false },
  "questions": [ { "id": "uses", "options": ["daily", "weekly", "rarely"] },
                 { "id": "role", "options": ["developer", "other"] } ],
  "by": ["role"] }
```

3. `research.survey.minBase` in `.emberdoor/config.json` has no default. Ask for it.

## Compute, then check the text

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/report-survey.mjs --study <study.json> --root .
node ${CLAUDE_PLUGIN_ROOT}/scripts/report-survey.mjs --study <study.json> --check <report.md> --root .
```

| Exit | Say |
|---|---|
| 0 | the figures as printed, with n, base, the excluded synthetic rows and the sampling sentence |
| 1 | the defect, or each percentage in the report that no computation gives. Correct the text, not the data |
| 2 | why nothing, or not everything, could be computed: a withheld table is a 2 too. Quote no withheld figure |

A percentage in the text that happens to equal another figure passes the check: read the sentence
against the table yourself. Never generalise beyond the people who answered.
