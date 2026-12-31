---
name: review-decisions
description: Measures business decisions whose review day has passed, then closes or replaces them. Use as a weekly review, or before calling a decision settled. Not for architecture decisions (write-adr).
allowed-tools: Read Grep Glob Bash Write Edit mcp__plugin_emberdoor-core_emberdoor__memory_write
argument-hint: "[--root <project>] [--on YYYY-MM-DD]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "docs/adr + parked items -> measured outcomes and dispositions"
license: Apache-2.0
---

# Review decisions whose date has passed

A decision without a review is a guess with a date on it. This skill is the recurring pass that
closes the loop: find what is due, measure it, record the measured outcome, and act on the result.
It is the human-facing reader of `review-due.mjs`. The `decision-steward` agent runs the same loop
when it is delegated to, and both use the vocabulary in `references/decision-fields.md`.

In the audited fleet, 280 of 408 decision headings carried an expected result, 17 of 272 decision
records held a real outcome, and 5 held a lesson (measured, n=408 headings and n=272 records).
Fields with no driver stayed empty. This skill is the driver.

## What it covers and when to use it

Run the recurring review of business decisions whose reviewOn date has passed - take each overdue item from review-due.mjs, measure its expectedResult with the command the decision named, then close it, renew it with a dated reason, or open a superseding decision. Use on a weekly schedule, when review-due reports overdue items, or before a decision is cited as settled. Writes nothing without a measurement. Not for authoring architecture decisions (emberdoor-dev write-adr), legal conclusions (emberdoor-legal) or financial verification (emberdoor-economics).

## Step 1 — Get the due list, and read all three exit codes

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/review-due.mjs" --root "<project>" --json
echo "exit=$?"
```

Add `--on YYYY-MM-DD` to pin the clock when the pass is a dated record.

| Exit | Meaning | What this skill does |
|---|---|---|
| 0 | nothing overdue | report `0 overdue of N scanned`, using N from the output; stop |
| 1 | something is overdue | continue with Step 2 |
| 2 | could not measure | report the cause from stderr; say nothing was reviewed; stop |

The output has three categories. Only the first is a decision this skill reviews:

- **overdue decisions**: records in `docs/adr/` or `.emberdoor/memory/facts/` whose date passed. These
  are reviewed in Steps 2 to 6.
- **overdue or undated blackboard artifacts, and pending ledger rows**: parked work, not decisions.
  The sweep reads artifacts with status `blocked`, `partial`, `awaiting-reply` or `in-progress`,
  dated by `reviewBy` (handoff.v2) or by `reviewOn`, `expires`, `due`. An `awaiting-reply` artifact
  with no date is listed as undated; an `in-progress` one is listed only once its date has passed.
  Report each with its category and its count. Do not close, renew or supersede them here. An
  undated artifact is never overdue, and it changes the exit code only under `--fail-undated`.
- **overdue register rows and deliberations**: objectives, assumptions, processes, strategic choices and decisions under
  `.emberdoor/deliberations/` whose day passed. Report each with its owner. `set-objectives` and `run-premortem` say how to
  close theirs.
- A category the output does not mention was not checked. It was not found empty. Say so in the
  report.

Two traps:

- **Node exits 1 on an uncaught exception.** A 1 whose output does not parse as the due list is 2.
- **Never write "nothing overdue" after exit 2.** Exit 2 means the scan did not finish. Findings may
  still be printed; list them as partial and stop.

If the script is absent, `review-due.mjs` cannot be run. Then a hand list from
`grep -rn '^reviewOn:' docs/adr` is allowed, labelled `UNVERIFIED LIST`, and it cannot close anything
until each date is checked by hand.

## Step 2 — Read each overdue record

Open `docs/adr/NNNN-<slug>.md` and read the four review lines at the top: `expectedResult:`,
`reviewOn:`, `actualOutcome:`, `lesson:`. Then route the item:

- `expectedResult:` is missing, `-`, or empty: the record is defective. It cannot be closed. Count it
  as `defective`, and escalate to the first decider named in the record. Do not invent a measurement.
- `expectedResult: not measurable: <reason>`: no measurement can close it. Renew once with a dated
  reason, or escalate if the reason is itself wrong.
- `expectedResult:` names a command and a threshold: go to Step 3.

## Step 3 — Measure, once, read-only

Run the command named in `expectedResult:`, exactly as written. Do not edit it to get a better number.
Record three things: the value, the timestamp, and the command. Then derive the verdict from the
number, against the threshold written in `expectedResult:`:

- `met`: the number is on the right side of the threshold.
- `missed`: it is not.
- `partly`: it is between baseline and threshold, or the window was too short to read.
- `unmeasured`: the command failed, returned nothing, or cannot be run.

A command that writes, sends, deploys or pays is refused. A review measures; it does not act.

## Step 4 — Choose one disposition

| Verdict | Disposition | What is written |
|---|---|---|
| `met` | Close | `actualOutcome:` and `lesson:` replace their `-` values. Nothing else changes. |
| `missed` | Supersede | A new decision with `supersedes: <old number>` and its own four review lines. The old record gets only `actualOutcome:` and `lesson:`. |
| `partly` | Renew | `reviewOn:` gets a new date, and a `renewal:` line gives the dated reason. |
| `unmeasured` | Step 5 | see below |

The full rules, including the wording of each field, are in `references/outcome-rules.md`.

**The rule that is never broken.** When the outcome contradicts the decision, a new decision is
opened. The old decision's `decision`, `options`, `context` and `expectedResult` are never rewritten to
look as if they had anticipated the result. The old record gains its measured `actualOutcome:` and
`lesson:` and, once the new decision is accepted, its `status:`. Nothing else.

## Step 5 — Unmeasured

Repair the measurement and run it again once. If it still cannot be run, write
`actualOutcome: unmeasured — <reason>`, and renew once with a one-line plan to make it measurable.
A decision unmeasured on two consecutive reviews is escalated to its first named decider. The process
has failed, not the decision.

## Step 6 — Persist a lesson

When a review yields a lesson that would change a future decision, write it as a fact with
`mcp__plugin_emberdoor-core_emberdoor__memory_write`: type `decision`, `source: adr-NNNN`,
`expires: null`, and a title that states the lesson in 80 characters or fewer. Never write the fact
file by hand. `none — outcome matched expectation` is not a lesson, and it is not persisted.

## Step 7 — Report

Every count carries its denominator and its source:

- due items: N (FACT, from `review-due.mjs`)
- closed, superseded, renewed, unmeasured, defective: one count each, summing to N
- renewed twice, or unmeasured twice: escalated, listed by number

## Refusals

- Never close a decision on a measurement you did not run in this session, or on a dated source you
  did not open. A forecast, a testimonial or a sentiment is not an outcome.
- Never edit a decision's `decision`, `options`, `context` or `expectedResult`.
- Never run a command that writes, sends, deploys, pays or deletes.
- Never replace an `unmeasured` outcome with a guess.
- Never renew a decision a third time without escalating it.

## Definition of done

1. Before the pass: `node "${CLAUDE_PLUGIN_ROOT}/scripts/review-due.mjs" --root "<project>" >/dev/null; echo $?`
   — expected `0` or `1`. Exit `2` means the pass did not start.
2. After the pass: the same command — expected `0`, or `1` with every remaining item listed in the
   report as renewed once or escalated.
3. For each record closed in this pass: `grep -c '^actualOutcome: -' docs/adr/NNNN-<slug>.md` —
   expected output `0` with exit `1`, meaning no unfilled outcome remains.
4. For each record superseded in this pass: `grep -rln "supersedes: <old number>" docs/adr | wc -l` —
   expected `1`.
5. Only review lines changed: `git diff -- docs/adr | grep -E '^[-+]' | grep -vE '^(\+\+\+|---)' | grep -vE '^[-+](actualOutcome|lesson|reviewOn|renewal|status|supersedes|expectedResult):'`
   — expected no output, exit `1`. Any line printed is an edit outside the review fields.
   Run this only in a git checkout. Outside one, the check is `UNKNOWN`.

## Degradation

- `review-due.mjs` absent: the pass is `UNKNOWN`. A hand list is allowed only as `UNVERIFIED LIST`.
  If `${CLAUDE_PLUGIN_ROOT}` is not expanded in the shell, locate the script under the plugin cache
  first, as `audit-agent-fleet` Step 1 describes. Treat "not found" as absent.
- No `emberdoor` tool: lessons go into the report, not into memory. Say so.
- Not a git checkout: check 5 is `UNKNOWN`.

## What this skill does not cover

- Writing the first version of an architecture decision: `emberdoor-dev` `write-adr`.
- Whether a legal position still holds: `emberdoor-legal`.
- Whether a money figure in an expected result is right: `emberdoor-economics`.
- Whether the decision's domain was right to act on: the decider's call. This skill records the
  measurement; it does not judge the choice.
- Parked work other than decisions: parked blackboard artifacts and pending ledger rows. The scan
  reports them, and this skill does not act on them. `reviewBy` is optional in handoff.v2 and absent
  from handoff.v1, so a handoff without it is UNDATED.

## Progressive disclosure

- `references/decision-fields.md` — the four review lines, their formats, and the decision file shape.
- `references/outcome-rules.md` — the disposition rules, with a worked example per verdict, and the
  anti-patterns to refuse.
