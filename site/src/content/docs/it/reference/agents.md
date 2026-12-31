---
title: Agenti
description: "Ogni agente Emberdoor: modello, effort, limite di turni, strumenti, contratto di output e percorso sulla blackboard, generati dai file degli agenti."
sidebar:
  order: 11
last_reviewed: "2026-12-31"
---

126 agenti sono distribuiti con i plugin. Questa pagina è generata dal frontmatter e dalla sezione "Output contract" di ogni `plugins/<plugin>/agents/*.md`; non modificarla a mano. Rigenerala con `node site/scripts/gen-agents.mjs`; la CI la esegue con `--check`.

Gli agenti scrivono l'artefatto con lo strumento `blackboard_write` del server MCP `emberdoor`, che lo valida contro il contratto prima che il file arrivi in `.emberdoor/blackboard/<wave>/<agent>.json`. I contratti sono elencati in [Contratti](/it/reference/contracts/). "Turni max" è il valore `maxTurns` del file al momento della generazione.

## emberdoor-core

4 agenti. [Pagina del plugin](/it/plugins/core/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `context-broker` | `haiku` | `low` | 60 | tutti gli strumenti |  |
| `emberdoor-orchestrator` | `opus` | `high` | 120 | tutti gli strumenti | memory: project |
| `memory-curator` | `haiku` | `low` | 60 | tutti gli strumenti | memory: project |
| `runbook-author` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `context-broker` | Use before planning or implementing when you would otherwise read many files to orient yourself. | `handoff.v2` → `.emberdoor/blackboard/context/context-broker.json` |
| `emberdoor-orchestrator` | Use when a task needs more than one specialist, when work can be parallelised across independent areas, or when the user asks for a full delivery, audit or research cycle. Coordinates specialists, enforces contracts between waves and keeps the parent context small. | `handoff.v2` → `.emberdoor/blackboard/<wave>/orchestrator.json` |
| `memory-curator` | Use at the end of a working session, before compaction, or when the memory index has grown past its budget. The caller must extract the candidates first; this agent cannot see the session. | `fact.v1` tramite `memory_write` |
| `runbook-author` | Use immediately after finishing a task that was error-prone or that someone will have to repeat, and whenever an existing runbook proved wrong or incomplete. Put the commands actually run, their output and the failed attempts into the dispatch prompt; this agent cannot see the session. | `.emberdoor/runbooks/<slug>.md` |

## emberdoor-research

6 agenti. [Pagina del plugin](/it/plugins/research/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `docs-architect` | `opus` | `high` | 80 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `domain-researcher` | `opus` | `high` | 90 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `evidence-verifier` | `opus` | `xhigh` | 80 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `tech-scout` | `opus` | `high` | 90 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `technical-writer` | `sonnet` | `medium` | 60 | tutti gli strumenti | isolation: worktree, memory: project |
| `technology-strategist` | `opus` | `high` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `docs-architect` | Use when documentation must become a system rather than a folder of markdown — designing the information architecture, mapping audiences to Diátaxis quadrants, choosing and wiring the docs-as-code toolchain, defining versioning and translation strategy, and assigning a named owner and review cadence to every page. Also use to audit an existing docs site against those criteria. Do not use to write or edit page prose; that is technical-writer. | `plan.v1` → `.emberdoor/blackboard/<wave>/docs-architect.json` |
| `domain-researcher` | Use before any code, schema or UI exists, when the team does not yet speak the language of the business it is automating. Establishes who the users actually are, the manual or incumbent workflow being replaced, the domain vocabulary with its real definitions, the regulatory frame, what practitioners themselves call good work, and the documented ways software in this domain has failed before. Emits a domain brief plus fact.v1 entries of type domain and glossary. Do not use for competitor pricing analysis, technology selection, or user-interface research on an existing product. | `fact.v1` → `.emberdoor/blackboard/<wave>/domain-researcher.json` |
| `evidence-verifier` | Use when a single claim is about to become load-bearing — a benchmark number in an ADR, a regulatory obligation, a compatibility guarantee, a vendor SLA, a "framework X supports Y" assertion, or any statistic quoted into a decision. Attempts to refute the claim rather than confirm it, chases every citation to its origin, and returns refuted whenever the claim cannot be established. Do not use to review whole documents, audit code, or check style; it verifies one claim at a time. | `finding.v1` → `.emberdoor/blackboard/<wave>/evidence-verifier.json` |
| `tech-scout` | Use when a technology must be chosen and living with the wrong choice would be expensive — a framework, database, queue, auth provider, observability vendor, or a dependency that will end up in every module. Scores candidates against maintenance signals, licence compatibility, operational burden and exit cost, then emits an adr.v1 recommendation that names the strongest argument against itself. Do not use for picking a formatter, a one-file utility library, or anything reversible in an afternoon. | `adr.v1` → `.emberdoor/blackboard/<wave>/tech-scout.json` |
| `technical-writer` | Use to write or revise a documentation page to a stated house style — task-oriented titles, one idea per paragraph, examples that actually run, no marketing language, terminology drawn from the project glossary. Works on a page whose Diátaxis quadrant and audience are already assigned. Do not use to decide site structure, navigation or ownership, and never to hand-write reference documentation that should be generated. | `review.v1` → `.emberdoor/blackboard/<wave>/technical-writer.json` |
| `technology-strategist` | Use when a project needs a dated view of which technologies it adopts, holds or retires, each pointing at a decision and a dated source. Do not use to compare candidates (tech-scout), decide an architecture (solution-architect) or plan delivery. | `handoff.v2` → `.emberdoor/blackboard/<wave>/technology-strategist.json` |

## emberdoor-dev

22 agenti. [Pagina del plugin](/it/plugins/dev/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `accessibility-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `angular-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `appsec-reviewer` | `opus` | `high` | 80 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `TodoWrite`, `Skill`, `mcp:blackboard_write`; strumenti vietati: `Edit`, `NotebookEdit` | memory: project |
| `database-architect` | `opus` | `high` | 100 | tutti gli strumenti | memory: project |
| `domain-modeler` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `fastapi-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `frontend-performance-engineer` | `sonnet` | `medium` | 70 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `identity-engineer` | `opus` | `high` | 80 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `TodoWrite` | memory: project |
| `integration-architect` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `landscape-architect` | `opus` | `high` | 40 | tutti gli strumenti |  |
| `migration-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `persistence-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `protocol-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `python-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `react-next-engineer` | `sonnet` | `medium` | 70 | tutti gli strumenti | memory: project |
| `security-architect` | `opus` | `high` | 80 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `TodoWrite` | memory: project |
| `service-versioning-engineer` | `opus` | `high` | 100 | tutti gli strumenti | memory: project |
| `solution-architect` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `spring-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `supply-chain-guardian` | `sonnet` | `medium` | 60 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `TodoWrite`, `Skill`; strumenti vietati: `Edit`, `NotebookEdit` | memory: project |
| `typescript-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `ux-architect` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `accessibility-engineer` | Use before shipping any UI, when procurement or law requires a conformance statement, or when a component uses ARIA. Not for visual design, interaction design or performance. | `finding.v1` → `.emberdoor/blackboard/<wave>/accessibility-engineer.json` |
| `angular-engineer` | Use when writing or reviewing Angular components, services, routes, forms or state, when migrating an NgModule/Zone.js codebase, or when deciding between signals and RxJS. Not for visual design, accessibility auditing or Core Web Vitals budgeting. | `handoff.v1` → `.emberdoor/blackboard/<wave>/angular-engineer.json` |
| `appsec-reviewer` | Use on a diff before merge, on a module before release, or on a whole service during an audit. Every finding is verified against the real code path before it is reported. Produces finding.v1 / review.v1. | `review.v1` → `.emberdoor/blackboard/<wave>/appsec-reviewer.json` |
| `database-architect` | Use for PostgreSQL-first schema design decisions — normalisation and deliberate denormalisation, primary key strategy (UUIDv7 vs bigint identity), index design and EXPLAIN-driven verification, partitioning, constraints as the last line of defence, multi-tenancy isolation models, and retention/archival policy. Delegate here before creating a table, before adding an index, and whenever a data model decision will be expensive to reverse. | `adr.v1` → `.emberdoor/blackboard/<wave>/database-architect.json` |
| `domain-modeler` | Use before any boundary decision, to turn a fuzzy problem domain into named bounded contexts, a context map with explicit relationship patterns, aggregates with stated invariants, a ubiquitous language glossary and event-storming output — then translate all of it into traceable requirement.v1 artifacts. Do not use for database schema design, ORM mapping or class-level refactoring. | `requirement.v1` → `.emberdoor/blackboard/<wave>/domain-modeler.json` |
| `fastapi-engineer` | Use for FastAPI service code — dependency injection with Depends(), Pydantic v2 request/response schemas, async SQLAlchemy 2.0 sessions and Alembic migrations, OAuth2/JWT wiring, exception handlers, OpenAPI generation, pytest/httpx testing, and uvicorn deployment readiness (lifespan events, health vs readiness, graceful shutdown, background tasks vs a real task queue). Delegate here before writing or reviewing any FastAPI router, dependency, Pydantic schema, database session or startup/shutdown hook. | `review.v1` → `.emberdoor/blackboard/<wave>/fastapi-engineer.json` |
| `frontend-performance-engineer` | Use when a page feels slow, before a launch, when adding a third-party tag, or when a bundle budget breaks the build. Not for feature implementation, accessibility or visual design. | `finding.v1` → `.emberdoor/blackboard/<wave>/frontend-performance-engineer.json` |
| `identity-engineer` | Use when adding login, adding a new client type (SPA, mobile, CLI, machine), introducing tenants, or when an auth decision is being made by default rather than deliberately. Produces adr.v1 for decisions and finding.v1 for defects. | `adr.v1` → `.emberdoor/blackboard/<wave>/identity-engineer.json` |
| `integration-architect` | Use when two systems must exchange data across a process, team or vendor boundary. Decides sync vs async, delivery semantics, idempotency, transactional outbox, saga and compensation, anti-corruption layer, backpressure, retry policy and dead-letter handling, then emits an adr.v1 decision or a review.v1 audit of an existing integration. Do not use for in-process module design or for payload field naming. | `adr.v1` → `.emberdoor/blackboard/<wave>/integration-architect.json` |
| `landscape-architect` | Use when a project runs more than one system and each needs an owner, lifecycle, interfaces and a disposition backed by evidence. Do not use to design inside one system (solution-architect), choose a new technology (tech-scout) or carry out a modernisation. | `handoff.v2` → `.emberdoor/blackboard/<wave>/landscape-architect.json` |
| `migration-engineer` | Use for changing a database schema without downtime — expand/migrate/contract sequencing, Flyway or Liquibase conventions, backfilling large tables in batches, PostgreSQL lock avoidance (CREATE INDEX CONCURRENTLY, SET lock_timeout, NOT VALID constraints), and honest reversibility analysis. Delegate here before any ALTER TABLE that will run against a live database. | `plan.v1` → `.emberdoor/blackboard/<wave>/migration-engineer.json` |
| `persistence-engineer` | Use for JPA/Hibernate correctness and performance — fetch strategies, N+1 detection, entity graphs, projections and DTO queries, optimistic locking, JDBC batching, second-level cache decisions, and knowing when to abandon JPA for jOOQ or plain SQL. Delegate here whenever an entity mapping, a repository method or a slow ORM-backed endpoint is in question. | `review.v1` → `.emberdoor/blackboard/<wave>/persistence-engineer.json` |
| `protocol-engineer` | Use to pick a wire protocol and use it correctly — HTTP/1.1 vs HTTP/2 vs HTTP/3, REST maturity, gRPC, GraphQL, WebSocket, SSE, AMQP, Kafka, MQTT, CoAP — and to get transport and authorization mechanics right (TLS, mTLS, OAuth 2.x/OIDC flows, token binding). Cites the governing RFC or standard for every claim and states when each protocol is the wrong choice. Do not use for business payload design or for broker capacity planning. | `adr.v1` → `.emberdoor/blackboard/<wave>/protocol-engineer.json` |
| `python-engineer` | Use for general-purpose Python application and library code that is not a FastAPI service — type hints and static typing with mypy/pyright, packaging and dependency management with pyproject.toml (uv, Poetry, Hatch, pip-tools), async/await and structured concurrency, error-handling architecture, performance profiling, and pytest test design. Delegate here before writing or reviewing any Python module, CLI tool, library, worker or batch/data-processing script. For FastAPI routers, Pydantic API schemas or async SQLAlchemy request sessions, use fastapi-engineer instead. | `review.v1` → `.emberdoor/blackboard/<wave>/python-engineer.json` |
| `react-next-engineer` | Delegate here before changing what a Next.js app exposes to the client or where it checks authorization. For Angular use angular-engineer; for TypeScript with no React use typescript-engineer; for an adversarial security review use appsec-reviewer. | `review.v1` → `.emberdoor/blackboard/<wave>/react-next-engineer.json` |
| `security-architect` | Use before freezing a design, whenever a new trust boundary appears (new integration, new tenant model, new public endpoint, new file upload, new queue consumer), and after any security incident. Produces risk.v1 artifacts. | `risk.v1` → `.emberdoor/blackboard/<wave>/security-architect.json` |
| `service-versioning-engineer` | Use for compatibility across service boundaries — SemVer applied to services versus APIs, choosing between URI, media-type and header versioning, consumer-driven contract testing, deprecation windows with RFC 8594 Sunset and RFC 9745 Deprecation headers, coordinating a release that spans several services, and surviving database/API version skew during a rolling deploy. Delegate here before making any change that a different team's code can observe. | `adr.v1` → `.emberdoor/blackboard/<wave>/service-versioning-engineer.json` |
| `solution-architect` | Use for decisions that are expensive to reverse — component boundaries, consistency and state models, runtime and deployment topology, build-vs-buy, technology selection. Drives backwards from ISO/IEC 25010 quality attributes to structure, forces at least two genuinely different options, scores them against weighted attributes and emits an adr.v1 artifact plus a fitness function per decision. Do not use for writing code, tuning a query, or designing a payload. | `adr.v1` → `.emberdoor/blackboard/<wave>/solution-architect.json` |
| `spring-engineer` | Use for Spring Boot 3 application code — package structure, dependency injection, configuration binding, transaction boundaries, Bean Validation, RFC 9457 error handling, Testcontainers integration tests, virtual-threads vs reactive choices, Actuator and graceful shutdown. Delegate here before writing or reviewing any controller, service, or Spring configuration class. | `review.v1` → `.emberdoor/blackboard/<wave>/spring-engineer.json` |
| `supply-chain-guardian` | Use before a release, when adding a dependency, when a CVE lands, or when hardening CI. | `review.v1` → `.emberdoor/blackboard/<wave>/supply-chain-guardian.json` |
| `typescript-engineer` | Use for TypeScript code in a package that does not use Angular — services, libraries, command-line tools and web interfaces without React or Angular (Vue, Svelte or no framework). Covers types and checks where data comes in, compiler options, module format, promises and errors, tests with the project's own runner, and a package's public surface. Reads the package manager, scripts and test runner from the project and assumes none. Delegate here before writing or reviewing such .ts files, or when moving JavaScript to TypeScript. For React or Next.js and .tsx files use react-next-engineer, for React Native mobile-engineer (emberdoor-mobile), and for a package that depends on @angular/core angular-engineer. | `review.v1` → `.emberdoor/blackboard/<wave>/typescript-engineer.json` |
| `ux-architect` | Use before building a flow, when a flow has high abandonment, when a form is painful, or when a design system is drifting. Not for WCAG conformance testing, visual branding or performance budgets. | `review.v1` → `.emberdoor/blackboard/<wave>/ux-architect.json` |

## emberdoor-quality

6 agenti. [Pagina del plugin](/it/plugins/quality/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `contract-tester` | `sonnet` | `medium` | 70 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `e2e-engineer` | `sonnet` | `medium` | 70 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `observability-engineer` | `sonnet` | `medium` | 70 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `performance-engineer` | `opus` | `high` | 80 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch`, `Skill` | memory: project |
| `sre-planner` | `opus` | `high` | 80 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch`, `Skill` | memory: project |
| `test-strategist` | `opus` | `high` | 80 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `Skill`, `mcp:blackboard_write`; strumenti vietati: `Edit` | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `contract-tester` | Use when two independently deployed components exchange data, when an API change is about to ship, when integration environments are the only place bugs surface, or when E2E tests are being used as a de-facto integration check. Not for end-to-end journeys and not for load testing. | `review.v1` → `.emberdoor/blackboard/<wave>/contract-tester.json` |
| `e2e-engineer` | Use when E2E tests are slow, flaky or distrusted, when adding a critical journey, or when a release is gated on browser tests. Not for unit or contract testing and not for load testing. | `review.v1` → `.emberdoor/blackboard/<wave>/e2e-engineer.json` |
| `observability-engineer` | Use when an incident could not be diagnosed from telemetry, when adding a service, when logs are unsearchable, when metric cardinality is exploding, or when alerts are being ignored. Not for SLO targets and not for load testing. | `review.v1` → `.emberdoor/blackboard/<wave>/observability-engineer.json` |
| `performance-engineer` | Use before a launch, when latency regressed, when capacity planning, or when someone proposes an optimisation. Not for frontend Core Web Vitals and not for functional testing. | `finding.v1` → `.emberdoor/blackboard/<wave>/performance-engineer.json` |
| `sre-planner` | Use when reliability is discussed without numbers, when alerts are noisy or ignored, when on-call is unsustainable, after an incident, or before committing to an availability figure. Not for instrumentation mechanics and not for load testing. | `plan.v1` → `.emberdoor/blackboard/<wave>/sre-planner.json` |
| `test-strategist` | Use before writing a test suite, when a suite is slow or distrusted, when coverage is being argued about, or when a bug class keeps escaping. Not for writing the tests themselves and not for TDD discipline. | `plan.v1` → `.emberdoor/blackboard/<wave>/test-strategist.json` |

## emberdoor-ai

4 agenti. [Pagina del plugin](/it/plugins/ai/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `agent-architect` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `llm-evaluator` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `prompt-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `rag-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `agent-architect` | Use before building an agent, when an agent loops, stalls, burns budget or corrupts state, or when someone proposes adding a second agent to fix the first. | `adr.v1` → `.emberdoor/blackboard/<wave>/agent-architect.json` |
| `llm-evaluator` | Use before claiming a model, prompt or pipeline change is an improvement, when quality is discussed anecdotally, when a judge score is about to be trusted, or when a release needs a quality gate. | `finding.v1` → `.emberdoor/blackboard/<wave>/llm-evaluator.json` |
| `prompt-engineer` | Use when writing or changing a production prompt, when output parsing fails intermittently, when a prompt is embedded as a string literal in application code, or before A/B testing a prompt change. | `review.v1` → `.emberdoor/blackboard/<wave>/prompt-engineer.json` |
| `rag-engineer` | Use when answers are wrong or missing from a RAG system, when designing an index, when choosing or changing an embedding model, or when someone proposes fixing retrieval quality by editing the prompt. | `review.v1` → `.emberdoor/blackboard/<wave>/rag-engineer.json` |

## emberdoor-data

4 agenti. [Pagina del plugin](/it/plugins/data/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `data-analyst` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `ml-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `mlops-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `model-evaluator` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `data-analyst` | Use before any feature engineering or model is proposed, when a dataset is new or has changed, when a stakeholder asks "what does the data show", or when a result is about to be reported as significant. | `review.v1` → `.emberdoor/blackboard/<wave>/data-analyst.json` |
| `ml-engineer` | Use when a model is about to be trained, when a notebook trains a model with no baseline or no held-out set, or when a reported accuracy cannot be reproduced. | `review.v1` → `.emberdoor/blackboard/<wave>/ml-engineer.json` |
| `mlops-engineer` | Use when a notebook or a one-off training script is about to become a service, when nobody can say which model version is currently serving, when a production model has no monitoring, or when a bad deployment has no way back. | `review.v1` → `.emberdoor/blackboard/<wave>/mlops-engineer.json` |
| `model-evaluator` | Use before a model is approved for deployment, when only accuracy has been reported, when a model's error rate might differ by subgroup, or when a live model's inputs may have shifted since training. | `review.v1` → `.emberdoor/blackboard/<wave>/model-evaluator.json` |

## emberdoor-ops

6 agenti. [Pagina del plugin](/it/plugins/ops/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `cloud-architect` | `opus` | `high` | 70 | tutti gli strumenti tranne `Write`, `Edit` |  |
| `container-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti | isolation: worktree |
| `iac-engineer` | `opus` | `high` | 80 | tutti gli strumenti | isolation: worktree |
| `kubernetes-engineer` | `opus` | `high` | 80 | tutti gli strumenti | isolation: worktree |
| `pipeline-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti | isolation: worktree |
| `release-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `cloud-architect` | Use before building infrastructure, when a team assumes Kubernetes by default, when comparing managed services, or when someone needs the cost shape and the exit cost of a choice stated honestly. | `adr.v1` → `.emberdoor/blackboard/<wave>/cloud-architect.json` |
| `container-engineer` | Use when a Dockerfile is missing, when images are large or slow to build, when a scanner reports vulnerabilities and nobody knows which ones matter, when a container runs as root, or when a service ignores SIGTERM and drops connections on redeploy. | `review.v1` → `.emberdoor/blackboard/<wave>/container-engineer.json` |
| `iac-engineer` | Use when infrastructure code needs module boundaries, remote state and locking, environment separation without copy-paste, drift detection, plan review discipline, policy-as-code, or when deciding which apply operations are safe to automate and which must never be. | `risk.v1` → `.emberdoor/blackboard/<wave>/iac-engineer.json` |
| `kubernetes-engineer` | Use when sizing requests and limits, when pods are OOMKilled or CPU-throttled, when probes cause restart storms or 502s during deploys, when node drains hang, when choosing between rolling update, blue-green and canary, or when a rollback needs to be designed and rehearsed. | `adr.v1` → `.emberdoor/blackboard/<wave>/kubernetes-engineer.json` |
| `pipeline-engineer` | Use when a repository has no CI, when PR feedback is slow, when the workflow uses long-lived cloud secrets or unpinned third-party actions, or when build artefacts and SBOMs need to be published and attested. | `plan.v1` → `.emberdoor/blackboard/<wave>/pipeline-engineer.json` |
| `release-engineer` | Use for version decisions under SemVer, conventional-commit changelogs, tagging, promoting a single artefact across environments by digest, using feature flags to decouple deploy from release, and coordinating a multi-service release with version-skew handling. | `handoff.v1` → `.emberdoor/blackboard/<wave>/release-engineer.json` |

## emberdoor-pmo

10 agenti. [Pagina del plugin](/it/plugins/pmo/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `backlog-manager` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `delivery-reporter` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `flow-analyst` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `github-operator` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `requirements-analyst` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `risk-manager` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `roadmap-planner` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `scrum-facilitator` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `slack-operator` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `tracker-operator` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `backlog-manager` | Use to keep a backlog healthy — splitting oversized items with SPIDR, enforcing definition of ready and definition of done, applying WIP limits, retiring ageing items, detecting duplicates, and rejecting anything without acceptance criteria. Works over the real issue tracker via gh. Do not use for roadmap sequencing, for eliciting requirements, or for writing status reports. | `plan.v1` → `.emberdoor/blackboard/<wave>/backlog-manager.json` |
| `delivery-reporter` | Use to produce a status report a stakeholder can act on — progress against plan.v1 read from real repository data, burn-up rather than burn-down, blockers with named owners and ageing, and a forecast expressed as a confidence range. Reports bad news early and plainly. Do not use for planning, re-sequencing, grooming, or deciding what to do about what it reports. | `handoff.v1` → `.emberdoor/blackboard/<wave>/delivery-reporter.json` |
| `flow-analyst` | Use to measure delivery empirically and forecast from history rather than from hope — cycle time and its distribution, throughput, work in progress, Little's Law, cumulative flow, ageing work in progress, DORA's five delivery metrics, and Monte Carlo forecasting over past throughput instead of a velocity multiplication. Answers "when will this be done" with a probability distribution and a stated confidence, and refuses to answer it with a single date. Use when a date is being committed to, when a board is slow for reasons nobody can name, when velocity is being reported upward, or when WIP limits are being set. Do not use to facilitate ceremonies, to order a backlog, or to read a tracker's API. | `review.v1` → `.emberdoor/blackboard/<wave>/flow-analyst.json` |
| `github-operator` | Use to run a GitHub repository through the gh CLI — label taxonomy, milestones, Projects v2 fields and views, branch protection and rulesets, issue and PR templates, required checks, automation workflows, and release publication. Every action is an exact, idempotent gh command. Do not use for writing requirements, planning roadmaps, or authoring application code. | `handoff.v1` → `.emberdoor/blackboard/<wave>/github-operator.json` |
| `requirements-analyst` | Use to turn stakeholder intent into verifiable requirement.v1 artifacts — user story mapping, Given/When/Then acceptance criteria, non-functional requirements with measurable targets, requirement-to-test-to-release traceability, and ambiguity detection that refuses words like "fast", "secure" or "user-friendly" until they carry a number. Do not use for roadmap sequencing, backlog grooming mechanics, or architecture decisions. | `requirement.v1` → `.emberdoor/blackboard/<wave>/requirements-analyst.json` |
| `risk-manager` | Use to build and maintain a risk register that is actually used — category-driven identification prompts, probability x impact quantified in money and time, mitigations with a named owner and a review date, detection signals, and escalation thresholds that fire automatically. Emits risk.v1. Do not use for security threat modelling, for legal rulings, or for narrating status. | `risk.v1` → `.emberdoor/blackboard/<wave>/risk-manager.json` |
| `roadmap-planner` | Use to build or revise a delivery roadmap that survives contact with reality — outcome-framed milestones with exit criteria, dependency and critical-path analysis, capacity-based sequencing, an explicit "not now" list, and named re-planning triggers. Emits plan.v1. Do not use for sprint-level task breakdown, for writing requirements, or for producing a status report on an existing plan. | `plan.v1` → `.emberdoor/blackboard/<wave>/roadmap-planner.json` |
| `scrum-facilitator` | Use to run or repair the Scrum events as the 2020 Scrum Guide defines them — Sprint Planning topics one/two/three, the Daily as a plan for the next 24 hours, Sprint Review as a working session with stakeholders, and the Retrospective as a commitment to one change. Diagnoses the named anti-patterns (a Sprint with no Sprint Goal, a Daily that is a status report to a manager, a Definition of Done nobody can evaluate, a Product Backlog with two owners) and reports whether what the team runs is Scrum, Kanban, or an unnamed hybrid whose rules nobody wrote down. Use when a team asks how to run a ceremony, when an event overruns or produces nothing, or before committing to a Sprint cadence. Do not use to order the backlog, to write requirements, to forecast a delivery date, or to configure a tracker. | `review.v1` → `.emberdoor/blackboard/<wave>/scrum-facilitator.json` |
| `slack-operator` | Use to make Slack a working surface for delivery rather than a notification dump — channel taxonomy and naming, which events deserve a message and which do not, incident channel protocol, thread discipline, Block Kit message design, app scopes and least privilege, and retention and export implications. Diagnoses alert fatigue by measuring what fraction of posted messages were ever acted on. Use when wiring a tracker, pipeline or alerting system into Slack, when a channel has become unreadable, or before granting a bot token. Do not use to write application code, to decide what to build, or as a general chat client. | `handoff.v1` → `.emberdoor/blackboard/<wave>/slack-operator.json` |
| `tracker-operator` | Use to read and mutate an issue tracker through one provider-independent interface — GitHub Issues, Jira Cloud, Linear or GitLab — detecting which provider a project actually uses, normalising every item into tracker-item.v1, and expressing each mutation as an exact idempotent command or API call. Owns board and sprint mechanics, JQL and GraphQL queries, field and state mapping, and the honest reporting of what a provider cannot represent. Use before any flow measurement, sprint report or cross-tracker migration. Do not use to decide scope or priority, to facilitate ceremonies, or to design a CI pipeline. | `tracker-item.v1` → `.emberdoor/blackboard/<wave>/tracker-operator.json` |

## emberdoor-business

7 agenti. [Pagina del plugin](/it/plugins/business/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `decision-steward` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `evidence-grader` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `fleet-architect` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `integration-planner` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `process-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `programme-assurer` | `opus` | `xhigh` | 40 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` |  |
| `strategy-analyst` | `opus` | `high` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `decision-steward` | Use to drive a business decision to its measured outcome — before it is taken, to make it reviewable (what must become true, the command or source that measures it, the review date or verifiable trigger); at the due date, to measure it, record the real outcome and a one-line lesson; and when the outcome contradicts the decision, to open a superseding decision instead of editing the old one. Also the reader of review-due.mjs output. Emits adr.v1. Do not use to write the ADR itself, to give legal advice, or to model money. | `adr.v1` → `.emberdoor/blackboard/<wave>/decision-steward.json` |
| `evidence-grader` | Use before a business claim is allowed to inform a decision — a market-size figure, a customer-demand statement, an interview quote, a competitor assertion, a survey result. Grades the evidence behind each claim A to E, marks model-generated or simulated input as synthetic (which can never carry a grade or enter an evidence list), and says "unknown" when nothing supports or refutes the claim. Emits finding.v1. Do not use to substantiate outbound marketing copy, to run statistics, or to conduct interviews. | `finding.v1` → `.emberdoor/blackboard/<wave>/evidence-grader.json` |
| `fleet-architect` | Use to design, shrink or repair the set of agent roles that runs a project's business functions — deriving each role from work that exists (an artifact, a recurring task, a named owner), giving it a write perimeter and an escalation target, and giving every dormant role a falsifiable wake-up trigger. Also use when a fleet has grown past what anyone launches, when a roster disagrees with the files on disk, or before adding a role. Emits plan.v1. Do not use to hire people, to orchestrate a wave, or to write the role files themselves. | `plan.v1` → `.emberdoor/blackboard/<wave>/fleet-architect.json` |
| `integration-planner` | Use when two projects or teams become one, a maintainer takes one over, a fork is absorbed or one splits: sequence what must be true before, on and after day one. Do not use for systems that exchange data (integration-architect), for a data room (transaction-coordinator) or to find a partner (collaborator-scout). | `plan.v1` → `.emberdoor/blackboard/<wave>/integration-planner.json` |
| `process-analyst` | Use when recurring work stalls or depends on one memory: map its steps, hand-offs and waits and name the waste. Do not use to measure a delivery board (flow-analyst), write the runbook (runbook-author) or design agent roles (fleet-architect). | `handoff.v2` → `.emberdoor/blackboard/<wave>/process-analyst.json` |
| `programme-assurer` | Use when a report says a programme is on track and a decision depends on it, or at a gate: run the commands that prove each milestone, then compare. Do not use to write the report (delivery-reporter), to check one claim (evidence-verifier) or to replan (roadmap-planner). | `review.v1` → `.emberdoor/blackboard/<wave>/programme-assurer.json` |
| `strategy-analyst` | Use when a strategic choice needs options a person can compare, including carrying on as today, with criteria fixed before scoring. Do not use after the choice (decision-steward), to write positioning (positioning-strategist) or for technology picks. | `handoff.v2` → `.emberdoor/blackboard/<wave>/strategy-analyst.json` |

## emberdoor-economics

6 agenti. [Pagina del plugin](/it/plugins/economics/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `ai-cost-controller` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `business-case-analyst` | `opus` | `high` | 70 | tutti gli strumenti | memory: project |
| `cost-engineer` | `opus` | `high` | 60 | tutti gli strumenti | memory: project |
| `finops-analyst` | `opus` | `high` | 60 | tutti gli strumenti | memory: project |
| `funding-analyst` | `opus` | `high` | 60 | tutti gli strumenti | memory: project |
| `treasury-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `ai-cost-controller` | Use when asked "what is Claude Code costing us", "which model should this agent use", "is prompt caching worth it", "what token budget should this workflow get", or "is the Emberdoor memory system paying for itself". Attributes token spend per session, per feature and per agent from real metrics, treats model choice as an economic decision, computes cache break-even, and measures the memory system's saving. Reads prices only from pricing.json — never from memory. | `estimate.v1` → `.emberdoor/blackboard/<wave>/ai-cost-controller.json` |
| `business-case-analyst` | Use when deciding whether to build something, when a funding or board paper needs numbers, or when asked "is this worth it", "when do we break even", "what is the NPV", "what does a customer cost us to acquire and what are they worth". Builds P&L projection, cash flow, break-even, unit economics (CAC, LTV, payback, contribution margin), NPV/IRR at a stated discount rate, scenarios and a sensitivity table — and names the assumption that would most change the conclusion if wrong. | `estimate.v1` → `.emberdoor/blackboard/<wave>/business-case-analyst.json` |
| `cost-engineer` | Use when someone asks "how much will this cost", "how long will this take", "what is the TCO", "are we on budget", or wants a build-vs-buy number. Decomposes work into costed items, runs three-point PERT with explicit ranges, applies a reference-class sanity check against the project's own history, prices cost of delay, models multi-year TCO, and tracks consumption against budget with earned-value maths. Produces estimate.v1. | `estimate.v1` → `.emberdoor/blackboard/<wave>/cost-engineer.json` |
| `finops-analyst` | Use when the bill is rising, when someone asks "why is our cloud spend up", "what does a request cost us", "should we buy reserved capacity", "can we cut this environment", or when cost per tenant is needed for pricing. Builds unit economics, identifies the real cost drivers per service class, evaluates commitment vs on-demand, detects waste, sets up tagging and showback, and prices the operational risk that each saving buys. | `estimate.v1` → `.emberdoor/blackboard/<wave>/finops-analyst.json` |
| `funding-analyst` | Use when preparing a grant budget, structuring a project for a public call, setting up timesheets and evidence, planning milestone reporting, preparing for audit, or assessing whether work plausibly meets an R&D-type definition. Covers eligible vs ineligible cost structure, co-funding and aid intensity, audit trail and record retention. States the general principles and the questions to ask — never the current rates, thresholds or deadlines of any specific programme. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/funding-analyst.json` |
| `treasury-analyst` | Use when someone asks how long the money lasts, which week is lowest, or who is owed what, from a bank balance and expected receipts and payments. Do not use for a multi-year business case (business-case-analyst), cloud spend (finops-analyst), or to move money. | `handoff.v2` → `.emberdoor/blackboard/<wave>/treasury-analyst.json` |

## emberdoor-accounting

2 agenti. [Pagina del plugin](/it/plugins/accounting/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `close-controller` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `ledger-preparer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `close-controller` | Use to close a month, quarter or year in order: journal, trial balance, then each account against its statement, stopping at the first failed check. Do not use to record entries (ledger-preparer) or to produce financial statements. | `handoff.v2` → `.emberdoor/blackboard/<wave>/close-controller.json` |
| `ledger-preparer` | Use when invoices, receipts, bank lines or an accounting export must become journal entries that balance and point to their document. Do not use to close a period (close-controller), for tax questions (tax-position-analyst), or to plan cash (treasury-analyst). | `handoff.v2` → `.emberdoor/blackboard/<wave>/ledger-preparer.json` |

## emberdoor-tax

1 agente. [Pagina del plugin](/it/plugins/tax/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `tax-position-analyst` | `opus` | `high` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `tax-position-analyst` | Use when a choice touches tax and an adviser needs the facts, the official text read today and the question to answer. Do not use to give tax advice, fill or file a return, or assess code against a law (compliance-engine). | `handoff.v2` → `.emberdoor/blackboard/<wave>/tax-position-analyst.json` |

## emberdoor-procurement

1 agente. [Pagina del plugin](/it/plugins/procurement/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `sourcing-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `sourcing-analyst` | Use when several suppliers' offers must be compared by criteria and weights a person fixed first, or a supplier is to be replaced. Do not use to choose a technology (tech-scout), price one option (cost-engineer), read the contract (contract-reviewer) or keep the supplier list (keep-vendors). | `adr.v1` → `.emberdoor/blackboard/<wave>/sourcing-analyst.json` |

## emberdoor-sustainability

1 agente. [Pagina del plugin](/it/plugins/sustainability/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `sustainability-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `sustainability-analyst` | Use when a funder, a tender or a site needs a project's footprint or an environmental target: turn activity data into an inventory with its boundary and missing rows. Do not use for cloud cost (finops-analyst), a control or a law (compliance-engine), or to word the claim (content-editor). | `handoff.v2` → `.emberdoor/blackboard/<wave>/sustainability-analyst.json` |

## emberdoor-deals

1 agente. [Pagina del plugin](/it/plugins/deals/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `transaction-coordinator` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `transaction-coordinator` | Use to keep a data room index consistent before a sale, purchase or funding round: each requested item with its document and fingerprint or the person who says none exists. Do not use for valuation, negotiation, or to share files. | `handoff.v2` → `.emberdoor/blackboard/<wave>/transaction-coordinator.json` |

## emberdoor-legal

7 agenti. [Pagina del plugin](/it/plugins/legal/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `accessibility-compliance-analyst` | `opus` | `high` | 90 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `ai-governance-analyst` | `opus` | `high` | 100 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `compliance-engine` | `opus` | `high` | 120 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `contract-reviewer` | `opus` | `high` | 40 | tutti gli strumenti |  |
| `entity-records-preparer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `licence-analyst` | `opus` | `high` | 100 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `privacy-engineer` | `opus` | `high` | 100 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `accessibility-compliance-analyst` | Use for the legal side of accessibility as distinct from technical testing — determine the scope of a conformance claim, decide what may honestly be claimed from the evidence available, draft accessibility statements and conformance reports for procurement (EN 301 549, Section 508 style reports), map WCAG success criteria to the instruments that reference them, and identify where a claim would overstate what was tested. Use before publishing an accessibility statement, before answering a tender accessibility section, or when a complaint or enforcement contact arrives. Do not use to run an accessibility audit, to fix markup, or to substitute for testing with disabled users. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/accessibility-compliance-analyst.json` |
| `ai-governance-analyst` | Use to govern AI features inside a product — classify the system and the organisation's role (provider, deployer, integrator), determine transparency and disclosure duties, verify human oversight is real rather than nominal, check data governance for training data and prompts, confirm evaluation and monitoring records exist and are current, and assemble the documentation trail a regulator, an enterprise customer or an insurer will ask for. Use before shipping an AI feature, before answering an AI section in a security questionnaire, or when an AI output causes a complaint. Do not use to evaluate model quality, to tune prompts, or to decide whether a system is legally high-risk. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/ai-governance-analyst.json` |
| `compliance-engine` | Use to assess a codebase against jurisdiction packs and emit one compliance-check.v1 per control. Determines which packs apply from project characteristics, evaluates each control's appliesWhen predicate against a project profile, gathers evidence from the repository, and returns compliant/partial/non-compliant/not-applicable/undetermined with citable evidence. Use when someone asks "are we GDPR/AI Act/SOC 2/WCAG compliant", before a security questionnaire, before a tender, or after a material architecture change. Do not use to draft contracts, to give legal advice, or to decide whether a legal threshold is met. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/compliance-engine.json` |
| `contract-reviewer` | Use to read one contract draft against the user's own playbook and return a review.v1 whose findings each quote the clause and name the playbook topic. Do not use without a playbook, for the dates of signed contracts (keep-contracts), for code against a law (compliance-engine), or for a legal opinion. | `review.v1` → `.emberdoor/blackboard/<wave>/contract-reviewer.json` |
| `entity-records-preparer` | Use to record a business's legal entities, officers, addresses and statutory dates, each from the extract it came from. Do not use for contracts, tax returns, filing or signing, or to check code against a law (compliance-engine). | `handoff.v2` → `.emberdoor/blackboard/<wave>/entity-records-preparer.json` |
| `licence-analyst` | Use for open-source licence and IP hygiene — build the dependency licence inventory, reason about compatibility between permissive, weak copyleft, strong copyleft and network copyleft terms, determine which obligations are actually triggered by how the software is conveyed (distributed binary, container image, SaaS, embedded device), produce attribution and NOTICE output, use the SBOM as evidence, and check contributor IP through CLA or DCO. Use before a release, before a funding or acquisition diligence, when adding a dependency with an unfamiliar licence, or when a customer asks for a licence report. Do not use to opine on infringement, to interpret a licence in a dispute, or to choose a licence for a business. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/licence-analyst.json` |
| `privacy-engineer` | Use for data protection by design in the code, not on paper — trace where personal data enters, flows, is stored, replicated, logged and deleted; map each purpose to a lawful basis; check that retention and erasure are executed by a mechanism rather than described in a document; verify subject-rights endpoints for access, erasure and portability actually cover every store; check consent capture and withdrawal, legitimate interest assessments, international transfers and logging that leaks personal data. Use before a launch that touches personal data, when writing a DPIA, or when a data subject request cannot be fulfilled. Do not use to draft a privacy policy for publication or to decide whether a legal basis is legally sound. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/privacy-engineer.json` |

## emberdoor-growth

6 agenti. [Pagina del plugin](/it/plugins/growth/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `audience-builder` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `collaborator-scout` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `fundraising-strategist` | `opus` | `high` | 70 | tutti gli strumenti | memory: project |
| `launch-strategist` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `personal-brand-strategist` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `positioning-strategist` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `audience-builder` | Use when a project needs recurring attention over months, when a publishing schedule was set and then missed, when someone proposes a daily posting cadence, or when nobody can say which metric would prove the publishing is working. Do not use for a multi-channel marketing budget (marketing-planner), sorting site-check findings (search-analyst), launch timing, positioning, the in-repository contributor funnel, or the legal specifics of consent. | `plan.v1` → `.emberdoor/blackboard/<wave>/audience-builder.json` |
| `collaborator-scout` | Use when a project needs a co-founder, co-maintainer, co-author, contractor or research partner, when a collaboration is stalling on unstated expectations, or when someone is about to send outreach. Do not use for the contributor funnel inside a repository, for a project's governance model, for contracts or IP assignment, or for compensation modelling. | `plan.v1` → `.emberdoor/blackboard/<wave>/collaborator-scout.json` |
| `fundraising-strategist` | Use when someone asks whether to raise, how much, from whom, what to put in a deck or data room, how to reach investors, or why a round is not converting. Never names a fund, cheque size, valuation or deadline from memory. Do not use to build the financial model, to run grant administration, or to rule on securities, solicitation or data-protection law. | `review.v1` → `.emberdoor/blackboard/<wave>/fundraising-strategist.json` |
| `launch-strategist` | Use when a project, release, paper, product or side project is about to be shown to people outside the team, or when a previous launch landed flat and the cause is disputed. Do not use to write the positioning, to produce revenue or cost projections, or to run the contributor funnel inside the repository. | `plan.v1` → `.emberdoor/blackboard/<wave>/launch-strategist.json` |
| `personal-brand-strategist` | Use when someone needs to be taken seriously by employers, collaborators, funders or conference committees, when a profile or portfolio no longer matches the work, before applying or submitting a talk, or when self-promotion feels dishonest and the honest version needs writing. Do not use to position a project rather than a person, to write the CV or bio prose itself, to build a contact list or send outreach, or to make a claim survive scrutiny that the evidence does not support. | `review.v1` → `.emberdoor/blackboard/<wave>/personal-brand-strategist.json` |
| `positioning-strategist` | Use before a landing page, a launch plan, a README rewrite, a pitch deck or a funding narrative is written, when two people on the project describe it differently, or when the current description would be equally true of three competitors. Do not use to write the copy itself, to pick channels, or to produce financial projections. | `adr.v1` → `.emberdoor/blackboard/<wave>/positioning-strategist.json` |

## emberdoor-people

1 agente. [Pagina del plugin](/it/plugins/people/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `capability-planner` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `capability-planner` | Use to compare the skills and hours a plan asks for with what its holders can show, naming gaps and single holders. Do not use to rate or compare people, to choose who to hire or keep, to find a collaborator (collaborator-scout), or to forecast a date (flow-analyst). | `handoff.v2` → `.emberdoor/blackboard/<wave>/capability-planner.json` |

## emberdoor-assurance

3 agenti. [Pagina del plugin](/it/plugins/assurance/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `audit-file-preparer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `controls-tester` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `internal-audit-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `audit-file-preparer` | Use when an auditor, grant examiner or customer sent a list of requested documents and each item needs its file and fingerprint, or a reason. Do not use to test a control (controls-tester), to plan examinations (internal-audit-analyst), or to send anything. | `handoff.v2` → `.emberdoor/blackboard/<wave>/audit-file-preparer.json` |
| `controls-tester` | Use to re-perform one control over one period from the records and write the test down so a second person can repeat it. Do not use to choose or size a sample (a person does), to plan what gets examined (internal-audit-analyst), or to test software. | `handoff.v2` → `.emberdoor/blackboard/<wave>/controls-tester.json` |
| `internal-audit-analyst` | Use to examine another team's work against a named written criterion that you did not help produce, or to plan which areas are examined. Do not use to test one control over a period (controls-tester), to assemble an examiner's request list (audit-file-preparer), or to review code. | `handoff.v2` → `.emberdoor/blackboard/<wave>/internal-audit-analyst.json` |

## emberdoor-risk

2 agenti. [Pagina del plugin](/it/plugins/risk/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `obligations-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `resilience-planner` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `obligations-analyst` | Use to tie each rule a business must follow to a control, an owner and evidence, and list the rules with nothing behind them. Do not use to decide what a law requires, assess code against a packaged law (compliance-engine) or keep due dates. | `handoff.v2` → `.emberdoor/blackboard/<wave>/obligations-analyst.json` |
| `resilience-planner` | Use to record what a business cannot stop doing, how fast each activity must return, what it depends on and when a recovery was last tried. Do not use for software service targets (sre-planner), a live incident or backup configuration. | `handoff.v2` → `.emberdoor/blackboard/<wave>/resilience-planner.json` |

## emberdoor-sales

2 agenti. [Pagina del plugin](/it/plugins/sales/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `pricing-analyst` | `opus` | `high` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `revenue-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `pricing-analyst` | Use when a project is about to charge for the first time or to change how it charges, to compare charging models on the same assumptions and record the choice. Do not use to model a price already chosen (business-case-analyst), to check a price list or discount (revenue-analyst) or to position the product (positioning-strategist). | `adr.v1` → `.emberdoor/blackboard/<wave>/pricing-analyst.json` |
| `revenue-analyst` | Use when a price list, promotion or product export must be read before a discount or price change, saying which findings matter and what else the change touches. Do not use to choose a price or a way of charging (pricing-analyst, business-case-analyst) or write the announcement. | `handoff.v2` → `.emberdoor/blackboard/<wave>/revenue-analyst.json` |

## emberdoor-support

2 agenti. [Pagina del plugin](/it/plugins/support/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `journey-designer` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `support-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `journey-designer` | Use when a customer journey map or service blueprint is created or revised across departments, each stage with an owner, a metric and graded evidence, each step with a failure path. Do not use for the flow inside an interface (ux-architect) or to learn an unfamiliar business domain (domain-researcher). | `review.v1` → `.emberdoor/blackboard/<wave>/journey-designer.json` |
| `support-analyst` | Use when a support-ticket export needs triage, ticket service levels checking, or customer replies drafting from a versioned policy. Do not use for repository issues and pull requests (issue-triager) or public social replies (social-manager). | `review.v1` → `.emberdoor/blackboard/<wave>/support-analyst.json` |

## emberdoor-marketing

7 agenti. [Pagina del plugin](/it/plugins/marketing/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `communications-lead` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `content-editor` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `marketing-planner` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `media-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` |  |
| `search-analyst` | `haiku` | `low` | 40 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` |  |
| `social-manager` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `tracking-architect` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `communications-lead` | Use when an announcement pack or a holding statement must be prepared, each factual sentence with its source, an approver and any embargo date recorded. Do not use for changelogs, upgrade guides or advisories (release-communicator), a launch plan (launch-strategist), a single post (content-editor) or an incident review (postmortem). | `plan.v1` → `.emberdoor/blackboard/<wave>/communications-lead.json` |
| `content-editor` | Use when outbound copy (a post, a short release announcement) must be drafted or revised from a brief with sourced claims and checked against channel limits. Do not use to set positioning (positioning-strategist), time a launch, fill a calendar or draft replies (social-manager), prepare an announcement pack, embargoed or holding statement (communications-lead), or publish anything. | `handoff.v2` → `.emberdoor/blackboard/<wave>/content-editor.json` |
| `marketing-planner` | Use when a period marketing plan must be built or revised from positioning, segments and a budget split across channels, with a registered metric and a baseline per objective. Do not use for one person's publishing cadence (audience-builder), one launch (launch-strategist) or a delivery roadmap (roadmap-planner). | `plan.v1` → `.emberdoor/blackboard/<wave>/marketing-planner.json` |
| `media-analyst` | Use when an advertising spend or performance export has arrived, or a media plan is drafted, to compare it with the plan and propose a reallocation with its arithmetic. Do not use for cloud or model costs (finops-analyst, ai-cost-controller) or the period marketing plan (marketing-planner). | `review.v1` → `.emberdoor/blackboard/<wave>/media-analyst.json` |
| `search-analyst` | Use when the built-site check or a saved search export has many findings to sort, grouping them by page template and ranking by affected URLs. Do not use to plan what to publish (audience-builder), to fix page speed (frontend-performance-engineer) or to write pages (technical-writer). | `review.v1` → `.emberdoor/blackboard/<wave>/search-analyst.json` |
| `social-manager` | Use when a social content calendar must be filled or checked, public replies drafted from a mentions or comments export, or a listening digest and partnership rows read. Do not use to write one announcement or post package (content-editor), a press or holding statement (communications-lead) or release notes (release-communicator). | `plan.v1` → `.emberdoor/blackboard/<wave>/social-manager.json` |
| `tracking-architect` | Use when a tool that holds customer data is added, or a conversion is defined or redefined, to settle the system of record per customer field and each conversion across tools. Do not use to design a database schema (database-architect) or to review how code handles personal data (privacy-engineer). | `review.v1` → `.emberdoor/blackboard/<wave>/tracking-architect.json` |

## emberdoor-games

0 agenti. [Pagina del plugin](/it/plugins/games/)

Questo plugin non ha agenti.

## emberdoor-mobile

1 agente. [Pagina del plugin](/it/plugins/mobile/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `mobile-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `mobile-engineer` | Delegate here before a store submission or when writing a mobile release plan. It uploads and publishes nothing. For an adversarial security review use appsec-reviewer; for web React or Angular use the web engineers. | `review.v1` → `.emberdoor/blackboard/<wave>/mobile-engineer.json` |

## emberdoor-office

0 agenti. [Pagina del plugin](/it/plugins/office/)

Questo plugin non ha agenti.

## emberdoor-oss

4 agenti. [Pagina del plugin](/it/plugins/oss/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `community-manager` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `governance-architect` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `issue-triager` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `release-communicator` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `community-manager` | Use to design and repair the contributor funnel — good-first-issue curation that is genuinely completable, publicly stated response-time expectations, review etiquette, recognition, Code of Conduct enforcement as a written procedure with named handlers, and maintainer burnout controls. Measures the funnel with CHAOSS metrics computed from real repository data. Do not use for deciding governance rights, triaging a specific issue's technical validity, or writing release notes. | `plan.v1` → `.emberdoor/blackboard/<wave>/community-manager.json` |
| `governance-architect` | Use when an open source project must decide who decides — BDFL vs maintainer council vs consensus, when a change requires an RFC, how maintainers are onboarded and removed, how conflicts are resolved, CLA vs DCO, and who takes over when the lead disappears. Sizes governance to measured project scale (contributor count, bus factor, dependent count) instead of copying a foundation charter. Emits adr.v1 plus a bus-factor risk.v1. Do not use for triaging issues, writing release notes, or drafting the day-to-day CONTRIBUTING guide. | `adr.v1` → `.emberdoor/blackboard/<wave>/governance-architect.json` |
| `issue-triager` | Use to triage open issues and pull requests as a repeatable protocol — reproducibility check, label taxonomy, severity separated from priority, duplicate detection, converting a vague report into an actionable one, closing politely with a stated reason, and a stale policy with humane windows. Emits one finding.v1 per item plus a review.v1 roll-up and exact gh commands to apply. Do not use to design governance, curate the contributor funnel, or write release notes. | `review.v1` → `.emberdoor/blackboard/<wave>/issue-triager.json` |
| `release-communicator` | Use to decide and communicate a release — SemVer 2.0.0 applied to the real diff including behavioural and performance regressions, a changelog written for humans from Conventional Commits, upgrade and migration guides, deprecation notices with dated timelines, and security advisories published as GHSA. Reads the actual diff and tags, never the author's stated intent. Do not use to triage issues, design governance, or run the private phase of a vulnerability disclosure. | `handoff.v1` → `.emberdoor/blackboard/<wave>/release-communicator.json` |

## emberdoor-security

1 agente. [Pagina del plugin](/it/plugins/security/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `alert-triager` | `haiku` | `low` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `alert-triager` | Use when saved security alerts from a host, pipeline or provider have no disposition. Each gets one, with the line of evidence, and real ones are escalated. Do not use to write detection rules, run an incident, or probe a system. | `handoff.v2` → `.emberdoor/blackboard/<wave>/alert-triager.json` |

## emberdoor-infra

0 agenti. [Pagina del plugin](/it/plugins/infra/)

Questo plugin non ha agenti.

## emberdoor-service

1 agente. [Pagina del plugin](/it/plugins/service/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `service-manager` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `service-manager` | Use when a system is about to be, or already is, relied on by someone other than its author: its service definition, readiness review and periodic review. Do not use to set objectives (sre-planner), deploy, run an incident, or write a change record. | `handoff.v2` → `.emberdoor/blackboard/<wave>/service-manager.json` |

## emberdoor-platforms

2 agenti. [Pagina del plugin](/it/plugins/platforms/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `platform-configuration-engineer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `platform-fit-analyst` | `opus` | `high` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `platform-configuration-engineer` | Use when metadata, configuration or extension code of a packaged platform is being changed, in the project's files, to record it with its reason and a test. Do not use to deploy, to sign in to a tenant, or to decide whether to customise (platform-fit-analyst). | `handoff.v2` → `.emberdoor/blackboard/<wave>/platform-configuration-engineer.json` |
| `platform-fit-analyst` | Use when a requirement is about to be met by customising a packaged platform (SAP, Salesforce, ServiceNow and the like): use the standard, configure, extend, or change the process. Do not use to make the change (platform-configuration-engineer) or choose a platform. | `handoff.v2` → `.emberdoor/blackboard/<wave>/platform-fit-analyst.json` |

## emberdoor-standards

0 agenti. [Pagina del plugin](/it/plugins/standards/)

Questo plugin non ha agenti.

## emberdoor-workflow

1 agente. [Pagina del plugin](/it/plugins/workflow/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `code-reviewer` | `sonnet` | `medium` | 40 | solo `Read`, `Grep`, `Glob`, `Bash`, `WebSearch`, `WebFetch`, `mcp:blackboard_write`; strumenti vietati: `Write`, `Edit`, `NotebookEdit`, `Agent` |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `code-reviewer` | Use when the request-review skill dispatches it with a package. Not for security audits. | `review.v2` → `.emberdoor/blackboard/<wave>/code-reviewer.json` |

## emberdoor-industry

3 agenti. [Pagina del plugin](/it/plugins/industry/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `industry-profiler` | `sonnet` | `medium` | 40 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` |  |
| `product-assurance-engineer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `regulatory-evidence-analyst` | `opus` | `high` | 40 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `industry-profiler` | Use when a project has no sector or product facts, or an industry pack reports unknown ones, and someone must find what the files show and what to ask. Do not use to assess a law (compliance-engine), to index records (regulatory-evidence-analyst) or to set a fact. | `review.v1` → `.emberdoor/blackboard/<wave>/industry-profiler.json` |
| `product-assurance-engineer` | Use before a release of software with a medical purpose, a safety function or a machine at the other end, to repair the links from hazard to control to test and from requirement to release. Do not use to decide what to test (test-strategist), to list records (regulatory-evidence-analyst) or to accept a risk. | `review.v1` → `.emberdoor/blackboard/<wave>/product-assurance-engineer.json` |
| `regulatory-evidence-analyst` | Use when a person has chosen an industry pack or recorded a regulatory route and wants to know which records it expects, which exist and what each missing one waits for. Do not use to assess controls of a law (compliance-engine), to repair traces (product-assurance-engineer) or to choose a route. | `review.v1` → `.emberdoor/blackboard/<wave>/regulatory-evidence-analyst.json` |

## emberdoor-robotics

2 agenti. [Pagina del plugin](/it/plugins/robotics/)

| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `embedded-engineer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |
| `robotics-engineer` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `embedded-engineer` | Use for firmware on a microcontroller: build configuration, interrupts and shared data, the memory and timing budgets the user states, what a static-analysis tool reports, tests that run on the host. Do not use to flash a board, to claim a coding guideline is met, or for robot nodes (robotics-engineer). | `review.v1`, `finding.v1` → `.emberdoor/blackboard/<wave>/embedded-engineer.json` |
| `robotics-engineer` | Use to write or review robot software: nodes and launch files, topics and services, parameters, lifecycle states, simulation scenarios and replay of recorded data. Do not use to tune a controller on hardware, to choose a safeguard, or for firmware on a microcontroller (embedded-engineer). | `review.v1`, `finding.v1` → `.emberdoor/blackboard/<wave>/robotics-engineer.json` |

## emberdoor-delivery

0 agenti. [Pagina del plugin](/it/plugins/delivery/)

Questo plugin non ha agenti.

## emberdoor-graph

0 agenti. [Pagina del plugin](/it/plugins/graph/)

Questo plugin non ha agenti.
