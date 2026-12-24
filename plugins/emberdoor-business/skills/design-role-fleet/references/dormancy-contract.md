# The dormancy contract

A dormant role is one that is designed, documented and kept, but not launched until a stated
condition holds. The contract below makes that condition checkable and makes the dormant state
visible in three places at once. If any one of them is changed without the others, the lint fails.

## Why three places

The audited fleet marked dormancy in three places: a body section, a description prefix, and a
chart column, all edited by hand. One dormant role had all three markers in place, yet it appeared
in ten messages, all on one day, and no marker was ever removed (measured, n=47 dormant roles, n=1
contradicting role). The marker said "do not launch", and the traffic shows the role working anyway.
The lint checks the section and the prefix. It does not check the chart, so if the project keeps a
chart, the chart must be generated from the same files, never typed beside them.

## The three parts

Every dormant role carries all three.

**1. A body section with an exact heading and a trigger:**

```markdown
## Status: dormant — trigger: docs/launch/first-customer.md exists and is non-empty
```

The heading text `## Status: dormant — trigger:` is matched exactly by `fleet-lint` (check 4). Use
the em dash as shown.

**2. A description that begins with the dormancy prefix:**

```yaml
description: "DORMANT until: docs/launch/first-customer.md is non-empty. Use when the launch has a named first customer."
```

Quote the value. It contains `: `, which a plain YAML scalar cannot carry. The prefix
`DORMANT until:` is what a router reads. `fleet-lint` requires the description to begin with it
when section 1 exists, and the reverse (check 4). The count pattern in the check below accepts an
optional opening quote.

**3. A `verify:` clause in the trigger.** The trigger must name a command or a file predicate that
a person can run, with the result that counts as "true". This is checked by `fleet-lint` (check 5).

```markdown
verify: test -s docs/launch/first-customer.md
```

Expected: exit `0`. A trigger that names a result you cannot check is not a trigger.

## Refused triggers

| Refused | Why |
|---|---|
| `until phase F6` or any phase code | phases are renumbered; the trigger stops being evaluable |
| `after the next release` | "next" has no fixed referent |
| `when the market is ready` | a judgement, not a predicate |
| `verify: ask the manager` | a person's opinion is not a command with an exit code |

The audited fleet's triggers were phase codes and phase names (n=47). The audit judged them to rot
when the roadmap was renumbered (HYPOTHESIS, not tested).

## Activation

Activation is a single edit: remove the section, remove the prefix, and regenerate the roster from
`fleet-lint --json` output. Do not do it by hand in the chart. Name the activator in the role: the
role that runs the `verify:` command and makes the edit. The activator is a named role or a human.

The trigger is evaluated by the activator when it is due. This skill does not run it automatically.
Whether a hook may run a `verify:` command unattended is an open decision for the maintainer
(ASSUMPTION: a human runs it).

## What dormancy does not do

Dormancy is advisory. A dormant role keeps its tool grant and stays visible to routing unless the
project's routing excludes it. In the audited fleet every dormant role had the same tool grant as an
active one (n=47). A project that wants dormancy to hold must enforce it in routing, and that
enforcement is a separate, checkable change.

## Check after writing

```bash
grep -rlF '## Status: dormant' "<agents-dir>" | wc -l
grep -rlE '^description: "?DORMANT until:' "<agents-dir>" | wc -l
```

The two counts must be equal. `fleet-lint` (checks 4 and 5) gives the authoritative result.
