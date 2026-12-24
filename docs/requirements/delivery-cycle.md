# Requirements: the end-to-end delivery cycle (REQ-DELIV, 2026-12-24)

This file says what exists today for each phase of a delivery, what is missing, and what Foundry
must do so that a task goes from the tracker to production. The architecture is
[ADR-0009](../adr/0009-run-the-delivery-cycle-in-the-projects-ci.md) (proposed), the contract
proposals are in [`delivery-cycle-contracts.md`](delivery-cycle-contracts.md), and the slices are in
[`delivery-cycle-milestones.md`](delivery-cycle-milestones.md). `DC-1` to `DC-11` are placeholder
ids: the roadmap's owner assigns the milestone numbers.

## What was asked

Accepted by the maintainer on 2026-12-24, as relayed by the coordinator:

1. Foundry analyses a project, sets up its repository, creates and assigns tasks in Jira,
   communicates through Slack and Teams, keeps one tenant per project, and runs each task through
   analysis, development, unit tests (JUnit, .NET, frontend), end-to-end tests, deployment to a
   development environment, functional tests, merge, deployment to acceptance ("collaudo") and then
   production.
2. All environments are configured by the user. The cycle must not depend on a development or
   deployment technology. What exists only in part is to be strengthened.
3. Decided at the same time:

| Key | Decision |
|---|---|
| A1 | A technology-neutral core of operations, with adapters over MCP, API or CLI |
| A2 | Pilot: Jira, Slack, GitHub, Spring Boot, Angular, three environments. Then .NET, Teams, GitLab, Azure DevOps |
| A3 | Configuration and history are stored per project. Test data per task is throwaway: isolated branch, worktree, database and files |
| A4 | A person always approves production, and a rollback has been rehearsed |
| A5 | Nothing deploys without configured environments. CI executes deployments, not a Claude session. The cycle starts from an event and survives a closed session |
| A6 | The artefact tested is the artefact promoted, by digest, never rebuilt |
| A7 | Credentials stay in the user's secret manager. Foundry holds names only |
| A8 | A promotion needs the verification receipt (`receipt.v1`, branch `wave1/m94`) |
| A9 | Foundry never widens permissions, and external writes follow the connector tiers of M17 |

A requirement cites these keys as its source, or an external source `S1` to `S24` from
[Sources](#sources), or a file of this repository.

## What is an assumption, and whose

None of these was said by the maintainer. Each needs an answer before the slice named.

| Assumption | Whose | Needed by |
|---|---|---|
| A tenant is one project with one repository. Several repositories per project come later | this analysis | DC-1 |
| Deployment to development happens before the merge, in the order the maintainer listed the phases | this analysis | DC-3 |
| An event never starts a paid model. A person starts the development session; unattended development belongs to M136 | this analysis | DC-2 |
| The CI engine is a fixed program that performs a short list of operations approved in a reviewed file. D51 and D81 were written for agents, and D81 allows a pre-authorisation for one run only, so this needs a decision | this analysis | DC-5 |
| A person merges. The engine never does | this analysis | DC-4 |
| A project with long-lived environment branches (GitFlow) is not supported in the first slices | this analysis | DC-3 |

## Words used here

| Term | Meaning |
|---|---|
| tenant | one project: its configuration, its credentials' names, its history. Not the customers of the application being built, and not the *engagement* of M110 (who asked for the work and who accepts it) |
| engine | the program that computes and records the next step. It runs in the project's CI |
| ledger | the append-only history of tasks and releases, on a branch of the project's own repository |
| component | one deployable unit, for example `api` or `web`. Each has its own digest |
| candidate | the set of digests, one per component, built from one source tree |
| source tree | the git tree id of the commit a candidate was built from (`git rev-parse <commit>^{tree}`) |
| promotion | the decision to deploy a candidate to the next environment, with its evidence |
| functional tests | tests that run against a deployed environment |
| end-to-end tests | tests that drive the whole application inside CI, on a throwaway stack, before any deployment |
| adapter | the code that translates neutral operations into one provider's calls |
| notice | something a named person must know or do. It is always in the ledger and in `foundry delivery status`; it is also sent to the chat once DC-7 has configured one |
| capability | a part of the cycle that works or not depending on configuration: tracker, chat, forge, CI, one per environment, approval, rollback |

Exit codes of every command here: **0** clean or done, **1** findings or refused, **2** could not
measure. A provider that does not answer is always **2**, never **0**.

## What exists today

Read on branch `work/delivery-cycle` at `02e2390`, version 0.3.4, on 2026-12-24. "Instructions" means a Markdown asset a model
follows, with no program that checks the result. "Template" means a file with placeholders, never
executed by a test of this repository. "Code" is a program with no test here. "Tested code" has a
test under `plugins/*/test/`. `foundry-pmo`, `foundry-ops` and `foundry-quality` have no `test/`
directory.

### By phase

| Phase | File | Kind | What it really does | Gap |
|---|---|---|---|---|
| Analyse the project | `plugins/foundry-pmo/agents/requirements-analyst.md`, `skills/write-requirements/SKILL.md` | instructions | turns intent into `requirement.v1` | nothing links a requirement to a tracker item except a text trace |
| | `plugins/foundry-core/workflows/feature-delivery.js` | workflow script, runs in a session | analysis, implementation in worktrees, review, landing on the current branch | ends with the session; no tracker, CI, environment or deployment |
| | `plugins/foundry-core/playbooks/feature-delivery.yaml` | instructions for the orchestrator | the same three waves | its roster and gates differ from the script's (it names `ux-architect`, `accessibility-engineer` and `cost-engineer`, which the script never calls) |
| Set up the repository | `plugins/foundry-pmo/skills/github-setup/SKILL.md`, `references/rulesets.md`, `agents/github-operator.md` | instructions | labels, milestones, templates, Projects v2, rulesets | does not create the repository, the GitHub environments or their protection |
| | `plugins/foundry-core/skills/foundry-init/SKILL.md`, `bin/foundry.mjs init` | instructions; tested code | creates `.foundry/` | knows nothing about environments, tracker or chat |
| Create tasks | `plugins/foundry-pmo/agents/tracker-operator.md` (194 lines) | instructions | reads and writes GitHub, Jira, Linear and GitLab items, checks before and after a write | idempotency depends on a model finding the same title; no Azure DevOps |
| | `plugins/foundry-pmo/skills/sync-tracker/SKILL.md`, `references/provider-apis.md`, `state-mapping.md`, `migration.md` | instructions | normalises items into `tracker-item.v1` | uses a Jira search endpoint that is being removed (defect 1) |
| | `plugins/foundry-pmo/skills/jira-setup/SKILL.md`, `references/jira-api.md` | instructions | project types, workflow, fields, board | same defect; says a personal token cannot be scoped, which is no longer true (defect 2) |
| | `.foundry/tracker.json` | named in four files of prose | provider, project, state map | no schema, no reader, no check |
| Assign tasks | none | absent | `tracker-item.v1` has `assignees`; no asset describes assigning or reassigning | the whole step |
| Communicate | `plugins/foundry-pmo/agents/slack-operator.md`, `skills/slack-workflow/SKILL.md` | instructions | channel taxonomy, which events deserve a message, app scopes | nothing sends a message; no approval request; **Teams is not covered** |
| | `plugins/foundry-core/schemas/handoff.v2.schema.json` | tested contract | passes work between agents | not for a person in a channel |
| Tenant | none | absent | "tenant" appears only as advice for multi-tenant applications | the whole concept |
| Develop | `plugins/foundry-dev/agents/spring-engineer.md`, `angular-engineer.md`, skills `spring-endpoint`, `angular-component` | instructions and templates | Spring Boot and Angular work | no .NET (M48) |
| | `plugins/foundry-core/lib/worktrees.mjs` | tested code | lists worktrees | nothing creates a branch, database and file area for a task, or removes them |
| Unit tests | `plugins/foundry-ops/skills/scaffold-pipeline/references/java-maven.yml`, `java-gradle.yml`, `node-angular.yml` | templates | run JUnit with coverage, and headless frontend tests | GitHub Actions only; no .NET; no common result format |
| | `plugins/foundry-core/data/stacks.json`, `lib/stacks.mjs` (branch `wave1/m94`, not merged) | tested code | finds the verify commands of 15 stacks, .NET, Maven and Gradle included | reads commands, not result files |
| | `plugins/foundry-quality/skills/quarantine-flaky/scripts/flake-report.mjs` | code | parses JUnit XML to find flaky tests | not used as evidence |
| End-to-end tests | `plugins/foundry-quality/agents/e2e-engineer.md` | instructions | few journeys, isolated data, run-unique prefixes | no pipeline step, no template |
| Deploy to development | `plugins/foundry-ops/skills/scaffold-pipeline/references/reusable-deploy.yml` | template | deploys a digest behind a GitHub environment, records the previous digest, smoke test, automatic rollback | Kubernetes only (`kubectl`, lines 67 to 108); a pending deploy can be dropped (defect 3); its attestation check needs an Enterprise Cloud plan on a private repository (defect 4) |
| | `plugins/foundry-ops/skills/provision-environment/SKILL.md` | instructions | Terraform or OpenTofu environments with OIDC | no machine-readable list of environments |
| Functional tests | none | absent | `reusable-deploy.yml` has a smoke step | tests against a deployed environment, their evidence, the environment's lease |
| Merge | `skills/github-setup/references/rulesets.md` | instructions | required checks | nothing ties the merge to the digest that was tested |
| Acceptance | `plugins/foundry-ops/skills/release/references/promote-by-digest.md` | instructions | gates for dev, staging and production, same digest | nothing records who accepted; the build after a merge is a new digest (see REQ-DELIV-038) |
| Production | `plugins/foundry-ops/skills/release/SKILL.md`, `agents/release-engineer.md` | instructions, started by a person only | version, tag, promotion, reversible or forward-only | assumes platform approvals that some plans do not offer (REQ-DELIV-006) |
| | `plugins/foundry-ops/skills/deploy-strategy/SKILL.md` | instructions | rolling, blue-green, canary, a rollback runbook with `last_rehearsed` and `measured_duration` | Kubernetes-centred; nothing refuses a deployment whose rollback was never rehearsed |
| Every phase | `plugins/foundry-core/hooks/connector-gate.mjs`, `lib/outward-tools.mjs`, `lib/connector-tiers.mjs`, `data/outward-tools.json` | tested code | asks before an outward MCP call; blocks unknown names by asking | sees `mcp__` calls only: an API call through `curl` or `gh` in the shell is not seen (gap 5) |
| | `plugins/foundry-business/hooks/action-ledger.mjs` | tested code | records outward actions of a session | records, does not gate; CI is outside it |
| | `plugins/foundry-core/lib/receipt*.mjs` (branch `wave1/m94`, not merged) | tested code | builds `receipt.v1` from the transcript and git | lives in the ignored scratch directory of one machine: CI cannot see it, and it holds no digest |
| | `plugins/foundry-core/lib/config-layers.mjs` (branch `wave1/m95`, not merged) | tested code | global, team, local and managed layers | has no key for a tenant |

**In one sentence:** the knowledge for almost every phase exists as instructions, two phases
(assignment, functional tests) and one concept (the tenant) do not exist, and **no phase is joined
to the next by a program**.

### Defects found while reading (not fixed here)

| # | Defect | Where | Source |
|---|---|---|---|
| 1 | Jira's `GET /rest/api/3/search` with `startAt` and `total` is marked "currently being removed". Its replacement is `/rest/api/3/search/jql`, with `nextPageToken` and no total | `sync-tracker/SKILL.md:73`, `sync-tracker/references/provider-apis.md:35`, `jira-setup/references/jira-api.md:80` | S10 |
| 2 | "There is no scoping mechanism for a personal token" is false: API tokens can carry scopes, last at most 365 days, and then use another base address | `jira-setup/references/jira-api.md:21` | S11 |
| 3 | `cancel-in-progress: false` does not protect a **pending** deployment: a newer one replaces it unless the group sets `queue: max`. A production deploy waiting for approval can disappear | `reusable-deploy.yml:25`, `container-service.yml:18`, `pinning-and-oidc.md:216`, `pipeline-engineer.md:125`, `scaffold-pipeline/SKILL.md:92` and `:124` | S3 |
| 4 | `gh attestation verify` is an unconditional step, and attestations on private repositories need GitHub Enterprise Cloud | `reusable-deploy.yml:60`, `container-service.yml` (`sbom`, `verify`) | S5 |
| 5 | `actions_run_trigger`, which can start a production deployment, and Atlassian's `executeDestructive` are classed `outward`, not `irreversible`; and an outward API call made from the shell does not reach the connector gate | `data/outward-tools.json`, measured with `classifyTool` on 2026-12-24 | S8, S9 |
| 6 | Read-only tools are asked for: `issue_read`, `pull_request_read`, `slack_read_channel`, Atlassian `discover` and `executeRead` are classed `outward` | same | S8, S9 |
| 7 | The frontend template builds once with `--configuration production` and nothing says how one build serves three environments | `references/node-angular.yml` | A6 |

## The story map

| | Configure | Plan and assign | Build and test | Deploy and check | Release | See |
|---|---|---|---|---|---|---|
| **DC-1** | tenant file, `check` | | | | | what is missing, per capability |
| **DC-2** | | state machine, ledger | | | | status of tasks and releases |
| **DC-3** | | | candidate, receipt, test evidence | | promotion check | why a promotion is refused |
| **DC-4** | GitHub environments | | | development, functional tests, lease | | |
| **DC-5** | approval and rollback | | | acceptance | production, rollback, hotfix | |
| **DC-6** | Jira | create, assign, reassign | | | | |
| **DC-7** | Slack | | | | reminders, escalation | messages |
| **DC-8** | repository setup | | throwaway data per task | | | |
| **DC-9** to **DC-11** | .NET, Teams, GitLab, Azure DevOps, desktop view | | | | | |

## Counts

64 requirements: 57 `must` (89%), 5 `should`, 2 `could`. The share of `must` is high because most of them are
refusals: a cycle that can deploy is safe only if all of them hold. They are spread over eleven slices, and no slice
needs the `must` of a later one. No effort was estimated.

| Slice | must | should | could | Ids |
|---|---|---|---|---|
| DC-1 | 6 | 0 | 0 | 001, 002, 003, 005, 008, 059 |
| DC-2 | 11 | 0 | 0 | 007, 010, 016, 017, 018, 019, 020, 022, 024, 025, 054 |
| DC-3 | 8 | 1 | 0 | 004, 015, 030, 032, 035, 036, 038, 039, 040 |
| DC-4 | 8 | 0 | 0 | 013, 014, 021, 033, 034, 037, 049, 058 |
| DC-5 | 9 | 1 | 0 | 006, 041, 042, 043, 044, 045, 046, 047, 048, 063 |
| DC-6 | 9 | 0 | 0 | 011, 012, 023, 026, 027, 028, 057, 062, 064 |
| DC-7 | 3 | 0 | 0 | 050, 051, 052 |
| DC-8 | 2 | 1 | 0 | 009, 029, 031 |
| DC-9 | 1 | 1 | 1 | 053, 056, 060 |
| DC-10 | 0 | 1 | 0 | 061 |
| DC-11 | 0 | 0 | 1 | 055 |

## Tenant and environments

### REQ-DELIV-001 · One tenant file per project
Kind: functional · Priority: must · Milestone: DC-1 · Source: A1, A3

A project lead writes one tracked file, `.foundry/delivery.json`, that names the tracker project, the chat channels, the components, the environments, the approvers and the operations the engine may do alone.
- **Given** a valid file, **when** `foundry delivery check` runs offline, **then** it exits 0 and prints every capability with its state.
- **Given** a file with an unknown key, **when** the check runs, **then** it exits 1 and names the key and its path.

### REQ-DELIV-002 · A partial configuration is reported per capability
Kind: functional · Priority: must · Milestone: DC-1 · Source: failure path "partial tenant configuration"

- **Given** a tenant with a tracker and a development environment but no acceptance environment, **when** the check runs, **then** `tracker` and `environment:development` are `configured`, `environment:acceptance` is `absent`, and the exit code is 1 with the missing keys listed.
- **Given** the same tenant, **when** a promotion to acceptance is asked, **then** it is refused with exit 1 and names the missing keys, and work up to the merge still goes on.
- **Given** a capability that is `partial` (a channel with no credential name), **when** the engine needs it, **then** it treats it as absent and never tries with what it has.

### REQ-DELIV-003 · Names of credentials, never values
Kind: constraint · Priority: must · Milestone: DC-1 · Source: A7

- **Given** a tenant file with a value shaped like a secret where a name is expected, **when** the check runs, **then** it exits 1, names the key and does not print the value.
- **Given** any command of the cycle, **when** a named credential is missing from the environment of the process, **then** the output gives its name and the capability it blocks, with exit 2.
- **Given** the fixture run with marker values as credentials, **when** output, ledger and messages are searched for the markers, **then** none is found.

### REQ-DELIV-004 · Nothing deploys to an environment that is not configured
Kind: constraint · Priority: must · Milestone: DC-3 · Source: A5

- **Given** an environment that is absent or partial, **when** a deployment to it is asked by an event, a person or a schedule, **then** no deploy command starts and the refusal is recorded.

### REQ-DELIV-005 · The user defines the environments
Kind: functional · Priority: must · Milestone: DC-1 · Source: request 2

- **Given** a tenant with two, three or four environments with any names, **when** the check runs, **then** each is accepted with its order and its role (`development`, `acceptance`, `production` or `other`).
- **Given** two environments with role `production` and no component split, or none, **when** the check runs, **then** it says so: the first exits 1, the second reports the capability `production` as absent.

### REQ-DELIV-006 · An approval is proven, not assumed
Kind: constraint · Priority: must · Milestone: DC-5 · Source: A4, S1, S12, S13

Required reviewers on GitHub environments are limited to public repositories on the Free, Pro and Team plans. On GitLab, deployment approvals need Premium or Ultimate.
- **Given** a production environment whose `approval.mechanism` is `platform`, **when** the online check reads the forge and finds no required reviewer, **then** `production` is `partial` and no release starts.
- **Given** a forge that refuses to say, **when** the check runs, **then** the capability is `could-not-measure`, exit 2, and production stays closed.
- **Given** `scale: enterprise`, **when** the mechanism is not `platform`, **then** the check exits 1.

### REQ-DELIV-007 · Tenants do not mix
Kind: constraint · Priority: must · Milestone: DC-2 · Source: request 1, A3

- **Given** two fixture tenants, **when** an event of tenant A names a task of tenant B, **then** it is refused, written to A's dead letters, and B's ledger does not change.
- **Given** any engine run, **when** it starts, **then** it loads exactly one tenant file and the credentials named by it, and no command accepts two tenants.

### REQ-DELIV-008 · The tenant file is a switchboard file
Kind: constraint · Priority: must · Milestone: DC-1 · Source: A9, fact-0025, ADR-0006

- **Given** an agent that writes `.foundry/delivery.json` with a file tool or the shell, **when** the guard runs, **then** the person is asked, as for `.foundry/config.json`.
- **Given** a pull request that changes the file, **when** the engine runs for that pull request, **then** it uses the version on the default branch.
- **Given** a personal or global configuration layer that sets a delivery key, **when** the configuration resolves, **then** the key is ignored and reported.

### REQ-DELIV-009 · Set up the repository from the tenant file
Kind: functional · Priority: should · Milestone: DC-8 · Source: request 1

- **Given** a tenant file, **when** `foundry delivery setup --plan` runs, **then** it lists what would be created (environments, rules, labels, the ledger branch) and writes nothing.
- **Given** the plan was applied, **when** it runs again, **then** it finds nothing to change.
- **Given** a step that would widen a permission or remove a protection, **when** the plan is applied, **then** that step is printed for the person and not performed.

## Operations and adapters

### REQ-DELIV-010 · One table of neutral operations, each with its tier
Kind: functional · Priority: must · Milestone: DC-2 · Source: A1, A9

- **Given** the operation table, **when** its test runs, **then** every operation declares a tier (`read`, `outward`, `irreversible`), its idempotency rule and its timeout, and an operation without them fails the test.
- **Given** an adapter that performs a call not mapped to an operation, **when** the adapter suite runs against a recording server, **then** the test fails.

### REQ-DELIV-011 · Every adapter passes the same suite
Kind: functional · Priority: must · Milestone: DC-6 · Source: A1, A2

- **Given** the conformance suite, **when** it runs on the Jira adapter and on the fixture adapter, **then** both pass the same cases: read, create, assign, transition, link, duplicate, timeout, rate limit, unknown value.
- **Given** a provider state with no mapping, **when** it is read, **then** it becomes `unmapped`, the native value is kept, and the task does not move.

### REQ-DELIV-012 · What a provider cannot do is said
Kind: functional · Priority: must · Milestone: DC-6 · Source: `tracker-operator.md`

- **Given** an adapter that does not support an operation, **when** it is asked, **then** the result is `unsupported` with the provider's name, exit 2, and no nearby operation is done instead.

### REQ-DELIV-013 · The engine does alone only what the tenant file lists
Kind: constraint · Priority: must · Milestone: DC-4 · Source: A9, D51, D81

- **Given** an outward operation missing from `automation.allow`, **when** the engine reaches it, **then** the operation waits in the outbox as `awaiting-person` and `status` lists it.
- **Given** an `automation.allow` that holds an irreversible operation (a production deployment, a deletion, a change of permissions or protection), **when** the check runs, **then** it exits 1.
- **Given** an operation that is allowed, **when** it is performed, **then** the ledger holds the operation, its target, the commit of the tenant file that allowed it, and the CI run.

### REQ-DELIV-014 · From a session, an outward operation is asked
Kind: constraint · Priority: must · Milestone: DC-4 · Source: A9, fact-0021

- **Given** a session that calls a provider's MCP server, **when** the call is outward, **then** the M17 gate asks, as today.
- **Given** a session that runs an outward `foundry delivery` command through the shell, **when** the guard runs, **then** it asks and names the operation. In a headless run that is a denial.
- **Given** a connector tool that can start any workflow, **when** it is classified, **then** its tier is `irreversible`.

### REQ-DELIV-015 · No dependence on a technology
Kind: constraint · Priority: must · Milestone: DC-3 · Source: request 2, A1

- **Given** the engine's source, **when** a test searches it for names of build tools, orchestrators and clouds, **then** it finds them only in data files and adapters.
- **Given** a fixture project whose deploy, observe and verify commands are shell scripts, **when** the cycle runs, **then** it reaches production in the fixture with no change to the engine.

## State and events

### REQ-DELIV-016 · A task and a release move only along their state machine
Kind: functional · Priority: must · Milestone: DC-2 · Source: ADR-0009

- **Given** the two transition tables, **when** the test tries every pair of states, **then** each pair not in the table is refused with exit 1 and the ledger does not change.
- **Given** a task, **when** `foundry delivery status <item>` runs, **then** it prints the state, since when, who acts next and what is missing.

### REQ-DELIV-017 · The ledger is append-only and written with compare-and-set
Kind: functional · Priority: must · Milestone: DC-2 · Source: A3

- **Given** two writers that append to the same task at once, **when** both push, **then** one is refused, reads again and recomputes, and the ledger holds no lost and no doubled step.
- **Given** a rewritten or deleted entry, **when** `foundry delivery verify-ledger` runs, **then** it exits 1 and names the entry.

### REQ-DELIV-018 · An event delivered twice changes nothing the second time
Kind: functional · Priority: must · Milestone: DC-2 · Source: failure path "event delivered twice", S14

- **Given** the same event twice, one after the other or at once, **when** both are handled, **then** there is one transition, and each external effect has one key and one record.
- **Given** two different transport ids for the same fact, **when** both are handled, **then** the result is the same: the key comes from the fact, not from the header.

### REQ-DELIV-019 · Events out of order do not move a task backwards
Kind: functional · Priority: must · Milestone: DC-2 · Source: S14

- **Given** the events "assigned" and "closed" received in reverse, **when** both are handled, **then** the final state equals the one obtained in order, because the engine reads the current fact and not the event's text.

### REQ-DELIV-020 · A lost event is recovered
Kind: functional · Priority: must · Milestone: DC-2 · Source: S15

GitHub does not redeliver a failed webhook by itself.
- **Given** a change with its event removed, **when** the next scheduled reconcile runs, **then** the task reaches the state it would have reached.
- **Given** a reconcile with nothing to do, **when** it runs, **then** it writes nothing to the ledger.

### REQ-DELIV-021 · The cycle goes on with no session open
Kind: functional · Priority: must · Milestone: DC-4 · Source: A5

- **Given** a merged and tested candidate, **when** no Claude process is running anywhere, **then** the deployment, its tests and the state changes happen in CI.
- **Given** the engine's workflow files, **when** a test reads them, **then** none calls a model.

### REQ-DELIV-022 · A state change and its message are written together
Kind: functional · Priority: must · Milestone: DC-2 · Source: ADR-0009

- **Given** a run killed after the ledger write and before the provider call, **when** the next run starts, **then** the call is made.
- **Given** a run killed after the provider call and before it is recorded, **when** the next run starts, **then** an idempotent operation is repeated with no effect, and a chat message may appear twice, which the limits page says.

### REQ-DELIV-023 · The tracker is down
Kind: functional · Priority: must · Milestone: DC-6 · Source: failure path "tracker down"

- **Given** a tracker that times out or answers 5xx, **when** the engine runs, **then** no task changes state for that reason, writes wait in the outbox, the run exits 2, and build, tests and any rollback in progress go on.
- **Given** the tracker answers again, **when** the next run starts, **then** the waiting writes are sent in order for each task, and one that no longer matches the tracker's current state is dropped and recorded.
- **Given** the oldest waiting write is older than the tenant's limit, **when** `status` runs, **then** it says so and exits 1.

### REQ-DELIV-024 · What cannot be processed is set aside, seen and replayed
Kind: functional · Priority: must · Milestone: DC-2 · Source: ADR-0009

- **Given** an event that cannot be parsed, **when** it arrives, **then** it goes to the dead letters at the first attempt with its reason; a failing call goes there after five.
- **Given** any dead letter, **when** `status` runs, **then** it exits 1 and lists it.
- **Given** `foundry delivery replay <key>`, **when** it runs twice, **then** the effect happens once.

### REQ-DELIV-025 · The ledger holds little about people
Kind: constraint · Priority: must · Milestone: DC-2 · Source: A3, A7

- **Given** the ledger of the fixture run, **when** it is searched, **then** it holds provider account ids and no e-mail address, display name, comment text or message text.
- **Given** a public repository, **when** the check runs, **then** it warns that the ledger is public and lists the fields it will hold.

## The cycle of a task

### REQ-DELIV-026 · Tasks are created and assigned from requirements
Kind: functional · Priority: must · Milestone: DC-6 · Source: request 1

- **Given** a set of `requirement.v1` files, **when** the plan is shown and a person confirms it, **then** one item exists for each task, linked to its requirement, with the assignee the person chose.
- **Given** the same plan run again, **when** the tracker is read, **then** no item is doubled, even when a title was edited, because the match uses a stored key.
- **Given** an assignee who cannot be assigned in that project, **when** the plan is shown, **then** it says so before anything is written.

### REQ-DELIV-027 · Assignment prepares the work and starts no model
Kind: functional · Priority: must · Milestone: DC-6 · Source: request 1, S16

- **Given** an item assigned and ready, **when** the engine sees it, **then** the task is `assigned` and a brief exists with requirement, criteria, components and possible overlaps, and no paid run starts.
- **Given** the developer runs `foundry delivery pick <item>`, **when** it ends, **then** the branch and worktree exist and the task is `in-development`.

### REQ-DELIV-028 · A task is reassigned while it is being worked on
Kind: functional · Priority: must · Milestone: DC-6 · Source: failure path "reassigned mid-flight"

- **Given** a task in development, **when** its assignee changes in the tracker, **then** its assignment number goes up by one, a notice is recorded for both people, and the branch stays.
- **Given** a session that picked the task under the old number, **when** it asks for a transition, **then** it is refused and told who has the task now.
- **Given** pushed commits of the first person, **when** the second picks the task, **then** they start from them. The notice to the first person says that work not pushed is not visible to anyone else.
- **Given** a task already merged, **when** it is reassigned, **then** the delivery does not change.

### REQ-DELIV-029 · Test data of a task is throwaway
Kind: functional · Priority: must · Milestone: DC-8 · Source: A3

- **Given** two tasks open on one machine, **when** both run their tests at once, **then** each uses its own branch, worktree, database and file area, and neither sees the other's rows or files.
- **Given** a task closed or cancelled, **when** `foundry delivery clean <item>` runs, **then** the database and files are gone; a worktree with uncommitted work is kept and named.
- **Given** a database address that is not marked throwaway in the tenant file, **when** a task area is created or removed, **then** the command refuses.

### REQ-DELIV-030 · Unit test evidence in one form for every stack
Kind: functional · Priority: must · Milestone: DC-3 · Source: request 1

- **Given** JUnit XML from Maven, Gradle and a frontend runner, **when** it is read, **then** the evidence holds passed, failed, skipped, the suite and the commit.
- **Given** zero tests, or no result file, **when** the evidence is built, **then** it is `could-not-measure` and the task does not move.
- **Given** a result file older than the build of that commit, **when** it is read, **then** it is refused.

### REQ-DELIV-031 · End-to-end tests before any deployment
Kind: functional · Priority: must · Milestone: DC-8 · Source: request 1

- **Given** a candidate, **when** its end-to-end suite runs in CI, **then** it runs on the built artefacts, by digest, on a stack created for that run and removed after it.
- **Given** a project with no end-to-end suite, **when** the check runs, **then** the phase is `absent`; it is skipped only if the tenant file says so with a reason, and the promotion record shows the skip.

### REQ-DELIV-032 · Two tasks touch the same files
Kind: functional · Priority: must · Milestone: DC-3 · Source: failure path, D68

- **Given** two open tasks whose changed files overlap, **when** either is pushed, **then** `status` shows the overlap with the files, and one notice is recorded for each person.
- **Given** both are ready and the first is merged, **when** the second is examined, **then** its candidate is void, because the merged tree would differ from the tested one, and it must be updated, built and tested again.
- **Given** a tenant with `overlap: refuse`, **when** the second task is picked with declared files that overlap, **then** the pick is refused.

### REQ-DELIV-033 · One task at a time in a shared environment
Kind: functional · Priority: must · Milestone: DC-4 · Source: A3

- **Given** two candidates for development, **when** the first is under functional test, **then** the second waits, and the wait survives the arrival of a third.
- **Given** a run that dies while it holds the environment, **when** its time limit passes, **then** the next one goes on after observing which digest is running.

### REQ-DELIV-034 · Functional tests run against the deployed environment
Kind: functional · Priority: must · Milestone: DC-4 · Source: request 1

- **Given** a deployment, **when** the functional tests start, **then** the digest observed in the environment equals the candidate's, before and after the tests. If it differs, the verdict is `could-not-measure`.
- **Given** the tests write data, **when** they end, **then** data with the run's prefix is removed, or the leftovers are listed.

### REQ-DELIV-035 · A promotion needs a receipt that matches the build
Kind: functional · Priority: must · Milestone: DC-3 · Source: A8

- **Given** a receipt with state `verified` or `accepted`, no uncommitted file, and a commit equal to the candidate's source commit, **when** the promotion check runs, **then** the receipt condition holds.
- **Given** a receipt for another commit, with uncommitted files, or with state `completed`, `blocked` or `not-verified`, **when** it runs, **then** it exits 1 with the reason.
- **Given** a valid receipt and a red CI run on the same commit, **when** it runs, **then** it exits 1: the receipt is a statement by a developer's machine, and CI's own run is the evidence.
- **Given** the receipt is published, **when** its copy is read, **then** it has no absolute path, no user name and no command argument beyond the runner's name.

### REQ-DELIV-036 · A clean update from the main branch does not void a receipt
Kind: functional · Priority: should · Milestone: DC-3 · Source: ADR-0009

- **Given** a receipt for commit R and a source commit whose tree equals the one `git merge-tree` computes from R and the main branch with no conflict, **when** the check runs, **then** the receipt is carried over, provided that CI tested the new commit.
- **Given** a conflict solved by hand, **when** the check runs, **then** a new receipt is needed.

### REQ-DELIV-037 · The merge comes after the functional tests, and a person does it
Kind: functional · Priority: must · Milestone: DC-4 · Source: request 1

- **Given** a task whose functional tests passed, **when** the engine reports, **then** a required check on the pull request is green and the task is `mergeable`. The engine does not merge.
- **Given** a new commit on the branch, **when** it is pushed, **then** the check is red again until the new candidate has passed.

## Artefact and promotion

### REQ-DELIV-038 · Built once, promoted by digest
Kind: constraint · Priority: must · Milestone: DC-3 · Source: A6

A deployment before the merge builds one commit, and the merge makes another. The rule that joins them is the source tree.
- **Given** a candidate tested before the merge and a merged commit with the **same tree**, by squash, merge commit or rebase, **when** the release is cut, **then** the same digests are promoted and nothing is built.
- **Given** a merged commit with a **different tree**, **when** the release is cut, **then** the old candidate is refused; one new candidate is built from the merged commit and goes through development and functional tests again.
- **Given** acceptance and production, **when** both digests are observed, **then** they are equal for every component.

### REQ-DELIV-039 · One build serves every environment
Kind: constraint · Priority: must · Milestone: DC-3 · Source: A6

- **Given** a component, **when** its artefact is searched for the addresses of the tenant's environments, **then** none is found.
- **Given** the Angular pilot, **when** the same digest runs in two environments, **then** each calls its own API address, read at start.

### REQ-DELIV-040 · A promotion record is checked against facts
Kind: functional · Priority: must · Milestone: DC-3 · Source: A6, A8

- **Given** a promotion, **when** it is checked, **then** the source tree, the digests in the registry, the CI results and the approval are read again from their own systems, and a ledger entry alone is never enough.
- **Given** a ledger edited by hand to say `accepted`, **when** the promotion is checked, **then** it is refused.
- **Given** a repository where attestations are available, **when** the check runs, **then** the build's provenance is verified; where they are not, the record says `provenance: unavailable` and never "verified".

### REQ-DELIV-041 · Acceptance is given by a named person
Kind: functional · Priority: must · Milestone: DC-5 · Source: request 1

- **Given** a release deployed to acceptance with its functional tests passed, **when** a person in `approvers.acceptance` accepts, **then** the release is `accepted` with who, when and the digests.
- **Given** a rejection with a reason, **when** it is recorded, **then** the release is `rejected`, its tasks return to development, and those digests can never go to production.

### REQ-DELIV-042 · A person always approves production
Kind: constraint · Priority: must · Milestone: DC-5 · Source: A4

- **Given** an accepted release, **when** no person has approved it on the configured mechanism, **then** no production credential is reachable and no production command starts.
- **Given** an approval by someone who is not in `approvers.production`, or by the author when `preventSelfReview` is true, **when** it is read, **then** it does not count.
- **Given** a tenant with one person and `preventSelfReview: false`, **when** the author approves, **then** the record and every report say "approved by the author", never "independent approval".
- **Given** an approval for release A, **when** release B asks, **then** it does not count.
- **Given** any setting, file or command, **when** the test tries each, **then** none approves production without a person.

### REQ-DELIV-043 · The approver does not answer
Kind: functional · Priority: must · Milestone: DC-5 · Source: failure path, S2

GitHub ends a pending approval after 30 days.
- **Given** a release waiting for approval, **when** the reminder time passes, **then** one notice goes to the approver; at the escalation time one goes to the deputy; at the deadline the release is `approval-expired`.
- **Given** an expired release, **when** time goes on, **then** it never deploys. A person can ask again, and the checks are run again first.
- **Given** a deadline of 30 days or more on GitHub, **when** the check runs, **then** it exits 1.

### REQ-DELIV-044 · A rollback was rehearsed
Kind: constraint · Priority: must · Milestone: DC-5 · Source: A4

- **Given** a production environment, **when** no rehearsal is recorded with the same deploy definition within `rollback.rehearsalMaxAgeDays`, **then** the promotion to production is refused.
- **Given** `foundry delivery rehearse <environment>`, **when** it runs on a non-production environment, **then** it deploys the candidate, returns to the previous digest, verifies it and records the time measured.

### REQ-DELIV-045 · A deployment fails
Kind: functional · Priority: must · Milestone: DC-5 · Source: failure path "failed deployment"

- **Given** a deploy or verify command that fails, **when** the release is reversible, **then** the previous digests are deployed and observed, the release is `rolled-back`, and its digests are not tried again without a person.
- **Given** a failure in development, **when** it ends, **then** the task returns to `in-development` with the reason, and the environment is free.
- **Given** two components with one deployed and one failed, **when** the rollback runs, **then** both return to their earlier digests in reverse order.

### REQ-DELIV-046 · The rollback fails too
Kind: functional · Priority: must · Milestone: DC-5 · Source: failure path "failed rollback"

- **Given** a rollback that fails or whose digest cannot be observed, **when** it ends, **then** the release is `rollback-failed`, the environment is `halted`, every automatic deployment to it stops, and a notice goes to the incident contacts with the digests observed and the runbook's path.
- **Given** a halted environment, **when** a person runs `foundry delivery resume <environment>` with a reason, **then** the digests are observed first, and deployments start again only if they are known.

### REQ-DELIV-047 · A release that cannot go back is said to be so
Kind: functional · Priority: should · Milestone: DC-5 · Source: `release-engineer.md`

- **Given** a release marked `forward-only`, **when** it asks for production, **then** it is refused unless it names a tested switch-off or repair path, and the approval request says "cannot be rolled back" in its first line.

### REQ-DELIV-048 · A hotfix has a short path that skips no approval
Kind: functional · Priority: must · Milestone: DC-5 · Source: ADR-0009

- **Given** a fault in production, **when** `foundry delivery hotfix <item>` runs, **then** the branch starts from the source commit of the digests running in production, not from the main branch.
- **Given** a hotfix, **when** it is promoted, **then** receipt, CI tests, acceptance and production approval are still needed; only development and its wait are skipped, and the record says so.
- **Given** a hotfix in production whose change is not in the main branch, **when** the next normal release is cut, **then** it is refused.

### REQ-DELIV-049 · The outcome of a deployment is unknown
Kind: functional · Priority: must · Milestone: DC-4 · Source: ADR-0009

- **Given** a deploy command that times out, **when** the engine goes on, **then** it observes the environment first: the new digest means go on to verification, the old one means the deployment failed, and anything else means `halted`. It never deploys again without observing.

## Communication

### REQ-DELIV-050 · Messages say what a person must do, with a link
Kind: functional · Priority: must · Milestone: DC-7 · Source: request 1, S17

- **Given** the message list of the tenant, **when** the fixture cycle runs, **then** a message is sent for: action needed, failure, release done; and none for a normal step unless the tenant asks for it.
- **Given** an approval request, **when** it is sent, **then** it links to the place where the approval is given. A reaction or a reply in the chat never counts as an approval.

### REQ-DELIV-051 · The chat is down
Kind: functional · Priority: must · Milestone: DC-7 · Source: ADR-0009

- **Given** a chat that does not answer, **when** a release goes on, **then** nothing waits for it, except that an approval request also appears in the tracker item and in `status`.
- **Given** many messages waiting for one task, **when** the chat returns, **then** only the latest one for each subject is sent.

### REQ-DELIV-052 · Messages carry no secret and no foreign instructions
Kind: constraint · Priority: must · Milestone: DC-7 · Source: A7

- **Given** a log line or an item title with a marker secret, a mention of everyone or markup, **when** a message is built, **then** the secret is absent, the mention does not notify, and the markup is shown as text.
- **Given** text from a tracker item in a developer's brief, **when** the brief is written, **then** it is marked as data from outside.

### REQ-DELIV-053 · Teams uses the same message contract
Kind: functional · Priority: should · Milestone: DC-9 · Source: A2, S18

- **Given** the same message, **when** the Slack and the Teams adapters render it, **then** both have the same subject, action, link and deadline.
- **Given** a Teams card above 28 KB, **when** it is built, **then** it is shortened, with the link kept.

## Seeing and running it

### REQ-DELIV-054 · One view of every task and release
Kind: functional · Priority: must · Milestone: DC-2 · Source: request 1

- **Given** a ledger, **when** `foundry delivery status` runs offline, **then** it lists tasks and releases with state, age, next actor, and what is blocked and why; `--json` gives the same data.
- **Given** a ledger that is not up to date with the remote, **when** it runs, **then** it prints the time of the last fetch.

### REQ-DELIV-055 · The desktop application shows and asks, and is not the engine
Kind: functional · Priority: could · Milestone: DC-11 · Source: coordinator background 2026-12-24

- **Given** the application closed or the computer off, **when** a cycle is in progress, **then** it goes on.
- **Given** the application, **when** it shows a tenant or prepares a change, **then** it uses the same files and the same `--json` output as the command line, and stores no credential.

### REQ-DELIV-056 · Times are measured from the ledger
Kind: functional · Priority: could · Milestone: DC-9 · Source: `flow-analyst.md`

- **Given** a ledger with closed releases, **when** `foundry delivery times` runs, **then** it prints lead time, deployments, failed deployments and time to restore, with the number of cases, and says so when there are too few.

### REQ-DELIV-057 · One retry policy, in one place
Kind: non-functional · Priority: must · Milestone: DC-6 · Source: ADR-0009, S19

- **Given** a provider that answers 429 with `Retry-After`, **when** the adapter retries, **then** it waits at least that long; with 400 or 422 it does not retry.
- **Given** a provider that always fails, **when** one run ends, **then** at most 3 attempts were made for each call, retries were at most 10% of calls or 3 if greater, and the run ended within its time limit.

### REQ-DELIV-058 · The cost of waiting is bounded
Kind: non-functional · Priority: must · Milestone: DC-4 · Source: S4

- **Given** the default schedule of one reconcile every 30 minutes, **when** a month of 30 days is counted, **then** there are at most 1,440 scheduled runs, each planned to end within one minute on the fixture tenant.
- **Given** a tenant that sets a shorter interval, **when** the check runs, **then** it prints the monthly number of runs.

### REQ-DELIV-059 · No runtime dependency
Kind: constraint · Priority: must · Milestone: DC-1 · Source: fact-0002

- **Given** the engine and adapters, **when** the test reads their imports, **then** only Node's standard library and files of the plugins appear.

### REQ-DELIV-060 · A second stack is added as data
Kind: functional · Priority: must · Milestone: DC-9 · Source: A2, S20

- **Given** a .NET project, **when** it goes through the cycle, **then** `git diff` between the two releases shows changes in data files, templates and one result parser (TRX), and none in the state machine or the promotion check.

### REQ-DELIV-061 · A second forge and tracker pass the same suite
Kind: functional · Priority: should · Milestone: DC-10 · Source: A2, S12, S13

- **Given** the GitLab and the Azure DevOps adapters, **when** the conformance suite runs, **then** they pass it, and each operation or plan limit they cannot meet is listed in the adapter's data.

### REQ-DELIV-062 · People are not scored
Kind: constraint · Priority: must · Milestone: DC-6 · Source: `docs/research/delivery-system.md` §7

- **Given** the assignment plan, **when** it proposes an assignee, **then** the reason is a rule a person wrote (component, role, stated availability) or a person's choice, and never speed, quality or past results.
- **Given** any report of the cycle, **when** its output and its `--json` are searched, **then** no figure is grouped by person.

### REQ-DELIV-063 · An approval shows what will really change
Kind: functional · Priority: must · Milestone: DC-5 · Source: `docs/research/delivery-system.md` §6

- **Given** a request to accept or approve, **when** it is shown, **then** it states the environment's name, each component with its present and its new digest, the tasks included, whether it can be rolled back, and the last rehearsal.
- **Given** a component deployed to several targets, **when** the deployment is verified, **then** every target reports the same digest, or the release does not become `live`.

### REQ-DELIV-064 · A session that reads tickets holds no deployment credential
Kind: constraint · Priority: must · Milestone: DC-6 · Source: `docs/research/delivery-system.md` §6, S13

- **Given** `foundry delivery pick`, **when** a credential named by an environment of the tenant is set in the shell, **then** it names the variable, prints no value and exits 1.
- **Given** a ticket whose text asks for a transition, an approval or a change of the tenant file, **when** the engine reads it, **then** nothing changes: the text is never a command.

## Failure paths, and where each is answered

| Failure | Requirement | The state it ends in |
|---|---|---|
| Tracker down | 023, 024 | unchanged; writes wait; exit 2 |
| Event delivered twice | 018 | unchanged the second time |
| Events out of order, event lost | 019, 020 | the current fact wins; the reconcile catches up |
| Task reassigned mid-flight | 028 | same state, new assignment number |
| Failed deployment | 045, 049 | `rolled-back`, or the task back in `in-development` |
| Failed rollback | 046 | `rollback-failed`, environment `halted` |
| Two tasks on the same files | 032, 038 | the second candidate is void |
| Approver does not answer | 043 | `approval-expired`, never deployed |
| Partial tenant configuration | 002, 004 | the capability is refused, the rest works |
| Chat down | 051 | unchanged; the approval request is also elsewhere |
| Approval not offered by the plan | 006 | production `partial`, no release |

## Sources

All opened on 2026-12-24. "Raw" means the page or repository file itself was downloaded and searched. "Summary" means a
tool's summary of the page was read, which is weaker; re-read it before writing the adapter.

| # | Fact used | Source | How read |
|---|---|---|---|
| S1 | Environments: reviewers (six at most, one approval is enough), self-review can be blocked, administrators can bypass by default. On Free, Pro and Team, reviewers and wait timers exist only for public repositories; environments and their secrets on private repositories need Pro, Team or Enterprise | <https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments>; `github/docs`, `data/reusables/gated-features/environments.md` | raw |
| S2 | A pending approval lasts 30 days; a run at most 35 days | <https://docs.github.com/en/actions/reference/limits> | raw |
| S3 | One running and one pending job per concurrency group; a newer one replaces the pending one; `queue: max` keeps up to 100; order is not guaranteed | <https://docs.github.com/en/actions/concepts/workflows-and-actions/concurrency> | raw |
| S4 | Standard Linux runner $0.006 a minute; $12 a month included on Free; public repositories free | <https://docs.github.com/en/billing/concepts/product-billing/github-actions> | raw |
| S5 | Artifact attestations on private repositories need Enterprise Cloud | `github/docs`, `data/reusables/gated-features/attestations.md` | raw |
| S6 | Merge queue: public repositories owned by an organisation, or private ones on Enterprise Cloud. Rulesets on private repositories: Pro, Team, Enterprise Cloud | `github/docs`, `merge-queue.md` and `repo-rules.md` in the same directory | raw |
| S7 | `repository_dispatch` needs the *Contents: write* token permission, `workflow_dispatch` *Actions: write*. A scheduled run can be late or dropped, runs from the default branch, and stops after 60 days without activity in a public repository. Events made with `GITHUB_TOKEN` start no workflow, except these two | <https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens>; <https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows> | raw |
| S8 | GitHub's MCP server and its tools; none was found for approving a deployment | <https://github.com/github/github-mcp-server> | raw |
| S9 | Atlassian's MCP server: a few primary tools, the others through `discover`, `executeRead`, `executeWrite`, `executeDestructive`; OAuth or API token | <https://support.atlassian.com/atlassian-rovo-mcp-server/docs/supported-tools/>; <https://github.com/atlassian/atlassian-mcp-server> | raw |
| S10 | Jira search: the old endpoint is "currently being removed"; the new one pages with a token | <https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json> | raw |
| S11 | API tokens with scopes, 1 to 365 days, base address `api.atlassian.com/ex/jira/{cloudId}`; service accounts | <https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/> | raw |
| S12 | GitLab: deployment approvals and protected environments on Premium and Ultimate | <https://docs.gitlab.com/ci/environments/deployment_approvals/> | raw |
| S13 | Azure DevOps: approvals and checks belong to the environment, outside the pipeline file; a timeout skips the stage; official MCP servers, remote and local | <https://learn.microsoft.com/en-us/azure/devops/pipelines/process/approvals>; <https://learn.microsoft.com/en-us/azure/devops/mcp-server/remote-mcp-server> | raw |
| S14 | Jira webhooks: up to five retries, 5 to 15 minutes apart; the same event can arrive more than once; the identifier is the same across retries; signature in `X-Hub-Signature`; REST-registered webhooks expire after 30 days | <https://developer.atlassian.com/cloud/jira/platform/webhooks/> | raw |
| S15 | GitHub does not redeliver a failed webhook by itself | <https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries> | raw |
| S16 | Claude Code scheduled tasks can start from an event or an API call; research preview; they belong to one person's account and use its limits | <https://code.claude.com/docs/en/routines.md> | raw |
| S17 | Slack: about one message a second per channel; buttons need a public address that answers within 3 seconds, or Socket Mode with a running process; official MCP server for Marketplace and internal apps only | <https://docs.slack.dev/reference/methods/chat.postMessage/>; <https://docs.slack.dev/interactivity/handling-user-interaction/>; <https://docs.slack.dev/ai/slack-mcp-server/> | raw |
| S18 | Teams: incoming webhooks through Workflows, 28 KB a message, more than four requests a second are throttled, the workflow belongs to a user. Posting through Graph with application permissions is for migration only | <https://learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook>; <https://learn.microsoft.com/en-us/graph/api/channel-post-messages> | raw |
| S19 | Jira limits: 429 with `Retry-After`; the hourly points quota covers Forge, Connect and OAuth apps, not API tokens | <https://developer.atlassian.com/cloud/jira/platform/rate-limiting/> | raw |
| S20 | Verify commands for .NET, Maven, Gradle and Node | `plugins/foundry-core/data/stacks.json` on `wave1/m94` | raw |
| S21 | Jira remote links are updated, not doubled, when the same `globalId` is sent; issue properties hold up to 32,768 characters | same as S10 | raw |
| S22 | Jira automation can send a web request with hidden headers; its use is counted in steps per month | <https://support.atlassian.com/cloud-automation/docs/jira-automation-actions/>; <https://support.atlassian.com/cloud-automation/docs/how-is-my-usage-calculated/> | raw |
| S23 | Git tree equality after squash, merge commit and rebase; refusal of a second non-forced push | measured in scratch repositories with git 2.56.1 | run here |
| S24 | Microsoft's Copilot Studio reference for its Teams MCP tools is marked preview, and tool names may change | <https://learn.microsoft.com/en-us/microsoft-copilot-studio/mcp-teams-tools> | raw |

### Not verified

- The date on which Jira's old search endpoint stops answering. Community posts say it already has; the text of change
  notice CHANGE-2046 was not found.
- How many automation steps each Jira plan includes, and whether "Send web request" is on every plan.
- Rate limits of the Atlassian MCP server.
- Posting to a Teams channel through Microsoft's Work IQ MCP server: only a search summary was read.
- Whether GitHub rounds each job up to a whole minute when it bills. The figure in ADR-0009 assumes it does.
- Whether Slack removes duplicates by `client_msg_id`: the method's error list mentions the field, its arguments do not.
- Nothing here was tried against a real Jira, Slack, Teams, GitLab or Azure DevOps account.
