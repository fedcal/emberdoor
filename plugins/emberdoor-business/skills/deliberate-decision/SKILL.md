---
name: deliberate-decision
description: Prepares a hard decision with separate views, a critic and the dissent kept. Use when every option hurts or one voice always wins. It costs several agents. Not for weighted options (frame-strategy).
argument-hint: "\"<question>\" | <record.json> --check"
user-invocable: true
model: opus
effort: high
metadata:
  emberdoor.vertical: business
  emberdoor.io: "a question -> .emberdoor/deliberations/<name>.json, checked"
license: Apache-2.0
---

# Deliberate before a hard decision

One blended answer hides who disagreed. Here each view is written apart, and the person sees the disagreement before choosing.
Say first how many agents you will run, and wait for a yes. `--check` runs step 5 only.

## What it covers and when to use it

Prepare a hard decision with separate views - a one-page brief, one agent for each view that never sees the others, a critic who gave no view, and a synthesis that keeps every dissent - then record what the person chose and the day to look at the result. Use when a decision touches several departments, when every option hurts, or when one voice has been winning. Costs several agent runs. Never decides. Not for options with weighted scores (frame-strategy), for a technology choice (emberdoor-research evaluate-technology), or for a decision that is cheap to undo.

## 1. The brief

One page, agreed with the user: the question, the options including carrying on as today, whether it can be undone, the number
that will show it worked. It is the only thing every agent receives, with the evidence.

## 2. The views

Start one agent for each view, in separate contexts, with the brief and the evidence and nothing else. Never paste one view
into the prompt of another. Use the agents that own the subject, for example `business-case-analyst`, `positioning-strategist`,
`security-architect` or `privacy-engineer`, not invented characters. `business.deliberationRoles` lists the ones each type of
decision needs.

Each returns its view, its claims with a source and a grade from `grade-evidence`, and its dissent: what it would object to
even if it lost. Text made by a model is not evidence and has no grade.

## 3. The critic

One agent that gave no view receives all of them and argues against them: what is assumed, what was not measured, what all of
them missed.

## 4. The synthesis, then the person

Copy every dissent word for word, with its reason. Say where the views agree and where they do not. Recommend nothing that no
view said. Then ask the user to choose, and write their name, their choice, the result to expect and the day to look. An empty
`decision` stays empty until a person fills it.

```json
{
  "type": "pricing",
  "brief": { "question": "", "options": ["", "Carry on as today"], "reversible": true, "successMeasure": "", "context": "" },
  "views": [{ "agent": "", "text": "", "claims": [{ "text": "", "grade": "B", "source": "" }], "dissent": [{ "point": "" }] }],
  "critique": { "agent": "", "text": "" },
  "synthesis": { "text": "", "dissents": [{ "agent": "", "point": "", "reason": "" }] },
  "decision": { "by": "", "chosen": "", "decidedOn": "", "expectedResult": "", "reviewOn": "", "actualOutcome": "" }
}
```

## 5. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/deliberation-lint.mjs .emberdoor/deliberations/<name>.json
```

`1` names each view that repeats another's words, each dissent that was lost, each claim with no grade, and a decision nobody
took. `2` means it could not measure, for example because `business.deliberationMinViews` is not set. Fix a repeated view by
running it again, not by changing the words.

Then ask `decision-steward` to keep the decision. `review-due.mjs` lists it when its day has passed and no outcome is written.
