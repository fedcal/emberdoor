---
name: plan-study
description: Plan interviews or a survey so that the answers can carry a decision: the brief, the questions each tied to an objective, the consent text, where answers live and when they are deleted. Checks that raw answers stay out of git and out of reports. Use before asking people anything, or when someone says "write a questionnaire" or "we want to interview users". Figures come from report-survey.
user-invocable: true
argument-hint: "<study id>"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: research
  emberdoor.io: "a decision to take -> two registers + consent text"
license: Apache-2.0
---

# Plan a study with people

**Ask first which decision waits for the answers**, and what each possible result would change. If nothing would
change, say so: no study is needed.

## 1. The brief

`emberdoor.mjs register show studies` prints the fields. The analysis plan is written before the first answer: what will
be counted, for whom, and the smallest number of answers that will be reported. Say who the way of choosing people leaves out.

## 2. The questions

One row of `study-questions` each. `serves` copies one objective of the study, word for word. A question that serves none is
taken out, not given an objective. Then read each one for:

- a word that suggests the answer ("how useful was");
- two questions in one ("fast and clear");
- a scale with more good answers than bad ones;
- something people do not remember, or will not say.

These are judgements: list them for a person, who is named in `wordingReadBy`.

## 3. Consent and data

The consent text says who asks, why, what is kept, where, until when, and how to withdraw. You draft it;
`/emberdoor-legal:privacy-review` and a person read it. Raw answers never enter the repository.

## 4. Check, before the first person is asked and again before anything is published

```bash
emberdoor.mjs register check studies
emberdoor.mjs register check study-questions
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-study.mjs" --study <id> --answers <raw file> --report <report.md>
```

The last one finds a question outside the objectives, raw answers that git keeps, and in a report: e-mail
addresses, telephone numbers, names from a column of the answers, and answers copied word for word. It names the line and never
prints what it found. Every column has to be known: name it after its question (its id or its
text), or, once a person has looked and found nobody named in it, add `--no-names-in "<column>"`. It cannot see everything that tells who somebody is: a person reads the report before it leaves. Leave out `--answers` and `--report` while there are none.

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings; a line "could not measure" beside them says what was not looked at | go through them with the owner; never change a state to silence one; do not call the rest clean |
| 2 | nothing was found and something could not be measured; `register check` gives 2 also when it has findings | supply what it asks for; never report it as clean |

Never invent an answer, and never let a model play a participant. Report results with
`/emberdoor-research:report-survey`.

## Done when

- [ ] The three commands exit 0, or each finding is listed.
- [ ] A person has read the wording and the consent text, and is named.

## Names of people

These rows name people, so the files stay out of git unless the user decides otherwise. Say so before writing them, and
give the line for their ignore file. Never edit that file unasked.
