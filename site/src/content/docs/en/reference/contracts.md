---
title: Contract schemas
description: The thirty-six versioned JSON Schemas agents use to hand work to each other, with required fields and a valid example for each.
sidebar:
  order: 4
last_reviewed: "2026-12-08"
---

Agents do not hand each other prose. They hand each other JSON that validates against a schema, and
a `PostToolUse` hook sends anything that does not validate straight back to the agent that wrote
it, with the list of violations.

Schemas live in `plugins/emberdoor-core/schemas/*.schema.json`, are JSON Schema 2020-12, and are
versioned by filename. **Breaking a schema means adding `*.v2`, never editing `*.v1`.** The one exception is a
schema marked experimental in the table below: it can change until it is frozen.

Two fields are required on every artifact:

| Field | Meaning |
|---|---|
| `schema` | The contract id. A `const`, so it must match the file exactly, e.g. `"finding.v1"` |
| `producedBy` | The name of the agent that produced the artifact |

`blackboard_write` sets both for you from its `schema` and `agent` arguments. Every schema also
sets `additionalProperties: false`, so an unexpected field is a validation error rather than a
silently ignored one.

Validate anything at any time:

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs validate finding.v1 .emberdoor/blackboard/audit/appsec-reviewer.json
```

## The thirty-six contracts

| Contract | Purpose | Typical producer |
|---|---|---|
| `fact.v1` | One atomic durable project fact, tier T1 | `memory-curator` |
| `finding.v1` | A single defect, gap or risk found by an audit, review or research agent | audit and review agents |
| `review.v1` | The outcome of a review pass, wrapping findings with a verdict | review agents |
| `adr.v1` | A decision, its drivers, the options weighed and the consequences accepted | architecture agents |
| `plan.v1` | A wave-based plan with explicit gates, produced before implementation | planning agents |
| `requirement.v1` | A traceable requirement with acceptance criteria as verifiable behaviour | `requirements-analyst`, `domain-modeler` |
| `risk.v1` | A risk with quantified exposure and an owned mitigation | `risk-manager`, `security-architect`, `iac-engineer` |
| `estimate.v1` | A three-point estimate with assumptions made explicit | economics agents |
| `compliance-check.v1` | One control assessed against one jurisdiction pack | legal agents |
| `handoff.v1` | What one wave passes to the next; enforces the context firewall | every wave boundary |
| `handoff.v2` | What one agent passes to the next, with an addressee and a state such as `awaiting-reply`; supersedes `handoff.v1` for new emitters | `emberdoor-orchestrator`, `context-broker` |
| `tracker-item.v1` | One unit of work normalised out of a specific issue tracker into a provider-independent shape | `tracker-operator`, `github-operator` |
| `check-result.v1` | One run of one deterministic check, its exit code mapped to a status | the kernel check runner, `lib/checks.mjs` |
| `pack.v2` | A jurisdiction, tax or standard pack: controls, normative force, crosswalks, runnable checks, validator data | any plugin's `packs/`, read by the kernel loader `lib/packs.mjs` |
| `pack.v3` | The older form of a stack pack, still read; it does not say what code of the project runs | `packs/` of a plugin, read by `lib/packs.mjs` and run by `emberdoor stacks` |
| `pack.v6` | Experimental: it can still change in place, in any release, until it is frozen. A stack pack: how the stack is recognised, the checks and the project's own tools it runs, what code of the project that starts, and what it leaves to a reader | `packs/` of a plugin, read by `lib/packs.mjs` and run by `emberdoor stacks` |
| `strike.v1` | The trace of one "Scan wide, strike narrow" pass; opt-in pilot, off by default | a pilot agent, through `blackboard_write` under `<agent>.strike` |
| `tenant.v1` | The delivery file of a project | a person; read by `emberdoor-delivery` |
| `tenant.v2` | Incubating. `tenant.v1` with what people say of the delivery record | a person; read by `emberdoor-delivery` |
| `environment.v1` | One environment inside `tenant.v1` | a person; read by `emberdoor-delivery` |
| `signal.v1` | A consequence for another domain, as a question for its owner | any agent of a wave, through `blackboard_write` under `<agent>.signals`; the orchestrator adds the `disposition` |
| `test-authorization.v1` | The written permission for an active security test | the kernel, from a row of the register `test-authorisations`; read by the gate of active tests |
| `change-impact.v1` | The files each department must change because of one deliberate change | a person or an agent; read by `emberdoor impact check` |

---

## `fact.v1`

One atomic, durable project fact stored in tier T1. Written through the `memory_write` MCP tool,
never by hand.

**Required:** `schema`, `producedBy`, `id`, `type`, `scope`, `title`, `body`, `confidence`,
`source`, `created`.

`id` must match `^fact-[0-9]{4,}$`. `title` is capped at 80 characters and `body` at 900.
`type` is one of `decision`, `constraint`, `convention`, `domain`, `risk`, `metric`, `glossary`.
Optional: `tags`, `expires` (date or `null`), `supersedes` (string or `null`), `links`.

```json
{
  "schema": "fact.v1",
  "producedBy": "memory-curator",
  "id": "fact-0004",
  "type": "decision",
  "scope": "project",
  "title": "Database migrations use Flyway, not Liquibase",
  "body": "**Why:** the team already reads plain SQL and the XML changelog format was slowing reviews.\n**How to apply:** new migrations go in db/migrations as V<n>__<slug>.sql; never edit an applied file.",
  "tags": ["persistence", "migrations"],
  "confidence": "high",
  "source": "adr-0007",
  "created": "2026-08-14",
  "expires": null,
  "supersedes": null,
  "links": ["fact-0009"]
}
```

## `finding.v1`

A single defect, gap or risk. `failureScenario` is required because a finding without one is
speculation.

**Required:** `schema`, `producedBy`, `id`, `severity`, `title`, `summary`, `failureScenario`,
`confidence`.

`severity` is one of `critical`, `high`, `medium`, `low`, `info`. `title` is capped at 120
characters, `summary` at 600. Optional: `category`, `location` (`file`, `line`, `component`),
`standard`, `remediation`, `effortHours`, `verdict` (`confirmed` \| `plausible` \| `refuted`),
`evidence`.

Each `evidence` entry requires `kind` — one of `file`, `command`, `url`, `standard`,
`measurement` — and `ref`, with an optional `excerpt` capped at 600 characters.

```json
{
  "schema": "finding.v1",
  "producedBy": "appsec-reviewer",
  "id": "F-014",
  "severity": "high",
  "category": "authentication",
  "title": "No rate limiting or lockout on the login endpoint",
  "summary": "POST /api/login accepts unlimited attempts per account and per source address. Neither the controller nor the gateway applies a limit.",
  "failureScenario": "An attacker sends 10k requests/min to /api/login with a common-password list against a known address; no lockout, no delay and no alert occurs.",
  "location": { "file": "src/main/java/app/auth/LoginController.java", "line": 42 },
  "standard": "OWASP ASVS V2.2.1",
  "remediation": "Apply a per-account and per-IP limiter with exponential backoff, and emit an auth.failure metric consumed by the existing alert rule.",
  "effortHours": 6,
  "confidence": "high",
  "verdict": "confirmed",
  "evidence": [
    { "kind": "file", "ref": "src/main/java/app/auth/LoginController.java:42" },
    { "kind": "command", "ref": "grep -r RateLimiter src/main/java", "excerpt": "no matches" }
  ]
}
```

## `review.v1`

The outcome of a review pass, with findings ranked by severity. `findings` items are full
`finding.v1` objects by reference, so everything above applies to each of them.

**Required:** `schema`, `producedBy`, `target`, `dimension`, `verdict`, `findings`, `summary`.

`verdict` is one of `pass`, `pass-with-comments`, `block`. `summary` is capped at 900 characters.
Optional: `metrics`, a free-form object used by agents such as `persistence-engineer` to carry
before/after numbers.

```json
{
  "schema": "review.v1",
  "producedBy": "appsec-reviewer",
  "target": "src/main/java/app/auth",
  "dimension": "application-security",
  "verdict": "block",
  "findings": [
    {
      "schema": "finding.v1",
      "producedBy": "appsec-reviewer",
      "id": "F-014",
      "severity": "high",
      "title": "No rate limiting or lockout on the login endpoint",
      "summary": "POST /api/login accepts unlimited attempts per account and per source address.",
      "failureScenario": "An attacker sends 10k requests/min to /api/login; no lockout occurs.",
      "confidence": "high"
    }
  ],
  "metrics": { "filesReviewed": 23, "asvsControlsChecked": 41 },
  "summary": "One high finding blocks the release: the login endpoint has no throttle. Everything else in the auth package passed."
}
```

## `adr.v1`

A decision with the options weighed. `options` requires **at least two** entries, each with a name,
pros and cons — an ADR presenting one option is a rationalisation, not a decision.

**Required:** `schema`, `producedBy`, `number`, `title`, `status`, `date`, `context`, `options`,
`decision`.

`status` is one of `proposed`, `accepted`, `rejected`, `deprecated`, `superseded`. `number` is an
integer of at least 1. Optional: `deciders`, `drivers`, `consequences` (`positive`, `negative`,
`risks`), `supersedes` (integer or `null`), and `cost` on each option.

```json
{
  "schema": "adr.v1",
  "producedBy": "database-architect",
  "number": 7,
  "title": "Use Flyway for database migrations",
  "status": "accepted",
  "date": "2026-08-14",
  "deciders": ["platform-team"],
  "context": "Migrations were applied by hand against staging and drifted from production twice in six months.",
  "drivers": ["Reviewability by the whole team", "No new build-time dependency", "Works with the existing Spring Boot starter"],
  "options": [
    {
      "name": "Flyway",
      "pros": ["Plain SQL the team already reads", "First-class Spring Boot integration"],
      "cons": ["No native rollback; contract phase must be a separate migration"],
      "cost": "half a day to wire, no licence"
    },
    {
      "name": "Liquibase",
      "pros": ["Database-agnostic changelogs", "Built-in rollback statements"],
      "cons": ["XML/YAML changelogs slowed reviews in the previous project"],
      "cost": "one day to wire, no licence"
    }
  ],
  "decision": "Adopt Flyway with V<n>__<slug>.sql files under db/migrations, applied on startup in non-production and by the pipeline in production.",
  "consequences": {
    "positive": ["Migrations are reviewed as SQL in the same PR as the code"],
    "negative": ["Rollback needs an explicit contract migration"],
    "risks": ["A long-running migration can block startup; the pipeline applies them out-of-band in production"]
  },
  "supersedes": null
}
```

## `plan.v1`

A wave-based plan with machine-checkable gates. At least one wave; each wave needs an `id`, at
least one task, and a `gate`. Each task needs an `id`, a `description` and an `agent`.

**Required:** `schema`, `producedBy`, `goal`, `waves`.

Optional per task: `dependsOn`, `estimateHours`, `isolation` (`none` \| `worktree`).
Optional at the top level: `rollback`, `outOfScope`.

```json
{
  "schema": "plan.v1",
  "producedBy": "roadmap-planner",
  "goal": "Ship self-service password reset behind a feature flag",
  "waves": [
    {
      "id": "analysis",
      "tasks": [
        { "id": "a1", "description": "Write requirements with acceptance criteria", "agent": "requirements-analyst", "estimateHours": 4 },
        { "id": "a2", "description": "Threat model the reset token flow", "agent": "security-architect", "dependsOn": ["a1"], "estimateHours": 6 }
      ],
      "gate": { "requirements_have_acceptance_criteria": true, "every_threat_has_a_mitigation_and_a_test": true }
    },
    {
      "id": "implementation",
      "tasks": [
        { "id": "i1", "description": "Reset endpoint and token store", "agent": "spring-engineer", "isolation": "worktree", "estimateHours": 16 },
        { "id": "i2", "description": "Reset request and confirm screens", "agent": "angular-engineer", "isolation": "worktree", "estimateHours": 12 }
      ],
      "gate": { "project_test_command_passes": true, "no_stubbed_acceptance_criteria": true }
    }
  ],
  "rollback": "Disable the password-reset flag; the endpoint returns 404 and the routes are not registered.",
  "outOfScope": ["Account recovery by support agents", "SMS as a second factor"]
}
```

## `requirement.v1`

A traceable requirement. `acceptanceCriteria` requires at least one Given/When/Then triple, all
three parts mandatory — a requirement with no testable criterion cannot be written.

**Required:** `schema`, `producedBy`, `id`, `kind`, `title`, `acceptanceCriteria`, `priority`.

`kind` is one of `functional`, `non-functional`, `constraint`, `regulatory`. `priority` is MoSCoW:
`must`, `should`, `could`, `wont`. Optional: `userStory`, `tracesTo` (ADR numbers, test ids,
compliance controls), `owner`.

```json
{
  "schema": "requirement.v1",
  "producedBy": "requirements-analyst",
  "id": "REQ-021",
  "kind": "functional",
  "title": "A user can reset their password from the sign-in screen",
  "userStory": "As a returning user who has forgotten my password, I want to set a new one from the sign-in screen so that I do not have to contact support.",
  "acceptanceCriteria": [
    {
      "given": "an account exists for the submitted address",
      "when": "the user submits the reset form",
      "then": "a single-use token valid for 30 minutes is emailed and the response is identical to the unknown-address case"
    },
    {
      "given": "a reset token older than 30 minutes",
      "when": "the user submits a new password with it",
      "then": "the request is rejected with a 400 and the token is deleted"
    }
  ],
  "priority": "must",
  "tracesTo": ["adr-0011", "e2e/password-reset.spec.ts"],
  "owner": "identity-team"
}
```

## `risk.v1`

A risk with quantified exposure and an owned mitigation. An unowned risk cannot be written.

**Required:** `schema`, `producedBy`, `id`, `title`, `category`, `probability`, `impactEur`,
`mitigation`, `owner`, `status`.

`probability` is a number between 0 and 1. `category` is one of `technical`, `schedule`, `cost`,
`security`, `compliance`, `operational`, `vendor`, `people`. `status` is one of `open`,
`mitigating`, `accepted`, `closed`. Optional: `exposureEur` (probability times impact),
`detection`, `contingency`, `reviewBy`.

```json
{
  "schema": "risk.v1",
  "producedBy": "risk-manager",
  "id": "R-006",
  "title": "The single Postgres instance has no tested restore path",
  "category": "operational",
  "probability": 0.15,
  "impactEur": 120000,
  "exposureEur": 18000,
  "detection": "Nightly backup job reports success; no restore has ever been attempted.",
  "mitigation": "Restore the latest backup into a scratch instance monthly and record the wall-clock RTO in the runbook.",
  "contingency": "Rebuild from the read replica, accepting the replication lag as data loss.",
  "owner": "platform-team",
  "reviewBy": "2026-10-01",
  "status": "mitigating"
}
```

## `estimate.v1`

A three-point estimate. At least one item, each with `optimistic`, `likely` and `pessimistic`, and
at least one assumption — an estimate with no stated assumptions is rejected.

**Required:** `schema`, `producedBy`, `scope`, `items`, `assumptions`.

Optional: `currency` (defaults to `EUR`), `expected` (PERT, `(o + 4m + p) / 6`),
`confidenceInterval` (`p50`, `p80`, `p95`), `excluded`. Each item may declare a `role` and a `unit`
of `hours`, `days` or `eur`.

```json
{
  "schema": "estimate.v1",
  "producedBy": "cost-engineer",
  "scope": "Self-service password reset, end to end",
  "currency": "EUR",
  "items": [
    { "label": "Backend endpoint and token store", "role": "backend", "optimistic": 12, "likely": 16, "pessimistic": 30, "unit": "hours" },
    { "label": "Frontend screens and states", "role": "frontend", "optimistic": 8, "likely": 12, "pessimistic": 22, "unit": "hours" },
    { "label": "E2E coverage of both journeys", "role": "qa", "optimistic": 4, "likely": 6, "pessimistic": 12, "unit": "hours" }
  ],
  "expected": 35.7,
  "confidenceInterval": { "p50": 34, "p80": 44, "p95": 56 },
  "assumptions": [
    "The existing transactional email provider is used; no new vendor is onboarded.",
    "Design is reused from the sign-in screens; no new design work is priced."
  ],
  "excluded": ["Support tooling for agent-initiated resets", "Localisation beyond English and Italian"]
}
```

## `compliance-check.v1`

One control assessed against one jurisdiction pack. The `disclaimer` field is a `const`: its only
permitted value is `"Automated technical assessment. Not legal advice."`, which makes the
disclaimer structurally unremovable.

**Required:** `schema`, `producedBy`, `controlId`, `jurisdiction`, `instrument`, `requirement`,
`status`, `rationale`, `assessedOn`, `disclaimer`.

`status` is one of `compliant`, `partial`, `non-compliant`, `not-applicable`, `undetermined`.
Optional: `gap`, `remediation`, `evidence` (same shape as in `finding.v1`).

```json
{
  "schema": "compliance-check.v1",
  "producedBy": "privacy-engineer",
  "controlId": "eu-gdpr-30-ropa",
  "jurisdiction": "eu",
  "instrument": "GDPR (Regulation (EU) 2016/679) Art. 30",
  "requirement": "Maintain a record of processing activities covering purposes, categories of data subjects and data, recipients, transfers, retention and security measures.",
  "status": "partial",
  "rationale": "A register exists at docs/privacy/ropa.md and covers purposes and categories, but lists no recipients and no retention period for the analytics export.",
  "gap": "Recipients and retention are absent for the analytics processing activity.",
  "remediation": "Add the analytics processor, the transfer basis and a stated retention period to the register, and link it to the deletion job.",
  "evidence": [
    { "kind": "file", "ref": "docs/privacy/ropa.md" },
    { "kind": "file", "ref": "src/analytics/export.ts:88", "excerpt": "no retention window applied" }
  ],
  "assessedOn": "2026-08-27",
  "disclaimer": "Automated technical assessment. Not legal advice."
}
```

The `evidence.kind` enum is `file`, `command`, `url`, `standard`, `measurement`.

## `handoff.v1`

What one wave passes to the next. This is the schema that encodes the context firewall: at least
one artifact must be listed, and `summary` is capped at 1200 characters with the note that it is
the **only** narrative crossing into the parent context.

**Required:** `schema`, `producedBy`, `wave`, `status`, `artifacts`, `summary`.

`status` is one of `complete`, `partial`, `blocked`. Each artifact needs a `path` and a `schema`,
optionally `sizeBytes`. Optional at the top level: `openQuestions`, `blockedBy`, `tokensSpent`.

```json
{
  "schema": "handoff.v1",
  "producedBy": "emberdoor-orchestrator",
  "wave": "analysis",
  "status": "partial",
  "artifacts": [
    { "path": ".emberdoor/blackboard/analysis/requirements-analyst.json", "schema": "requirement.v1", "sizeBytes": 4821 },
    { "path": ".emberdoor/blackboard/analysis/security-architect.json", "schema": "risk.v1", "sizeBytes": 3109 }
  ],
  "summary": "Six requirements written, all with acceptance criteria. Threat model produced four risks; three have a mitigation and a test, one does not because the token store has not been chosen yet. Implementation can start on the frontend but not on the token flow.",
  "openQuestions": ["Redis or Postgres for the reset token store?"],
  "blockedBy": ["Decision on the token store"],
  "tokensSpent": 41200
}
```

## `handoff.v2`

What one agent passes to the next, with an addressee. It supersedes `handoff.v1` for new emitters.
`handoff.v1` is unchanged and remains valid, so nothing has to move. The schema was built from 128
real handoffs between agents, and each field's count is stated in its own description.

**Required:** `schema`, `producedBy`, `to`, `wave`, `status`, `artifacts`, `summary`.

`to` is a list of at least one addressee: the agents or roles that must act on the handoff. `status`
is one of `complete`, `partial`, `awaiting-reply`, `blocked` or `in-progress`. Use `awaiting-reply`
when the sender has finished its part and the addressee holds the next move, `blocked` when the
sender cannot proceed, and `in-progress` while it is still working. Each artifact needs a `path`;
`schema` and `sizeBytes` are optional. `summary` is capped at 1200 characters.

Optional: `cc`, `unit`, `inReplyTo`, `reviewBy`, `requestedAction`, `expectedOutput`, `assumptions`,
`openQuestions`, `blockedBy` and `tokensSpent`. `reviewBy` is optional on purpose: made mandatory in a
real project, it was supplied in 7 of 128 messages. No sweep reads it yet. `review-due.mjs` in
`emberdoor-business` reads `blocked` and `partial` artifacts and does not read `reviewBy`. In the same
128 handoffs, `awaiting-reply` covered 74 and `blocked` covered 1.

```json
{
  "schema": "handoff.v2",
  "producedBy": "requirements-analyst",
  "to": ["roadmap-planner"],
  "cc": ["product-manager"],
  "wave": "analysis",
  "unit": "product",
  "status": "awaiting-reply",
  "artifacts": [
    { "path": ".emberdoor/blackboard/analysis/requirements-analyst.json", "schema": "requirement.v1", "sizeBytes": 4821 },
    { "path": "docs/requirements/password-reset.md" }
  ],
  "summary": "Six requirements written, all with Given/When/Then acceptance criteria. The token lifetime is the open question; the roadmap can sequence everything else.",
  "requestedAction": "Sequence REQ-021 to REQ-026 into the next plan",
  "expectedOutput": "A plan.v1 with the requirements placed in waves",
  "assumptions": ["A token lifetime of 30 minutes, as agreed at kickoff"],
  "reviewBy": "2026-11-05",
  "inReplyTo": null,
  "openQuestions": ["Should a reset invalidate existing sessions?"],
  "tokensSpent": 18400
}
```

To move an emitter to v2, set `schema` to `handoff.v2`, add `to`, and map the state. A handoff whose
sender has finished its part and is waiting on the addressee becomes `awaiting-reply`. One still being
worked on is `in-progress`. `blocked` keeps its meaning: the sender cannot proceed.

## `tracker-item.v1`

One unit of work normalised out of a specific issue tracker into a provider-independent shape.
Flow metrics, forecasting and sprint reporting read this and never the provider payload, so a team
can change tracker without rewriting every downstream agent.

**Required:** `schema`, `producedBy`, `provider`, `sourceId`, `title`, `type`, `state`,
`nativeState`.

`provider` is one of `github`, `jira`, `linear`, `gitlab`. `title` is capped at 200 characters.
`type` is one of `epic`, `story`, `task`, `bug`, `spike`, `chore`, `unmapped`; `state` is one of
`triage`, `ready`, `in-progress`, `in-review`, `blocked`, `done`, `cancelled`, `unmapped`.

Every normalised field keeps the raw provider value beside it — `type` alongside `nativeType`,
`state` alongside `nativeState`. That pairing is the point of the contract: normalisation that
silently discards what it could not map is a defect, so anything that does not fit the enum is
recorded as `unmapped` with the original preserved rather than forced into the nearest bucket.

`flow.historyRead` states whether the provider's transition history could actually be read. When
it is `false` the timestamps in `flow` are absent rather than guessed, and cycle time cannot be
computed from this item — a downstream agent must say so instead of reporting a number.

Optional: `sourceUrl`, `nativeType`, `assignees`, `labels`, `estimate` (`{value, unit}`), `parent`,
`sprint` (`{id, name, startedAt, endsAt, state}`), `createdAt`, `updatedAt`, `closedAt`, `flow`,
`blockedBy`, `tracesTo`.

```json
{
  "schema": "tracker-item.v1",
  "producedBy": "tracker-operator",
  "provider": "jira",
  "sourceId": "PAY-418",
  "sourceUrl": "https://example.atlassian.net/browse/PAY-418",
  "title": "Refund a captured payment without re-authorising the card",
  "type": "story",
  "nativeType": "Story",
  "state": "in-review",
  "nativeState": "In Code Review",
  "assignees": ["a.rossi"],
  "labels": ["payments", "regulatory"],
  "estimate": { "value": 5, "unit": "point" },
  "parent": "PAY-400",
  "sprint": {
    "id": "42",
    "name": "Payments 24.9",
    "startedAt": "2026-08-24T08:00:00Z",
    "endsAt": "2026-09-07T08:00:00Z",
    "state": "active"
  },
  "createdAt": "2026-08-19T09:12:00Z",
  "updatedAt": "2026-09-01T16:40:00Z",
  "flow": {
    "enteredInProgress": "2026-08-26T09:05:00Z",
    "enteredReview": "2026-09-01T16:40:00Z",
    "blockedDays": 1,
    "historyRead": true
  },
  "blockedBy": ["PAY-407"],
  "tracesTo": ["req-0031"]
}
```

## `pack.v2`

A pack file a plugin ships in its `packs/` directory, read by the kernel loader
`plugins/emberdoor-core/lib/packs.mjs`. It is data, not a blackboard artifact, so it carries `schema`
but no `producedBy`. `pack.v1` (no `schema` key, `plugins/emberdoor-legal/packs/PACK-FORMAT.md`) stays
frozen and loadable (ADR-0003). The full format is in `plugins/emberdoor-legal/packs/PACK-FORMAT.v2.md`.

Required: `schema`, `pack` (`id`, `kind`, `name`, `scope`, `lastReviewed`, `sources`,
`verificationRequired`) and `controls`. Each control requires `controlId`, `theme`, `instrument`,
`requirement`, `appliesWhen`, `evidenceHints`, `severity`, `normative` and `repoObservable`.

Rules the validator subset cannot express are enforced by `packProblems()` in `lib/pack-rules.mjs`,
which both the loader and `validate-assets` call:

- a `mapsTo` entry without `source` and `sourceDate` is `[UNVERIFIED]`: the loader labels it, and
  `validate-assets` fails a shipped pack that has one;
- no rate value anywhere in `data`; rates live behind `rateTableSource`;
- retention is a pointer to its source, never a period count;
- a `kind: standard` pack applies by adoption (`pack.appliesWhen` names an `adopts.*` fact) and never
  uses `always: true`;
- check fields belong to their kind, targets stay inside the plugin (scripts) or the project (the rest).

```json
{
  "schema": "pack.v2",
  "pack": {
    "id": "fx-std", "kind": "standard", "name": "Fixture standard (fictitious)",
    "scope": "Test fixture only.", "lastReviewed": null, "sources": [],
    "verificationRequired": "Fictitious fixture.", "edition": "2026",
    "appliesWhen": { "allOf": ["adopts.fx-std"] }
  },
  "controls": [{
    "controlId": "std-fxstd-2026-g1-advice", "theme": "quality",
    "instrument": "Fixture Standard 0000:2026 guidance G1 (fictitious)",
    "requirement": "Fixture guidance: keep a changelog.",
    "appliesWhen": { "allOf": ["adopts.fx-std"] },
    "evidenceHints": ["doc: CHANGELOG.md", "ask: is a changelog kept elsewhere"],
    "severity": "low", "normative": "guidance", "repoObservable": "none",
    "checks": [{ "id": "changelog", "kind": "glob", "target": "CHANGELOG.md" }]
  }]
}
```

## `check-result.v1`

One run of one deterministic check by the kernel check runner, `plugins/emberdoor-core/lib/checks.mjs`.
The check's exit code is mapped to a status, and every abnormal ending is `could-not-measure` with a
`reason`, never `pass`. The full mapping, the reason codes and the rules the schema cannot express
are on the [Checks and task coverage](/en/reference/checks/) page.

**Required:** `schema`, `producedBy`, `checkId`, `plugin`, `kind`, `target`, `status`, `exitCode`,
`reason`, `evidence`, `startedAt`, `finishedAt`, `durationMs`, `tool`.

`status` is `pass`, `review` (a heuristic check that exited 0), `fail` or `could-not-measure`.
`exitCode` is an integer or `null`. `reason` is `null` for `pass` and `fail`, and one of the closed
codes otherwise. Evidence excerpts are capped at
600 characters.

```json
{
  "schema": "check-result.v1",
  "producedBy": "emberdoor-core/lib/checks.mjs",
  "checkId": "review-due",
  "plugin": "emberdoor-business",
  "kind": "script",
  "target": "scripts/review-due.mjs",
  "args": ["--root", "."],
  "status": "could-not-measure",
  "exitCode": 2,
  "signal": null,
  "reason": "exit-2",
  "reasonDetail": "The check exited 2: it could not measure its input.",
  "evidence": [{ "kind": "command", "ref": "node scripts/review-due.mjs --root ." }],
  "startedAt": "2026-11-30T10:00:00.000Z",
  "finishedAt": "2026-11-30T10:00:00.140Z",
  "durationMs": 140,
  "timeoutMs": 60000,
  "tool": { "name": "emberdoor-core/lib/checks.mjs", "version": "0.2.3" },
  "runtime": { "node": "v22.12.0", "platform": "linux" }
}
```

## `strike.v1`

The trace of one "Scan wide, strike narrow" pass (`plugins/emberdoor-core/references/lateral-strike.md`). The protocol is an opt-in M13 pilot, off by default, and no eval has measured it yet. Required: `schema`, `producedBy`, `mode` (`skip` or `scan`), `class`, `why`. The cross-field rules (a scan has 3 or more angles, 2 at `effort: medium`; a cross-domain angle has `carriesOver` and `breaks`; `chosen` indexes a real angle) live in `lib/strike.mjs` `strikeProblems()`, because the validator implements no conditional keyword.

```json
{
  "schema": "strike.v1",
  "producedBy": "context-broker.strike",
  "agent": "context-broker",
  "mode": "skip",
  "class": "clear",
  "why": "single lookup of a recorded fact"
}
```

## `tenant.v1`

The delivery file of a project, `.emberdoor/delivery.json`. A person writes it and `emberdoor delivery check` reads it; no agent
produces it, so it has no `producedBy`. Required: `schema`, `tenant`, `components`, `environments`. `credentials` holds names of variables,
never values. The rules between fields (one production environment at most, no repeated id or order, a skip needs a reason) live in
`plugins/emberdoor-delivery/lib/tenant.mjs`, because the validator implements no conditional keyword.

Where a list of values may grow (a vendor, a format of test results, a kind of artifact, a kind of approval, a way to go back), the
contract takes any name and the check says which ones it knows. A field that the contract does not have goes in `extra`: nothing reads it,
it is still searched for credentials, and the check names its keys. `notUsed` says which roles the project does without, and why.

```json
{
  "schema": "tenant.v1",
  "tenant": "orders",
  "components": [{ "id": "api", "path": "backend", "stack": "maven" }],
  "environments": [
    { "schema": "environment.v1", "id": "development", "role": "development", "order": 1 }
  ]
}
```

## `delivery-step.v1`

**Incubating.** One step of a task or a release: one file on the branch `emberdoor/delivery`, chained to the step before by its hash. It
holds keys, commits, digests, references and account ids, and no name, address or message. A step says what was read from the platforms. It
is not evidence by itself, because anyone who can write to the branch can add one.

```json
{
  "schema": "delivery-step.v1",
  "tenant": "orders",
  "subject": { "kind": "task", "id": "ORD-142" },
  "seq": 1,
  "previous": null,
  "from": null,
  "to": "planned",
  "assignment": 0,
  "at": "2026-12-01T08:00:00Z",
  "cause": { "kind": "item", "ref": "item/ORD-142" },
  "actor": { "kind": "engine" },
  "evidence": [{ "kind": "item", "ref": "item/ORD-142" }]
}
```

## `tenant.v2`

**Incubating.** `tenant.v1` with two more lists, `reconciliations` and `confirmations`: what a person says of the delivery record. It also holds
the order of the project: `branches` and `oneEnvironment`. A `tenant.v1` file stays valid, and it changes only the value of `schema` when it needs one of the four. The
[page of the plugin](/en/plugins/delivery/) says when each of them counts.

```json
{
  "schema": "tenant.v2",
  "tenant": "orders",
  "components": [{ "id": "api", "path": "backend", "stack": "maven" }],
  "environments": [{ "schema": "environment.v1", "id": "development", "role": "development", "order": 1 }],
  "confirmations": [{
    "task": "ORD-142",
    "release": { "id": "r-8", "commit": "1111111111111111111111111111111111111111" },
    "laterCommits": ["2222222222222222222222222222222222222222"],
    "meaning": "still-there",
    "by": { "provider": "github", "accountId": "1002" },
    "at": "2026-12-24T10:00:00Z",
    "reason": "I placed an order in production, and it is sent as before"
  }]
}
```

## `environment.v1`

One environment inside `tenant.v1`. Required: `schema`, `id`, `role`, `order`. A command is a list of arguments, and never
a line for a shell. `label` is the project's own name for it.
`approvers` are account ids, never names. What a role needs beyond that (an acceptance environment needs `forgeEnvironment`, `commands` and a way to test) is
reported by `emberdoor delivery check`, and not refused here.

```json
{
  "schema": "environment.v1",
  "id": "production",
  "role": "production",
  "order": 3,
  "forgeEnvironment": "production",
  "commands": { "deploy": ["node", "deploy/deploy.mjs"], "observe": ["node", "deploy/observe.mjs"] },
  "approval": "platform",
  "credentials": ["PROD_DEPLOY_ROLE"]
}
```

## `signal.v1`

What an agent noticed for a domain that is not its own. It is a question for the owner of that domain, never a verdict, so
`asksFor` ends with a question mark and there is no severity. `trigger` says what in the sender's own work exposed it.

An agent writes its signals as one list, under the agent name `<agent>.signals`, and `blackboard_write` refuses:

- a fourth signal for the same agent in the same wave;
- a list that leaves out a signal already sent, which would erase it;
- a signal with `basis: "observed"` and no evidence.

`disposition` is absent while a signal is pending. The agent that runs the wave adds it: `dispatched` (needs `to`), `finding`
(needs `ref`) or `discarded` (needs `reason`). The sender cannot do it for its own signal, and a signal with `basis: "analogy"`
cannot be `dispatched`. `emberdoor doctor` names the pending ones. These rules live in `lib/signals.mjs`.

```json
{
  "schema": "signal.v1",
  "producedBy": "spring-engineer.signals",
  "id": "SIG-1",
  "domain": "legal",
  "suggestedOwner": "emberdoor-legal",
  "claim": "The customer export now contains the date of birth.",
  "basis": "observed",
  "evidence": [{ "kind": "file", "ref": "src/export/CustomerExport.java:42" }],
  "asksFor": "Does the record of processing cover the date of birth?",
  "urgency": "before-release",
  "trigger": "Adding the column to the export query.",
  "disposition": { "outcome": "dispatched", "by": "emberdoor-orchestrator", "to": "privacy-engineer" }
}
```

## `test-authorization.v1`

The written permission for an active security test: who signed for the owner, the signed document with its fingerprint, the window and the hours,
what is in scope and what is excluded, the kinds of activity, when to stop, whom to call, the answer of a provider, and what happens to the data.
A person writes a row of the register `test-authorisations`; the kernel makes this document from it, and a row that does not satisfy the contract
covers nothing. A complete document does not show that the signature is genuine or that a test is lawful.
See [the security plugin](/en/plugins/security/).

```json
{
  "schema": "test-authorization.v1",
  "producedBy": "the register test-authorisations",
  "authorizationId": "auth-2027-01",
  "client": "Example Shop",
  "authorizer": { "name": "Ada Example", "role": "managing director" },
  "signedDocument": { "path": "docs/security/authorisation-2027-01.pdf", "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" },
  "signedOn": "2026-12-20",
  "window": { "start": "2027-01-11T08:00:00Z", "end": "2027-01-15T17:00:00Z", "timeZone": "Europe/Rome", "allowedHours": "09:00-18:00", "allowedDays": ["mon", "tue"] },
  "inScope": ["192.0.2.0/28"],
  "exclude": ["address:192.0.2.10"],
  "allowedActivities": ["network-scanning"],
  "haltingCriteria": "A service stops answering.",
  "contacts": [
    { "role": "owner", "name": "Ada Example", "reach": "ada@example.com" },
    { "role": "emergency", "name": "Grace Example", "reach": "oncall@example.com" },
    { "role": "tester", "name": "Alan Example", "reach": "alan@example.com" }
  ],
  "thirdPartyNotices": [],
  "dataHandling": "Deleted 30 days after the report.",
  "state": "in-force"
}
```

## `change-impact.v1`

The files that each department must change because of one deliberate change: a price, a new market, a refund policy. A path starts
from the project folder and names one file. A `waiver` lets a file stay as it is until a date, and has an owner and a reason.
`change.event` is a row of `emberdoor impact links`. `change.files` are the files where the change itself is made: when one of them
changed, every file that cites it as `policy: <file>@<version>` is asked for too.
See [Trace a change through the departments](/en/how-to/trace-a-change/).

```json
{
  "schema": "change-impact.v1",
  "producedBy": "requirements-analyst",
  "id": "CHG-7",
  "change": { "event": "refund-policy-change", "summary": "Refunds within 30 days, not 14.", "files": ["policies/refunds.md"] },
  "departments": [
    { "department": "support", "artefacts": [{ "path": "support/macros/refunds.md" }] },
    { "department": "legal", "artefacts": [{ "path": "legal/terms.md", "waiver": { "owner": "Jane Doe", "reason": "The new terms are with the lawyer.", "until": "2027-01-31" } }] }
  ]
}
```

## Adding a contract

1. Add `<noun>.v<major>.schema.json` to `plugins/emberdoor-core/schemas/`, JSON Schema 2020-12, with
   `additionalProperties: false` and `schema`/`producedBy` required.
2. Reference it from the agent's `## Output contract` section verbatim.
3. It becomes available to `emberdoor validate`, `contract_validate`, `blackboard_write` and the
   `PostToolUse` validator automatically — all four enumerate the directory rather than a list.

Never edit a `.v1` file in a way that rejects a previously valid artifact. Add `.v2`.

## Field reference

Generated from `plugins/emberdoor-core/schemas/*.schema.json` by `site/scripts/gen-contracts.mjs`. Every
schema in this directory is listed; `handoff.v1` stays valid next to `handoff.v2`.

<!-- gen:index -->
| Contract | File | Required fields | Fields |
|---|---|---|---|
| `adr.v1` | `schemas/adr.v1.schema.json` | `schema`, `producedBy`, `number`, `title`, `status`, `date`, `context`, `options`, `decision` | 13 |
| `approval.v1` | `schemas/approval.v1.schema.json` | `schema`, `subject`, `answer`, `by`, `ownWork`, `at`, `enforcement` | 9 |
| `change-impact.v1` | `schemas/change-impact.v1.schema.json` | `schema`, `producedBy`, `id`, `change`, `departments` | 5 |
| `check-result.v1` | `schemas/check-result.v1.schema.json` | `schema`, `producedBy`, `checkId`, `plugin`, `kind`, `target`, `status`, `exitCode`, `reason`, `evidence`, `startedAt`, `finishedAt`, `durationMs`, `tool` | 20 |
| `compliance-check.v1` | `schemas/compliance-check.v1.schema.json` | `schema`, `producedBy`, `controlId`, `jurisdiction`, `instrument`, `requirement`, `status`, `rationale`, `assessedOn`, `disclaimer` | 13 |
| `debug.v1` | `schemas/debug.v1.schema.json` | `schema`, `producedBy`, `symptom`, `reproduction`, `hypotheses`, `status` | 10 |
| `delivery-step.v1` | `schemas/delivery-step.v1.schema.json` | `schema`, `tenant`, `subject`, `seq`, `previous`, `from`, `to`, `at`, `cause`, `actor`, `evidence` | 12 |
| `design.v1` | `schemas/design.v1.schema.json` | `schema`, `producedBy`, `intent`, `why`, `size`, `goals`, `approaches` | 15 |
| `environment.v1` | `schemas/environment.v1.schema.json` | `schema`, `id`, `role`, `order` | 17 |
| `estimate.v1` | `schemas/estimate.v1.schema.json` | `schema`, `producedBy`, `scope`, `items`, `assumptions` | 9 |
| `fact.v1` | `schemas/fact.v1.schema.json` | `schema`, `producedBy`, `id`, `type`, `scope`, `title`, `body`, `confidence`, `source`, `created` | 14 |
| `finding.v1` | `schemas/finding.v1.schema.json` | `schema`, `producedBy`, `id`, `severity`, `title`, `summary`, `failureScenario`, `confidence` | 15 |
| `graph.v1` | `schemas/graph.v1.schema.json` | `schema`, `producedBy`, `roots`, `build`, `nodes`, `edges`, `groups` | 7 |
| `handoff.v1` | `schemas/handoff.v1.schema.json` | `schema`, `producedBy`, `wave`, `status`, `artifacts`, `summary` | 9 |
| `handoff.v2` | `schemas/handoff.v2.schema.json` | `schema`, `producedBy`, `to`, `wave`, `status`, `artifacts`, `summary` | 17 |
| `handoff.v3` | `schemas/handoff.v3.schema.json` | `schema`, `producedBy`, `to`, `wave`, `status`, `artifacts`, `summary` | 20 |
| `pack.v2` | `schemas/pack.v2.schema.json` | `schema`, `pack`, `controls` | 7 |
| `pack.v3` | `schemas/pack.v3.schema.json` | `schema`, `pack`, `boundary` | 9 |
| `pack.v4` | `schemas/pack.v4.schema.json` | `schema`, `pack`, `controls` | 7 |
| `pack.v6` | `schemas/pack.v6.schema.json` | `schema`, `pack`, `boundary`, `stack` | 4 |
| `plan.v1` | `schemas/plan.v1.schema.json` | `schema`, `producedBy`, `goal`, `waves` | 6 |
| `plan.v2` | `schemas/plan.v2.schema.json` | `schema`, `producedBy`, `goal`, `reuseSearch`, `tasks` | 11 |
| `receipt.v1` | `schemas/receipt.v1.schema.json` | `schema`, `producedBy`, `createdAt`, `event`, `taskId`, `agent`, `session`, `state`, `reason`, `claim`, `git`, `lastEdit`, `commands`, `testOrder`, `failFirst`, `defects`, `limitations`, `acceptedBy` | 22 |
| `requirement.v1` | `schemas/requirement.v1.schema.json` | `schema`, `producedBy`, `id`, `kind`, `title`, `acceptanceCriteria`, `priority` | 10 |
| `review.v1` | `schemas/review.v1.schema.json` | `schema`, `producedBy`, `target`, `dimension`, `verdict`, `findings`, `summary` | 8 |
| `review.v2` | `schemas/review.v2.schema.json` | `schema`, `producedBy`, `author`, `target`, `base`, `head`, `dimension`, `mergeVerdict`, `findings`, `declinedToJudge`, `summary` | 12 |
| `risk.v1` | `schemas/risk.v1.schema.json` | `schema`, `producedBy`, `id`, `title`, `category`, `probability`, `impactEur`, `mitigation`, `owner`, `status` | 14 |
| `signal.v1` | `schemas/signal.v1.schema.json` | `schema`, `producedBy`, `id`, `domain`, `suggestedOwner`, `claim`, `basis`, `evidence`, `asksFor`, `urgency`, `trigger` | 12 |
| `strike.v1` | `schemas/strike.v1.schema.json` | `schema`, `producedBy`, `mode`, `class`, `why` | 13 |
| `task-proofs.v1` | `schemas/task-proofs.v1.schema.json` | `schema`, `producedBy`, `task`, `analysis`, `conditions` | 5 |
| `task-rules.v1` | `schemas/task-rules.v1.schema.json` | `schema`, `members`, `approvers` | 6 |
| `task-team.v1` | `schemas/task-team.v1.schema.json` | `schema`, `task`, `analysis`, `changes` | 4 |
| `tenant.v1` | `schemas/tenant.v1.schema.json` | `schema`, `tenant`, `components`, `environments` | 14 |
| `tenant.v2` | `schemas/tenant.v2.schema.json` | `schema`, `tenant`, `components`, `environments` | 18 |
| `test-authorization.v1` | `schemas/test-authorization.v1.schema.json` | `schema`, `producedBy`, `authorizationId`, `client`, `authorizer`, `signedDocument`, `signedOn`, `window`, `inScope`, `exclude`, `allowedActivities`, `haltingCriteria`, `contacts`, `thirdPartyNotices`, `dataHandling`, `state` | 20 |
| `tracker-item.v1` | `schemas/tracker-item.v1.schema.json` | `schema`, `producedBy`, `provider`, `sourceId`, `title`, `type`, `state`, `nativeState` | 21 |
<!-- /gen:index -->

<!-- gen:fields -->
### `adr.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "adr.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `number` | `integer` | yes | 1–∞ |
| `title` | `string` | yes | length 0–120 |
| `status` | `string` | yes | `proposed` \| `accepted` \| `rejected` \| `deprecated` \| `superseded` |
| `date` | `string` | yes | format date |
| `deciders` | `array<string>` | no | — |
| `context` | `string` | yes | — |
| `drivers` | `array<string>` | no | — |
| `options` | `array<object>` | yes | items 2–∞ |
| `decision` | `string` | yes | — |
| `consequences` | `object` | no | — |
| `supersedes` | `integer\|null` | no | — |

### `approval.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "approval.v1"` | yes | — |
| `subject` | `object` | yes | — |
| `answer` | `any` | yes | `yes` \| `no` \| `withdrawn` |
| `by` | `object` | yes | — |
| `ownWork` | `boolean` | yes | — |
| `at` | `string` | yes | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$` |
| `enforcement` | `const "stated"` | yes | — |
| `reason` | `string` | no | length 0–500 |
| `points` | `array<object>` | no | items 0–200 |

### `change-impact.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "change-impact.v1"` | yes | — |
| `producedBy` | `string` | yes | length 1–120 |
| `id` | `string` | yes | pattern `^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$` |
| `change` | `object` | yes | — |
| `departments` | `array<object>` | yes | items 1–50 |

### `check-result.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "check-result.v1"` | yes | — |
| `producedBy` | `string` | yes | length 1–∞ |
| `checkId` | `string` | yes | pattern `^[a-z0-9][a-z0-9-]*$`; length 0–80 |
| `plugin` | `string` | yes | pattern `^[a-z0-9][a-z0-9-]*$`; length 0–80 |
| `kind` | `string` | yes | `script` \| `glob` \| `regex` \| `json-path` |
| `target` | `string` | yes | length 1–300 |
| `args` | `array<string>` | no | — |
| `heuristic` | `boolean` | no | — |
| `status` | `string` | yes | `pass` \| `review` \| `fail` \| `could-not-measure` |
| `exitCode` | `integer\|null` | yes | — |
| `signal` | `string\|null` | no | — |
| `reason` | `string\|null` | yes | `null` \| `heuristic` \| `exit-2` \| `unexpected-exit-code` \| `crash` \| `timeout` \| `signal` \| `output-overflow` \| `spawn-error` \| `script-missing` \| `unsupported-kind` \| `invalid-spec` |
| `reasonDetail` | `string` | no | length 0–600 |
| `evidence` | `array<object>` | yes | — |
| `startedAt` | `string` | yes | format date-time |
| `finishedAt` | `string` | yes | format date-time |
| `durationMs` | `integer` | yes | 0–∞ |
| `timeoutMs` | `integer` | no | 1–∞ |
| `tool` | `object` | yes | — |
| `runtime` | `object` | no | — |

### `compliance-check.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "compliance-check.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `controlId` | `string` | yes | — |
| `jurisdiction` | `string` | yes | — |
| `instrument` | `string` | yes | — |
| `requirement` | `string` | yes | — |
| `status` | `string` | yes | `compliant` \| `partial` \| `non-compliant` \| `not-applicable` \| `undetermined` |
| `rationale` | `string` | yes | — |
| `gap` | `string` | no | — |
| `remediation` | `string` | no | — |
| `evidence` | `array<object>` | no | — |
| `assessedOn` | `string` | yes | format date |
| `disclaimer` | `const "Automated technical assessment. Not legal advice."` | yes | — |

### `debug.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "debug.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `symptom` | `string` | yes | length 1–∞ |
| `reproduction` | `object` | yes | — |
| `hypotheses` | `array<object>` | yes | items 1–∞ |
| `fixAttempts` | `array<object>` | no | — |
| `status` | `string` | yes | `investigating` \| `root-caused` \| `fixed` \| `mitigated` \| `not-reproduced` \| `unresolved` |
| `rootCause` | `string` | no | length 1–∞ |
| `regressionTest` | `object` | no | — |
| `layersValidated` | `array<string>` | no | — |

### `delivery-step.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "delivery-step.v1"` | yes | — |
| `tenant` | `string` | yes | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `subject` | `object` | yes | — |
| `seq` | `integer` | yes | 1–∞ |
| `previous` | `string\|null` | yes | pattern `^sha256:[a-f0-9]{64}$` |
| `from` | `string\|null` | yes | pattern `^[a-z][a-z_]{1,30}$` |
| `to` | `string` | yes | pattern `^[a-z][a-z_]{1,30}$` |
| `assignment` | `integer` | no | 0–∞ |
| `at` | `string` | yes | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$` |
| `cause` | `object` | yes | — |
| `actor` | `object` | yes | — |
| `evidence` | `array<object>` | yes | items 0–1000 |

### `design.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "design.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `intent` | `string` | yes | length 1–∞ |
| `why` | `string` | yes | length 1–∞ |
| `size` | `string` | yes | `small` \| `full` |
| `goals` | `array<string>` | yes | items 1–∞ |
| `nonGoals` | `array<string>` | no | — |
| `antiGoals` | `array<string>` | no | — |
| `constraints` | `array<string>` | no | — |
| `approaches` | `array<object>` | yes | items 2–∞ |
| `decisions` | `array<object>` | no | — |
| `observedBehaviour` | `array<object>` | no | — |
| `openQuestions` | `array<string>` | no | — |
| `approval` | `object` | no | — |
| `draft` | `boolean` | no | — |

### `environment.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "environment.v1"` | yes | — |
| `id` | `string` | yes | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `label` | `string` | no | pattern `^[^\u0000-\u001f\u007f]+$`; length 1–60 |
| `role` | `string` | yes | `development` \| `acceptance` \| `production` \| `other` |
| `order` | `integer` | yes | 1–99 |
| `components` | `array<string>` | no | items 1–50 |
| `url` | `string` | no | pattern `^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?(/[A-Za-z0-9._~/-]*)?$`; length 0–300 |
| `forgeEnvironment` | `string` | no | pattern `^(?!\.{1,2}$)[^\u0000-\u001f\u007f]+$`; length 1–255 |
| `commands` | `object` | no | — |
| `timeoutMinutes` | `integer` | no | 1–1440 |
| `observationMinutes` | `integer` | no | 0–10080 |
| `functional` | `object` | no | — |
| `credentials` | `array<string>` | no | items 0–30 |
| `approval` | `string` | no | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `approvers` | `array<object>` | no | items 1–20 |
| `rollback` | `object` | no | — |
| `extra` | `object` | no | — |

### `estimate.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "estimate.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `scope` | `string` | yes | — |
| `currency` | `string` | no | — |
| `items` | `array<object>` | yes | items 1–∞ |
| `expected` | `number` | no | — |
| `confidenceInterval` | `object` | no | — |
| `assumptions` | `array<string>` | yes | items 1–∞ |
| `excluded` | `array<string>` | no | — |

### `fact.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "fact.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `id` | `string` | yes | pattern `^fact-[0-9]{4,}$` |
| `type` | `string` | yes | `decision` \| `constraint` \| `convention` \| `domain` \| `risk` \| `metric` \| `glossary` |
| `scope` | `string` | yes | — |
| `title` | `string` | yes | length 0–80 |
| `body` | `string` | yes | length 0–900 |
| `tags` | `array<string>` | no | — |
| `confidence` | `string` | yes | `high` \| `medium` \| `low` |
| `source` | `string` | yes | — |
| `created` | `string` | yes | format date |
| `expires` | `string\|null` | no | format date |
| `supersedes` | `string\|null` | no | — |
| `links` | `array<string>` | no | — |

### `finding.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "finding.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `id` | `string` | yes | — |
| `severity` | `string` | yes | `critical` \| `high` \| `medium` \| `low` \| `info` |
| `category` | `string` | no | — |
| `title` | `string` | yes | length 0–120 |
| `summary` | `string` | yes | length 0–600 |
| `failureScenario` | `string` | yes | — |
| `location` | `object` | no | — |
| `standard` | `string` | no | — |
| `remediation` | `string` | no | — |
| `effortHours` | `number` | no | 0–∞ |
| `confidence` | `string` | yes | `high` \| `medium` \| `low` |
| `verdict` | `string` | no | `confirmed` \| `plausible` \| `refuted` |
| `evidence` | `array<object>` | no | — |

### `graph.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "graph.v1"` | yes | — |
| `producedBy` | `string` | yes | length 1–∞ |
| `roots` | `array<object>` | yes | items 1–∞ |
| `build` | `object` | yes | — |
| `nodes` | `array<object>` | yes | — |
| `edges` | `array<object>` | yes | — |
| `groups` | `array<object>` | yes | — |

### `handoff.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "handoff.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `wave` | `string` | yes | — |
| `status` | `string` | yes | `complete` \| `partial` \| `blocked` |
| `artifacts` | `array<object>` | yes | items 1–∞ |
| `summary` | `string` | yes | length 0–1200 |
| `openQuestions` | `array<string>` | no | — |
| `blockedBy` | `array<string>` | no | — |
| `tokensSpent` | `integer` | no | — |

### `handoff.v2` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "handoff.v2"` | yes | — |
| `producedBy` | `string` | yes | — |
| `to` | `array<string>` | yes | items 1–∞ |
| `cc` | `array<string>` | no | — |
| `wave` | `string` | yes | — |
| `unit` | `string` | no | — |
| `status` | `string` | yes | `complete` \| `partial` \| `awaiting-reply` \| `blocked` \| `in-progress` |
| `inReplyTo` | `string\|null` | no | — |
| `reviewBy` | `string` | no | format date |
| `requestedAction` | `string` | no | — |
| `expectedOutput` | `string` | no | — |
| `assumptions` | `array<string>` | no | — |
| `artifacts` | `array<object>` | yes | items 1–∞ |
| `summary` | `string` | yes | length 0–1200 |
| `openQuestions` | `array<string>` | no | — |
| `blockedBy` | `array<string>` | no | — |
| `tokensSpent` | `integer` | no | — |

### `handoff.v3` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "handoff.v3"` | yes | — |
| `producedBy` | `string` | yes | — |
| `to` | `array<string>` | yes | items 1–∞ |
| `cc` | `array<string>` | no | — |
| `wave` | `string` | yes | — |
| `unit` | `string` | no | — |
| `status` | `string` | yes | `complete` \| `partial` \| `awaiting-reply` \| `blocked` \| `in-progress` |
| `inReplyTo` | `string\|null` | no | — |
| `reviewBy` | `string` | no | format date |
| `requestedAction` | `string` | no | — |
| `expectedOutput` | `string` | no | — |
| `assumptions` | `array<string>` | no | — |
| `artifacts` | `array<object>` | yes | items 1–∞ |
| `summary` | `string` | yes | length 0–1200 |
| `openQuestions` | `array<string>` | no | — |
| `blockedBy` | `array<string>` | no | — |
| `tokensSpent` | `integer` | no | — |
| `task` | `string` | no | pattern `^(?!.*\.\.)(?!.*\.(?:[Ll][Oo][Cc][Kk])?$)(?![Hh][Ee][Aa][Dd]$)(?!(?:[Cc][Oo][Nn]\|[Pp][Rr][Nn]\|[Aa][Uu][Xx]\|[Nn][Uu][Ll]\|(?:[Cc][Oo][Mm]\|[Ll][Pp][Tt])[0-9])(?:\.\|$))[A-Za-z0-9][A-Za-z0-9._-]{0,62}$` |
| `run` | `string` | no | — |
| `round` | `integer` | no | 1–∞ |

### `pack.v2` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "pack.v2"` | yes | — |
| `pack` | `object` | yes | — |
| `controls` | `array<object>` | yes | — |
| `subdivisions` | `array<object>` | no | — |
| `data` | `object` | no | — |
| `changes` | `array<object>` | no | — |
| `rateTableSource` | `object` | no | — |

### `pack.v3` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "pack.v3"` | yes | — |
| `pack` | `object` | yes | — |
| `boundary` | `object` | yes | — |
| `stack` | `object` | no | — |
| `scale` | `object` | no | — |
| `questions` | `array<object>` | no | items 1–∞ |
| `references` | `array<object>` | no | — |
| `pendingStandards` | `array<object>` | no | — |
| `records` | `array<object>` | no | items 1–∞ |

### `pack.v4` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "pack.v4"` | yes | — |
| `pack` | `object` | yes | — |
| `controls` | `array<object>` | yes | — |
| `subdivisions` | `array<object>` | no | — |
| `data` | `object` | no | — |
| `changes` | `array<object>` | no | — |
| `rateTableSource` | `object` | no | — |

### `pack.v6` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "pack.v6"` | yes | — |
| `pack` | `object` | yes | — |
| `boundary` | `object` | yes | — |
| `stack` | `object` | yes | — |

### `plan.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "plan.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `goal` | `string` | yes | — |
| `waves` | `array<object>` | yes | items 1–∞ |
| `rollback` | `string` | no | — |
| `outOfScope` | `array<string>` | no | — |

### `plan.v2` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "plan.v2"` | yes | — |
| `producedBy` | `string` | yes | — |
| `goal` | `string` | yes | length 1–∞ |
| `spec` | `array<string>` | no | — |
| `globalConstraints` | `array<string>` | no | — |
| `reviewFocus` | `array<object>` | no | items 0–5 |
| `reuseSearch` | `array<object>` | yes | items 1–∞ |
| `tasks` | `array<object>` | yes | items 1–∞ |
| `closingChecks` | `array<object>` | no | — |
| `rollback` | `string` | no | — |
| `outOfScope` | `array<string>` | no | — |

### `receipt.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "receipt.v1"` | yes | — |
| `producedBy` | `string` | yes | length 1–∞ |
| `createdAt` | `string` | yes | format date-time |
| `event` | `string` | yes | `Stop` \| `SubagentStop` \| `replay` |
| `taskId` | `string\|null` | yes | — |
| `agent` | `string\|null` | yes | — |
| `session` | `string\|null` | yes | — |
| `state` | `string` | yes | `completed` \| `verified` \| `partly` \| `accepted` \| `blocked` \| `not-verified` |
| `reason` | `string\|null` | yes | length 0–2000 |
| `claim` | `object` | yes | — |
| `git` | `object` | yes | — |
| `lastEdit` | `object\|null` | yes | — |
| `commands` | `array<object>` | yes | — |
| `acceptance` | `object` | no | — |
| `testOrder` | `object` | yes | — |
| `failFirst` | `object` | yes | — |
| `defects` | `array<object>` | yes | — |
| `limitations` | `array<string>` | yes | — |
| `acceptedBy` | `string\|null` | yes | — |
| `blocks` | `integer` | no | 0–∞ |
| `turn` | `string\|null` | no | — |
| `turnStart` | `string\|null` | no | length 0–100 |

### `requirement.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "requirement.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `id` | `string` | yes | — |
| `kind` | `string` | yes | `functional` \| `non-functional` \| `constraint` \| `regulatory` |
| `title` | `string` | yes | length 0–120 |
| `userStory` | `string` | no | — |
| `acceptanceCriteria` | `array<object>` | yes | items 1–∞ |
| `priority` | `string` | yes | `must` \| `should` \| `could` \| `wont` |
| `tracesTo` | `array<string>` | no | — |
| `owner` | `string` | no | — |

### `review.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "review.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `target` | `string` | yes | — |
| `dimension` | `string` | yes | — |
| `verdict` | `string` | yes | `pass` \| `pass-with-comments` \| `block` |
| `findings` | `array<$ref finding.v1>` | yes | — |
| `metrics` | `object` | no | — |
| `summary` | `string` | yes | length 0–900 |

### `review.v2` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "review.v2"` | yes | — |
| `producedBy` | `string` | yes | — |
| `author` | `object` | yes | — |
| `target` | `string` | yes | length 1–∞ |
| `base` | `string` | yes | pattern `^[0-9a-f]{7,64}$` |
| `head` | `string` | yes | pattern `^[0-9a-f]{7,64}$` |
| `dimension` | `string` | yes | length 1–∞ |
| `mergeVerdict` | `string` | yes | `ready` \| `ready-with-fixes` \| `not-ready` |
| `findings` | `array<$ref finding.v1>` | yes | — |
| `declinedToJudge` | `array<object>` | yes | — |
| `dispositions` | `object` | no | — |
| `summary` | `string` | yes | length 0–900 |

### `risk.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "risk.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `id` | `string` | yes | — |
| `title` | `string` | yes | length 0–120 |
| `category` | `string` | yes | `technical` \| `schedule` \| `cost` \| `security` \| `compliance` \| `operational` \| `vendor` \| `people` |
| `probability` | `number` | yes | 0–1 |
| `impactEur` | `number` | yes | 0–∞ |
| `exposureEur` | `number` | no | 0–∞ |
| `detection` | `string` | no | — |
| `mitigation` | `string` | yes | — |
| `contingency` | `string` | no | — |
| `owner` | `string` | yes | — |
| `reviewBy` | `string` | no | format date |
| `status` | `string` | yes | `open` \| `mitigating` \| `accepted` \| `closed` |

### `signal.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "signal.v1"` | yes | — |
| `producedBy` | `string` | yes | length 1–120 |
| `id` | `string` | yes | pattern `^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$` |
| `domain` | `string` | yes | pattern `^[a-z0-9][a-z0-9-]{0,79}$` |
| `suggestedOwner` | `string` | yes | pattern `^[a-z0-9][a-z0-9-]{0,79}(:[a-z0-9][a-z0-9-]{0,79})?$` |
| `claim` | `string` | yes | length 1–300 |
| `basis` | `string` | yes | `observed` \| `inferred` \| `analogy` |
| `evidence` | `array<object>` | yes | items 0–10 |
| `asksFor` | `string` | yes | pattern `\?$`; length 2–300 |
| `urgency` | `string` | yes | `blocking` \| `before-release` \| `informational` |
| `trigger` | `string` | yes | length 1–300 |
| `disposition` | `object` | no | — |

### `strike.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "strike.v1"` | yes | — |
| `producedBy` | `string` | yes | length 1–120 |
| `agent` | `string` | no | pattern `^[a-z0-9][a-z0-9-]*$`; length 0–80 |
| `effort` | `any` | no | `low` \| `medium` \| `high` \| `xhigh` \| `max` |
| `mode` | `any` | yes | `skip` \| `scan` |
| `class` | `any` | yes | `clear` \| `complicated` \| `complex` \| `chaotic` \| `unsure` |
| `why` | `string` | yes | length 1–300 |
| `reframe` | `string` | no | length 1–600 |
| `angles` | `array<object>` | no | items 0–6 |
| `chosen` | `integer` | no | 0–∞ |
| `rejected` | `array<object>` | no | items 0–6 |
| `invertChecks` | `array<object>` | no | items 0–5 |
| `reScans` | `integer` | no | 0–1 |

### `task-proofs.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "task-proofs.v1"` | yes | — |
| `producedBy` | `string` | yes | length 1–100 |
| `task` | `string` | yes | length 0–63 |
| `analysis` | `object` | yes | — |
| `conditions` | `array<object>` | yes | items 1–999 |

### `task-rules.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "task-rules.v1"` | yes | — |
| `members` | `array<object>` | yes | items 0–500 |
| `approvers` | `object` | yes | — |
| `automatic` | `object` | no | — |
| `limits` | `object` | no | — |
| `analysisLanguage` | `any` | no | `en` \| `it` |

### `task-team.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "task-team.v1"` | yes | — |
| `task` | `string` | yes | length 0–63 |
| `analysis` | `string` | yes | pattern `^sha256:[a-f0-9]{64}$` |
| `changes` | `array<object>` | yes | items 0–100 |

### `tenant.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "tenant.v1"` | yes | — |
| `tenant` | `string` | yes | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `tracker` | `object` | no | — |
| `chat` | `array<object>` | no | items 0–10 |
| `forge` | `object` | no | — |
| `ci` | `object` | no | — |
| `components` | `array<object>` | yes | items 1–50 |
| `endToEnd` | `object` | no | — |
| `environments` | `array<$ref environment.v1>` | yes | items 0–50 |
| `notUsed` | `array<object>` | no | items 0–3 |
| `limits` | `object` | no | — |
| `tasks` | `object` | no | — |
| `stateLabels` | `array<object>` | no | items 0–60 |
| `extra` | `object` | no | — |

### `tenant.v2` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "tenant.v2"` | yes | — |
| `tenant` | `string` | yes | pattern `^[a-z0-9][a-z0-9-]{0,62}$` |
| `tracker` | `object` | no | — |
| `chat` | `array<object>` | no | items 0–10 |
| `forge` | `object` | no | — |
| `ci` | `object` | no | — |
| `components` | `array<object>` | yes | items 1–50 |
| `endToEnd` | `object` | no | — |
| `environments` | `array<$ref environment.v1>` | yes | items 0–50 |
| `notUsed` | `array<object>` | no | items 0–3 |
| `limits` | `object` | no | — |
| `tasks` | `object` | no | — |
| `stateLabels` | `array<object>` | no | items 0–60 |
| `extra` | `object` | no | — |
| `branches` | `object` | no | — |
| `oneEnvironment` | `const true` | no | — |
| `reconciliations` | `array<object>` | no | items 0–200 |
| `confirmations` | `array<object>` | no | items 0–200 |

### `test-authorization.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "test-authorization.v1"` | yes | — |
| `producedBy` | `string` | yes | length 1–∞ |
| `authorizationId` | `string` | yes | length 1–∞ |
| `client` | `string` | yes | length 1–∞ |
| `authorizer` | `object` | yes | — |
| `signedDocument` | `object` | yes | — |
| `signedOn` | `string` | yes | format date |
| `window` | `object` | yes | — |
| `inScope` | `array<string>` | yes | items 1–∞ |
| `exclude` | `array<string>` | yes | — |
| `addresses` | `object` | no | — |
| `allowedActivities` | `array<string>` | yes | items 1–∞; items: `network-scanning` \| `web-scanning` \| `credential-testing` \| `exploitation` \| `wireless-testing` \| `post-exploitation` |
| `prohibited` | `string` | no | — |
| `haltingCriteria` | `string` | yes | length 1–∞ |
| `contacts` | `array<object>` | yes | items 3–∞ |
| `testers` | `array<string>` | no | — |
| `thirdPartyNotices` | `array<object>` | yes | — |
| `dataHandling` | `string` | yes | length 1–∞ |
| `state` | `string` | yes | `in-force` \| `ended` \| `withdrawn` |
| `withdrawnOn` | `string` | no | format date |

### `tracker-item.v1` fields

additional properties rejected.

| Field | Type | Required | Constraints |
|---|---|---|---|
| `schema` | `const "tracker-item.v1"` | yes | — |
| `producedBy` | `string` | yes | — |
| `provider` | `string` | yes | `github` \| `jira` \| `linear` \| `gitlab` |
| `sourceId` | `string` | yes | — |
| `sourceUrl` | `string` | no | — |
| `title` | `string` | yes | length 0–200 |
| `type` | `string` | yes | `epic` \| `story` \| `task` \| `bug` \| `spike` \| `chore` \| `unmapped` |
| `nativeType` | `string` | no | — |
| `state` | `string` | yes | `triage` \| `ready` \| `in-progress` \| `in-review` \| `blocked` \| `done` \| `cancelled` \| `unmapped` |
| `nativeState` | `string` | yes | — |
| `assignees` | `array<string>` | no | — |
| `labels` | `array<string>` | no | — |
| `estimate` | `object` | no | — |
| `parent` | `string` | no | — |
| `sprint` | `object` | no | — |
| `createdAt` | `string` | no | format date-time |
| `updatedAt` | `string` | no | format date-time |
| `closedAt` | `string` | no | format date-time |
| `flow` | `object` | no | — |
| `blockedBy` | `array<string>` | no | — |
| `tracesTo` | `array<string>` | no | — |
<!-- /gen:fields -->

## What the validator checks

The validator in `lib/emberdoor.mjs` implements a subset of JSON Schema 2020-12. It **rejects a schema that uses
any other keyword** (`oneOf`, `allOf`, `not`, `uniqueItems`, `if`, tuple `items` and so on) instead of ignoring it,
so a contract can never validate more than it claims to. Only `additionalProperties: false` is implemented, not a
subschema there.

<!-- gen:keywords -->
16 keywords: `$ref`, `type`, `const`, `enum`, `required`, `properties`, `additionalProperties`, `items`, `minItems`, `maxItems`, `minLength`, `maxLength`, `pattern`, `format`, `minimum`, `maximum`.
<!-- /gen:keywords -->

<!-- gen:formats -->
Formats enforced: `date`, `date-time`, `uri`. A `format` not in this list is not checked.
<!-- /gen:formats -->

A malformed `date`, `date-time` or `uri` is therefore rejected with `is not a valid <format>`. `date` requires
`YYYY-MM-DD` and a parseable date; `uri` only requires a scheme followed by a colon.

## Limits

- `plan.v1.gate` and `review.v1.metrics` are free-form objects. Their contents are conventions between agents,
  not validated structure.
- Cross-field rules are not expressible. `strike.v1` keeps its own in `lib/strike.mjs` `strikeProblems()`, `signal.v1` in `lib/signals.mjs`.
- `emberdoor validate` exits `1` both for an invalid artifact and for a file it cannot read; the message
  (`INVALID against <id>:` or `Cannot read <path>: ...`) tells them apart.
