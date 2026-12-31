---
name: synthesise-interviews
description: Plans user interviews or usability sessions and turns transcripts into quoted insights. Use before the first session or when notes must become findings. Not for survey figures (report-survey).
argument-hint: "<study.json> [--check]"
user-invocable: true
model: opus
effort: high
metadata:
  emberdoor.vertical: research
  emberdoor.io: "a question + transcripts -> plan and located insights, checked"
license: Apache-2.0
---

# From interviews to insights that hold

`--check` runs step 4 only and writes nothing.

## What it covers and when to use it

Plan a small user study before the first session - question, method, how many people and why, where the consents are kept - then write insights that each quote what several people said, at a line or time of the transcript, and check that the words are really there. Use before interviews or usability sessions, when notes must become findings, or when an insight has no quote behind it. Personal data stays in the project, and participants are codes. Never invents a quote or a participant. Not for survey percentages (report-survey), for grading a business claim (emberdoor-business grade-evidence), or for learning a business domain (research-domain).

## 1. The plan, before the first session

One JSON file. The user decides each value: the question, the method, how many people and why that many, where the record of
the consents is.

```json
{
  "plan": { "question": "", "method": "", "participants": 6, "participantsWhy": "", "consentRecord": "study/consents.md", "writtenOn": "2027-01-10" },
  "sessions": [{ "participant": "P1", "on": "2027-01-15", "transcript": "study/p1.md" }],
  "insights": [{ "id": "I-1", "text": "", "excerpts": [{ "participant": "P1", "line": 42, "quote": "" }] }]
}
```

Transcripts are personal data. Before the first one, `privacy-review` in `emberdoor-legal` says what must be settled, and the
user decides whether these files stay out of git. Participants are codes, never names. Do not copy a transcript into another
file, a ticket or a message.

## 2. Read, then group

Read each transcript whole before writing anything. Mark what people did and what they said they would do apart: the second is
weaker. Then group.

## 3. Write the insights

One sentence each, about the people, not about your solution. Copy each excerpt word for word, with its line, or with the
`time` written in the transcript. Look for the person who said the opposite, and write that too. If only one person said it, it
is a question for the next study, not an insight.

## 4. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/insight-lint.mjs study/checkout.json
```

`1` names the insight and the excerpt that is not where it says, the insight with too few people, a plan written after a
session, a missing record of the consents, or a participant written as a name. `2` means that it could not measure: a
transcript it cannot read, or `research.insights` not set. How many excerpts and people an insight needs is the user's choice.

A small study shows that something happens. It does not show how often. Never write a percentage from it.
