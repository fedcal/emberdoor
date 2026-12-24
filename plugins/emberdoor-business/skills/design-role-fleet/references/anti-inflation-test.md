# The anti-inflation test

A role exists only if its artifact can be named for this month. If you cannot name the artifact the
role will produce this month, the role does not exist yet. It is not created as active, and it is
not created as dormant either. A dormant role is a bet that a condition will hold later; it still
costs lines now, and in the audited fleet those lines were the largest maintenance cost.

## The test, as two questions

1. **Which artifact, at which path, will this role produce this month?** A path or an artifact type,
   such as `docs/insights/YYYY-MM.md` or `.emberdoor/blackboard/<wave>/<role>.json`. "Insights" is not
   an answer. "Analysis of the market" is not an answer.
2. **Which command proves it was produced?** A command with an exit code, such as
   `test -s docs/insights/2026-10.md`, or a count such as
   `find docs/insights -newermt '2026-10-01' | wc -l`.

Both answers must be written down before the role appears in the plan. If either is missing, the role
fails.

## Outcomes

| Answers | Result |
|---|---|
| Both given, and the command is run once and returns a value | Passes. The role can be active. |
| Both given, but the command returns nothing today | Passes only if the role is dormant, with a `verify:` trigger that is that same command. |
| An artifact is named but no command proves it | Fails. Name the command, then re-test. |
| No artifact can be named | Fails. The function is assigned to an existing role, or recorded as `unowned`. |

## A pass and a fail

**Pass.** `release-notes-writer`. Artifact: `CHANGELOG.md`, one entry per release. Command:
`grep -c '^## ' CHANGELOG.md`, which returns a count that rises with each release. The role can be
active, and its output is checkable by a reader.

**Fail.** `strategy-analyst`. Proposed artifact: "strategic analysis". No path, no type, no command.
The function it stands for is real, but no artifact of it exists. The correct result is `unowned`,
recorded in the plan, with the open question written down: who owns strategy, and what do they hand
over? A role would only hide that question.

## Counting the result

Report the test over all proposed roles as a proportion with its denominator:

```text
Anti-inflation test: 3 of 5 proposed roles pass (n=5). 1 fails for no artifact, 1 fails for no command.
```

A design that passes every role has not been tested hard enough. A design that fails every role has
usually been given no inventory. Both results are worth a sentence in the report.

## Why it is strict

In the audited fleet, 37.4% of the lines belonged to dormant roles (measured, 11,500 of 30,716 lines,
n=121 files). At least 25 roles appeared as message senders (measured, a floor, since a role that
worked without sending a message leaves no trace; n=128 messages). The test does not claim those roles were useless. It claims
that a role without a named artifact cannot be checked, and an unchecked role is the thing the
audit found drifting.
