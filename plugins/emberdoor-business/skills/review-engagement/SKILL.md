---
name: review-engagement
description: Bring the reviews of an engagement up to date — print which reviews its changes require and the state of each, send out the missing reviewers in one wave, then ask for the independent review of the whole work when it is required. Use when the work is done and before the person closes it, or after a late change. Not for reviewing a diff on its own.
allowed-tools: Read Grep Glob Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" check *) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed *) Agent
argument-hint: "<engagement id>"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "an engagement id -> the review table before and after"
license: Apache-2.0
---

# Review an engagement

## Procedure

1. **Commit first.** Only committed changes are seen: a review of what is not committed proves nothing later.
2. Run

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" check eng-0001
   ```

3. **Act on each state:**

   | State | What to do |
   |---|---|
   | `missing`, `stale` | dispatch one of the reviewers that the line names |
   | `missing`, reviewer took part | dispatch another one: who worked on it does not sign it |
   | `missing`, department not enabled | tell the person: they enable it or waive the review |
   | `blocked` | read the finding, have it fixed by who wrote the work, then ask the same reviewer again |
   | `undetermined` | a control has no evidence: collect it; never rewrite the status |
   | `unverified producer` | no hook saw who wrote it, and this version of Emberdoor has none that could. Do not ask for the review again: it would read the same. Tell the person, who can waive the line |
   | `could-not-measure` | the line says what is missing: paths that the project never listed, a plan, a commit |

4. **Send the reviewers out in one wave**, named `<id>.review`. An agent whose own output is not a verdict signs
   with a `review.v1` written as `<agent>.review`. Never write a review for an agent, and never ask who did the
   work to judge it.
5. **The whole work last.** If row SO-10 is `missing`, dispatch `emberdoor-business:engagement-quality-reviewer`
   with the id, after every other row is settled: it reads them.
6. Run the check once more, and stop there. In this version no required review can read `satisfied`: the best a line can
   reach is `unverified producer`. At scale `solo` it is only said at the closing; at the other scales it stops the closing
   until the person waives it.

A review that will not be done is waived, not skipped. The person who decides runs the `decide` line that

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed eng-0001
```

prints, with a reason and a last day.

## What to give back

The table before and after, the paths of the new reviews, and what still waits for the person.

## Limits

A row that is satisfied says that a named agent reviewed the work after its last change. It is not an assurance
opinion. When a review is older than a change is read from the time of the files: a fresh clone resets it.
