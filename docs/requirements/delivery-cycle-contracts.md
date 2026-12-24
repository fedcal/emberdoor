# Contract proposals for the delivery cycle (2026-12-24)

Text only. **No schema file exists for any of these**, and none is added until
[ADR-0009](../adr/0009-run-the-delivery-cycle-in-the-projects-ci.md) is accepted. Each becomes a new file in
`plugins/foundry-core/schemas/` (fact-0015), JSON Schema 2020-12, `additionalProperties: false`, in the
slice named. No published schema is edited (fact-0003).

## Overlap with what exists

| Proposal | Slice | Nearest contract | Why that one is not enough |
|---|---|---|---|
| `tenant.v1` | DC-1 | `.foundry/tracker.json` (named in prose, no schema, no reader); the *engagement* of M110 | the first holds a provider and a state map only, and is absorbed. The engagement says who asked for the work and who accepts it; it may point to a tenant by id |
| `environment.v1` | DC-1 | none | a part of `tenant.v1` with its own id, so that a promotion can point to it |
| `delivery-step.v1` | DC-2 | `.foundry/audit/actions.jsonl` (fact-0013) | the audit file records what a session did on one machine. A step is one transition, shared, in order |
| `promotion.v1` | DC-3 | `receipt.v1` (`wave1/m94`), `check-result.v1` | the receipt has no digest, environment or approval. Check results are referenced, not copied |
| `message.v1` | DC-7 | `handoff.v2` | a handoff passes work between agents, with artefacts and an expected output. A message tells a person in a channel what to do |
| `tracker-item.v2` | DC-6 | `tracker-item.v1` | closed (`additionalProperties: false`), no Azure DevOps, no revision. M63 already lists a v2, so there must be **one** v2, decided there |

`signal.v1` and `change-impact.v1` (M15), `workpaper.v1` (M113) and `loop.v1` (M101) were checked
in the roadmap and describe other things.

Common rules: ids match `^[a-z0-9][a-z0-9-]{0,62}$`; times are UTC, ISO 8601; a digest matches
`^sha256:[a-f0-9]{64}$`; a person is `{provider, accountId}`, never a name or an e-mail address; a
credential is the **name** of a variable, `^[A-Z][A-Z0-9_]{1,63}$`. A reader refuses an unknown
major version. An unknown provider value becomes `unmapped`, with the native value beside it.

## tenant.v1

`.foundry/delivery.json`, tracked by git, read by the engine from the default branch only.

```json
{
  "schema": "tenant.v1",
  "tenant": "orders",
  "tracker": {
    "provider": "jira",
    "site": "https://example.atlassian.net",
    "project": "ORD",
    "credentials": { "user": "JIRA_EMAIL", "token": "JIRA_API_TOKEN" },
    "stateMap": { "To Do": "ready", "In Progress": "in-progress", "Done": "done" },
    "columns": { "in_development": "In Progress", "delivered": "Done" }
  },
  "chat": {
    "provider": "slack",
    "credentials": { "token": "SLACK_BOT_TOKEN" },
    "channels": { "action": "C0000000001", "incident": "C0000000002" },
    "events": ["action-needed", "failure", "released"]
  },
  "forge": { "provider": "github", "repository": "example/orders", "defaultBranch": "main" },
  "components": [
    {
      "id": "api", "path": "backend", "stack": "maven",
      "artifact": "ghcr.io/example/orders-api",
      "results": [{ "kind": "unit", "format": "junit-xml", "glob": "backend/target/surefire-reports/*.xml" }]
    },
    {
      "id": "web", "path": "frontend", "stack": "node",
      "artifact": "ghcr.io/example/orders-web",
      "results": [{ "kind": "unit", "format": "junit-xml", "glob": "frontend/reports/*.xml" }]
    }
  ],
  "endToEnd": { "command": ["./ci/e2e.sh"], "results": "e2e/reports/*.xml" },
  "environments": ["see environment.v1"],
  "approvers": {
    "acceptance": [{ "provider": "github", "accountId": "1001" }],
    "production": [{ "provider": "github", "accountId": "1002" }],
    "deputies": [{ "provider": "github", "accountId": "1003" }]
  },
  "approval": { "remindAfterHours": 24, "escalateAfterHours": 48, "expireAfterHours": 168 },
  "automation": {
    "reconcileMinutes": 30,
    "allow": ["tracker.transition", "tracker.link", "chat.post", "deploy:development", "deploy:acceptance"]
  },
  "tasks": { "overlap": "warn", "throwaway": { "databaseUrl": "TASK_DB_URL", "database": "orders_task_{item}", "files": ".foundry/scratch/tasks/{item}" } }
}
```

| Field | Rule |
|---|---|
| `tenant` | required, never changed: it is part of every idempotency key |
| `tracker`, `chat` | optional; absent means the capability is `absent` |
| `credentials` | names only. A value that does not match the name pattern is refused and not printed |
| `components` | at least one. `stack` is an id of `data/stacks.json` (M94), or `custom` with its own `verify` command |
| `endToEnd` | a command as a list of arguments, or `{ "skip": true, "reason": "…" }` |
| `approval` | `remind < escalate < expire`; on GitHub `expire` is below 720 hours |
| `automation.allow` | only operations with tier `outward`. An `irreversible` one makes the file invalid |
| `tasks.overlap` | `warn` or `refuse`. M101's default for agents working in parallel is `refuse`; between people it is `warn`, because the source-tree rule already protects the merge |

A list of arguments is never passed through a shell. `{item}` is replaced only by a value that
matches the id pattern.

## environment.v1

```json
{
  "schema": "environment.v1",
  "id": "production",
  "role": "production",
  "order": 3,
  "url": "https://orders.example.com",
  "forgeEnvironment": "production",
  "commands": {
    "deploy": ["./deploy/deploy.sh"],
    "observe": ["./deploy/observe.sh"],
    "verify": ["./deploy/smoke.sh"]
  },
  "timeoutMinutes": 20,
  "observationMinutes": 30,
  "functional": { "command": ["./ci/functional.sh"], "results": "functional/reports/*.xml", "dataPrefix": "run-" },
  "credentials": ["PROD_DEPLOY_ROLE"],
  "approval": { "mechanism": "platform", "preventSelfReview": true },
  "rollback": { "strategy": "previous-digest", "runbook": ".foundry/runbooks/rollback-orders.md", "rehearsalMaxAgeDays": 90 }
}
```

This is where the cycle meets any target. Three commands belong to the project, with one agreement:

| Command | Input (environment variables) | Output |
|---|---|---|
| `deploy` | `FOUNDRY_ENVIRONMENT`, `FOUNDRY_COMPONENT`, `FOUNDRY_ARTIFACT` (`name@sha256:…`) | exit 0 started and settled; other: failed or unknown. Running it twice with the same digest is harmless |
| `observe` | `FOUNDRY_ENVIRONMENT`, `FOUNDRY_COMPONENT` | one digest per target, one per line, exit 0. No line: nothing runs. Exit 2: could not measure |
| `verify` | the same, and the address | exit 0 or 1 |

There is no `rollback` command: a rollback is `deploy` with the previous digest, so the path used in
an emergency is the one used every day. `previous-digest` is the only automatic strategy; `manual`
names a runbook and a release with it is `forward-only`.

A role of `acceptance` or `production` requires `functional` or `verify`, and `production` requires
`approval` and `rollback`. `approval.mechanism` is `platform` or `person-started` (ADR-0009, §10).

The rehearsal's evidence is a step in the ledger, not the runbook's `last_rehearsed`, which is
written by hand (`deploy-strategy`). The runbook's field may be filled from the ledger.

## delivery-step.v1

One file of the ledger. The state names are those of ADR-0009, sections 4 and 5.

```json
{
  "schema": "delivery-step.v1",
  "tenant": "orders",
  "subject": { "kind": "task", "id": "ORD-142" },
  "seq": 7,
  "previous": "sha256:0000000000000000000000000000000000000000000000000000000000000000",
  "from": "in_verification",
  "to": "dev_queued",
  "assignment": 2,
  "at": "2026-12-24T10:15:00Z",
  "cause": { "kind": "build", "ref": "run/123456" },
  "actor": { "kind": "engine", "run": "run/123457", "tenantFileCommit": "9d80dd8" },
  "evidence": [
    { "kind": "candidate", "ref": "evidence/4f2a/candidate.json" },
    { "kind": "receipt", "ref": "evidence/4f2a/receipt.json" }
  ],
  "effects": ["sha256:1111111111111111111111111111111111111111111111111111111111111111"]
}
```

`subject.kind` is `task`, `release` or `environment`. `actor.kind` is `engine` or `person`; a person
has an `accountId`. `previous` is the hash of the step before, `null` for `seq` 1. `effects` are the
keys of the outbox entries added in the same commit.

## promotion.v1

The answer to "may these digests go to this environment", with what was read to answer it.

```json
{
  "schema": "promotion.v1",
  "tenant": "orders",
  "release": "r-2026-12-24-1",
  "to": "production",
  "source": { "commit": "4f2a…", "tree": "82ed…", "mainCommit": "b1c0…", "mainTree": "82ed…" },
  "components": [
    { "id": "api", "digest": "sha256:…", "previousDigest": "sha256:…", "builtBy": "run/123456", "provenance": "verified" },
    { "id": "web", "digest": "sha256:…", "previousDigest": "sha256:…", "builtBy": "run/123456", "provenance": "unavailable" }
  ],
  "tasks": ["ORD-142", "ORD-150"],
  "class": "reversible",
  "path": "normal",
  "checks": [
    { "id": "same-tree", "status": "pass" },
    { "id": "receipt", "status": "pass", "ref": "evidence/4f2a/receipt.json" },
    { "id": "unit", "status": "pass", "ref": "evidence/4f2a/unit.json" },
    { "id": "end-to-end", "status": "pass", "ref": "evidence/4f2a/e2e.json" },
    { "id": "functional:acceptance", "status": "pass", "ref": "evidence/4f2a/functional-acceptance.json" },
    { "id": "rollback-rehearsed", "status": "pass", "ref": "environments/acceptance/0012.json" }
  ],
  "approval": {
    "mechanism": "platform", "state": "approved", "independent": true,
    "by": { "provider": "github", "accountId": "1002" }, "at": "2026-12-24T11:00:00Z"
  },
  "verdict": "allowed",
  "checkedAt": "2026-12-24T11:00:05Z"
}
```

- `status` uses the four values of `check-result.v1`: `pass`, `review`, `fail`, `could-not-measure`.
- `verdict` is computed: `allowed` only if every check of the target's role is `pass` and the approval counts; otherwise `refused`, or `could-not-measure` if nothing failed and something could not be read.
- `path: "hotfix"` changes the list of checks: no `functional:development`, and `same-tree` compares with the hotfix branch.
- `forward-only` needs `repairPath`. `independent` is false when the author approved.
- For production the check runs twice: before the approval is asked, with `approval.state: "pending"`, and in the deploy job.

## message.v1

```json
{
  "schema": "message.v1",
  "tenant": "orders",
  "subject": { "kind": "release", "id": "r-2026-12-24-1" },
  "event": "action-needed",
  "channel": "action",
  "to": [{ "provider": "github", "accountId": "1002" }],
  "title": "Approve orders r-2026-12-24-1 for production",
  "facts": [{ "label": "Can be rolled back", "value": "yes, rehearsed 2026-12-20" }],
  "action": { "label": "Open the approval", "url": "https://github.com/example/orders/actions/runs/123456" },
  "deadline": "2026-12-31T11:00:00Z",
  "replaces": true
}
```

`event` is `action-needed`, `failure`, `released`, `halted` or `step` (off by default). `title` has at
most 150 characters, `facts` at most 10 pairs, each value at most 200. Values are plain text and the
adapter escapes them. `action.url` must begin with an address of the tenant's forge, tracker or environments.
`replaces` updates the subject's last message. The person's chat id is found by the adapter from a
map in the tenant file; without it, the message names no one. There is no field for a reply: the
chat is output only.

## tracker-item.v2, for M63 to decide

Everything in v1, with these changes. v1 stays valid, and readers accept both.

| Change | Why |
|---|---|
| `provider` gains `azure-devops` | second group of adapters |
| `revision` (string, the provider's version or update time), required | a write can be refused when the item changed after it was read |
| `assignees` items become `{accountId}`; the text form ends with v1 | an assignment needs an id; a display name is personal data and not unique |
| `components`, `declaredPaths` (string arrays, optional) | overlap found before the work starts |
| `requirement` (id) beside `tracesTo` | an exact link, not a text trace |
| no delivery state | the delivery state lives in the ledger. Two copies would drift |

If M63 is not decided when DC-6 starts, the adapter returns v1 and keeps `revision` and `accountId`
in a side record of the ledger keyed by provider and `sourceId`. Nothing then blocks on M63.

## Evolution

Adding an optional field is not possible in a closed schema without a new version, so each contract
starts with what the pilot needs and the first change makes a v2. The ledger holds old versions for
ever: the engine must read every version it ever wrote, and a test keeps one fixture of each.
