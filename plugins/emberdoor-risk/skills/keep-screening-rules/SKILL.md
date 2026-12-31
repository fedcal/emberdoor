---
name: keep-screening-rules
description: Record the screening and monitoring rules of a product that handles money: which obligation each serves, who set its limit, and the test that shows it runs. Finds a rule with no passed test and one switched off by nobody. Use when someone says "do our payment checks work", "an examiner will ask about our monitoring" or after a change to that code.
user-invocable: true
argument-hint: "[path of the screening code]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: risk
  emberdoor.io: "screening code + obligations map -> .emberdoor/registers/financial-crime-rules.json"
license: Apache-2.0
---

# Keep the screening rules

An examiner follows one line: the obligation, the rule, its limit, the test. This register is that line.

**First: is this work agreed?** Run the check `engagement ready risk` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

**Ask first** who decided that such obligations apply to this product, and where that is recorded in the obligations map
(`/emberdoor-risk:map-obligations`). If nobody has, stop: whether they apply is not for you to say. If a person has decided
that they do not, save `"rows": [], "emptyBecause": "<who decided, and when>"`.

1. Find the rules in the code: each place that stops, holds or marks a payment or a customer. Include the ones that are
   switched off by a flag.
2. `emberdoor.mjs register show financial-crime-rules` prints the fields. One row for each rule, tied to its obligation.
3. Run each test and write what it said and the day. A test that passes when the rule is deleted tests nothing: remove the
   rule in a scratch copy and see the test fail before you write `passed`.
4. Ask who chose each limit. "It was in the code" is not a person.

```bash
emberdoor.mjs register check financial-crime-rules
```

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings | go through them with the owner; never change a state to silence one |
| 2 | could not measure; it wins over 1 | supply what it asks for; never report it as clean |

Answer with the rules that have no passed test, then the ones switched off, then the obligations no rule serves (compare
with the obligations map). Never say that a case must or must not be reported, that a customer is cleared, or that
the monitoring is enough: the responsible person does.

## Done when

- [ ] The check exits 0, or each finding is listed with the person who will close it.
- [ ] Each `passed` was seen to fail without its rule.

## Names of people

These rows name people, so the files stay out of git unless the user decides otherwise. Say so before writing them, and
give the line for their ignore file. Never edit that file unasked.
