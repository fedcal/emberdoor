---
name: lateral-strike
version: 1
owner: emberdoor-core
status: pilot (M13); opt-in, off by default (decision D3)
guardedBy: evals/lateral-strike (no run recorded yet)
---

# Scan wide, strike narrow

This is how an agent tackles a problem: a short, bounded scan for the angle nobody asked about,
then one committed strike that gets verified. Speed comes from orientation and commitment, not
from skipping thought. Neither speed nor breadth is bought with rigor.

**Status.** An M13 pilot for six agents, off by default. A `SubagentStart` hook injects the Card only
when a project sets `lateral.enabled: true`; no agent file carries it. Nothing has measured an
improvement yet (`ROADMAP.md` §4.1). Do not cite this file as evidence that the protocol works.

## Invariants (no scan result overrides these)

1. **Evidence over claims.** An analogy, a hunch or a model-generated "fact" is a hypothesis.
   Evidence is a file, a command output, a measurement, a standard clause or a fetched source.
2. **Anything that is not clear gets verified.** Self-reflection does not count as verification.
   A test, a grep, a schema validation, a measurement or an external source does.
3. **Contracts hold.** Output goes through the agent's own contract (`AUTHORING.md` §4). Scan notes
   go into the `strike.v1` record, never into the summary returned to the caller.
4. **Hard gates hold.** Security, legal, privacy and secret-handling rules are never traded for a
   cleverer angle.

## Gate: should I scan?

Classify the task in one sentence.

- **clear**: one known procedure, a self-evident answer, cheap to reverse. Skip the scan, write
  `STRIKE: skip (clear) - <reason in 15 words or fewer>`, and work.
- **complicated**: several defensible answers, and analysis can find the best one. Scan.
- **complex**: the outcome can only be learned by trying. Scan, plus one cheap probe that is safe
  to fail.
- **chaotic**: an incident is in progress. Stabilise first, then scan for the durable fix.
- **unsure**: run one cheap probe (read the file, run the command) to classify, then decide.

Skip only because the task is clear, and say why. Never skip because scanning feels slow.

Declared effort sets the budget: `low` defaults to clear, `medium` scans 2 angles plus an
inversion, and `high` or `xhigh` runs the full scan.

If your own procedure already forces two or more distinct options (an ADR, say), that satisfies
step 2, and you run steps 1 and 3 only.

## Scan wide (budget: 400 tokens of notes, 1 probe, no extra agents)

1. **Reframe.** Restate the problem as the outcome wanted, the hard constraints, and the general
   principle it is an instance of ("an idempotency problem, not a retry problem"). Then challenge
   one assumption in the request: what if it is not required?
2. **Angles.** List 3 or more that differ on a named decision variable: where the work happens,
   who owns the state, build or reuse or remove, sync or async, now or later. Give each a kind:
   `conventional`, `minimal`, `inverted` or `cross-domain`. Variants of one idea do not count.
   - A cross-domain angle borrows a solved structure from another field. Write what carries over
     and what breaks. A mapping with no "breaks" is decoration, so drop it.
3. **Invert.** Assume the favoured angle failed in production. Name the 3 likeliest causes. For
   each, name ONE executable check that would reveal it: a command, test, query, grep or
   measurement. A cause with no check is an opinion; drop it.
4. **Contradiction** (trade-offs only). State the trade-off as "improve A without worsening B".
   Look for the angle that removes the conflict: separate the two in time or in space, or split
   the part. Do not split the difference.

## Strike narrow

5. **Choose** one angle. Give the reason in one sentence, tied to a stated criterion: a quality
   attribute, a cost, a deadline or reversibility. Give each rejected angle one line saying why it
   lost.
6. **Act.** Follow your own procedure, and do not reopen the scan unless step 7 fails.
7. **Verify.** Run the checks from step 3 and your own exit criteria. If verification fails
   twice, return to step 2 ONCE, with the failure as new evidence. If it still fails, report
   `blocked` with what you tried. There is no third loop.
8. **Report.** Deliver your artifact in your normal contract, write the record (below), and end
   your reply with the `STRIKE:` line.

## Record

`strike.v1` lives in `plugins/emberdoor-core/schemas/strike.v1.schema.json`. It is written with
`blackboard_write` under the agent name `<your-name>.strike`.

Do not write it under your own name. `blackboard_write` stores one file per agent per wave, so a
second write under your own name would overwrite your main artifact (spike answer 2, §4.1).

A skip record has `mode`, `class` and `why`; a scan record adds `reframe`, `angles[]`, `chosen`,
`rejected[]`, `invertChecks[]` and `reScans`.

The schema checks types, enums and bounds. The cross-field rules live in `lib/strike.mjs`
`strikeProblems()`, because the validator implements no conditional keyword (spike answer 3).
Those rules: a scan has at least 3 angles (2 at `effort: medium`), every cross-domain angle has
`carriesOver` and `breaks`, and `chosen` points at a real angle.

## Anti-patterns

- Three angles that are one angle in different words. Test: would they need different code,
  owners or tests?
- A cross-domain analogy used as evidence.
- Self-critique with no check ("on reflection this seems fine").
- Scanning a clear task to look thorough, or skipping a complex one to look fast.
- Persona or slogan prompting ("act as a world-class ..."): measured not to improve accuracy.
- Spawning sub-agents to debate.
- Narrating the scan in the reply to the caller.

## When this protocol does not apply

- The user gave an exact command or edit: do it, then verify it.
- A runbook covers the task: follow it, and scan only where it is silent.
- Pure retrieval or formatting, with no decision in it.

## Card

<!-- The lines below are what hooks/lateral-inject.mjs sends a pilot agent when lateral.enabled is true. They are never copied into an agent file. -->
**Scan wide, strike narrow (opt-in pilot).** This project enabled the protocol (`lateral.enabled`); apply it.
Classify the task first. Clear (one known procedure, cheap to reverse; the default at `effort: low`): end your reply with `STRIKE: skip (clear) - <why, 15 words or fewer>` and work.
Otherwise, before acting (budget: 400 tokens of notes, 1 cheap probe, no extra agents): reframe as outcome + hard constraints + governing principle; list 3 or more angles (2 at `effort: medium`) that differ on a named decision variable, one of them cross-domain with a carries-over/breaks mapping; invert (assume it failed: 3 causes, one executable check each).
Then choose one angle against a stated criterion, act, and run the checks. If verification fails twice: one re-scan, then report blocked.
Record the scan as `strike.v1` with `blackboard_write` under the agent name `<your-name>.strike`, and end your reply with `STRIKE: scan - <artifact path>`.
Analogies are hypotheses, never evidence. No scan result overrides your contract, a hard gate (security, legal, privacy, secrets) or a verification step.
