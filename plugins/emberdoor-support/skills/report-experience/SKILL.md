---
name: report-experience
description: Computes satisfaction, NPS and effort scores from raw answers, with their response rate. Use before quoting a score. Not for research with a brief and a sample (report-survey).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[study file]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: support
  emberdoor.io: "raw answers and study -> figures with their base"
license: Apache-2.0
---

# Report what the answers show

A figure exists only if the script printed it. Never estimate, round up, fill a gap or repeat a
score typed somewhere else.

## What it covers and when to use it

Compute customer satisfaction, recommendation and effort figures from the raw answers, each printed with its number of answers, period and response rate, and withheld when too few people answered. Use before quoting a satisfaction score in a report, a page or a message, after exporting survey answers, or when someone gives a score with no file behind it. It sends no survey and contacts no customer. Not for research with a brief and a sample (emberdoor-research report-survey).

## When not to use

Writing a reply to a customer, sending a survey, or comparing two periods: this computes one window
and tests no difference.

## Prepare

1. The user keeps the answers outside the project, or in a file Git ignores, with three columns:
   `date`, `question`, `score`. Remove every other column before the script sees the file, and do
   not read names, addresses or free text into the conversation.
2. Write `study.json` next to it. Ask the user for every value; take none from habit.

```json
{ "responses": "answers.csv",
  "window": { "from": "2027-01-01", "to": "2027-01-31" },
  "asked": { "satisfaction": 200 },
  "questions": { "satisfaction": { "figure": "share-at-least", "scale": [1, 5], "satisfiedFrom": 4 } } }
```

The figures are `share-at-least`, `top-minus-bottom` (`promotersFrom`, `detractorsTo`) and `mean`.

3. `support.experience.minResponses` in `.emberdoor/config.json` has no default. Ask how few answers
   are too few.

## Compute

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/experience-metrics.mjs --study <study.json> --root .
```

| Exit | Say |
|---|---|
| 0 | each line as printed, with its definition, n, window and response rate, then the boundary line |
| 1 | the defect. No figure from this run may be quoted |
| 1 and 2 at once | the exit is 2 and the defect is still printed: report both |
| 2 | which figure was withheld or missing and why. Quote only the lines that were printed |
