# Requirements: the end-to-end delivery cycle (REQ-DELIV, 2026-12-24)

This file says what exists today for each phase of a delivery, what is missing, and what Emberdoor
must do so that a task goes from the tracker to production. The architecture is
[ADR-0009](../adr/0009-record-and-check-delivery-on-the-users-platforms.md) (proposed), the contract
proposals are in [`delivery-cycle-contracts.md`](delivery-cycle-contracts.md), and the slices are in
§5.21 of [`ROADMAP.md`](../../ROADMAP.md) (M152 to M164; the names used before are in
[`delivery-cycle-milestones.md`](delivery-cycle-milestones.md)). The slices are built first and tried at the end: M163 by
script, M164 with real accounts. Both block the first release that is not experimental, not the building (`ROADMAP.md` D-next, 2026-12-31).

## What was asked

Accepted by the maintainer on 2026-12-24, as relayed by the coordinator:

1. Emberdoor analyses a project, sets up its repository, creates and assigns tasks in Jira,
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
| A7 | Credentials stay in the user's secret manager. Emberdoor holds names only |
| A8 | A promotion needs the verification receipt (`receipt.v1`, branch `wave1/m94`) |
| A9 | Emberdoor never widens permissions, and external writes follow the connector tiers of M17 |
| **A10** | **Emberdoor provides only the integration; the costs are borne by whoever uses the software** ("Noi dobbiamo fornire solo l'integrazione, i costi sono a carico di chi utilizza il software") |
| **A11** | **Emberdoor prepares the platforms' own automations (Jira's rules, the official apps for Slack and Teams) and checks that they are active. It does not move tasks or send messages itself** (`ROADMAP.md` D134; the first of two options explained with their consequences). Creating items from requirements stays, after a confirmation |

### What A10 means here

As relayed by the coordinator, and applied to every requirement below:

1. **Emberdoor connects and checks the user's platforms and never rebuilds what they offer.** Its own part is
   three things: one **record** across vendors, the same **rules** for every project, and the **gates** on the developer's machine.
2. **The user brings the accounts, plans, tokens and Claude access.** Emberdoor resells, hosts, meters and
   intermediates nothing.
3. **What depends on a paid plan is found and said before the cycle starts**: which plan it needs, and what is not
   enforced without it. No plan is assumed and no upgrade is needed to use the rest. A missing approval gate is never replaced by
   something that only looks like one: production is then manual.
4. **Before anything that spends the user's money**, the user sees it and can set a limit.

### What was cut or moved because of A10, confirmed by A11 for tasks and messages

| First draft | Now | Who does it instead (source) |
|---|---|---|
| The engine moves the item's column | cut | Jira automation, triggered by pull request, merge, build and deployment (S25) |
| The engine writes links and comments on the item | cut | the vendor's GitHub, GitLab or Azure app for Jira, through the item's key (S26) |
| Emberdoor's own Slack and Teams messages, `message.v1`, two adapters | cut | GitHub's apps for Slack and Teams: workflow runs, deployments, approval notices (S27, S28) |
| Reminders, escalation to a deputy, own expiry | cut | the platform's own approval limit; Emberdoor shows how long it has waited |
| Approval by "a named person starts the workflow" on plans without approvals | cut | nobody: production is manual, and Emberdoor says so |
| Emberdoor's own queue for an environment | cut | the forge's queue, which Emberdoor checks (S3) |
| Emberdoor's own acceptance command | cut | the forge's approval on the acceptance environment. Without one, acceptance is manual |
| Outbox, dead letters, replay, scheduled reconcile every 30 minutes | cut | with no effects to send there is nothing to queue; a failed run is seen and re-run in the CI |
| `automation.allow`, a standing permission for the engine | cut | not needed: in CI Emberdoor writes only its record and its own check |
| Delivery times | cut | the platforms' own reports; `flow-analyst` reads them |
| Starting work from a ticket | never added | Claude Agent for Jira, Copilot, or a person (`docs/research/delivery-system.md` §3.3) |

A requirement cites these keys as its source, or an external source `S1` to `S31` from
[Sources](#sources), or a file of this repository.

## What is an assumption, and whose

None of these was said by the maintainer. They are asked in Q199 of `ROADMAP.md` §7.2. With no answer, the first release is built this way.

| Assumption | Whose | Needed by |
|---|---|---|
| A tenant is one project with one repository. Several repositories per project come later | this analysis | M152 |
| Deployment to development happens before the merge, in the order the maintainer listed the phases | this analysis | M154 |
| Emberdoor never starts a paid model from an event. A person starts a session, or the user's own platform does (its cost, its limits) | this analysis | M153 |
| Emberdoor never merges. A person does, or the platform under the user's own rules | this analysis | M155 |
| "Never replaced by a gate that only looks like one" also covers acceptance: without a platform approval there, acceptance is `manual`; what a person did in the tracker is recorded as `stated`, never `enforced` | this analysis | M156 |
| A project with long-lived environment branches (GitFlow) is not supported in the first slices | this analysis | M154 |

## Words used here

| Term | Meaning |
|---|---|
| tenant | one project: its configuration, its credentials' names, its history. Not the customers of the application being built, and not the *engagement* of M110 (who asked for the work and who accepts it) |
| engine | the program that reads the facts, records them and answers the promotion check. It runs as a step of the project's CI and on a developer's machine. It deploys, approves and sends nothing |
| record, or ledger | the append-only history of tasks and releases across the vendors, on a branch of the project's own repository |
| manual | done by a person outside the cycle, because the platform enforces nothing there. Emberdoor checks before and records after |
| component | one deployable unit, for example `api` or `web`. Each has its own digest |
| candidate | the set of digests, one per component, built from one source tree |
| source tree | the git tree id of the commit a candidate was built from (`git rev-parse <commit>^{tree}`) |
| promotion | the decision to deploy a candidate to the next environment, with its evidence |
| functional tests | tests that run against a deployed environment |
| end-to-end tests | tests that drive the whole application inside CI, on a throwaway stack, before any deployment |
| adapter | the code that reads one provider's facts and translates them into neutral ones |
| capability | a part of the cycle that works or not depending on configuration: tracker, chat, forge, CI, one per environment, approval, rollback |

Exit codes of every command here: **0** clean or done, **1** findings or refused, **2** could not
measure. A provider that does not answer is always **2**, never **0**.

## What exists today

Read on branch `work/delivery-cycle` at `02e2390`, version 0.3.4, on 2026-12-24. "Instructions" means a Markdown asset a model
follows, with no program that checks the result. "Template" means a file with placeholders, never
executed by a test of this repository. "Code" is a program with no test here. "Tested code" has a
test under `plugins/*/test/`. `emberdoor-pmo`, `emberdoor-ops` and `emberdoor-quality` have no `test/`
directory.

### By phase

| Phase | File | Kind | What it really does | Gap |
|---|---|---|---|---|
| Analyse the project | `plugins/emberdoor-pmo/agents/requirements-analyst.md`, `skills/write-requirements/SKILL.md` | instructions | turns intent into `requirement.v1` | nothing links a requirement to a tracker item except a text trace |
| | `plugins/emberdoor-core/workflows/feature-delivery.js` | workflow script, runs in a session | analysis, implementation in worktrees, review, landing on the current branch | ends with the session; no tracker, CI, environment or deployment |
| | `plugins/emberdoor-core/playbooks/feature-delivery.yaml` | instructions for the orchestrator | the same three waves | its roster and gates differ from the script's (it names `ux-architect`, `accessibility-engineer` and `cost-engineer`, which the script never calls) |
| Set up the repository | `plugins/emberdoor-pmo/skills/github-setup/SKILL.md`, `references/rulesets.md`, `agents/github-operator.md` | instructions | labels, milestones, templates, Projects v2, rulesets | does not create the repository, the GitHub environments or their protection |
| | `plugins/emberdoor-core/skills/emberdoor-init/SKILL.md`, `bin/emberdoor.mjs init` | instructions; tested code | creates `.emberdoor/` | knows nothing about environments, tracker or chat |
| Create tasks | `plugins/emberdoor-pmo/agents/tracker-operator.md` (194 lines) | instructions | reads and writes GitHub, Jira, Linear and GitLab items, checks before and after a write | idempotency depends on a model finding the same title; no Azure DevOps |
| | `plugins/emberdoor-pmo/skills/sync-tracker/SKILL.md`, `references/provider-apis.md`, `state-mapping.md`, `migration.md` | instructions | normalises items into `tracker-item.v1` | uses a Jira search endpoint that is being removed (defect 1) |
| | `plugins/emberdoor-pmo/skills/jira-setup/SKILL.md`, `references/jira-api.md` | instructions | project types, workflow, fields, board | same defect; says a personal token cannot be scoped, which is no longer true (defect 2) |
| | `.emberdoor/tracker.json` | named in four files of prose | provider, project, state map | no schema, no reader, no check |
| Assign tasks | none | absent | `tracker-item.v1` has `assignees`; no asset describes assigning or reassigning | the whole step |
| Communicate | `plugins/emberdoor-pmo/agents/slack-operator.md`, `skills/slack-workflow/SKILL.md` | instructions | channel taxonomy, which events deserve a message, app scopes | nothing sends a message; no approval request; **Teams is not covered** |
| | `plugins/emberdoor-core/schemas/handoff.v2.schema.json` | tested contract | passes work between agents | not for a person in a channel |
| Tenant | none | absent | "tenant" appears only as advice for multi-tenant applications | the whole concept |
| Develop | `plugins/emberdoor-dev/agents/spring-engineer.md`, `angular-engineer.md`, skills `spring-endpoint`, `angular-component` | instructions and templates | Spring Boot and Angular work | no .NET (M48) |
| | `plugins/emberdoor-core/lib/worktrees.mjs` | tested code | lists worktrees | nothing creates a branch, database and file area for a task, or removes them |
| Unit tests | `plugins/emberdoor-ops/skills/scaffold-pipeline/references/java-maven.yml`, `java-gradle.yml`, `node-angular.yml` | templates | run JUnit with coverage, and headless frontend tests | GitHub Actions only; no .NET; no common result format |
| | `plugins/emberdoor-core/data/stacks.json`, `lib/stacks.mjs` (branch `wave1/m94`, not merged) | tested code | finds the verify commands of 15 stacks, .NET, Maven and Gradle included | reads commands, not result files |
| | `plugins/emberdoor-quality/skills/quarantine-flaky/scripts/flake-report.mjs` | code | parses JUnit XML to find flaky tests | not used as evidence |
| End-to-end tests | `plugins/emberdoor-quality/agents/e2e-engineer.md` | instructions | few journeys, isolated data, run-unique prefixes | no pipeline step, no template |
| Deploy to development | `plugins/emberdoor-ops/skills/scaffold-pipeline/references/reusable-deploy.yml` | template | deploys a digest behind a GitHub environment, records the previous digest, smoke test, automatic rollback | Kubernetes only (`kubectl`, lines 67 to 108); a pending deploy can be dropped (defect 3); its attestation check needs an Enterprise Cloud plan on a private repository (defect 4) |
| | `plugins/emberdoor-ops/skills/provision-environment/SKILL.md` | instructions | Terraform or OpenTofu environments with OIDC | no machine-readable list of environments |
| Functional tests | none | absent | `reusable-deploy.yml` has a smoke step | tests against a deployed environment, their evidence, the environment's lease |
| Merge | `skills/github-setup/references/rulesets.md` | instructions | required checks | nothing ties the merge to the digest that was tested |
| Acceptance | `plugins/emberdoor-ops/skills/release/references/promote-by-digest.md` | instructions | gates for dev, staging and production, same digest | nothing records who accepted; the build after a merge is a new digest (see REQ-DELIV-038) |
| Production | `plugins/emberdoor-ops/skills/release/SKILL.md`, `agents/release-engineer.md` | instructions, started by a person only | version, tag, promotion, reversible or forward-only | assumes platform approvals that some plans do not offer (REQ-DELIV-006) |
| | `plugins/emberdoor-ops/skills/deploy-strategy/SKILL.md` | instructions | rolling, blue-green, canary, a rollback runbook with `last_rehearsed` and `measured_duration` | Kubernetes-centred; nothing refuses a deployment whose rollback was never rehearsed |
| Every phase | `plugins/emberdoor-core/hooks/connector-gate.mjs`, `lib/outward-tools.mjs`, `lib/connector-tiers.mjs`, `data/outward-tools.json` | tested code | asks before an outward MCP call; blocks unknown names by asking | sees `mcp__` calls only: an API call through `curl` or `gh` in the shell is not seen (gap 5) |
| | `plugins/emberdoor-business/hooks/action-ledger.mjs` | tested code | records outward actions of a session | records, does not gate; CI is outside it |
| | `plugins/emberdoor-core/lib/receipt*.mjs` (branch `wave1/m94`, not merged) | tested code | builds `receipt.v1` from the transcript and git | lives in the ignored scratch directory of one machine: CI cannot see it, and it holds no digest |
| | `plugins/emberdoor-core/lib/config-layers.mjs` (branch `wave1/m95`, not merged) | tested code | global, team, local and managed layers | has no key for a tenant |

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

| | Connect and check | Record | Rule | On the developer's machine |
|---|---|---|---|---|
| **M152** | tenant file; what is missing, what a plan does not enforce, what will cost | | | |
| **M153** | | tasks and releases, `status` | | |
| **M154** | | evidence | the promotion check | the receipt |
| **M155** | GitHub: pipeline, queue, required check | development, functional tests | merge only after tests | commands that act outside are asked |
| **M156** | GitHub: approvals | acceptance, production, rollback, hotfix | rehearsal, rollback, hotfix | |
| **M157** | Jira: items linked to requirements, board rules | who had the task | reassignment | `pick` |
| **M158** | Slack and Teams: the vendors' apps | | | |
| **M159** | the repository set up from the file | | | throwaway data per task |
| **M160** to **M162** | .NET, GitLab, Azure DevOps | what the desktop view reads | | |
| **M163** | all of the above by script, with stand-ins for the platforms | | every refusal tried with a planted fault | |
| **M164** | the user's platforms alone on one real ticket, then with the cycle | what is still done by hand, in both runs | | |

## Counts

65 requirements in force: 59 `must` (91%), 5 `should`, 1 `could`. 3 more are withdrawn (022, 024, 056) and keep their ids. The
share of `must` is high because most of them are refusals: a release rule is safe only if all of them hold.
No slice needs the `must` of a later one. No effort was estimated. M163 and M164 are trials and carry none.

| Slice | must | should | could | Ids |
|---|---|---|---|---|
| M152 | 10 | 0 | 0 | 001, 002, 003, 005, 006, 008, 059, 065, 066, 067 |
| M153 | 12 | 0 | 0 | 007, 010, 012, 013, 016, 017, 018, 019, 020, 025, 054, 057 |
| M154 | 8 | 1 | 0 | 004, 015, 030, 032, 035, 036, 038, 039, 040 |
| M155 | 9 | 0 | 0 | 014, 021, 031, 033, 034, 037, 049, 052, 058 |
| M156 | 8 | 1 | 0 | 041, 042, 043, 044, 045, 046, 047, 048, 063 |
| M157 | 8 | 0 | 0 | 011, 023, 026, 027, 028, 062, 064, 068 |
| M158 | 2 | 1 | 0 | 050, 051, 053 |
| M159 | 1 | 1 | 0 | 009, 029 |
| M160 | 1 | 0 | 0 | 060 |
| M161 | 0 | 1 | 0 | 061 |
| M162 | 0 | 0 | 1 | 055 |

## Tenant and environments

### REQ-DELIV-001 · One tenant file per project
Kind: functional · Priority: must · Milestone: M152 · Source: A1, A3

A project lead writes one tracked file, `.emberdoor/delivery.json`, that names the tracker project, the chat channels, the components, the environments, the people who approve and the spending limits.
- **Given** a valid file, **when** `emberdoor delivery check` runs offline, **then** it exits 0 and prints every capability with its state.
- **Given** a file with an unknown key, **when** the check runs, **then** it exits 1 and names the key and its path.

### REQ-DELIV-002 · A partial configuration is reported per capability
Kind: functional · Priority: must · Milestone: M152 · Source: failure path "partial tenant configuration"

- **Given** a tenant with a tracker and a development environment but no acceptance environment, **when** the check runs, **then** `tracker` and `environment:development` are `configured`, `environment:acceptance` is `absent`, and the exit code is 1 with the missing keys listed.
- **Given** the same tenant, **when** a promotion to acceptance is asked, **then** it is refused with exit 1 and names the missing keys, and work up to the merge still goes on.
- **Given** a capability that is `partial` (a tracker with no credential name), **when** the engine needs it, **then** it treats it as absent and never tries with what it has.

### REQ-DELIV-003 · Names of credentials, never values
Kind: constraint · Priority: must · Milestone: M152 · Source: A7

- **Given** a tenant file with a value shaped like a secret where a name is expected, **when** the check runs, **then** it exits 1, names the key and does not print the value.
- **Given** any command of the cycle, **when** a named credential is missing from the environment of the process, **then** the output gives its name and the capability it blocks, with exit 2.
- **Given** the fixture run with marker values as credentials, **when** output, record, check titles and summaries are searched for the markers, **then** none is found.

### REQ-DELIV-004 · Nothing deploys to an environment that is not configured
Kind: constraint · Priority: must · Milestone: M154 · Source: A5

- **Given** an environment that is absent or partial, **when** a deployment to it is asked by an event, a person or a schedule, **then** no deploy command starts and the refusal is recorded.

### REQ-DELIV-005 · The user defines the environments
Kind: functional · Priority: must · Milestone: M152 · Source: request 2

- **Given** a tenant with two, three or four environments with any names, **when** the check runs, **then** each is accepted with its order and its role (`development`, `acceptance`, `production` or `other`).
- **Given** two environments with role `production` and no component split, or none, **when** the check runs, **then** it says so: the first exits 1, the second reports the capability `production` as absent.

### REQ-DELIV-006 · What the plan does not enforce is said before the cycle starts
Kind: constraint · Priority: must · Milestone: M152 · Source: A4, A10, S1, S5, S12, S13, S31

On GitHub, required reviewers on a private repository need Enterprise; on GitLab, deployment approvals need Premium or Ultimate; Jira's approval steps need Premium (S31).
- **Given** a private GitHub repository where the environment has no required reviewer, **when** `check --online` runs, **then** `approval:production` is `manual`, with the plan that offers it and the sentence "anyone who can run the workflow can deploy".
- **Given** the tenant file says `manual`, **when** the check runs, **then** that is not a finding; if it says `platform` and the platform enforces nothing, it exits 1.
- **Given** that state, **when** the rest of the cycle is used, **then** everything up to acceptance works and no upgrade is asked for.
- **Given** a platform that does not say, **when** the check runs, **then** the capability is `could-not-measure`, exit 2, and is not shown as enforced.
- **Given** the plan facts, **when** a test reads their data file, **then** each has a source and the date it was read, and the check prints both.

### REQ-DELIV-007 · Tenants do not mix
Kind: constraint · Priority: must · Milestone: M153 · Source: request 1, A3

- **Given** two fixture tenants, **when** a run of tenant A is asked about a task of tenant B, **then** it exits 1 and B's record does not change.
- **Given** any run, **when** it starts, **then** it loads exactly one tenant file and the credentials named by it, and no command accepts two tenants.

### REQ-DELIV-008 · The tenant file is a switchboard file
Kind: constraint · Priority: must · Milestone: M152 · Source: A9, fact-0025, ADR-0006

- **Given** an agent that writes `.emberdoor/delivery.json` with a file tool or the shell, **when** the guard runs, **then** the person is asked, as for `.emberdoor/config.json`.
- **Given** a pull request that changes the file, **when** the engine runs for that pull request, **then** it uses the version on the default branch.
- **Given** a personal or global configuration layer that sets a delivery key, **when** the configuration resolves, **then** the key is ignored and reported.

### REQ-DELIV-009 · Set up the repository from the tenant file
Kind: functional · Priority: should · Milestone: M159 · Source: request 1

- **Given** a tenant file, **when** `emberdoor delivery setup --plan` runs, **then** it lists what would be created on the user's platform (environments, rules, labels, the record's branch, the pipeline) and writes nothing.
- **Given** the plan was applied, **when** it runs again, **then** it finds nothing to change.
- **Given** a step that would widen a permission, remove a protection or need a higher plan, **when** the plan is applied, **then** that step is printed for the person and not performed.

## Operations and adapters

### REQ-DELIV-010 · One table of neutral operations, each with its tier
Kind: functional · Priority: must · Milestone: M153 · Source: A1, A9

- **Given** the operation table, **when** its test runs, **then** every operation declares a tier (`read`, `outward`, `irreversible`), its timeout and who performs it (Emberdoor in CI, a session, or the platform), and an operation without them fails the test.
- **Given** an adapter that performs a call not mapped to an operation, **when** the adapter suite runs against a recording server, **then** the test fails.

### REQ-DELIV-011 · Every adapter passes the same suite
Kind: functional · Priority: must · Milestone: M157 · Source: A1, A2

- **Given** the conformance suite, **when** it runs on the Jira, the GitHub and the fixture adapters, **then** all pass the same cases: found, not found, time-out, rate limit, unknown value, changed since last read.
- **Given** a provider state with no mapping, **when** it is read, **then** it becomes `unmapped`, the native value is kept, and the task does not move.

### REQ-DELIV-012 · What a provider cannot do is said
Kind: functional · Priority: must · Milestone: M153 · Source: `tracker-operator.md`

- **Given** an adapter that does not support an operation, **when** it is asked, **then** the result is `unsupported` with the provider's name, exit 2, and no nearby operation is done instead.
- **Given** an answer that cannot be parsed, **when** it is read, **then** the run exits 2 with the provider, the operation and the reason, and nothing is recorded as a fact.

### REQ-DELIV-013 · In CI, Emberdoor writes only its record and its own check
Kind: constraint · Priority: must · Milestone: M153 · Source: A9, A10, D51, D81

- **Given** a complete fixture cycle against a recording server, **when** the calls made by the engine are listed, **then** the only writes are pushes to the record's branch and the result of the check `emberdoor/delivery`.
- **Given** the engine's credentials, **when** the check reads their names, **then** none is needed that can write to the tracker, the chat, the registry or an environment.
- **Given** the generated pipeline, **when** its jobs are read, **then** the one that writes the record is separate from build and test, runs no code of the pull request, and can write to this repository only. `check` reports a main branch that is not protected. (Closes in M155.)

### REQ-DELIV-014 · From a session, an outward operation is asked
Kind: constraint · Priority: must · Milestone: M155 · Source: A9, fact-0021

- **Given** a session that calls a provider's MCP server, **when** the call is outward, **then** the M17 gate asks, as today.
- **Given** a session that runs an outward `emberdoor delivery` command (`setup --apply`), or the project's deploy command, through the shell, **when** the guard runs, **then** it asks and names the operation. In a headless run that is a denial.
- **Given** a connector tool that can start any workflow, **when** it is classified, **then** its tier is `irreversible`.

### REQ-DELIV-015 · No dependence on a technology
Kind: constraint · Priority: must · Milestone: M154 · Source: request 2, A1

- **Given** the engine's source, **when** a test searches it for names of build tools, orchestrators and clouds, **then** it finds them only in data files and adapters.
- **Given** a fixture project whose deploy, observe and verify commands are shell scripts, **when** the cycle runs, **then** it reaches production in the fixture with no change to the engine.

## State and events

### REQ-DELIV-016 · A task and a release move only along their state machine
Kind: functional · Priority: must · Milestone: M153 · Source: ADR-0009

- **Given** the two transition tables, **when** the test tries every pair of states, **then** each pair not in the table is refused with exit 1 and the record does not change.
- **Given** a task, **when** `emberdoor delivery status <item>` runs, **then** it prints the state, since when, who acts next and what is missing.
- **Given** a state in the record, **when** it is examined, **then** it names the fact it was computed from and the platform that holds it.

### REQ-DELIV-017 · The ledger is append-only and written with compare-and-set
Kind: functional · Priority: must · Milestone: M153 · Source: A3

- **Given** two writers that append to the same task at once, **when** both push, **then** one is refused, reads again and recomputes, and the ledger holds no lost and no doubled step.
- **Given** a rewritten or deleted entry, **when** `emberdoor delivery verify-ledger` runs, **then** it exits 1 and names the entry.

### REQ-DELIV-018 · A fact seen twice changes nothing the second time
Kind: functional · Priority: must · Milestone: M153 · Source: failure path "event delivered twice", S14

- **Given** the same event twice, one after the other or at once, **when** both start a run, **then** there is one transition in the record and one result of the check for that commit.
- **Given** two different transport ids for the same fact, **when** both are handled, **then** the result is the same: the key comes from the fact, not from the header.

### REQ-DELIV-019 · Events out of order do not move a task backwards
Kind: functional · Priority: must · Milestone: M153 · Source: S14

- **Given** the events "assigned" and "closed" received in reverse, **when** both are handled, **then** the final state equals the one obtained in order, because the engine reads the current fact and not the event's text.

### REQ-DELIV-020 · A lost event or a killed run is recovered from the facts
Kind: functional · Priority: must · Milestone: M153 · Source: S15, A10

GitHub does not redeliver a failed webhook by itself.
- **Given** a run that never started, or was killed at any point, **when** the next run or `emberdoor delivery reconcile` happens, **then** the record reaches the state it would have reached, because it is computed from the platforms' present facts.
- **Given** nothing new, **when** `reconcile` runs, **then** it writes nothing.
- **Given** the promotion check, **when** it starts, **then** it always reconciles first, so a gap never lets a release through.

### REQ-DELIV-021 · The cycle goes on with no session open
Kind: functional · Priority: must · Milestone: M155 · Source: A5

- **Given** a pull request that was pushed, **when** no Claude process is running on any developer's machine, **then** build, deployment, tests, approval and record happen on the user's platform.
- **Given** the pipeline that Emberdoor generates, **when** a test reads it, **then** no step calls a model.

### REQ-DELIV-022 · Withdrawn: a state change and its message are written together

Withdrawn on 2026-12-24 by A10. Emberdoor sends no message, so there is no pair to keep together. A killed run is covered by REQ-DELIV-020.

### REQ-DELIV-023 · The tracker is down
Kind: functional · Priority: must · Milestone: M157 · Source: failure path "tracker down"

- **Given** a tracker that times out or answers 5xx, **when** a run needs it, **then** the record says `tracker: could-not-measure`, no task changes state for that reason, and build, tests, promotion and rollback go on: none of their conditions is in the tracker.
- **Given** the tracker answers again, **when** the next run starts, **then** the missing facts are read and recorded.
- **Given** the last good read is older than one day, **when** `status` runs, **then** it says so and exits 2.

### REQ-DELIV-024 · Withdrawn: dead letters and replay

Withdrawn on 2026-12-24 by A10. There is no queue. What cannot be read makes the run fail in the user's CI, where it is seen and re-run (REQ-DELIV-012, -020).

### REQ-DELIV-025 · The ledger holds little about people
Kind: constraint · Priority: must · Milestone: M153 · Source: A3, A7

- **Given** the ledger of the fixture run, **when** it is searched, **then** it holds provider account ids and no e-mail address, display name, comment text or message text.
- **Given** a public repository, **when** the check runs, **then** it warns that the record is public and lists the fields it will hold.

## The cycle of a task

### REQ-DELIV-026 · Items are created from requirements, once
Kind: functional · Priority: must · Milestone: M157 · Source: request 1

A session creates them through the tracker's official MCP server, under the M17 gate. Emberdoor adds the link and the check.
- **Given** a set of `requirement.v1` files, **when** the plan is shown and a person confirms it, **then** one item exists for each task, linked to its requirement, with the assignee the person chose.
- **Given** the same plan run again, **when** the tracker is read, **then** no item is doubled, even when a title was edited, because the match uses a stored key.
- **Given** an assignee who cannot be assigned in that project, **when** the plan is shown, **then** it says so before anything is written.

### REQ-DELIV-027 · A person picks a task and gets a brief
Kind: functional · Priority: must · Milestone: M157 · Source: request 1, A10

- **Given** an item assigned to the developer, **when** `emberdoor delivery pick <item>` runs, **then** the branch, whose name holds the item's key, and the worktree exist, with a brief of requirement, criteria, components and possible overlaps, and no model is started.
- **Given** a pull request opened by the platform's own agent (Claude Agent for Jira, Copilot), **when** the check runs, **then** it follows the same rules as any other, the receipt included.

### REQ-DELIV-028 · A task is reassigned while it is being worked on
Kind: functional · Priority: must · Milestone: M157 · Source: failure path "reassigned mid-flight"

- **Given** a picked task, **when** its assignee changes in the tracker, **then** the next run records a new assignment number, and `status` names both people. The tracker tells them; Emberdoor sends nothing.
- **Given** a worktree picked under the old number, **when** its owner runs an `emberdoor delivery` command, **then** it exits 1 and says who has the task now.
- **Given** pushed commits of the first person, **when** the second picks the task, **then** they start from them. `status` says that work not pushed is not visible to anyone else.
- **Given** a task already merged, **when** it is reassigned, **then** the delivery does not change.

### REQ-DELIV-029 · Test data of a task is throwaway
Kind: functional · Priority: must · Milestone: M159 · Source: A3

- **Given** two tasks open on one machine, **when** both run their tests at once, **then** each uses its own branch, worktree, database and file area, and neither sees the other's rows or files.
- **Given** a task closed or cancelled, **when** `emberdoor delivery clean <item>` runs, **then** the database and files are gone; a worktree with uncommitted work is kept and named.
- **Given** a database address that is not marked throwaway in the tenant file, **when** a task area is created or removed, **then** the command refuses.

### REQ-DELIV-030 · Unit test evidence in one form for every stack
Kind: functional · Priority: must · Milestone: M154 · Source: request 1

- **Given** JUnit XML from Maven, Gradle and a frontend runner, **when** it is read, **then** the evidence holds passed, failed, skipped, the suite and the commit.
- **Given** zero tests, or no result file, **when** the evidence is built, **then** it is `could-not-measure` and the task does not move.
- **Given** a result file older than the build of that commit, **when** it is read, **then** it is refused.

### REQ-DELIV-031 · End-to-end tests before any deployment
Kind: functional · Priority: must · Milestone: M155 · Source: request 1

- **Given** a candidate, **when** its end-to-end suite runs in the user's CI, **then** it runs on the built artefacts, by digest, on a stack created for that run and removed after it, also when it fails.
- **Given** a project with no end-to-end suite, **when** the check runs, **then** the phase is `absent`; it is skipped only if the tenant file says so with a reason, and the promotion record shows the skip.

### REQ-DELIV-032 · Two tasks touch the same files
Kind: functional · Priority: must · Milestone: M154 · Source: failure path, D68

- **Given** both are ready and the first is merged, **when** the second is examined, **then** its candidate is void, because the merged tree would differ from the tested one, and it must be updated, built and tested again.
- **Given** two open tasks whose changed files overlap, **when** `status` runs, **then** it shows the pair and the files.
- **Given** a tenant with `overlap: refuse`, **when** a task whose declared files overlap an open one is picked (M157), **then** the pick is refused.

### REQ-DELIV-033 · The forge's queue protects a shared environment
Kind: functional · Priority: must · Milestone: M155 · Source: A3, A10, S3, S12

Emberdoor has no queue. It writes the forge's correctly and checks it.
- **Given** a GitHub deploy workflow whose concurrency group can drop a waiting run (no `queue: max`), **when** the check runs, **then** it exits 1 and names the file.
- **Given** three candidates pushed together in the pilot, **when** all runs end, **then** all three were tested, one at a time.
- **Given** a queued deployment that starts, **when** the task has a newer commit, **then** the promotion check refuses the older one and the next goes on.

### REQ-DELIV-034 · Functional tests run against the deployed environment
Kind: functional · Priority: must · Milestone: M155 · Source: request 1

- **Given** a deployment, **when** the functional tests start, **then** the digest observed in the environment equals the candidate's, before and after the tests. If it differs, the verdict is `could-not-measure`.
- **Given** the tests write data, **when** they end, **then** data with the run's prefix is removed, or the leftovers are listed.

### REQ-DELIV-035 · A promotion needs a receipt that matches the build
Kind: functional · Priority: must · Milestone: M154 · Source: A8

- **Given** a receipt with state `verified` or `accepted`, no uncommitted file, and a commit equal to the candidate's source commit, **when** the promotion check runs, **then** the receipt condition holds.
- **Given** a receipt for another commit, with uncommitted files, or with state `completed`, `blocked` or `not-verified`, **when** it runs, **then** it exits 1 with the reason.
- **Given** a valid receipt and a red CI run on the same commit, **when** it runs, **then** it exits 1: the receipt is a statement by a developer's machine, and CI's own run is the evidence.
- **Given** the receipt is published, **when** its copy is read, **then** it has no absolute path, no user name and no command argument beyond the runner's name.

### REQ-DELIV-036 · A clean update from the main branch does not void a receipt
Kind: functional · Priority: should · Milestone: M154 · Source: ADR-0009

- **Given** a receipt for commit R and a source commit whose tree equals the one `git merge-tree` computes from R and the main branch with no conflict, **when** the check runs, **then** the receipt is carried over, provided that CI tested the new commit.
- **Given** a conflict solved by hand, **when** the check runs, **then** a new receipt is needed.

### REQ-DELIV-037 · The merge comes after the functional tests, and a person does it
Kind: functional · Priority: must · Milestone: M155 · Source: request 1

- **Given** a task whose functional tests passed, **when** the engine reports, **then** a required check on the pull request is green and the task is `mergeable`. The engine does not merge.
- **Given** a new commit on the branch, **when** it is pushed, **then** the check is red again until the new candidate has passed.

## Artefact and promotion

### REQ-DELIV-038 · Built once, promoted by digest
Kind: constraint · Priority: must · Milestone: M154 · Source: A6

A deployment before the merge builds one commit, and the merge makes another. The rule that joins them is the source tree.
- **Given** a candidate tested before the merge and a merged commit with the **same tree**, by squash, merge commit or rebase, **when** the release is cut, **then** the same digests are promoted and nothing is built.
- **Given** a merged commit with a **different tree**, **when** the release is cut, **then** the old candidate is refused; one new candidate is built from the merged commit and goes through development and functional tests again.
- **Given** acceptance and production, **when** both digests are observed, **then** they are equal for every component.

### REQ-DELIV-039 · One build serves every environment
Kind: constraint · Priority: must · Milestone: M154 · Source: A6

- **Given** a component, **when** its artefact is searched for the addresses of the tenant's environments, **then** none is found.
- **Given** the Angular pilot, **when** the same digest runs in two environments, **then** each calls its own API address, read at start.

### REQ-DELIV-040 · A promotion record is checked against facts
Kind: functional · Priority: must · Milestone: M154 · Source: A6, A8

- **Given** a promotion, **when** it is checked, **then** the source tree, the digests in the registry, the CI results and the approval are read again from their own systems, and a ledger entry alone is never enough.
- **Given** a ledger edited by hand to say `accepted`, **when** the promotion is checked, **then** it is refused.
- **Given** a rehearsal or the end of a halt written in the record, **when** the CI run it names does not exist, is not the generated pipeline as it is on the main branch, or did something else, **then** the promotion is refused. (Closes in M156.)
- **Given** a receipt, **when** the answer is printed, **then** it says that no platform confirms the receipt. Beside a red or absent CI run it opens nothing.
- **Given** a repository where attestations are available, **when** the check runs, **then** the build's provenance is verified; where they are not, the record says `provenance: unavailable` and never "verified".

### REQ-DELIV-041 · Acceptance is given by a named person
Kind: functional · Priority: must · Milestone: M156 · Source: request 1, A10

Emberdoor has no command to accept or reject: it reads what a person did on a platform.
- **Given** an acceptance environment with a platform approval, **when** a person approves there, **then** the release is `accepted`, with who, when and the digests, and marked `enforced`.
- **Given** no such approval, **when** the release is examined for production, **then** acceptance is `manual`: the answer is "evidence complete, acceptance not enforced", and nothing says `accepted by`.
- **Given** acceptance is `manual` and the tracker shows that a person whom the acceptance environment lists in `approvers` moved the items to a state the tenant maps to accepted or rejected, **when** it is read, **then** the record adds `stated by` with that link. An acceptance stated there opens nothing; a rejection stated there refuses the digests.
- **Given** a rejection on the platform, **when** it is read, **then** the release is `rejected`, and those digests are refused for production.

### REQ-DELIV-042 · A person always approves production, or production is manual
Kind: constraint · Priority: must · Milestone: M156 · Source: A4, A10

- **Given** a platform approval on production, **when** nobody has approved, **then** the environment's secrets are not reachable and nothing deploys: the platform enforces it, and `check --online` has read the rule.
- **Given** no platform approval, **when** the pipeline is generated, **then** it holds **no production deploy job**. A person deploys with their own means; `promote --check` answers before, and `observe` records after.
- **Given** a pipeline that deploys to production by itself (on a push, a merge or a schedule) with no approval, **when** the check runs, **then** it exits 1 and names the file. This stops nothing else in the cycle.
- **Given** a production workflow that a person starts by hand, and `approval: "manual"` in the tenant file, **when** the check runs, **then** it exits 0 and reports production as `manual`.
- **Given** an approval by the author, **when** the platform allows it, **then** every report says "approved by the author", never "independent approval".
- **Given** any setting, file or command of Emberdoor, **when** the test tries each, **then** none approves or deploys to production.

### REQ-DELIV-043 · The approver does not answer
Kind: functional · Priority: must · Milestone: M156 · Source: failure path, S2, A10

Emberdoor sends no reminder: the vendors' chat apps show the pending approval. On GitHub it ends after 30 days.
- **Given** a release waiting for approval, **when** `status` runs, **then** it shows since when, who can approve and when the platform's limit ends.
- **Given** the limit has passed, **when** the next run reads it, **then** the release is `approval-expired`. It never deploys, and starting again runs every check again.

### REQ-DELIV-044 · A rollback was rehearsed
Kind: constraint · Priority: must · Milestone: M156 · Source: A4

- **Given** a production environment, **when** no rehearsal is recorded with the same deploy definition within `rollback.rehearsalMaxAgeDays`, **then** the promotion to production is refused.
- **Given** the rehearsal job of the user's pipeline, **when** it runs on a non-production environment, **then** it deploys the candidate, returns to the previous digest, verifies it, and the time is recorded.

### REQ-DELIV-045 · A deployment fails
Kind: functional · Priority: must · Milestone: M156 · Source: failure path "failed deployment"

The user's pipeline does the rollback; Emberdoor generates the step, gives it the previous digests and checks the result.
- **Given** a deploy or verify command that fails, **when** the release is reversible, **then** the pipeline deploys the previous digests, they are observed, the release is `rolled-back`, and its digests are refused until a person clears them with a reason.
- **Given** a `verify` command that ends in any way but a clean pass (another exit code, a limit of time, a kill, no answer, a run cancelled during it), **when** the new digests were observed, **then** the way back starts all the same. When nobody can observe what runs there, nothing is deployed and the environment is halted (REQ-DELIV-046).
- **Given** a failure in development, **when** it ends, **then** the task returns to `in-development` with the reason.
- **Given** two components with one deployed and one failed, **when** the rollback runs, **then** both return to their earlier digests in reverse order.

### REQ-DELIV-046 · The rollback fails too
Kind: functional · Priority: must · Milestone: M156 · Source: failure path "failed rollback"

- **Given** a rollback that fails or whose digest cannot be observed, **when** it ends, **then** the run fails, the release is `rollback-failed`, the environment is `halted`, and every promotion to it is refused. The run's title and summary give the digests observed and the runbook's path, so the chat app that shows the run shows them.
- **Given** a halted environment, **when** a person starts the pipeline's `resume` job on the platform with a reason (it runs `emberdoor delivery observe <environment>` and the environment's `verify`), **then** the digests are observed first, and promotions are examined again only if they are wholly the ones of before or wholly the ones that were being deployed.
- **Given** a fact that the platform dates later than the clock here, **when** a promotion is examined, **then** a bad one (a failed test, run or deployment, a rejection) refuses, a good one is `could-not-measure`, no step is recorded with that date, and the difference is said.
- **Given** a failed run that was started again under its own number, **when** a promotion is examined, **then** the environment is still halted (ADR-0009, R10).
- **Given** a failed run that only the record still has, **when** a promotion is examined, **then** the environment is still halted and the check exits 2 with the name of the run (ADR-0009, R6).

### REQ-DELIV-047 · A release that cannot go back is said to be so
Kind: functional · Priority: should · Milestone: M156 · Source: `release-engineer.md`

- **Given** a release marked `forward-only`, **when** it asks for production, **then** it is refused unless it names a tested switch-off or repair path, and the output of `promote --check` says "cannot be rolled back" in its first line (REQ-DELIV-063 says where it is seen).

### REQ-DELIV-048 · A hotfix has a short path that skips no approval
Kind: functional · Priority: must · Milestone: M156 · Source: ADR-0009

- **Given** a fault in production, **when** `emberdoor delivery hotfix <item>` runs, **then** the branch starts from the source commit of the digests running in production, not from the main branch.
- **Given** a hotfix, **when** it is promoted, **then** receipt, CI tests, acceptance and production approval are still needed; only development and its wait are skipped, and the record says so.
- **Given** a branch named `hotfix/...`, **when** it does not start from the running release, or holds a commit that was not released and that is reachable from the default branch or from any other branch known in the clone, by its id or by its content, on any parent line, **then** development is not skipped: the promotion is refused and the commits are named.
- **Given** a hotfix in production whose change is not in the main branch, **when** the next normal release is examined, **then** it is refused.

### REQ-DELIV-049 · The outcome of a deployment is unknown
Kind: functional · Priority: must · Milestone: M155 · Source: ADR-0009

- **Given** a deploy command that times out, **when** the pipeline goes on, **then** its next step observes the environment: the new digest means go on to verification, the old one means the deployment failed, and anything else means `halted`. It never deploys again without observing.

## Communication

### REQ-DELIV-050 · Messages come from the vendors' own apps
Kind: functional · Priority: must · Milestone: M158 · Source: request 1, A10, S27, S28

- **Given** a tenant with a Slack or Teams channel, **when** `emberdoor delivery check --online` runs or its guide is followed, **then** the user gets the exact subscription (repository, `workflows`, `deployments`) for that channel, and what each event will show.
- **Given** that subscription, **when** the check runs, **then** it says `active` and how it was seen, or `missing` with the plan or the permission that is missing. What the platform does not let a program read is `could-not-measure`, until a person confirms a test notice, with name and date.
- **Given** a refusal by Emberdoor, **when** the run ends, **then** its title and summary say what a person must do, in plain words, so that the vendor's app carries it with a link.
- **Given** a reaction or a reply in a chat, **when** a run looks for an approval, **then** it never counts. Only the platform's own approval does, also when it was given from the vendor's app.
- **Given** a session asked to post a message, **when** it uses the chat's official MCP server, **then** the M17 gate asks.

### REQ-DELIV-051 · The chat is down
Kind: functional · Priority: must · Milestone: M158 · Source: A10

- **Given** a chat that does not answer, **when** the fixture cycle runs, **then** nothing waits for it: no run calls a chat.

### REQ-DELIV-052 · What Emberdoor publishes carries no secret, and what it reads is not a command
Kind: constraint · Priority: must · Milestone: M155 · Source: A7

- **Given** a log line or an item title with a marker secret, a mention of everyone or markup, **when** a check title, a summary or a record is written, **then** the secret is absent, the mention does not notify, and the markup is shown as text.
- **Given** text from a tracker item in a developer's brief, **when** the brief is written, **then** it is marked as data from outside.

### REQ-DELIV-053 · Teams is connected like Slack
Kind: functional · Priority: should · Milestone: M158 · Source: A2, S28

- **Given** a tenant with a Teams channel, **when** the guide is followed, **then** the vendor's app shows workflow runs and approval notices there, with no code of Emberdoor between them.

## Seeing and running it

### REQ-DELIV-054 · One view of every task and release
Kind: functional · Priority: must · Milestone: M153 · Source: request 1

- **Given** a record, **when** `emberdoor delivery status` runs offline, **then** it lists tasks and releases with state, age, next actor, and what is blocked and why; `--json` gives the same data.
- **Given** a digest in production, **when** `emberdoor delivery why <digest>` runs, **then** it prints ticket, commit, tests, receipt, approver and environments, each with a link to the platform that holds it, or `missing`.
- **Given** a record that is not up to date with the remote, **when** it runs, **then** it prints the time of the last fetch.

### REQ-DELIV-055 · The desktop application shows and asks, and is not the engine
Kind: functional · Priority: could · Milestone: M162 · Source: coordinator background 2026-12-24

- **Given** the application closed or the computer off, **when** a cycle is in progress, **then** it goes on.
- **Given** the application, **when** it shows a tenant or prepares a change, **then** it uses the same files and the same `--json` output as the command line, and stores no credential.

### REQ-DELIV-056 · Withdrawn: delivery times

Withdrawn on 2026-12-24 by A10. The platforms report them, and `flow-analyst` reads them. The record keeps the times of its steps, so nothing is lost.

### REQ-DELIV-057 · One retry policy, in one place
Kind: non-functional · Priority: must · Milestone: M153 · Source: ADR-0009, S19

- **Given** a provider that answers 429 with `Retry-After`, **when** the adapter retries a read, **then** it waits at least that long; with 400, 401, 403, 404 or 422 it does not retry.
- **Given** a provider that always fails, **when** one run ends, **then** at most 3 attempts were made for each call, retries were at most 10% of calls or 3 if greater, and the run ended within its time limit.

### REQ-DELIV-058 · Emberdoor adds no run of its own by default
Kind: non-functional · Priority: must · Milestone: M155 · Source: A10, S4

- **Given** the generated pipeline, **when** a test reads it, **then** Emberdoor is a step of jobs that would run anyway, and there is no schedule.
- **Given** a tenant that asks for a scheduled reconcile, **when** the check runs, **then** it prints the runs a month and that they use the user's CI minutes.

### REQ-DELIV-059 · No runtime dependency
Kind: constraint · Priority: must · Milestone: M152 · Source: fact-0002

- **Given** the engine and adapters, **when** the test reads their imports, **then** only Node's standard library and files of the plugins appear.

### REQ-DELIV-060 · A second stack is added as data
Kind: functional · Priority: must · Milestone: M160 · Source: A2, S20

- **Given** a .NET project, **when** it goes through the cycle, **then** `git diff` between the two releases shows changes in data files, templates and one result parser (TRX), and none in the state machine or the promotion check.

### REQ-DELIV-061 · A second forge and tracker pass the same suite
Kind: functional · Priority: should · Milestone: M161 · Source: A2, S12, S13

- **Given** the GitLab and the Azure DevOps adapters, **when** the conformance suite runs, **then** they pass it, and each operation or plan limit they cannot meet is listed in the adapter's data.

### REQ-DELIV-062 · People are not scored
Kind: constraint · Priority: must · Milestone: M157 · Source: `docs/research/delivery-system.md` §7

- **Given** the assignment plan, **when** it proposes an assignee, **then** the reason is a rule a person wrote (component, role, stated availability) or a person's choice, and never speed, quality or past results.
- **Given** any report of the cycle, **when** its output and its `--json` are searched, **then** no figure is grouped by person.

### REQ-DELIV-063 · An approval shows what will really change
Kind: functional · Priority: must · Milestone: M156 · Source: `docs/research/delivery-system.md` §6

Emberdoor writes this in the summary of the check job that runs just before the platform's waiting job; when production is manual, in the output of `promote --check`.
- **Given** a release about to be accepted or approved, **when** that text is written, **then** it states the environment's name, each component with its present and its new digest, the tasks included, whether it can be rolled back, and the last rehearsal.
- **Given** a component deployed to several targets, **when** the deployment is verified, **then** every target reports the same digest, or the release does not become `live`.

### REQ-DELIV-064 · A session that reads tickets holds no deployment credential
Kind: constraint · Priority: must · Milestone: M157 · Source: `docs/research/delivery-system.md` §6, S13

- **Given** `emberdoor delivery pick`, **when** a credential named by an environment of the tenant is set in the shell, **then** it names the variable, prints no value and exits 1.
- **Given** a ticket whose text asks for a transition, an approval or a change of the tenant file, **when** the engine reads it, **then** nothing changes: the text is never a command.

### REQ-DELIV-065 · The user's own accounts, and nothing in between
Kind: constraint · Priority: must · Milestone: M152 · Source: A10

- **Given** a complete fixture cycle, **when** every network address is listed, **then** each belongs to a platform named in the tenant file. None belongs to Emberdoor.
- **Given** the released files, **when** a test searches them, **then** there is no shared key, client secret or account of Emberdoor, and no usage report is sent anywhere.
- **Given** a capability with no account behind it, **when** the check runs, **then** it says which account the user must create and links to the vendor's page.

### REQ-DELIV-066 · A cost is shown before it is made, and has a limit
Kind: constraint · Priority: must · Milestone: M152 · Source: A10, S29, S30

- **Given** a command that will start a model or create something that uses paid CI time, **when** it is run, **then** it first prints what will be used, the price and its date from the user's price file, or "price unknown", and waits for a yes. In a headless run with no limit set, it stops with exit 1.
- **Given** `limits.modelUsdPerRun`, **when** Emberdoor starts a headless Claude run, **then** it passes the limit to Claude Code (`--max-budget-usd`), and says that the figure is an estimate and not the bill.
- **Given** CI minutes, **when** the check runs, **then** it says whether the platform has a hard budget, if it can be read, and links to the page where the user sets one. Emberdoor does not count minutes itself.
- **Given** a cost that comes from the vendor's side (credits of a vendor's agent), **when** the check runs, **then** it says that Emberdoor cannot see or stop it.

### REQ-DELIV-067 · Emberdoor rebuilds nothing a platform offers
Kind: constraint · Priority: must · Milestone: M152 · Source: A10

- **Given** the list of capabilities, **when** the check prints it, **then** each says who does it: the platform's name, Emberdoor, or nobody.
- **Given** the capabilities marked "Emberdoor", **when** the architecture test runs, **then** they are only: record, promotion rule, plan and cost check, gates on the machine, throwaway data. Another one fails the test until a decision record adds it.

### REQ-DELIV-068 · The automations that move the board are prepared, and seen to be active
Kind: functional · Priority: must · Milestone: M157 · Source: A11, S25, S26

A person switches them on, in the tracker. Emberdoor does not move the item.
- **Given** a tenant with a tracker and a forge, **when** the guide is followed, **then** the user gets the exact rule for each change of column (trigger, condition, target column), and the plan and the permission it needs.
- **Given** those rules, **when** `emberdoor delivery check --online` runs, **then** each is `active`, with how it was seen (its setting was read, or a test item moved), or `missing`, exit 1, with the plan or the permission that is missing.
- **Given** a platform that lets a program see neither, **when** the check runs, **then** the rule is `could-not-measure`, exit 2, and never `active`.

## Failure paths, and where each is answered

| Failure | Requirement | The state it ends in |
|---|---|---|
| Tracker down | 023 | unchanged; `could-not-measure`; the release goes on |
| Event delivered twice | 018 | unchanged the second time |
| Events out of order, event lost, run killed | 019, 020 | the present fact wins; the next run catches up |
| Task reassigned mid-flight | 028 | same state, new assignment number |
| Failed deployment, unknown outcome | 045, 049 | `rolled-back`, or the task back in `in-development` |
| Failed rollback | 046 | `rollback-failed`, environment `halted` |
| Two tasks on the same files | 032, 038 | the second candidate is void |
| Approver does not answer | 043 | `approval-expired`, never deployed |
| Partial tenant configuration | 002, 004 | the capability is refused, the rest works |
| Chat down | 051 | unchanged: nothing calls it |
| Approval not offered by the plan | 006, 042 | production `manual`, said before the start |
| Money about to be spent with no limit | 066 | stopped, exit 1 |

## Sources

All opened on 2026-12-24. "Raw" means the page or repository file itself was downloaded and searched. "Summary" means a
tool's summary of the page was read, which is weaker; re-read it before writing the adapter.

| # | Fact used | Source | How read |
|---|---|---|---|
| S1 | Environments: reviewers (six at most, one approval is enough), self-review can be blocked, administrators can bypass by default. On Free, Pro and Team, reviewers and wait timers exist only for public repositories; environments and their secrets on private repositories need Pro, Team or Enterprise | <https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments>; `github/docs`, `data/reusables/gated-features/environments.md` | raw |
| S2 | A pending approval lasts 30 days; a run at most 35 days | <https://docs.github.com/en/actions/reference/limits> | raw |
| S3 | One running and one pending job per concurrency group; a newer one replaces the pending one; `queue: max` keeps up to 100; order is not guaranteed | <https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax> | raw |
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
| S20 | Verify commands for .NET, Maven, Gradle and Node | `plugins/emberdoor-core/data/stacks.json` on `wave1/m94` | raw |
| S21 | Jira remote links are updated, not doubled, when the same `globalId` is sent; issue properties hold up to 32,768 characters | same as S10 | raw |
| S22 | Jira automation can send a web request with hidden headers; its use is counted in steps per month | <https://support.atlassian.com/cloud-automation/docs/jira-automation-actions/>; <https://support.atlassian.com/cloud-automation/docs/how-is-my-usage-calculated/> | raw |
| S23 | Git tree equality after squash, merge commit and rebase; refusal of a second non-forced push | measured in scratch repositories with git 2.56.1 | run here |
| S24 | Microsoft's Copilot Studio reference for its Teams MCP tools is marked preview, and tool names may change | <https://learn.microsoft.com/en-us/microsoft-copilot-studio/mcp-teams-tools> | raw |
| S25 | Jira automation triggers: branch created, pull request created, merged or declined, build and deployment status changed | <https://support.atlassian.com/cloud-automation/docs/jira-automation-triggers/> | raw |
| S26 | GitHub for Jira links branches, commits, pull requests, workflows and deployments to an item by its key | <https://support.atlassian.com/jira-cloud-administration/docs/integrate-with-github/> | raw |
| S27 | GitHub's app for Slack: deployments, workflow runs, approval notices that can be approved from the channel | <https://docs.github.com/en/integrations/how-tos/slack/customize-notifications> | raw |
| S28 | GitHub's app for Teams: deployments, workflow runs and approval notices | <https://docs.github.com/en/integrations/how-tos/teams/customize-notifications> | raw |
| S29 | `--max-budget-usd` stops a run at an estimated spend, in print mode only; the estimate can differ from the bill | <https://code.claude.com/docs/en/cli-reference> | raw |
| S30 | GitHub budgets can stop usage of metered products such as Actions when the amount is reached | <https://docs.github.com/en/billing/concepts/budgets-and-alerts> | raw |
| S31 | Jira Premium adds "customizable approval processes" | <https://www.atlassian.com/software/jira/pricing>, as read by `docs/research/delivery-system.md` ([A5]) | not opened by this analysis |

S7, S14, S17 to S19, S21, S22 and S24 were read for parts of the first draft that A10 cut. They stay because they
say why Emberdoor should not build those parts, and an optional push from the tracker would need them.

### Not verified

- The date on which Jira's old search endpoint stops answering. Community posts say it already has; the text of change
  notice CHANGE-2046 was not found.
- How many automation steps each Jira plan includes, and whether "Send web request" is on every plan.
- Rate limits of the Atlassian MCP server.
- Posting to a Teams channel through Microsoft's Work IQ MCP server: only a search summary was read.
- Whether the GitHub apps for Slack and Teams show the title of a failed check; M164 looks at it, at the end.
- Whether a repository's plan can be read by its token. The check therefore reads the protection rules, and only names the plan that would offer them.
- Nothing here was tried against a real Jira, Slack, Teams, GitLab or Azure DevOps account.
