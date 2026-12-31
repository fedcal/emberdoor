---
title: emberdoor-dev
description: Architettura, modellazione del dominio, protocolli, dati, sicurezza, identità, UX e accessibilità, Angular, TypeScript, Spring Boot e Python.
sidebar:
  order: 3
last_reviewed: "2026-12-25"
---

`emberdoor-dev` serve a chi prende o rivede decisioni di progetto e poi le implementa: confini dei componenti, contratti API, modifiche di schema, autenticazione, threat model, codice Angular, TypeScript, Spring Boot e Python. Contiene 22 agenti e 27 skill. Gli agenti di implementazione coprono Angular, TypeScript senza Angular, Spring Boot 3, FastAPI e Python in generale, e il lavoro sul database presuppone PostgreSQL. Gli agenti di architettura, sicurezza, identità e API, la palette e gli stili visivi non presuppongono uno stack.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-dev@emberdoor
/plugin enable emberdoor-dev@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Si sta per costruire un sito o una pagina, e nessuno ha scritto che cosa distingue questa attività o quali caratteri può usare ([guida](/it/how-to/give-a-site-a-direction/)).
- Una pagina sta per essere dichiarata finita e nessuno l'ha aperta su un telefono: l'impaginazione rotta viene misurata e viene salvata un'immagine per larghezza ([guida](/it/how-to/check-a-page/)).
- Un prodotto ha il colore del brand e gli serve il resto: testo, pulsanti e ogni avviso, in tema chiaro, scuro e ad alto contrasto, con il contrasto misurato e una verifica per chi vede i colori in modo diverso ([guida](/it/how-to/choose-a-palette/)).
- Una decisione costa cara da invertire (confini, modello di consistenza, topologia, build o buy) e serve un `adr.v1` con due opzioni reali, non una preferenza.
- Stai per scrivere un controller, un'entità, un componente Angular o una migrazione e vuoi che le convenzioni già presenti nel codice vengano rilevate prima (standalone o NgModule, signal o decorator, Flyway o Liquibase).
- Una modifica tocca autenticazione, autorizzazione, upload di file, richieste in uscita o segreti, e richiede un threat model o una security review verificata prima del merge.

## Scegliere l'agente

Ogni regola separa un agente dal vicino più prossimo.

| Se la domanda è… | Usa | Non |
|---|---|---|
| un confine, un modello di consistenza o build-vs-buy | `solution-architect` | `integration-architect` (due sistemi che si scambiano dati oltre un confine di team o fornitore: sync vs async, outbox, saga) |
| quale protocollo di rete o quale meccanismo di trasporto/auth | `protocol-engineer` | `solution-architect` (non sceglie HTTP/2 vs gRPC vs Kafka) |
| contesti di business, aggregati, linguaggio ubiquo | `domain-modeler` (emette `requirement.v1`) | `database-architect` (tabelle, indici) |
| una nuova tabella o un indice, PostgreSQL | `database-architect` | `migration-engineer` (l'`ALTER TABLE` su un database vivo), `persistence-engineer` (N+1 JPA, strategia di fetch) |
| una modifica osservabile dal codice di un altro team | `service-versioning-engineer` | `spring-engineer` |
| controller, service e transazioni Spring | `spring-engineer` | `persistence-engineer` per il mapping delle entità |
| router FastAPI, schemi Pydantic, sessioni async | `fastapi-engineer` | `python-engineer` (qualunque Python che non sia un servizio FastAPI) |
| TypeScript in un servizio, una libreria, uno strumento da riga di comando o un'interfaccia web senza Angular | `typescript-engineer` | `angular-engineer` (ogni pacchetto il cui `package.json` elenca `@angular/core`, compresi i semplici file `.ts`) |
| confini di fiducia e STRIDE su un design | `security-architect` (`risk.v1`) | `appsec-reviewer` (un diff o un modulo, `review.v1`; non ha lo strumento `Edit`: segnala, non corregge) |
| flussi di login, durata dei token, RBAC vs ABAC | `identity-engineer` | `security-architect` |
| dipendenze, SBOM, CVE, segreti in CI | `supply-chain-guardian` (senza `Edit`) | `appsec-reviewer` |
| flussi di task, form, recupero dagli errori | `ux-architect` | `accessibility-engineer` (WCAG 2.2 AA, focus, ARIA) |
| Core Web Vitals e budget dei bundle | `frontend-performance-engineer` | `angular-engineer` (codice dei componenti) |

## Agenti

<!-- gen:agents:start -->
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
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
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
| `keep-technology-registers` | `/emberdoor-dev:keep-technology-registers` (nessun argomento) | `/emberdoor-dev:keep-technology-registers` |
| `optimise-query` | `/emberdoor-dev:optimise-query <endpoint \| query file \| test name> [--target-ms <n>]` | `/emberdoor-dev:optimise-query GET /orders --target-ms 200` |
| `python-service` | `/emberdoor-dev:python-service [service-name] [--review]` | `/emberdoor-dev:python-service invoice-api --review` |
| `secret-hygiene` | `/emberdoor-dev:secret-hygiene <repo path> [--scan-history] [--incident]` | `/emberdoor-dev:secret-hygiene . --scan-history` |
| `security-review` | `/emberdoor-dev:security-review <path\|--diff> [--base origin/main] [--wave w4] [--asvs 1\|2\|3]` | `/emberdoor-dev:security-review --diff --base origin/main --wave w4` |
| `spring-endpoint` | `/emberdoor-dev:spring-endpoint <HTTP method> <path> [--module <name>]` | `/emberdoor-dev:spring-endpoint POST /orders --module orders` |
| `threat-model` | `/emberdoor-dev:threat-model <path> [--wave w1] [--scope <module>] [--crown-jewel <asset>]` | `/emberdoor-dev:threat-model src/payments --wave w1 --crown-jewel card-tokens` |
| `ux-review` | `/emberdoor-dev:ux-review <flow-name> [--routes /checkout,/checkout/payment] [--persona first-time\|expert] [--out .emberdoor/blackboard/<wave>]` | `/emberdoor-dev:ux-review checkout --routes /checkout,/checkout/payment --persona first-time` |
| `write-adr` | `/emberdoor-dev:write-adr "<decision title>" [--supersedes NNNN] [--status proposed\|accepted]` | `/emberdoor-dev:write-adr "Use UUIDv7 for primary keys" --status proposed` |
| `write-migration` | `/emberdoor-dev:write-migration <change description> [--table <name>] [--phase expand\|migrate\|contract]` | `/emberdoor-dev:write-migration "add orders.currency" --table orders --phase expand` |

| Skill | Quando usarlo | Input → output |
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

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `angular-component` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `api-deprecation` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-dev:service-versioning-engineer` | no |
| `apply-visual-style` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `audit-accessibility` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `check-rendered-page` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `choose-pattern` | `opus` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Skill` |  | no |
| `decompose-service` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `design-api-contract` | ereditato | ereditato | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Write`, `Edit`, `Bash` |  | no |
| `design-controls` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `design-direction` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `design-mobile-first` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `design-palette` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `design-tokens` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `design-typography` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `evolve-schema` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `find-existing-code` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob` |  | no |
| `harden-headers` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `TodoWrite` |  | no |
| `keep-technology-registers` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `optimise-query` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-dev:persistence-engineer` | no |
| `python-service` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-dev:fastapi-engineer` | no |
| `secret-hygiene` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `TodoWrite` |  | no |
| `security-review` | ereditato | ereditato | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `TodoWrite` | `emberdoor-dev:appsec-reviewer` | sì |
| `spring-endpoint` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-dev:spring-engineer` | no |
| `threat-model` | ereditato | ereditato | tu o Claude | tutti gli strumenti | `emberdoor-dev:security-architect` | no |
| `ux-review` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `write-adr` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `write-migration` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-dev:migration-engineer` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Esempio 1: threat model di un modulo pagamenti

```text title="Prompt di Claude Code"
/emberdoor-dev:threat-model src/payments --wave w1 --crown-jewel card-tokens
```

La skill è delegata a `security-architect` e rifiuta di partire senza quattro elementi: un percorso di repository esistente, un crown jewel con nome, un id di wave (default `w1`) e un responsabile con nome per l'output. Poi esegue otto fasi, ciascuna con un budget di tempo:

1. Asset (15 min): tabella con le fasce di costo per riservatezza, integrità e disponibilità; una sola riga è il crown jewel.
2. Decomposizione (45 min): ogni entry point registrato con un `file:line` per il punto in cui si decide l'autorizzazione. `unknown` in quella colonna è già un finding.
3. Confini di fiducia (20 min): `B1..Bn`, ciascuno con ciò che li attraversa e ciò che verifica l'altro lato.
4. STRIDE per confine (60 min): tutte e sei le categorie hanno risposta; "nessuna minaccia credibile perché X" è valido, uno spazio vuoto no.
5. Ranking (20 min): sfruttabilità E e impatto I, da 1 a 5; `probability = clamp((E * I) / 25, 0.01, 0.95)`.
6. Mitigazione (30 min): ogni mitigazione indica una prova, cioè un test che fallisce se il controllo scompare.
7. Emissione (10 min): un oggetto `risk.v1` per ogni minaccia sopravvissuta. `additionalProperties` è `false`: un campo in più fa fallire la scrittura.
8. Autoverifica: la checklist di uscita.

Output: l'array `risk.v1` in `.emberdoor/blackboard/w1/security-architect.json` e la checklist in `.emberdoor/blackboard/w1/security-architect.checklist.md`. Gli appunti di lavoro vanno in `.emberdoor/scratch/<session>/`.

## Esempio 2: security review di un branch

```text title="Prompt di Claude Code"
/emberdoor-dev:security-review --diff --base origin/main --wave w4
```

La skill viene eseguita in un fork da `appsec-reviewer` (`context: fork`) con gli strumenti `Read Grep Glob Bash Write TodoWrite`. In modalità diff le righe modificate sono il punto di partenza, non il perimetro: un'annotazione di autorizzazione cancellata riguarda ogni rotta sotto di essa, quindi il revisore legge la catena di filtri circostante. Passi:

1. Elencare le sorgenti non fidate (10 min).
2. Percorrere 15 classi di vulnerabilità (injection, autorizzazione a livello di oggetto, mass assignment, SSRF, deserializzazione, JWT, CORS, segreti e altre nove). Una classe senza esito è registrata come "none found; patterns searched: …", mai saltata.
3. Applicare il gate di verifica a ogni candidato: raggiungibilità, controllo dell'attaccante, controllo esistente, conseguenza e un tentativo onesto di confutazione. Superate tutte e cinque il verdetto è `confirmed`; raggiungibilità non provata dà `plausible` con gravità limitata a `medium`; un controllo fallito dà `refuted` a `info`, conservato nell'artefatto con il `path:line` che lo neutralizza.
4. Scrivere `review.v1`.

Output: `.emberdoor/blackboard/w4/appsec-reviewer.json`, validato contro `review.v1`, con `verdict: block` quando un finding confermato lo giustifica. La risposta contiene solo percorso, verdetto, conteggi per gravità e tasso di confutazione. Senza `--base` il diff è `HEAD~1`, dichiarato in `summary`. Il livello ASVS predefinito è 2 (`--asvs 1|2|3`).

## Controlli misurati

Questi script di controllo sostengono le skill di design e accessibilità. Richiedono Node 22 o successivo e nessun pacchetto. I percorsi sono relativi alla directory del plugin. Ognuno esce con `0` se è tutto a posto, `1` se ha trovato qualcosa e `2` se non è riuscito a misurare: in CI il codice `2` va trattato come un fallimento.

Quando una esecuzione di questi script ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 1.

| Script | Che cosa controlla |
|---|---|
| `skills/design-tokens/scripts/check-token-contrast.mjs` | il contrasto WCAG 2.2 di ogni coppia del manifest, per tema; con `--complete` fallisce anche un tema a cui manca un token di colore |
| `skills/design-palette/scripts/check-palette.mjs` | il contrasto, la distanza tra i colori di stato nella visione tipica e in tre visioni simulate, e un segnale diverso dal colore per ogni stato (l'input è `--manifest`) |
| `skills/apply-visual-style/scripts/check-glass.mjs` | il testo su una superficie traslucida, sopra lo sfondo più scuro e quello più chiaro che può incontrare |
| `skills/audit-accessibility/scripts/static-scan.mjs` | i candidati per tre difetti (un gestore di click su un elemento che non è un controllo, un `tabindex` positivo, un contorno di focus rimosso) in HTML, JSX, TSX, Vue, Svelte, Astro, Angular e fogli di stile; non vede `addEventListener` |

Un limite più basso di quello predefinito richiede la registrazione di chi l'ha deciso: un nome, una data passata e un motivo di almeno tre parole. Nel manifest la registrazione è `loweredBy`; per `check-glass.mjs --min` sotto 4.5 è `--lowered-by 'persona, AAAA-MM-GG, motivo'`. Ogni esecuzione la stampa, e senza di essa l'esecuzione esce con `2`. La separazione predefinita della palette, 0.08, è un numero scelto da Emberdoor, non da uno standard.

`/emberdoor-dev:design-palette` mostra le opzioni con i loro numeri e scrive i file solo dopo la tua scelta. `/emberdoor-dev:apply-visual-style` affianca allo stile un'opzione semplice e aspetta che tu scelga.

Altri tre leggono ciò che un architetto decide prima del codice:

| Script | Che cosa nomina | Che cosa non vede |
|---|---|---|
| `scripts/check-schema-sql.mjs <schema.sql>` | in uno schema PostgreSQL: una tabella senza chiave primaria, una chiave esterna senza indice, un orario senza fuso, denaro in un tipo che arrotonda, un `tenant_id` senza sicurezza di riga forzata | una regola che sta solo nell'applicazione; un `ALTER` che rinomina o elimina dà `2` |
| `scripts/check-pins.mjs [cartella]` | azioni, immagini, script che una shell esegue direttamente dalla rete e pacchetti npm che possono cambiare senza che tu lo sappia | se una parte è sicura, o uno script salvato prima in un file; altri file di blocco danno `2` |
| `scripts/check-sign-in-design.mjs <design.json>` | un flusso di accesso che non va bene per il client, nessun PKCE, un token senza durata, luogo o revoca, un token di accesso che dura più di un'ora senza un motivo, un client pubblico il cui refresh token non ruota e non è legato a chi lo usa | se il codice fa ciò che dice il progetto |

## Un'applicazione ereditata

`/emberdoor-dev:assess-legacy` dà una sola risposta, da `keep` a `retire`, con le sue prove, e registra come si comporta il codice prima
che cambi.

```bash
node <plugin>/scripts/check-modernisation.mjs assessment review.json --app services/orders
node <plugin>/scripts/check-modernisation.mjs baseline plan.json --runs runs.json
```

Il primo trova le prove che non indicano nulla e una riscrittura scelta con meno di due alternative. Il secondo trova il lavoro
iniziato prima di registrare il vecchio comportamento, e una registrazione fatta su un'altra storia del repository. Non dice mai che
una migrazione è sicura.

## Dove stanno i tuoi dati

Il registro `data-residency` dice dove ogni classe di dati è conservata ed elaborata. `check-residency.mjs` lo confronta, insieme alle
regioni scritte nei file Terraform, Bicep, TOML e YAML, con quelle che accetti in `architecture.residency.allowedRegions`. È una regola
tua, non un'affermazione su una legge.

## Codice vecchio e codice nuovo

`/emberdoor-dev:prove-same-behaviour` li esegue sugli stessi dati registrati, prima di sostituire l'uno con l'altro.

```bash
node <plugin>/scripts/compare-behaviour.mjs comparison.json
```

Esce con `0` quando ogni caso è uguale o una persona, per nome, ne ha accettato la differenza, con `1` quando un caso è diverso o
manca, con `2` senza dati registrati o senza un risultato del codice vecchio. I campi esclusi sono elencati con il motivo. Esegue i
comandi che hai scritto nel file.

## Il tuo computer, da un rapporto salvato da te

`node <plugin>/scripts/check-workstation.mjs --report report.json --policy policy.json` confronta le impostazioni salvate con quelle
che vuoi. Non esegue comandi, non invia nulla e non guarda mai il computer.

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Hook e gate che toccano il lavoro di questo plugin

Questo plugin non registra hook propri. Questi gate di `emberdoor-core` agiscono sul suo lavoro ([riferimento hook](/it/reference/hooks/)):

- `validate-contract` (PostToolUse su `Write`/`Edit`) valida ogni `.emberdoor/blackboard/**/*.json` scritto dagli agenti e rimanda indietro gli errori di schema perché l'agente li corregga.
- `subagent-firewall` (SubagentStop) rifiuta una risposta oltre 3 volte `handoffSummaryTokenBudget` (default 300, quindi 900 token) e rimanda l'agente a scrivere un artefatto.
- `guard-write` chiede conferma prima di una scrittura su un percorso di `protectedPaths` (migrazioni applicate, lockfile, workflow CI); `write-migration` e `secret-hygiene` lo incontrano più spesso. `secretScan` blocca un pattern di credenziale scritto in un file tracciato.
- `security-review` applica la disciplina di revisione propria di Emberdoor: ogni finding è verificato sul percorso di codice reale prima di essere riportato.

## Configurazione

`architecture.foldersWithoutInterface` indica le cartelle che non contengono interfacce: i controlli su colori, token e stati le lasciano fuori e le elencano ([guida](/it/how-to/choose-a-palette/)). `architecture.deployableUnits` elenca i file che segnano ciascuno qualcosa di rilasciato, per il registro del landscape. Per il resto il comportamento segue le chiavi di core `enforcement`, `protectedPaths`, `secretScan`, `readBeforeWrite` e `handoffSummaryTokenBudget` ([riferimento configurazione](/it/reference/configuration/)). `references/stack-versions.json` è un resolver, descritto sotto.

## Che cos'altro contiene

`references/stack-versions.json` è un **risolutore**, non un elenco di versioni. Non contiene
deliberatamente alcun numero di versione: dice a un agente come leggere dai file su disco le
versioni che il progetto usa davvero, e quale endpoint upstream interrogare per sapere "che cosa è
attuale oggi". Il campo `verifiedOn` è una data solo quando l'ha registrata un'esecuzione della CI, e
accanto è salvato l'indirizzo di quell'esecuzione. Finché è `null`, un agente deve trattare ogni
affermazione su una "release corrente" come ignota e verificarla al momento.

La ragione è scritta nel file: un asset di marketplace sopravvive alla release contro cui è stato
scritto, e un numero di versione fissato e ormai vecchio è peggio di nessun numero perché è
sbagliato con sicurezza.

Quali versioni sono ancora supportate, e fino a quando, è un'altra domanda, a cui risponde `emberdoor eol` in
[`emberdoor-core`](/it/plugins/core/#date-di-supporto): `supply-chain-guardian` lo usa
([guida](/it/how-to/check-runtime-support/)). Un job mensile della CI rilegge le pagine dei produttori e
registra `verifiedOn` nella stessa proposta.

`packs/node-typescript.json` è il primo **pacchetto di stack**: controlli per progetti Node.js e TypeScript, eseguiti
con il compilatore e il linter del progetto da `emberdoor stacks check`
([guida](/it/how-to/check-a-stack/)). I suoi script sono in `scripts/node-typescript/`, e
`packs/STACK-PACK.md` spiega come scriverne un altro. `scripts/node-typescript/commands.mjs` non è un controllo: stampa il
gestore di pacchetti, il test runner e i comandi di un pacchetto, e `typescript-engineer` usa solo quelli.

## Limiti

- `typescript-engineer` legge i comandi di un progetto dai suoi file e conosce sei test runner: `node --test`, Vitest, Jest, Mocha, AVA e `bun test`. Per un altro dice che non lo sa stabilire. Non è stato misurato se le richieste arrivino a lui e non a un altro agente.
- Non esegue CI né rilascia: è `emberdoor-ops`. Non possiede strategia di test, SLO o budget di prestazioni in CI: è `emberdoor-quality`. Il lato legale di una dichiarazione di accessibilità è `emberdoor-legal`.
- `accessibility-engineer` corregge l'accessibilità; non decide se una dichiarazione di conformità sia onesta.
- `database-architect`, `migration-engineer` e `optimise-query` presuppongono PostgreSQL. Comportamento dei lock, output di `EXPLAIN` e DDL cambiano altrove.
- `audit-accessibility` esegue prima un passaggio automatico; l'automazione non decide la maggior parte dei criteri WCAG. La checklist manuale richiede una persona o una sessione di browser.
- `design-palette` e `apply-visual-style` leggono token e fogli di stile, non la pagina renderizzata. Il controllo sulla visione dei colori è un modello, e il risultato per la visione tritan è un'approssimazione. L'unico stile visivo con una ricetta è il glassmorphism.
- `design-direction` trova una risposta vuota o generica, non una risposta debole, e i suoi segnali dell'aspetto generato sono opinioni datate che non fanno mai fallire una build. `design-typography` misura i fogli di stile; i suoi limiti sono regole di Emberdoor, e il gusto resta a una persona.
- `supply-chain-guardian` richiede nell'ambiente un generatore di SBOM e una fonte di vulnerabilità. Ne dichiara l'assenza invece di indovinare.
- Per gli altri stack non c'è un agente di implementazione: fuori da Angular, TypeScript, Spring e Python valgono solo gli agenti e le skill indipendenti dallo stack.
- `security-review` e `threat-model` sono difensivi: producono classi di debolezza, rilevamenti e mitigazioni, mai codice di exploit.
