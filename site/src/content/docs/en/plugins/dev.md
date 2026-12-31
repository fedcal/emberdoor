---
title: emberdoor-dev
description: Architecture, domain modelling, protocols, data, security, identity, UX and accessibility, Angular, TypeScript, Spring Boot and Python.
sidebar:
  order: 3
last_reviewed: "2026-12-25"
---

`emberdoor-dev` is for engineers who make or review design decisions and then implement them: component boundaries, API contracts, schema changes, authentication, threat models, and Angular, TypeScript, Spring Boot and Python code. It ships 22 agents and 27 skills. Its implementation agents cover Angular, TypeScript without Angular, Spring Boot 3, FastAPI and general Python, and its database work assumes PostgreSQL. The architecture, security, identity and API agents, the palette and the visual styles carry no stack assumption.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-dev@emberdoor
/plugin enable emberdoor-dev@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- A site or page is about to be built, and nobody has written down what is different about this business or which fonts it may use ([how-to](/en/how-to/give-a-site-a-direction/)).
- A page is about to be called done and nobody has opened it on a phone: broken layout is measured and one picture per width is saved ([how-to](/en/how-to/check-a-page/)).
- A product has a brand colour and needs the rest: text, buttons and every alert, in light, dark and high contrast, measured for contrast and for people who see colour differently ([how-to](/en/how-to/choose-a-palette/)).
- A decision is expensive to reverse (boundaries, consistency model, topology, build or buy) and needs an `adr.v1` with two real options, not a preference.
- You are about to write a controller, entity, Angular component or migration and want the codebase's existing conventions detected first (standalone vs NgModule, signals vs decorators, Flyway vs Liquibase).
- A change touches authentication, authorisation, file upload, outbound requests or secrets, and needs a threat model or a verified security review before merge.

## Choose the agent

Each rule below separates an agent from its closest neighbour.

| If the question is… | Use | Not |
|---|---|---|
| a boundary, consistency or build-vs-buy decision | `solution-architect` | `integration-architect` (two systems exchanging data across a team or vendor boundary: sync vs async, outbox, saga) |
| which wire protocol or transport/auth mechanic | `protocol-engineer` | `solution-architect` (it does not pick HTTP/2 vs gRPC vs Kafka) |
| business contexts, aggregates, ubiquitous language | `domain-modeler` (emits `requirement.v1`) | `database-architect` (tables, indexes) |
| a new table or index, PostgreSQL | `database-architect` | `migration-engineer` (the `ALTER TABLE` against a live database), `persistence-engineer` (JPA N+1, fetch strategy) |
| a change another team's code can observe | `service-versioning-engineer` | `spring-engineer` |
| Spring controllers, services, transactions | `spring-engineer` | `persistence-engineer` for entity mapping |
| FastAPI routers, Pydantic schemas, async sessions | `fastapi-engineer` | `python-engineer` (any Python that is not a FastAPI service) |
| TypeScript in a service, library, command-line tool or web interface without Angular | `typescript-engineer` | `angular-engineer` (any package whose `package.json` lists `@angular/core`, plain `.ts` files included) |
| trust boundaries and STRIDE on a design | `security-architect` (`risk.v1`) | `appsec-reviewer` (a diff or module, `review.v1`; no `Edit` tool, it reports and does not patch) |
| login flows, token lifetimes, RBAC vs ABAC | `identity-engineer` | `security-architect` |
| dependencies, SBOM, CVEs, CI secrets | `supply-chain-guardian` (no `Edit` tool) | `appsec-reviewer` |
| task flows, forms, error recovery | `ux-architect` | `accessibility-engineer` (WCAG 2.2 AA, focus, ARIA) |
| Core Web Vitals and bundle budgets | `frontend-performance-engineer` | `angular-engineer` (component code) |

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `accessibility-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `angular-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `appsec-reviewer` | `opus` | `high` | 80 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `TodoWrite`, `Skill`, `mcp:blackboard_write`; disallowed tools: `Edit`, `NotebookEdit` | memory: project |
| `database-architect` | `opus` | `high` | 100 | all tools | memory: project |
| `domain-modeler` | `opus` | `high` | 80 | all tools | memory: project |
| `fastapi-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `frontend-performance-engineer` | `sonnet` | `medium` | 70 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `identity-engineer` | `opus` | `high` | 80 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `TodoWrite` | memory: project |
| `integration-architect` | `opus` | `high` | 80 | all tools | memory: project |
| `landscape-architect` | `opus` | `high` | 40 | all tools |  |
| `migration-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `persistence-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `protocol-engineer` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `python-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `react-next-engineer` | `sonnet` | `medium` | 70 | all tools | memory: project |
| `security-architect` | `opus` | `high` | 80 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `TodoWrite` | memory: project |
| `service-versioning-engineer` | `opus` | `high` | 100 | all tools | memory: project |
| `solution-architect` | `opus` | `high` | 80 | all tools | memory: project |
| `spring-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `supply-chain-guardian` | `sonnet` | `medium` | 60 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `TodoWrite`, `Skill`; disallowed tools: `Edit`, `NotebookEdit` | memory: project |
| `typescript-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `ux-architect` | `opus` | `high` | 80 | all tools | memory: project |

| Agent | Use it when | Writes |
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
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `angular-component` | `/emberdoor-dev:angular-component <ComponentName> [--path src/app/<feature>] [--kind presentational\|container] [--dry-run]` | `/emberdoor-dev:angular-component OrderCard --path src/app/orders --kind presentational` |
| `api-deprecation` | `/emberdoor-dev:api-deprecation <endpoint \| field \| version> [--phase mark\|announce\|measure\|sunset\|remove]` | `/emberdoor-dev:api-deprecation "GET /v1/orders" --phase announce` |
| `apply-visual-style` | `/emberdoor-dev:apply-visual-style [style \| styles.css]` | `/emberdoor-dev:apply-visual-style glassmorphism` |
| `audit-accessibility` | `/emberdoor-dev:audit-accessibility <url-or-route> [--pages routes.txt] [--level AA] [--out .emberdoor/blackboard/<wave>]` | `/emberdoor-dev:audit-accessibility /checkout --level AA` |
| `check-rendered-page` | `/emberdoor-dev:check-rendered-page <url \| built.html> [--root dist]` | `/emberdoor-dev:check-rendered-page dist/index.html --root dist` |
| `choose-pattern` | `/emberdoor-dev:choose-pattern [the problem, or the pattern someone proposed]` | `/emberdoor-dev:choose-pattern "every new carrier means editing one 300-line function"` |
| `decompose-service` | `/emberdoor-dev:decompose-service <candidate-module> [--since 12.months]` | `/emberdoor-dev:decompose-service src/billing --since 12.months` |
| `design-api-contract` | `/emberdoor-dev:design-api-contract [http\|async] <service-name> [--from contracts/<file>]` | `/emberdoor-dev:design-api-contract http orders-service --from contracts/orders.yaml` |
| `design-controls` | `/emberdoor-dev:design-controls [built page, build folder or URL] [--main '<selector>']` | `/emberdoor-dev:design-controls dist/invoice/index.html` |
| `design-direction` | `/emberdoor-dev:design-direction [what the site is for \| --check direction.md \| --refine page]` | `/emberdoor-dev:design-direction "a site for a bakery that takes orders by phone"` |
| `design-mobile-first` | `/emberdoor-dev:design-mobile-first [source folder] [--page <url \| built.html>]` | `/emberdoor-dev:design-mobile-first src/app/checkout` |
| `design-palette` | `/emberdoor-dev:design-palette [colour \| logo.svg \| brief.md \| folder] [--check tokens.css]` | `/emberdoor-dev:design-palette --seed '#0b5fff'` |
| `design-tokens` | `/emberdoor-dev:design-tokens [--audit \| --establish \| --refactor] [--themes light,dark,hc] [--src src/]` | `/emberdoor-dev:design-tokens --audit --themes light,dark --src src/` |
| `design-typography` | `/emberdoor-dev:design-typography [--check styles.css] [--manifest type.manifest.json]` | `/emberdoor-dev:design-typography --check src/styles` |
| `evolve-schema` | `/emberdoor-dev:evolve-schema <contract-file> [--change "<what you want to change>"]` | `/emberdoor-dev:evolve-schema contracts/orders.yaml --change "add an optional currency field to Order"` |
| `find-existing-code` | `/emberdoor-dev:find-existing-code [what the code should do \| --copies]` | `/emberdoor-dev:find-existing-code format a date for display` |
| `harden-headers` | `/emberdoor-dev:harden-headers <app path or URL> [--audit] [--rollout]` | `/emberdoor-dev:harden-headers https://staging.example.com --audit` |
| `keep-technology-registers` | `/emberdoor-dev:keep-technology-registers` (no arguments) | `/emberdoor-dev:keep-technology-registers` |
| `optimise-query` | `/emberdoor-dev:optimise-query <endpoint \| query file \| test name> [--target-ms <n>]` | `/emberdoor-dev:optimise-query GET /orders --target-ms 200` |
| `python-service` | `/emberdoor-dev:python-service [service-name] [--review]` | `/emberdoor-dev:python-service invoice-api --review` |
| `secret-hygiene` | `/emberdoor-dev:secret-hygiene <repo path> [--scan-history] [--incident]` | `/emberdoor-dev:secret-hygiene . --scan-history` |
| `security-review` | `/emberdoor-dev:security-review <path\|--diff> [--base origin/main] [--wave w4] [--asvs 1\|2\|3]` | `/emberdoor-dev:security-review --diff --base origin/main --wave w4` |
| `spring-endpoint` | `/emberdoor-dev:spring-endpoint <HTTP method> <path> [--module <name>]` | `/emberdoor-dev:spring-endpoint POST /orders --module orders` |
| `threat-model` | `/emberdoor-dev:threat-model <path> [--wave w1] [--scope <module>] [--crown-jewel <asset>]` | `/emberdoor-dev:threat-model src/payments --wave w1 --crown-jewel card-tokens` |
| `ux-review` | `/emberdoor-dev:ux-review <flow-name> [--routes /checkout,/checkout/payment] [--persona first-time\|expert] [--out .emberdoor/blackboard/<wave>]` | `/emberdoor-dev:ux-review checkout --routes /checkout,/checkout/payment --persona first-time` |
| `write-adr` | `/emberdoor-dev:write-adr "<decision title>" [--supersedes NNNN] [--status proposed\|accepted]` | `/emberdoor-dev:write-adr "Use UUIDv7 for primary keys" --status proposed` |
| `write-migration` | `/emberdoor-dev:write-migration <change description> [--table <name>] [--phase expand\|migrate\|contract]` | `/emberdoor-dev:write-migration "add orders.currency" --table orders --phase expand` |

| Skill | Use it when | Input → output |
|---|---|---|
| `angular-component` | Use whenever creating a new Angular component, or when a component must be brought in line with house style. It detects; it never assumes. | component name + target path -> component, spec, optional story, matching project conventions |
| `api-deprecation` | Use when an endpoint, field, parameter, status code or whole API version must be withdrawn. | adr.v1 -> plan.v1 + headers + telemetry |
| `apply-visual-style` | Use when someone asks for frosted glass, blur, card shadows or a dark-first look by name, or when text on a translucent surface is hard to read. | product, audience and devices -> chosen style -> tokens + CSS + check result |
| `audit-accessibility` | Use before shipping UI, for a conformance evidence pack, or when an audit must be reproducible by someone else. | route list -> review.v1 with WCAG 2.2 SC-mapped findings |
| `check-rendered-page` | Use before a page is called done, when someone says it looks wrong on their phone, or asks to check the page on mobile. Takes a URL or a built HTML file from any stack. Installs nothing. Not a usability, accessibility or performance review. | URL or built file -> measured findings + one picture per width + what was seen in them |
| `choose-pattern` | Use when deciding which design pattern fits, how to organise a module, how to stop a growing if/else or switch, whether to add an interface, a repository or a state machine, or when a review finds an abstraction with one implementation. | a design problem inside one program -> forces + options + choice (or none) -> one line or adr.v1 |
| `decompose-service` | Use before any "let's make it a microservice" conversation. | codebase + git history -> review.v1 + adr.v1 (+ plan.v1 if splitting) |
| `design-api-contract` | Use before writing any handler, client or producer. Not for internal module interfaces or database schemas. | requirement.v1 -> contracts/**/*.yaml + review.v1 |
| `design-controls` | Use when writing or changing a form, a dropdown, a menu, a button or a message, when choosing between a select and a combobox, when a delete needs a confirmation or an undo, or when an interface feels unfinished. | a component to write, or a built page -> controls that obey the rules + check report |
| `design-direction` | Use when a new site, landing page or redesign is about to start, when someone asks for "something modern" or "a fresh look", or when a page looks generic, made by AI or like every other site. | request, brief or existing page -> approved direction record + check result |
| `design-mobile-first` | Use when someone asks for a mobile-first or responsive layout, asks what comes first on a phone, or wants touch targets and reflow measured. Any stack; installs nothing. | page and its visitors -> order of content with reasons + findings in the source + target size and reflow measured |
| `design-palette` | Use when a product has a logo and no palette, when alert or status colours must be chosen, when dark mode needs its own colours, when someone asks whether red and green can be told apart, when a logo needs versions for dark or one-colour use, when a chart needs series colours, or when "paid" is green on one page and blue on another. | seed colour, logo, brief or existing code -> options -> chosen palette (CSS, JSON, manifest) + check report |
| `design-tokens` | Use when colours and spacing are hard-coded, when dark mode is being added, when a design system is drifting, or when a rebrand must not become a find-and-replace. | stylesheets -> token layer + theme files + contrast report |
| `design-typography` | Use when fonts must be chosen or paired, when text is tiring to read or its lines are too long, when headings do not stand out, or when nobody knows whether a font may be used. | direction, content and stylesheets -> type choice + CSS + licence rows + check report |
| `evolve-schema` | Use before editing any published OpenAPI, AsyncAPI, JSON Schema, Avro, Protobuf or event-store schema. Not for internal DTOs nobody else consumes. | schema change -> review.v1 + expand-contract plan.v1 + deprecation entries |
| `find-existing-code` | Use before writing a new component, helper or token, when the same logic seems to exist twice, before removing duplication or extracting a shared library, or when a shared function has grown flags for single callers. | what is about to be written -> candidates with path:line -> reuse, extend or write new, with the reason |
| `harden-headers` | Use when adding security headers, when a review flags a missing or weak header, or when a CSP has been stuck in report-only or weakened with unsafe-inline. | app config -> header policy + report-only rollout plan + tests |
| `keep-technology-registers` | Use when somebody maintains more than one system, before modernising or retiring one, or when a shortcut is being accepted. Not for choosing a new technology (use evaluate-technology) or for one architecture decision (use write-adr). | repository and owner answers -> landscape and tech-debt registers |
| `optimise-query` | Use when an endpoint is slow, a query times out, a table scan appears in a plan, or statement count scales with row count. | finding.v1 -> review.v1 + fact.v1(metric) |
| `python-service` | Use when starting a new Python service, adding FastAPI to an existing Python codebase, or auditing an existing service against these conventions. | requirement.v1 -> review.v1 |
| `secret-hygiene` | Use when a scanner or review finds a credential in code, config, logs, an image or CI, when onboarding a repository of unknown provenance, or before making a repository public. Removing a secret from git history does not un-leak it - rotation is mandatory. | repo + history -> rotation runbook + prevention controls |
| `security-review` | Use before merging a change that touches authentication, authorisation, data access, file handling, deserialisation, outbound requests or secrets; before a release; or when auditing an unfamiliar service. | code + scope -> review.v1 |
| `spring-endpoint` | Use whenever a new REST operation is requested, or an existing one gains a field, a status code or a validation rule. | requirement.v1 -> review.v1 |
| `threat-model` | Use before freezing a design, when a new trust boundary appears (new integration, new tenant model, new public endpoint, new upload path), when onboarding to an unfamiliar service, or after a security incident. | codebase + scope -> risk.v1 + mitigation checklist |
| `ux-review` | Use before building a flow, when a funnel leaks, when support tickets cluster on one screen, or when a redesign needs a defensible baseline. Not a visual critique and not an accessibility audit. | flow + routes -> review.v1 with impact-ranked usability findings |
| `write-adr` | Use when a decision is expensive to reverse, when superseding an earlier ADR, when a review finds an undocumented architectural choice, or when onboarding asks "why is it built this way". Handles number reservation, status lifecycle, the index and the memory fact. | decision -> adr.v1 + docs/adr/NNNN-*.md + fact.v1 |
| `write-migration` | Use before any ALTER TABLE, CREATE INDEX or data backfill. | adr.v1 -> plan.v1 + migration files |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `angular-component` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `api-deprecation` | `opus` | `high` | you or Claude | all tools | `emberdoor-dev:service-versioning-engineer` | no |
| `apply-visual-style` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `audit-accessibility` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `check-rendered-page` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `choose-pattern` | `opus` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Skill` |  | no |
| `decompose-service` | inherited | inherited | you or Claude | all tools |  | no |
| `design-api-contract` | inherited | inherited | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Write`, `Edit`, `Bash` |  | no |
| `design-controls` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `design-direction` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `design-mobile-first` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `design-palette` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `design-tokens` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `design-typography` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `evolve-schema` | inherited | inherited | you or Claude | all tools |  | no |
| `find-existing-code` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob` |  | no |
| `harden-headers` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `TodoWrite` |  | no |
| `keep-technology-registers` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `optimise-query` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-dev:persistence-engineer` | no |
| `python-service` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-dev:fastapi-engineer` | no |
| `secret-hygiene` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `TodoWrite` |  | no |
| `security-review` | inherited | inherited | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `TodoWrite` | `emberdoor-dev:appsec-reviewer` | yes |
| `spring-endpoint` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-dev:spring-engineer` | no |
| `threat-model` | inherited | inherited | you or Claude | all tools | `emberdoor-dev:security-architect` | no |
| `ux-review` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `write-adr` | inherited | inherited | you or Claude | all tools |  | no |
| `write-migration` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-dev:migration-engineer` | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Worked example 1: threat-model a payments module

```text title="Claude Code prompt"
/emberdoor-dev:threat-model src/payments --wave w1 --crown-jewel card-tokens
```

The skill is delegated to `security-architect` and refuses to start without four things: an existing repository path, a named crown jewel, a wave id (default `w1`) and a named owner for the output. It then runs eight phases with a time budget each:

1. Assets (15 min): an asset table with confidentiality, integrity and availability cost bands; exactly one row is the crown jewel.
2. Decomposition (45 min): every entry point recorded with a `file:line` for where the authorisation decision is made. `unknown` in that column is itself a finding.
3. Trust boundaries (20 min): `B1..Bn`, each with what crosses and what verifies the other side.
4. STRIDE per boundary (60 min): all six categories answered; "no credible threat because X" is valid, a blank is not.
5. Ranking (20 min): exploitability E and impact I, each 1 to 5; `probability = clamp((E * I) / 25, 0.01, 0.95)`.
6. Mitigation (30 min): every mitigation names a proof, a test that fails if the control disappears.
7. Emit (10 min): one `risk.v1` object per surviving threat. `additionalProperties` is `false`, so a stray field fails the write.
8. Self-check: the exit checklist.

Output: the `risk.v1` array in `.emberdoor/blackboard/w1/security-architect.json` and the checklist at `.emberdoor/blackboard/w1/security-architect.checklist.md`. Working notes go to `.emberdoor/scratch/<session>/`.

## Worked example 2: security review of a branch

```text title="Claude Code prompt"
/emberdoor-dev:security-review --diff --base origin/main --wave w4
```

The skill forks into `appsec-reviewer` (`context: fork`) with the tools `Read Grep Glob Bash Write TodoWrite`. In diff mode the changed lines are the starting point, not the scope: a deleted authorisation annotation affects every route under it, so the reviewer reads the surrounding filter chain. Steps:

1. List untrusted sources (10 min).
2. Walk 15 vulnerability classes (injection, object-level authorisation, mass assignment, SSRF, deserialisation, JWT, CORS, secrets and nine more). A class with no hit is recorded as "none found; patterns searched: …", never skipped.
3. Apply the verification gate to every candidate: reachability, attacker control, existing control, consequence, and one honest attempt at refutation. Pass all five and the verdict is `confirmed`; unproven reachability gives `plausible` capped at `medium`; a failed check gives `refuted` at `info`, kept in the artifact with the neutralising `path:line`.
4. Write `review.v1`.

Output: `.emberdoor/blackboard/w4/appsec-reviewer.json`, validated against `review.v1`, `verdict: block` when a confirmed finding warrants it. The reply carries only the path, verdict, counts by severity and the refutation rate. Without `--base` the diff is `HEAD~1`, stated in `summary`. The default ASVS level is 2 (`--asvs 1|2|3`).

## Measured checks

These checker scripts back the design and accessibility skills. They need Node 22 or later and no packages. Paths are relative to the plugin directory. Each exits `0` when clean, `1` when it found something and `2` when it could not measure, so a CI job must treat `2` as a failure.

When one run of these scripts has both findings and something it could not measure, it exits 1.

| Script | What it checks |
|---|---|
| `skills/design-tokens/scripts/check-token-contrast.mjs` | the WCAG 2.2 contrast of every pair in the manifest, per theme; `--complete` also fails a theme that lacks a colour token |
| `skills/design-palette/scripts/check-palette.mjs` | contrast, the distance between state colours in typical and three simulated colour visions, and a cue other than colour for each state (`--manifest` is the input) |
| `skills/apply-visual-style/scripts/check-glass.mjs` | text on a translucent surface over the darkest and lightest background it can meet |
| `skills/audit-accessibility/scripts/static-scan.mjs` | candidates for three defects (a click handler on a non-control, a positive `tabindex`, a removed focus outline) in HTML, JSX, TSX, Vue, Svelte, Astro, Angular and stylesheets; it does not see `addEventListener` |

A limit below the default needs a record of who decided it: a name, a past date and a reason of at least three words. In a manifest the record is `loweredBy`; for `check-glass.mjs --min` below 4.5 it is `--lowered-by 'person, YYYY-MM-DD, reason'`. Every run prints the record, and without it the run exits `2`. The palette separation default, 0.08, is Emberdoor's own number, not a standard.

`/emberdoor-dev:design-palette` shows options with their numbers and writes files only after you choose one. `/emberdoor-dev:apply-visual-style` offers a plain option next to the style and waits for your choice.

Three more read what an architect decides before the code:

| Script | What it names | What it does not see |
|---|---|---|
| `scripts/check-schema-sql.mjs <schema.sql>` | in a PostgreSQL schema: a table with no primary key, a foreign key with no index, a time with no zone, money in a type that rounds, a `tenant_id` with no forced row security | a rule that is only in the application; an `ALTER` that renames or drops gives `2` |
| `scripts/check-pins.mjs [folder]` | actions, images, scripts that a shell runs straight from the network and npm packages that can change under you | whether a part is safe, or a script saved to a file first; other lock files give `2` |
| `scripts/check-sign-in-design.mjs <design.json>` | a sign-in flow that does not fit the client, no PKCE, a token with no lifetime, storage place or revocation, an access token that lives over an hour with no reason, a public client whose refresh token neither rotates nor is bound to its sender | whether the code does what the design says |

## An application you inherited

`/emberdoor-dev:assess-legacy` gives one answer, from `keep` to `retire`, with its evidence, and records how the code behaves before it changes.

```bash
node <plugin>/scripts/check-modernisation.mjs assessment review.json --app services/orders
node <plugin>/scripts/check-modernisation.mjs baseline plan.json --runs runs.json
```

The first finds evidence that points at nothing, and a rewrite chosen with fewer than two alternatives. The second finds work that
started before the old behaviour was recorded, and a recording made on another history of the repository. It never says that a
migration is safe.

## Where your data live

The register `data-residency` says where each class of data is stored and processed. `check-residency.mjs` compares it, and the
regions in your Terraform, Bicep, TOML and YAML files, with the regions you accept in `architecture.residency.allowedRegions`. This is
your own policy, not a statement about a law.

## Old code and new code

`/emberdoor-dev:prove-same-behaviour` runs both on the same recorded inputs before you replace one with the other.

```bash
node <plugin>/scripts/compare-behaviour.mjs comparison.json
```

It exits `0` when each case is the same or a named person accepted its difference, `1` when one differs or is missing, `2` with no
recorded input or no output of the old code. Fields left out are listed with their reason. It runs the commands you wrote in the file.

## Your computer, from a report you saved

`node <plugin>/scripts/check-workstation.mjs --report report.json --policy policy.json` compares the settings you saved with the ones
you want. It runs no command, sends nothing and never looks at the computer itself.

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Hooks and gates that touch this plugin's work

This plugin registers no hooks of its own. These `emberdoor-core` gates act on it ([hook reference](/en/reference/hooks/)):

- `validate-contract` (PostToolUse on `Write`/`Edit`) validates every `.emberdoor/blackboard/**/*.json` the agents write and sends schema errors back so the agent corrects them.
- `subagent-firewall` (SubagentStop) denies a reply longer than 3 times `handoffSummaryTokenBudget` (default 300, so 900 tokens) and sends the agent back to write an artifact.
- `guard-write` asks before a write to a `protectedPaths` match (applied migrations, lockfiles, CI workflows); `write-migration` and `secret-hygiene` hit this most often. `secretScan` denies a credential pattern written to a tracked file.
- `security-review` applies Emberdoor's own review discipline: each finding is verified against the real code path before it is reported.

## Configuration

`architecture.foldersWithoutInterface` names the folders in which no interface is written: the checks of colours, tokens and states leave them out and list them ([how-to](/en/how-to/choose-a-palette/)). `architecture.deployableUnits` lists the files that each mark something deployed, for the landscape register. Otherwise behaviour follows the core keys `enforcement`, `protectedPaths`, `secretScan`, `readBeforeWrite` and `handoffSummaryTokenBudget` ([configuration reference](/en/reference/configuration/)). `references/stack-versions.json` is a resolver, described below.

## What else it ships

`references/stack-versions.json` is a **resolver**, not a version list. It deliberately contains no
version numbers: it tells an agent how to read the versions the project actually uses from files on
disk, and which upstream endpoint to query for "what is current today". Its `verifiedOn` field is a
date only when a CI run recorded it, and the address of that run is stored beside it. While it is
`null`, an agent must treat every "current release" claim as unknown and resolve it live.

The reason is stated in the file: a marketplace asset outlives the release it was written against,
and a stale pinned version number is worse than no number because it is confidently wrong.

Which versions are still supported, and until when, is a different question, answered by `emberdoor eol` in
[`emberdoor-core`](/en/plugins/core/#support-dates): `supply-chain-guardian` calls it
([how-to](/en/how-to/check-runtime-support/)). A monthly CI job reads the vendors' pages again and
records `verifiedOn` in the same proposal.

`packs/node-typescript.json` is the first **stack pack**: checks for Node.js and TypeScript projects, run with
the project's own compiler and linter by `emberdoor stacks check`
([how-to](/en/how-to/check-a-stack/)). Its scripts are in `scripts/node-typescript/`, and
`packs/STACK-PACK.md` says how to write another. `scripts/node-typescript/commands.mjs` is not a check: it prints the
package manager, the test runner and the commands of a package, and `typescript-engineer` uses only those.

## Limits

- `typescript-engineer` reads the commands of a project from its files, and knows six test runners: `node --test`, Vitest, Jest, Mocha, AVA and `bun test`. For another one it says that it cannot tell. That requests reach it rather than another agent has not been measured.
- It does not run CI or deploy: that is `emberdoor-ops`. It does not own test strategy, SLOs or performance budgets in CI: that is `emberdoor-quality`. The legal side of an accessibility claim is `emberdoor-legal`.
- `accessibility-engineer` fixes accessibility; it does not decide whether a conformance claim is honest.
- `database-architect`, `migration-engineer` and `optimise-query` assume PostgreSQL. Lock behaviour, `EXPLAIN` output and DDL differ elsewhere.
- `audit-accessibility` runs an automated pass first; automation cannot decide most WCAG criteria. The manual checklist needs a human or a browser session.
- `design-palette` and `apply-visual-style` read tokens and stylesheets, not the rendered page. The colour-vision check is a model, and its result for tritan vision is an approximation. The only visual style with a recipe is glassmorphism.
- `design-direction` finds an empty or generic answer, not a poor one, and its signs of a generated look are dated opinions that never fail a build. `design-typography` measures stylesheets; its limits are house rules, and taste stays with a person.
- `supply-chain-guardian` needs an SBOM generator and a vulnerability source in the environment. It names their absence instead of guessing.
- There is no implementation agent for other stacks: outside Angular, TypeScript, Spring and Python, only the stack-neutral agents and skills apply.
- `security-review` and `threat-model` are defensive: they produce weakness classes, detections and mitigations, never exploit code.
