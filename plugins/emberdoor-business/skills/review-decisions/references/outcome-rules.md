# Outcome rules

The disposition is chosen from the verdict word, and the verdict word is derived from a measured
number. This file gives the rule for each disposition, a worked example, and the anti-patterns the
skill refuses.

## Close (`met`)

Fill `actualOutcome:` and `lesson:`. Do not touch `expectedResult:`, `reviewOn:` or `status:`.
The decision stays `accepted`.

Worked example. Decision 0042 says every release tag has a CHANGELOG entry. The measuring command
returns 41 tags and 41 entries. The verdict is `met`:

```text
actualOutcome: 41 tags, 41 entries at 2027-01-31T09:00Z via `git tag --list 'v*' | wc -l` and `grep -c '^## ' CHANGELOG.md` — met
lesson: none — outcome matched expectation
```

`lesson: none — outcome matched expectation` is a legitimate filled line. It records that the review
ran and found nothing to learn. It is not persisted as a fact.

## Supersede (`missed`)

Open a new decision. Its number is the next free number. Its `supersedes:` is the old number. The new
record has its own four review lines, and its `expectedResult:` measures the failure of the old
decision, so the next review can tell whether the replacement fixed what the old one missed.

The old record gets two changes and no others: `actualOutcome:` and `lesson:` are filled. Once the new
decision is `accepted`, the old record's `status:` becomes `superseded`.

Worked example. Decision 0017 said that tags could be pushed before CHANGELOG was updated. The measured
count of tags with no entry was 6 of 41 at the review date, so the verdict is `missed`. Decision 0043
opens with `supersedes: 0017` and an `expectedResult:` that every tag has an entry, which measures the
failure of 0017. The old record gains:

```text
actualOutcome: 6 tags of 41 without an entry at 2027-01-31T09:00Z via <command> — missed
lesson: a release gate that is not enforced by the tag step does not hold without a check
```

The old decision's text stays exactly as written, including its wrong expectation.

## Renew (`partly`)

Keep `accepted`. Set `reviewOn:` to a new date and add a `renewal:` line with the reason. The reason is
one dated line, and it must say what would make the next review decisive: a longer window, a larger
sample, or the season the metric needs.

```text
reviewOn: 2027-04-30
renewal: 2027-01-31 — the metric is seasonal; the window must cover one full quarter before it can be read
```

A renewal without a reason is refused.

## Unmeasured

Try once to repair the measurement, and run it again. If it still fails, write:

```text
actualOutcome: unmeasured — <reason, one line>
reviewOn: <new date>
renewal: <date> — <one-line plan to make the expectedResult measurable>
```

Two consecutive `unmeasured` verdicts on one decision escalate it to its first named decider. The
decision is not failed by this; the process around it is.

## Escalation thresholds

| Condition | Action |
|---|---|
| a decision renewed twice | escalate to the first named decider |
| a decision unmeasured on two consecutive reviews | escalate to the first named decider |
| `expectedResult:` missing or `-` | defective: escalate; the record cannot be reviewed as written |

The number two is an ASSUMPTION chosen to stop a decision from being renewed indefinitely. It is not
measured. Change it when a count shows a different number works.

## Anti-patterns the skill refuses

- **Moving the goalposts.** Changing the threshold in `expectedResult:` after the measurement came back.
  The threshold stands as written at admission. A wrong threshold is a `missed` with a lesson, and a
  new decision with a new threshold.
- **Retrofitting the expectation.** Rewriting `expectedResult:` so the measured value passes.
- **Closing without a command.** `met` from a meeting, a message or a sense of progress. The verdict
  needs a number and the command that produced it.
- **Renewing silently.** A new `reviewOn:` with no `renewal:` line.
- **Editing history.** Changing the `decision`, `options` or `context` of an old decision to match the
  outcome. The only changes allowed to an old record are its two outcome lines and, after supersession,
  its `status:`.
- **Filling `lesson:` with filler.** A sentence that restates the outcome, or a lesson that would not
  change any future choice.
- **A forecast as an outcome.** "We expect the metric to rise" is not `actualOutcome:`.
