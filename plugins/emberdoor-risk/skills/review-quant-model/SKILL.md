---
name: review-quant-model
description: Review a model that prices, reserves, scores or values, by somebody who did not build it. Records each assumption with its source or its author, compares two runs with the same seed and inputs, and computes the result again by another route. Use when someone says "can we trust this spreadsheet", "review the pricing model" or "where does this number come from". Not for training or scoring a classifier.
user-invocable: true
argument-hint: "<model or workbook>"
model: sonnet
effort: high
metadata:
  emberdoor.vertical: risk
  emberdoor.io: "model + inputs -> .emberdoor/registers/model-assumptions.json + findings"
license: Apache-2.0
---

# Review a quantitative model

**Who built it?** If it was this session, say so and stop: a review by the author is not one. Hand it to the
`quantitative-model-reviewer` agent, or to a person.

**First: is this work agreed?** Run the check `engagement ready risk` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## 1. Assumptions

Go through the code or the workbook and list every number that is not an input: rates, shares, cut-off days, caps.
`emberdoor.mjs register show model-assumptions` prints the fields. A published value has the page and the day it was read; a
table has its publisher and edition; a chosen one has the person and the reason.

```bash
emberdoor.mjs register check model-assumptions
```

## 2. The same result twice

Run the model twice into two folders, write `runs.json` as the header of the script shows, and compare:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-model-runs.mjs" <runs.json>
```

A model with no recorded seed or inputs answers 2. That is a finding of the review, not a detail.

## 3. Another route

Compute the result from the inputs in a different way, and print the command. Where the two differ, go from the total to the
parts until one formula explains the gap, and name its file and line or its cell. Then try nothing, one row, the
largest value and a negative one.

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings; a line "could not measure" beside them says what was not looked at | go through them with the owner; never change a state to silence one; do not call the rest clean |
| 2 | nothing was found and something could not be measured; `register check` gives 2 also when it has findings | supply what it asks for; never report it as clean |

## 4. Answer

Findings with their place, the largest effect first; the assumptions that move the result most; the numbers in the code
that no row declares; what was not tried. Never that reserves are adequate, a price sound or the model fit for use.

## Done when

- [ ] Both checks were run and their exit codes are in the answer.
- [ ] The second computation is printed with its command.
- [ ] In a wave, `separation-check.mjs` was run on its folder: `/emberdoor-core:contracts` gives the command.
