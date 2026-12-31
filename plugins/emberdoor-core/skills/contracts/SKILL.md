---
name: contracts
description: Work with Emberdoor I/O contracts — validate an artifact, choose the right schema for a handoff, or add a new contract version. Use when writing to the blackboard, when a contract validation error appears, or when designing a new agent's output.
argument-hint: "list | validate <schema> <path> | new <name>"
model: haiku
effort: low
metadata:
  emberdoor.vertical: core
  emberdoor.io: "artifact -> validation result"
---

# I/O contracts

Contracts are what let twelve plugins written by different authors interoperate. An agent's output is
not "some markdown" — it is a named, versioned, machine-checkable artifact.

## Available contracts

| Contract | Use for |
|---|---|
| `fact.v1` | one durable project fact |
| `finding.v1` | a defect, gap or risk found by an audit or review |
| `review.v1` | the outcome of a review pass, containing findings |
| `adr.v1` | an architecture decision with options and consequences |
| `requirement.v1` | a requirement with Given/When/Then acceptance criteria |
| `plan.v1` | a wave-based execution plan with gates |
| `risk.v1` | a quantified risk with an owned mitigation |
| `estimate.v1` | a three-point estimate with explicit assumptions |
| `compliance-check.v1` | one control assessed against one jurisdiction |
| `handoff.v2` | what one agent passes to the next: addressee, state (including `awaiting-reply`), artifacts, summary |
| `handoff.v1` | superseded by `handoff.v2`; still valid |
| `tracker-item.v1` | one unit of work normalised out of an issue tracker (GitHub, Jira, Linear, GitLab) into a provider-independent shape |
| `check-result.v1` | one run of one deterministic check; written by the kernel runner `lib/checks.mjs`, exit 2 and every crash or timeout are `could-not-measure`, a heuristic check's exit 0 is `review`; none is ever `pass` |
| `pack.v2` | a jurisdiction, tax or standard pack file in a plugin's `packs/`, read by the kernel loader `lib/packs.mjs`; `pack.v1` (no `schema` key) stays loadable |
| `pack.v3` | a stack pack in a plugin's `packs/`: how to recognise a technology, its checks and static tools, and what only a reader can judge; run by `emberdoor stacks check` |
| `pack.v4` | `pack.v2` whose controls may carry `checkedOn` and `source`: the day and the official text of the last re-read; the five legal packs use it |
| `strike.v1` | the trace of one opt-in "Scan wide, strike narrow" pass (M13 pilot, off by default); written with `blackboard_write` under `<agent>.strike` because one agent keeps one file per wave; cross-field rules in `lib/strike.mjs` `strikeProblems()` |
| `tenant.v1` | the delivery file of a project, `.emberdoor/delivery.json`, written by a person and read by `emberdoor.mjs delivery check`; never emitted by an agent |
| `environment.v1` | one environment inside `tenant.v1`; never a file of its own |
| `signal.v1` | a consequence for another domain, as a question for its owner; at most 3 for one agent in one wave, written as one list under `<agent>.signals`; the agent that runs the wave adds the `disposition`; rules in `lib/signals.mjs` |
| `change-impact.v1` | the files each department must change because of one deliberate change (a price, a market, a policy); checked by `emberdoor impact check` |
| `workpaper.v1` | work a department prepared for somebody to read: its input files by fingerprint, its sources, who will read it, and whether a named professional outside Emberdoor reviewed it; the blackboard checks its fields only, so always run `node "${CLAUDE_PLUGIN_ROOT}/scripts/workpaper-verify.mjs" <file> --keep`: it checks the review rules and the files, and keeps the workpaper in git |
| `evidence-index.v1` | the records some work needs, which of them are there, and who attested one; never a verdict on what they say. It and each page made from it carry one fixed statement: `node "${CLAUDE_PLUGIN_ROOT}/scripts/industry-claims.mjs" <file>` |
| `engagement.v1` | what somebody asked for, which named person decides, which departments are on it and its state. The command asks the person who decides to accept, close or decline it, by name, and refuses an agent's shell. A program that runs with your own account can still imitate you: no local file can prevent that |

Full schemas: `${CLAUDE_PLUGIN_ROOT}/schemas/*.schema.json`.

## Validate

```
contract_validate(schema: "finding.v1", path: ".emberdoor/blackboard/audit/appsec-reviewer.json")
```

Writing to the blackboard validates automatically — the `PostToolUse` hook returns the violations
to the agent, which then corrects itself. Prefer `blackboard_write`, which validates before it
writes and never leaves an invalid artifact on disk.

## Reading a validation error

Errors are JSON pointers: `#/findings/2/failureScenario: missing required property`. That means the
third finding has no failure scenario — which is the contract enforcing that a finding without a
concrete failure path is speculation, not a finding. Fix the content, not the schema.

## Adding a contract

1. Copy the shape of an existing schema: `$schema` 2020-12, `$id` under
   `https://emberdoor.federicocalo.dev/schemas/`, `additionalProperties: false`, and the two universal
   properties `schema` and `producedBy`.
2. Make required fields the ones whose absence would make the artifact useless — nothing more.
   Over-required schemas get worked around.
3. Never edit a published `vN` schema. Add `vN+1` and migrate consumers deliberately.

## Before a department starts

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" ready <department>   # accounting, tax, assurance, deals, risk, legal
```

0 and "may start": an engagement that a person accepted names the department and says what the work needs. 1: it is accepted and a
field is missing. 2: there is none, and the message lists the fields. After 1 or 2 the skill that asked stops.
0 and "not tied to an engagement": `emberdoor-business` is not enabled, or the project does not ask for engagements. The skill goes
on and says so in one line.

## Check finished work

Any department can run these before work leaves its hands. Each exits 0 when clean, 1 for a finding, or 2
when nothing was found and something could not be measured. With both it exits 1 and says both: read the lines that say
"could not measure" before you call the rest clean.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/claims-lint.mjs" <file>...                    # phrases only a professional may write (English)
node "${CLAUDE_PLUGIN_ROOT}/scripts/claims-bind.mjs" <case folder>                # a number with no claim, or evidence whose file is not there
node "${CLAUDE_PLUGIN_ROOT}/scripts/dated-values-check.mjs" <workpaper.json>      # a rate or a legal day with no dated source
node "${CLAUDE_PLUGIN_ROOT}/scripts/workpaper-verify.mjs" <workpaper.json>        # inputs that changed, a missing review
node "${CLAUDE_PLUGIN_ROOT}/scripts/pack-coverage.mjs" --kind jurisdiction --jurisdictions <IT,IN>   # a country with no pack: "not covered"
node "${CLAUDE_PLUGIN_ROOT}/scripts/evidence-pack.mjs" --verify <folder>          # a pack that changed after it was made
node "${CLAUDE_PLUGIN_ROOT}/scripts/separation-check.mjs" <wave folder> --escalate-at high   # work reviewed by who prepared it
```

## Design rule

A field exists to be acted on. If no consumer reads it, delete it. The most common contract defect
is a schema that records everything and enables nothing.
