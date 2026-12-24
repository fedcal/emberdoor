# Decision fields

A decision must carry four review fields to be reviewable at all. Without them `review-due.mjs` has
no date to read, and nothing can measure whether the decision worked. Without the expected result,
the review has no command to run.

## Where they live

`adr.v1` has `additionalProperties: false` and no field named for any review field, so the four
fields cannot be carried in the schema. They live as plain lines at the top of the human record,
`docs/adr/NNNN-<slug>.md`, one per line, before the body. `review-due.mjs` reads them there.

```markdown
# 0042 — Record every release in CHANGELOG.md before tagging

expectedResult: every release tag has a CHANGELOG.md entry; `git tag --list 'v*' | wc -l` equals `grep -c '^## ' CHANGELOG.md`
reviewOn: 2027-01-31
actualOutcome: -
lesson: -

Status: accepted; Date: 2026-10-29; Deciders: maintainer

## Context
...
```

The example's measuring command is read-only. Its threshold is equality of two counts, so the verdict
is derived from a number, not from an opinion.

The blank lines and the heading are ordinary markdown. The four review lines are the only
structure the scripts depend on.

## The four fields

| Line | What it holds | Admission rule | Filled by |
|---|---|---|---|
| `expectedResult:` | what must become true, with a threshold and the command or source that returns it | required. A command and a threshold, or `not measurable: <reason>`. "Improve onboarding" is refused | the decision's author, at admission |
| `reviewOn:` | an ISO date `YYYY-MM-DD` | required, and it must be a date | the author, at admission |
| `actualOutcome:` | the measured value, its timestamp, its command, and the verdict word | `-` at admission | this skill, at review only |
| `lesson:` | one line that would change a future decision | `-` at admission | this skill, at review only |

Each line is present from admission, even when unfilled. A line is never removed: an absent line and
an unfilled one are different records, and only the second is honest.

## The measuring command

The command in `expectedResult:` must run by someone who was not in the room. Run it once at
admission, record the baseline next to the target, and check that it returns a value. A target with
no baseline cannot show movement. A command that fails at admission is fixed at admission.

```text
expectedResult: median time-to-first-reply < 24 h, from `gh issue list --state closed --json createdAt,comments`
baseline: 71 h at 2026-10-29 (recorded next to the target, in the same record)
```

Naming a command is what makes a decision reviewable. A decision whose command cannot be run is
`not measurable`, and that reason is itself reviewed.

## The verdict vocabulary

`actualOutcome:` ends with one of four words. The word is derived from the number, never from how the
discussion went:

| Word | Meaning |
|---|---|
| `met` | the measured value is on the right side of the threshold in `expectedResult:` |
| `missed` | it is not |
| `partly` | it is between baseline and threshold, or the window was too short to read |
| `unmeasured` | the command failed, returned nothing, or cannot be run |

Format of a filled line: `actualOutcome: 41 tags, 41 entries at 2027-01-31T09:00Z via <command> — met`.
The value, the timestamp, the command and the verdict word are all present, or the line is not a
measurement.

## The renewal line

A renewal needs one more line: `renewal: <YYYY-MM-DD> — <reason>`. Renewals are counted by the number
of such lines. The count drives the escalation rule in `outcome-rules.md`.

This line is not in the decision-steward agent's vocabulary, which carries the four review lines
only. The two must agree before both are used on the same records. Until then, this skill's
`renewal:` line is the convention used here, and the difference is named in the plugin's report.

## The lesson

One line, at most 160 characters, that would change a future decision. It is not a summary of the
outcome. "A 90-day window was too short for a seasonal metric" is a lesson. "The decision went well"
is not. When no such line exists, write `none — outcome matched expectation`. A lesson column full of
filler is the same failure as an empty one.

## Status and supersession

`status:` is `proposed` or `accepted` while the decision is open. It becomes `superseded` only after
the replacement is `accepted`. An outcome never changes `status:` by itself. `adr.v1` allows the
statuses `proposed`, `accepted`, `rejected`, `deprecated` and `superseded`.

`supersedes:` is set on the new decision only, to the number of the decision it replaces. Check the
chain with `grep -rln "supersedes: <number>" docs/adr`, which must return one record.
