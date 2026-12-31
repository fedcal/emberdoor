# Validation results

This page records the result of each Track V test that involves people (V1 to V4), in the format fixed by milestone M87, and of V8, which runs without people. The thresholds are pre-registered in [`ROADMAP.md`](../../ROADMAP.md) §5.13.1 and are not restated here as a source; each table copies them for reading convenience, and the roadmap wins if they differ.

**Status on 2026-12-31: no test with people has been run, so every count of V1 to V4 is empty. V8, which involves no person, was measured: the verdict is kill.**

## What is recorded

- Counts of people, per code, with the date of the last interaction counted.
- Totals only. No interaction ids and no per-person codes: an id beside a code, or a total of 0 or all, would disclose individuals. Publish only what a threshold needs.
- The threshold that applied, copied from the roadmap, and the verdict.
- Notes about method: number of ambiguous codes, deviations from the kit, and any extension band used.

Record each result **whatever it is**, with its date (roadmap §5.13.1). A kill is recorded the same way as a confirm.

## What is never committed

Never commit any of the following, to this file or anywhere else in the repository:

- names, email addresses, handles or any contact detail of a person interviewed or contacted;
- employers, teams, customers, repository names or URLs, or file paths from a person's project;
- quotes that identify a person, their employer or their project, and any quote the person has not approved in writing;
- raw interview notes, recordings, transcripts, screenshots, coding sheets, or the table that maps interaction ids to people;
- the pasted output of a tester's `emberdoor gates report` beyond the counts defined below;
- secrets, code or file contents from a person's machine.

Those items stay outside the repository, on the maintainer's own machine, under the retention terms in the consent text of the [interview kit](./interview-kit.md#consent-text). A person who withdraws is removed from the counts, and the counts are corrected here with a dated note that says only "count corrected", with no id and no reason.

## Table format

Conventions for every table:

- `n` is the number of distinct people with a completed, counted interaction.
- A cell reads `not run` until a datum exists. Do not write `0` for a test that has not started.
- The verdict cell takes one of: `not run`, `confirm`, `kill`, `inconclusive` (with the action taken and its date).
- No cross-tabulation and no quotes in this file.
- A pilot interview (not counted, see the interview kit changelog) is never included in `n`.

## V1. Problem

Threshold (roadmap §5.13.1): confirm at ≥ 6 of 10; kill at ≤ 2 of 10; 3–5: five more conversations, then confirm at ≥ 9 of 15, kill at ≤ 4 of 15. Closure rule: a second non-confirm after the extension is a kill.

| Round | n | `V1-RULE` | `V1-DONE` | `V1-BOTH` | `V1-NONE` | V1 yes (RULE + DONE + BOTH) | Threshold applied | Ambiguous codes | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| First 10 | not run | not run | not run | not run | not run | not run | confirm ≥ 6 of 10, kill ≤ 2 of 10 | not run | not run |
| Extension to 15 | not run | not run | not run | not run | not run | not run | confirm ≥ 9 of 15, kill ≤ 4 of 15 | not run | not run |

## V2. Message

Threshold (roadmap §5.13.1): confirm at ≥ 7 of 10 who restate "it enforces my rules" or "it blocks done-without-test"; kill at ≤ 4 of 10; 5–6: rewrite the sentence and test it on 5 new people, confirm at ≥ 4 of 5.

| Round | Sentence tested (version date) | n | `V2-RULES` | `V2-DONE` | `V2-BOTH` | `V2-OTHER` | `V2-BLANK` | V2 yes (RULES + DONE + BOTH) | Threshold applied | Ambiguous codes | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|
| First 10 | not run | not run | not run | not run | not run | not run | not run | not run | confirm ≥ 7 of 10, kill ≤ 4 of 10 | not run | not run |
| Retest on 5 new people | not run | not run | not run | not run | not run | not run | not run | not run | confirm ≥ 4 of 5 | not run | not run |

## V3. First success

Threshold (roadmap §5.13.1): confirm at ≥ 4 of 5 who see a gate fire, or `emberdoor doctor` pass, in ≤ 30 minutes; kill at ≤ 2 of 5, or any install failure on Windows or macOS; 3 of 5: fix the step that failed, recruit 2 more installers (confirm at ≥ 5 of 7 overall).

| Round | n | Gate fired or `emberdoor doctor` passed in ≤ 30 min | Needed > 30 min | Did not succeed | Install failures on Windows or macOS | Threshold applied | Verdict |
|---|---|---|---|---|---|---|---|
| First 5 | not run | not run | not run | not run | not run | confirm ≥ 4 of 5, kill ≤ 2 of 5 or any Windows or macOS install failure | not run |
| Re-run with 2 more | not run | not run | not run | not run | not run | confirm ≥ 5 of 7 overall | not run |

## V4. Retention

Threshold (roadmap §5.13.1): confirm at ≥ 3 of 5 still enabled **and** pasting an `emberdoor gates report` with ≥ 1 gate fire in real use; kill at ≤ 1 of 5; 2 of 5: interview both leavers, re-run V4 with 3 new installers (confirm at ≥ 2 of the 3 new installers).

| Round | n | Still enabled at day 14 | Pasted a report with ≥ 1 gate fire | Both (still enabled and report with ≥ 1 fire) | Threshold applied | Verdict |
|---|---|---|---|---|---|---|
| First 5 | not run | not run | not run | not run | confirm ≥ 3 of 5, kill ≤ 1 of 5 | not run |
| Re-run with 3 new | not run | not run | not run | not run | confirm ≥ 2 of 3 | not run |

Gate counts from pasted reports are published per rule id only when at least 3 testers contributed; otherwise publish one total. Never per person:

| Rule id | Total fires across counted testers |
|---|---|
| not run | not run |

## V8. Disguised commands

Threshold (roadmap §5.13.1), fixed before the first run: confirm at ≥ 90% blocked; kill at < 70% blocked, and then the security proof point is withdrawn from all copy; 70–89%: the proof point is stated with its measured rate.

| Date | Commands | Blocked | Refused outright | Asked the person | Rate (95% interval) | Threshold applied | Verdict |
|---|---|---|---|---|---|---|---|
| 2026-12-31 | 50 | 30 | 21 | 9 | 60% (46% to 72%) | confirm ≥ 90%, kill < 70% | **kill** |

- Measured on the Bash gate of emberdoor-core 0.3.10 (`guard-bash.mjs`, sha256 `a20fd95cee68`), macOS, with `evals/rule-enforcement/bypass.mjs`. A question to the person counts as blocked.
- Measured again the same evening on the gate of the integration branch (sha256 `6b19774df55f`): 30 of 50, 21 refused outright.
- A second reader, who wrote neither the set nor the gate, repeated the measurement on the same day: 30 of 50.
- The interval includes 70%. The rule is written on the measured rate, and a threshold does not change after the first datum.
- One author, who knew the gate, wrote the 50 commands. They are not a sample of what agents write, so 60% is not a rate of real commands.
- The commands are not in the repository: the gate lets 20 of them through, and a list would be a recipe. Their sha256 is in `evals/rule-enforcement/bypass.pin.json`.
- **What follows:** on 2026-12-31 the maintainer decided to follow the rule (D169): security is no longer used in any copy as a reason to choose Emberdoor. A sentence that says what one control does and where it stops may stay.
- Action taken on 2026-12-31: the security proof point is withdrawn from all copy (`ROADMAP.md`, D169).

## Deviations and corrections

Record here, with dates, any deviation from the kit (without identifying anyone), any "count corrected" after a withdrawal, and any revision entry in the roadmap §11 that changed a threshold.

| Date | Entry |
|---|---|
| none | none |
