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
| `pack.v3` | the older form of a stack pack, still read; it does not say what code of the project runs |
| `pack.v4` | `pack.v2` whose controls may carry `checkedOn` and `source`: the day and the official text of the last re-read; the five legal packs use it |
| `pack.v6` | experimental, can change until it is frozen: a stack pack in a plugin's `packs/`: how to recognise a technology, its checks and static tools, and what only a reader can judge; run by `emberdoor.mjs stacks check` |
| `strike.v1` | the trace of one opt-in "Scan wide, strike narrow" pass (M13 pilot, off by default); written with `blackboard_write` under `<agent>.strike` because one agent keeps one file per wave; cross-field rules in `lib/strike.mjs` `strikeProblems()` |
| `tenant.v1` | the delivery file of a project, `.emberdoor/delivery.json`, written by a person and read by `emberdoor.mjs delivery check`; never emitted by an agent |
| `tenant.v2` | `tenant.v1` with what people say of the record, `reconciliations` and `confirmations`, and the order of the project, `branches` and `oneEnvironment`; written by a person, never by an agent. `tenant.v1` stays valid. Incubating |
| `environment.v1` | one environment inside `tenant.v1` or `tenant.v2`; never a file of its own |
| `delivery-step.v1` | one step of a task or a release, one file of the record that `emberdoor.mjs delivery reconcile` keeps on the branch `emberdoor/delivery`; never emitted by an agent, and not evidence by itself. Incubating |
| `handoff.v3` | incubating: `handoff.v2` with an optional `task` (the key), `run` (the id of the app's run) and `round` (from 1); keep using v2 unless the work belongs to a task of the app |
| `approval.v1` | incubating: a person's answer about one exact version of an analysis or a trial; never emitted by an agent; the version, the time and the account id are also checked in `lib/contract-rules.mjs`. Valid does not mean approved |
| `task-rules.v1` | incubating: `.emberdoor/tasks.json`, written by a person; an empty or missing list of approvers means nobody, never anybody |
| `task-team.v1` | incubating: what a person changed in the team proposed for one task, `docs/tasks/<key>/team.json`; never emitted by an agent; what a stand-in has to say is checked in `lib/contract-rules.mjs` |
| `task-proofs.v1` | incubating: where the proofs of each condition of an analysis are, `docs/tasks/<key>/proofs.json`; written by `develop-task`, with no field for a result; compared with a commit by `skills/develop-task/scripts/proofs.mjs` |
| `signal.v1` | a consequence for another domain, as a question for its owner; at most 3 for one agent in one wave, written as one list under `<agent>.signals`; the agent that runs the wave adds the `disposition`; rules in `lib/signals.mjs` |
| `test-authorization.v1` | the written permission for an active security test; made by the kernel from a row of the register `test-authorisations`, never emitted by an agent, and read by the gate of active tests |
| `change-impact.v1` | the files each department must change because of one deliberate change (a price, a market, a policy); checked by `emberdoor.mjs impact check` |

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

## Design rule

A field exists to be acted on. If no consumer reads it, delete it. The most common contract defect
is a schema that records everything and enables nothing.
