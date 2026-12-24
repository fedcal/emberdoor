# Worked example: write perimeters

This example is a small, generic design for a project that publishes a library and answers its
users. The names are illustrative. The procedure is the point: each role gets paths it may write,
paths it must not touch, and one escalation target, and the overlap check is run on the result.

## Inputs

Every count in this example is invented for illustration. None is a measurement. A real design
takes its counts from commands run on the project, as in the skill's Step 2.

| Function | Artifact | Illustrative count, last month | Owner |
|---|---|---|---|
| Release notes | `CHANGELOG.md` entry per release | 2 release entries | maintainer (human) |
| Support answers | files under `docs/support/` | 6 new or edited files | maintainer (human) |
| Triage of issues | `.emberdoor/blackboard/<wave>/triage.json` | 14 artifacts | none yet: `owner: UNKNOWN` |

Triage has a measured artifact and no owner. It is the only function that can justify a role on
the evidence so far, and the owner is the open question, not the role.

## The design, as a roster table

| Role | `writes:` | `mustNotTouch:` | `escalatesTo:` | State |
|---|---|---|---|---|
| `release-notes-writer` | `CHANGELOG.md`, `docs/releases/**` | `src/**`, `tests/**` | `maintainer` | active |
| `support-writer` | `docs/support/**` | `docs/releases/**`, `src/**` | `maintainer` | active |
| `issue-triager` | `.emberdoor/blackboard/*/triage.json` | `src/**`, `CHANGELOG.md`, `docs/**` | `maintainer` | active, only if triage has an owner |

Anti-inflation test, applied to each row (see `anti-inflation-test.md`):

- `release-notes-writer`: names `CHANGELOG.md` and the command `grep -c '^## ' CHANGELOG.md`. Passes.
- `support-writer`: names `docs/support/**`, with the command `find docs/support -newermt '<date>' | wc -l`.
  Passes.
- `issue-triager`: names `triage.json` and a count of 14 last month. It passes the artifact test, but
  `escalatesTo: maintainer` is a human who has not confirmed the role's remit, so the row is kept as
  `active, only if triage has an owner`. The condition is written, not assumed.

## The overlap check

Write the `writes:` globs into one file, one per line, then:

```bash
cat writes-lists.txt | sort | uniq -d | wc -l
```

Expected `0`. Here it is `0`, which proves no two roles claim an identical glob.

Overlapping prefixes are not caught by `uniq -d`. Read the table by hand. `docs/releases/**` and
`docs/support/**` share the parent `docs/` but no path under them, so they do not overlap. Record the
reading as an OBSERVATION: "no overlapping `writes:` prefixes, read by hand, n=3 roles".

## What would make this design wrong

- `support-writer` and `release-notes-writer` both writing a changelog entry for a fix. The
  `mustNotTouch:` lists prevent it, and a reader would catch it at review. That is an
  unmeasured risk until a release shows it either way.
- The maintainer is the escalation target for everything. That is a bottleneck. The design says so
  rather than hiding it: a second decider would be added only when a count shows the bottleneck
  (number of escalations per week, from the record of escalations).

## Dormancy in this example

No role is dormant. Had `issue-triager` lacked an owner, the honest form would be a dormant role
whose trigger is an owner recorded in a file:

```markdown
## Status: dormant — trigger: docs/triage-owner.md names a person
verify: grep -q '^owner:' docs/triage-owner.md
```

Expected: exit `0`. The trigger is a file predicate, so an activator can run it.
