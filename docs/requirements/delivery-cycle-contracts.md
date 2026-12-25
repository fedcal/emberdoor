# Contract proposals for the delivery cycle (2026-12-24)

Text only. **No schema file for any of these is on `main`, and none is published** until the first release of the cycle, after the
closing trial and once [ADR-0009](../adr/0009-record-and-check-delivery-on-the-users-platforms.md) is accepted. Each slice
writes its own on the branch of the cycle (`release/delivery`, `ROADMAP.md` §5.21), where it can still change: a new file in
`plugins/emberdoor-core/schemas/` (fact-0015), JSON Schema 2020-12, `additionalProperties: false`. No published
schema is edited (fact-0003).

## Overlap with what exists

| Proposal | Slice | Nearest contract | Why that one is not enough |
|---|---|---|---|
| `tenant.v1` | M152 | `.emberdoor/tracker.json` (named in prose, no schema, no reader); the *engagement* of M110 | the first holds a provider and a state map only, and is absorbed. The engagement says who asked for the work and who accepts it; it may point to a tenant by id |
| `tenant.v2` | M153 | `tenant.v1` | closed (`additionalProperties: false`), and it has no place for what people say of the record: `reconciliations` and `confirmations`, nor for the order of ADR-0013: `branches` and `oneEnvironment`. Everything else is the same, and `tenant.v1` stays valid |
| `environment.v1` | M152 | none | a part of `tenant.v1` with its own id, so that a promotion can point to it |
| `delivery-step.v1` | M153 | `.emberdoor/audit/actions.jsonl` (fact-0013) | the audit file records what a session did on one machine. A step is one transition, shared, in order |
| `promotion.v1` | M154 | `receipt.v1` (`wave1/m94`), `check-result.v1` | the receipt has no digest, environment or approval. Check results are referenced, not copied |
| `message.v1` | **withdrawn** | `handoff.v2` | Emberdoor sends no message (A10). See below |
| `tracker-item.v2` | M157 | `tracker-item.v1` | closed (`additionalProperties: false`), no Azure DevOps, no revision. M63 already lists a v2, so there must be **one** v2, decided there |

`signal.v1` and `change-impact.v1` (M15), `workpaper.v1` (M113) and `loop.v1` (M101) were checked
in the roadmap and describe other things.

Common rules: ids match `^[a-z0-9][a-z0-9-]{0,62}$`; times are UTC, ISO 8601; a digest matches
`^sha256:[a-f0-9]{64}$`; a person is `{provider, accountId}`, never a name or an e-mail address; a
credential is the **name** of a variable, `^[A-Z][A-Z0-9_]{1,63}$`. A reader refuses an unknown
major version. An unknown provider value becomes `unmapped`, with the native value beside it.

## tenant.v1

> **What was built, 2026-12-24.** The schemas in `plugins/emberdoor-core/schemas/` are the authority. They differ from the example
> below, after a review that tried the file on real projects: `approvers` is inside each environment; `chat` is a list; `artifact` is
> `{ kind, name }`; every `results` is a list of `{ format, glob }`; an environment may have `label` and `components`; `notUsed` says which roles
> the project does without; `ci` names a pipeline that is not the code platform's; `forge.site` and a path in `tracker.site` allow the company's own
> servers; `format`, `approval` and `rollback.strategy` take any name, and the check knows the values; `extra` is free space.
> What a person states about a deleted run will have a file of its own.

`.emberdoor/delivery.json`, tracked by git, read by the engine from the default branch only.

```json
{
  "schema": "tenant.v1",
  "tenant": "orders",
  "tracker": {
    "provider": "jira",
    "site": "https://example.atlassian.net",
    "project": "ORD",
    "credentials": { "user": "JIRA_EMAIL", "token": "JIRA_READ_TOKEN" },
    "stateMap": { "To Do": "ready", "In Progress": "in-progress", "Done": "done" }
  },
  "chat": { "provider": "slack", "channel": "#orders-deploys", "connectedBy": "github-app" },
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
    "production": [{ "provider": "github", "accountId": "1002" }]
  },
  "limits": { "modelUsdPerRun": 5, "confirmPaidCi": true },
  "tasks": { "overlap": "warn", "throwaway": { "databaseUrl": "TASK_DB_URL", "database": "orders_task_{item}", "files": ".emberdoor/scratch/tasks/{item}" } }
}
```

| Field | Rule |
|---|---|
| `tenant` | required, never changed: it is part of every idempotency key |
| `tracker`, `chat` | optional; absent means the capability is `absent`, and the rest works |
| `credentials` | names only. A value that does not match the name pattern is refused and not printed. The tracker's needs read access only |
| `chat` | what the user connected with the vendor's app. Emberdoor holds no chat credential and calls no chat; the check prints the subscription to use |
| `components` | at least one. `stack` is an id of `data/stacks.json` (M94), or `custom` with its own `verify` command |
| `endToEnd` | a command as a list of arguments, or `{ "skip": true, "reason": "…" }` |
| `approvers` | inside each environment: who may approve there. An approval that was only stated counts only from one of them, and where the list is missing, empty or cannot be read nobody may approve, whatever the platform enforced. The platform stops a merge or a deployment, this file does not: the check compares it with the platform's reviewers and reports a difference |
| `reconciliations` | only in `tenant.v2`: requests to compute a state again because a fact arrived late: `subject`, `late` (each `ref` and `at`), `upTo` (the hash of the last recorded step), `by`, `at`, `reason`. A request names no state. Once the step is recorded it may leave the file: later runs read it in the commit that the step names |
| `confirmations` | only in `tenant.v2`: what a person says of a task whose lines another task wrote again: `task`, `release` (`id` and `commit`), `laterCommits` (all of them), `meaning` (`still-there`, or `replaced` with `replacedBy`), `by`, `at`, `reason`. It answers for that release and those commits only, and never for a missing merge or a result. Once the step is recorded it may leave the file |
| `branches` | only in `tenant.v2`: `development`, the branch that work is merged into before it is tried, never the default one; `mergeInto`, the branches a person may merge into from the app, where empty or missing means none |
| `oneEnvironment` | only in `tenant.v2`, and only `true`: production is the only environment. Publishing needs its approval, the trial follows, and a yes ends the release |
| `limits` | `modelUsdPerRun` is passed to Claude Code. With no value, a headless paid run does not start. CI limits are set on the platform |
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
  "approval": "platform",
  "rollback": { "strategy": "previous-digest", "runbook": ".emberdoor/runbooks/rollback-orders.md", "rehearsalMaxAgeDays": 90 }
}
```

This is where the cycle meets any target. Three commands belong to the project, with one agreement:

| Command | Input (environment variables) | Output |
|---|---|---|
| `deploy` | `EMBERDOOR_ENVIRONMENT`, `EMBERDOOR_COMPONENT`, `EMBERDOOR_ARTIFACT` (`name@sha256:…`) | exit 0 started and settled; other: failed or unknown. Running it twice with the same digest is harmless |
| `observe` | `EMBERDOOR_ENVIRONMENT`, `EMBERDOOR_COMPONENT` | one digest per target, one per line, exit 0. No line: nothing runs. Exit 2: could not measure |
| `verify` | the same, and the address | exit 0 or 1 |

The user's pipeline runs them; Emberdoor generates that pipeline and runs only `observe` itself. There is no `rollback` command: a rollback is `deploy` with the previous digest, so the path used in
an emergency is the one used every day. `previous-digest` is the only automatic strategy; `manual`
names a runbook and a release with it is `forward-only`.

A role of `acceptance` or `production` requires `functional` or `verify`, and `production` requires
`approval` and `rollback`. `approval` is `platform` or `manual` (ADR-0009, §10). `platform` is what the user states;
the online check reads the platform's rule, and if it is not there reports `manual`, whatever the file says.

The rehearsal's evidence is a step in the record, not the runbook's `last_rehearsed`, which is
written by hand (`deploy-strategy`). The runbook's field may be filled from it.

## delivery-step.v1

One file of the record. The state names are those of ADR-0009, sections 4 and 5.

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
  ]
}
```

`subject.kind` is `task` or `release`. `actor.kind` is `engine`: no person writes a step. `actor.tenantFileCommit` is required: the step
is judged with the delivery file of that commit. `previous` is the hash of the step before, `null` for `seq` 1. `cause.ref` names the
fact on the platform that holds it. A rehearsal, the end of a halt and the entries of an `environment` come with later milestones: for the first two, which only the record holds,
the entry will name the CI run that did it, and the promotion check will read that run (REQ-DELIV-040).

A step whose `cause.kind` is `reconciled` computes the state again because facts arrived late. Its evidence names each of them, with its own `at`,
and an entry of kind `reconciled` with the last step that still counts, as `step/<seq>`, and the account that the request names. `to` is the state of that step.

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
    "kind": "enforced", "state": "approved", "independent": true,
    "by": { "provider": "github", "accountId": "1002" }, "at": "2026-12-24T11:00:00Z"
  },
  "verdict": "allowed",
  "checkedAt": "2026-12-24T11:00:05Z"
}
```

- `status` uses the four values of `check-result.v1`: `pass`, `review`, `fail`, `could-not-measure`.
- `verdict` is computed: `allowed` only if every check of the target's role is `pass` and the approval counts; otherwise `refused`, or `could-not-measure` if nothing failed and something could not be read.
- `path: "hotfix"` changes the list of checks: no `functional:development`, and `same-tree` compares with the hotfix branch.
- `approval.kind` is `enforced` (the platform held the job until a person approved), `stated` (for acceptance only: the tracker shows that a named person moved the item, with a link; it opens nothing) or `manual` (nothing
  held it). For production only `enforced` gives `approval.state: "approved"`. With `manual`, the verdict covers the evidence and says so: "evidence complete, approval not enforced".
- `forward-only` needs `repairPath`. `independent` is false when the author approved.
- For production the check runs twice: before the approval is asked, with `approval.state: "pending"` and everything the approver needs to see (REQ-DELIV-063), and again in the deploy job.

## message.v1, withdrawn

The task asked for a message contract. Decision A10 removes its use: the vendors' apps for Slack and Teams send the messages, and
Emberdoor sends none. A contract with no producer and no reader would be a promise with nothing behind it. The shape is
kept here as the starting point, and no schema is written for it:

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

`event` would be `action-needed`, `failure`, `released` or `halted`; the link always leads to a platform of the tenant, and
there is no field for a reply, because an answer in a chat never counts.

It comes back only if the closing trial (M164) shows that a refusal by Emberdoor does not reach the chat through the vendor's app. What
stays is a rule on text, checked by REQ-DELIV-050 and -052: a run's title says what a person must do, in at most 150
characters, and its summary holds no secret, name or unescaped markup.

## tracker-item.v2, for M63 to decide

Everything in v1, with these changes. v1 stays valid, and readers accept both.

| Change | Why |
|---|---|
| `provider` gains `azure-devops` | second group of adapters |
| `revision` (string, the provider's version or update time), required | an item that changed between two reads is noticed |
| `assignees` items become `{accountId}`; the text form ends with v1 | an assignment needs an id; a display name is personal data and not unique |
| `components`, `declaredPaths` (string arrays, optional) | overlap found before the work starts |
| `requirement` (id) beside `tracesTo` | an exact link, not a text trace |
| no delivery state | the delivery state is computed in the record. Two copies would drift |

If M63 is not decided when M157 starts, the adapter returns v1 and keeps `revision` and `accountId`
in a side file of the record keyed by provider and `sourceId`. Nothing then blocks on M63.

## Evolution

Adding an optional field is not possible in a closed schema without a new version, so each contract
starts with what the pilot needs and the first change makes a v2. The record holds old versions for
ever: the engine must read every version it ever wrote, and a test keeps one fixture of each.
