---
title: Skill
description: "Ogni skill Foundry: il comando slash con il suo argument hint, un esempio, impostazioni di esecuzione e input/output, generati dai file delle skill."
sidebar:
  order: 12
last_reviewed: "2026-12-24"
---

121 skill sono distribuite con i plugin. Questa pagina è generata dal frontmatter di ogni `plugins/<plugin>/skills/<name>/SKILL.md` e da `site/scripts/data/skill-examples.json`; non modificarla a mano. Rigenerala con `node site/scripts/gen-skills.mjs`; la CI la esegue con `--check`.

Una skill si invoca come `/<plugin>:<skill> <argomenti>`. Nella colonna Invocazione `<x>` è obbligatorio e `[x]` è opzionale. Le skill che non impostano `model` o `effort` li ereditano dalla sessione.

## foundry-core

10 skill. [Pagina del plugin](/foundry/it/plugins/core/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-agent-surface` | `/foundry-core:audit-agent-surface [--scope user\|project\|all] [--fix] [--json]` | `/foundry-core:audit-agent-surface --scope project --json` |
| `contracts` | `/foundry-core:contracts list \| validate <schema> <path> \| new <name>` | `/foundry-core:contracts validate adr.v1 .foundry/blackboard/w1/solution-architect.json` |
| `diagnose-session` | `/foundry-core:diagnose-session <transcript.jsonl> [--excerpts] [--json] [--out <file>]` | `/foundry-core:diagnose-session ~/.claude/projects/my-project/session.jsonl --json` |
| `foundry-init` | `/foundry-core:foundry-init [profile]` | `/foundry-core:foundry-init angular-spring-enterprise` |
| `handoff` | `/foundry-core:handoff` (nessun argomento) | `/foundry-core:handoff` |
| `memory` | `/foundry-core:memory capture \| recall <query> \| prune \| index` | `/foundry-core:memory recall retry policy` |
| `orchestrate` | `/foundry-core:orchestrate [playbook] [goal]` | `/foundry-core:orchestrate feature-delivery "add CSV export to the orders page"` |
| `request-sign-off` | `/foundry-core:request-sign-off <file>` | `/foundry-core:request-sign-off docs/terms.md` |
| `runbook` | `/foundry-core:runbook list \| get <slug> \| write <slug>` | `/foundry-core:runbook get publish-release` |
| `token-budget` | `/foundry-core:token-budget [report \| plan \| audit]` | `/foundry-core:token-budget report` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-agent-surface` | Use before trusting a machine with autonomous work, after installing a plugin or MCP server from anywhere, when permission mode has been loosened, or as a periodic check. Not for auditing application code, dependencies or infrastructure. | agent configuration -> finding.v1[] + review.v1 |
| `contracts` | Use when writing to the blackboard, when a contract validation error appears, or when designing a new agent's output. | artifact -> validation result |
| `diagnose-session` | Use when a session was slow, expensive, stuck or ignored its plan. Not for debugging code or billing; nothing leaves the machine. | transcript.jsonl + metrics log -> review.v1 with file:line evidence |
| `foundry-init` | Use when a project has no .foundry directory yet, when `foundry.mjs doctor` reports missing state, or when the user asks to set up Foundry here. | project -> .foundry state |
| `handoff` | Use when finishing a delegated task, ending a wave, or pausing work that someone else will resume. | work -> handoff.v2 |
| `memory` | Use when a decision or constraint has just been established, when you need to know what was decided before, or when the memory index exceeds its token budget. | session -> fact.v1 |
| `orchestrate` | Use when a task needs several specialists working in parallel with gates between stages, or when the user asks to orchestrate, fan out, or run a full cycle. | goal -> plan.v1 -> handoff.v2 per wave |
| `request-sign-off` | Use when terms, a tax or legal draft or any outward text is ready, or when someone asks who approved a document. Not for code review. | document -> .foundry/registers/sign-offs.json row |
| `runbook` | Use BEFORE starting any recurring or error-prone task (deploy, release, migration, incident, audit), and immediately AFTER finishing one that someone will repeat. | procedure -> .foundry/runbooks/<slug>.md |
| `token-budget` | Use when a session feels expensive, before starting long work, or when the user asks about cost, token usage or context pressure. | project -> token report |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-agent-surface` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `contracts` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |
| `diagnose-session` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `foundry-init` | ereditato | ereditato | solo tu | tutti gli strumenti |  | no |
| `handoff` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |
| `memory` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `orchestrate` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `request-sign-off` | ereditato | ereditato | tu o Claude | Strumenti consentiti: `Read`, `Bash(foundry.mjs notice list)`, `Bash(foundry.mjs notice check *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`, `Bash(foundry.mjs signoff check *)`, `Bash(foundry.mjs decisions)`; Strumenti vietati: `Bash(foundry decide *)`, `Bash(foundry.mjs decide *)` |  | no |
| `runbook` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `token-budget` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-research

7 skill. [Pagina del plugin](/foundry/it/plugins/research/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `api-reference` | `/foundry-research:api-reference [--audit \| --generate] [--source openapi\|javadoc\|typedoc\|cli]` | `/foundry-research:api-reference --audit --source openapi` |
| `docs-site` | `/foundry-research:docs-site [--audit \| --bootstrap] [--path docs/]` | `/foundry-research:docs-site --audit --path docs/` |
| `evaluate-technology` | `/foundry-research:evaluate-technology <decision to make> [--candidates a,b,c] [--budget-searches N]` | `/foundry-research:evaluate-technology "message queue for order events" --candidates kafka,rabbitmq,sqs` |
| `report-survey` | `/foundry-research:report-survey [study file]` | `/foundry-research:report-survey study.json` |
| `research-domain` | `/foundry-research:research-domain <domain or research question> [--jurisdiction XX] [--budget-searches N]` | `/foundry-research:research-domain "freight invoicing" --jurisdiction IT` |
| `technology-roadmap` | `/foundry-research:technology-roadmap` (nessun argomento) | `/foundry-research:technology-roadmap` |
| `write-readme` | `/foundry-research:write-readme [path/to/README.md] [--audit]` | `/foundry-research:write-readme README.md --audit` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `api-reference` | Use when reference material is hand-written, drifting, incomplete, or when a public API has no machine-readable contract. Enforces the rule that reference is generated and never hand-maintained. Not for tutorials, how-to guides or explanation pages. | source of truth -> generated reference + review.v1 |
| `docs-site` | Use when a project has scattered markdown, a wiki nobody trusts, or a docs site with no owner and no build gates. Produces a plan.v1 with machine-checkable gates, or a review.v1 when auditing. Not for writing page prose and not for generating API reference. | repository -> plan.v1 \| review.v1 |
| `evaluate-technology` | Use when choosing a framework, database, queue, auth provider, observability vendor or any dependency that will be expensive to remove. Fixes weights before scoring, measures maintenance signals instead of citing popularity, resolves licence compatibility from the repository LICENSE, prices operational burden and exit cost in days, then attacks its own result. Not for reversible choices like a formatter or a one-file utility. | requirement.v1 -> adr.v1 + fact.v1[constraint] |
| `report-survey` | Use when reporting a user survey, a questionnaire or a poll, or before quoting "x% of users" anywhere. It sends no survey and contacts nobody. Not for satisfaction scores tracked over time (foundry-support report-experience). | raw responses and study -> figures with n and base |
| `research-domain` | Use when the team cannot name the users, the workflow being replaced, or the domain vocabulary. Fixes the questions first, searches several distinct angles, records every claim with a source tier and two dates, resolves contradictions by rule, and synthesises a domain brief plus fact.v1 entries of type domain and glossary. Not for competitor analysis, pricing, or usability research on an existing product. | research question -> domain brief + fact.v1[] |
| `technology-roadmap` | Use when a project has accepted decisions and no single plan of them, or a dependency is reaching end of life. Not for comparing candidates (use evaluate-technology) or for a delivery plan. | accepted ADRs -> technology-roadmap register |
| `write-readme` | Use when a project has no README, a README that is a wall of badges and marketing, or one where a newcomer cannot get a working result. Includes an anti-pattern list and a measurable first-success gate. Not for full documentation sites and not for API reference. | repository -> README.md + review.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `api-reference` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `docs-site` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `evaluate-technology` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` |  | no |
| `report-survey` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `research-domain` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `foundry-research:domain-researcher` | sì |
| `technology-roadmap` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)` |  | no |
| `write-readme` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-dev

20 skill. [Pagina del plugin](/foundry/it/plugins/dev/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `angular-component` | `/foundry-dev:angular-component <ComponentName> [--path src/app/<feature>] [--kind presentational\|container] [--dry-run]` | `/foundry-dev:angular-component OrderCard --path src/app/orders --kind presentational` |
| `api-deprecation` | `/foundry-dev:api-deprecation <endpoint \| field \| version> [--phase mark\|announce\|measure\|sunset\|remove]` | `/foundry-dev:api-deprecation "GET /v1/orders" --phase announce` |
| `apply-visual-style` | `/foundry-dev:apply-visual-style [style \| --check styles.css]` | `/foundry-dev:apply-visual-style glassmorphism` |
| `audit-accessibility` | `/foundry-dev:audit-accessibility <url-or-route> [--pages routes.txt] [--level AA] [--out .foundry/blackboard/<wave>]` | `/foundry-dev:audit-accessibility /checkout --level AA` |
| `decompose-service` | `/foundry-dev:decompose-service <candidate-module> [--since 12.months]` | `/foundry-dev:decompose-service src/billing --since 12.months` |
| `design-api-contract` | `/foundry-dev:design-api-contract [http\|async] <service-name> [--from contracts/<file>]` | `/foundry-dev:design-api-contract http orders-service --from contracts/orders.yaml` |
| `design-palette` | `/foundry-dev:design-palette [--seed '#rrggbb'] [--check tokens.css] [--state error=#rrggbb]` | `/foundry-dev:design-palette --seed '#0b5fff'` |
| `design-tokens` | `/foundry-dev:design-tokens [--audit \| --establish \| --refactor] [--themes light,dark,hc] [--src src/]` | `/foundry-dev:design-tokens --audit --themes light,dark --src src/` |
| `evolve-schema` | `/foundry-dev:evolve-schema <contract-file> [--change "<what you want to change>"]` | `/foundry-dev:evolve-schema contracts/orders.yaml --change "add an optional currency field to Order"` |
| `harden-headers` | `/foundry-dev:harden-headers <app path or URL> [--audit] [--rollout]` | `/foundry-dev:harden-headers https://staging.example.com --audit` |
| `keep-technology-registers` | `/foundry-dev:keep-technology-registers` (nessun argomento) | `/foundry-dev:keep-technology-registers` |
| `optimise-query` | `/foundry-dev:optimise-query <endpoint \| query file \| test name> [--target-ms <n>]` | `/foundry-dev:optimise-query GET /orders --target-ms 200` |
| `python-service` | `/foundry-dev:python-service [service-name] [--review]` | `/foundry-dev:python-service invoice-api --review` |
| `secret-hygiene` | `/foundry-dev:secret-hygiene <repo path> [--scan-history] [--incident]` | `/foundry-dev:secret-hygiene . --scan-history` |
| `security-review` | `/foundry-dev:security-review <path\|--diff> [--base origin/main] [--wave w4] [--asvs 1\|2\|3]` | `/foundry-dev:security-review --diff --base origin/main --wave w4` |
| `spring-endpoint` | `/foundry-dev:spring-endpoint <HTTP method> <path> [--module <name>]` | `/foundry-dev:spring-endpoint POST /orders --module orders` |
| `threat-model` | `/foundry-dev:threat-model <path> [--wave w1] [--scope <module>] [--crown-jewel <asset>]` | `/foundry-dev:threat-model src/payments --wave w1 --crown-jewel card-tokens` |
| `ux-review` | `/foundry-dev:ux-review <flow-name> [--routes /checkout,/checkout/payment] [--persona first-time\|expert] [--out .foundry/blackboard/<wave>]` | `/foundry-dev:ux-review checkout --routes /checkout,/checkout/payment --persona first-time` |
| `write-adr` | `/foundry-dev:write-adr "<decision title>" [--supersedes NNNN] [--status proposed\|accepted]` | `/foundry-dev:write-adr "Use UUIDv7 for primary keys" --status proposed` |
| `write-migration` | `/foundry-dev:write-migration <change description> [--table <name>] [--phase expand\|migrate\|contract]` | `/foundry-dev:write-migration "add orders.currency" --table orders --phase expand` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `angular-component` | Use whenever creating a new Angular component, or when a component must be brought in line with house style. It detects; it never assumes. | component name + target path -> component, spec, optional story, matching project conventions |
| `api-deprecation` | Use when an endpoint, field, parameter, status code or whole API version must be withdrawn. | adr.v1 -> plan.v1 + headers + telemetry |
| `apply-visual-style` | Use when someone asks for frosted glass, blur, translucent panels or "a more modern look", or when text on a translucent surface is hard to read. | product, audience and devices -> chosen style -> tokens + CSS + check result |
| `audit-accessibility` | Use before shipping UI, for a conformance evidence pack, or when an audit must be reproducible by someone else. | route list -> review.v1 with WCAG 2.2 SC-mapped findings |
| `decompose-service` | Use before any "let's make it a microservice" conversation. | codebase + git history -> review.v1 + adr.v1 (+ plan.v1 if splitting) |
| `design-api-contract` | Use before writing any handler, client or producer. Not for internal module interfaces or database schemas. | requirement.v1 -> contracts/**/*.yaml + review.v1 |
| `design-palette` | Use when a product has a logo and no palette, when alert or status colours must be chosen, when dark mode needs its own colours, or when someone asks whether red and green can be told apart. | seed colour or existing tokens -> options -> chosen palette (CSS, JSON, manifest) + check report |
| `design-tokens` | Use when colours and spacing are hard-coded, when dark mode is being added, when a design system is drifting, or when a rebrand must not become a find-and-replace. | stylesheets -> token layer + theme files + contrast report |
| `evolve-schema` | Use before editing any published OpenAPI, AsyncAPI, JSON Schema, Avro, Protobuf or event-store schema. Not for internal DTOs nobody else consumes. | schema change -> review.v1 + expand-contract plan.v1 + deprecation entries |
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
| `api-deprecation` | `opus` | `high` | tu o Claude | tutti gli strumenti | `foundry-dev:service-versioning-engineer` | no |
| `apply-visual-style` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `audit-accessibility` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `decompose-service` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `design-api-contract` | ereditato | ereditato | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Write`, `Edit`, `Bash` |  | no |
| `design-palette` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `design-tokens` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `evolve-schema` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `harden-headers` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `TodoWrite` |  | no |
| `keep-technology-registers` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)` |  | no |
| `optimise-query` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-dev:persistence-engineer` | no |
| `python-service` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-dev:fastapi-engineer` | no |
| `secret-hygiene` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `TodoWrite` |  | no |
| `security-review` | ereditato | ereditato | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `TodoWrite` | `foundry-dev:appsec-reviewer` | sì |
| `spring-endpoint` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-dev:spring-engineer` | no |
| `threat-model` | ereditato | ereditato | tu o Claude | tutti gli strumenti | `foundry-dev:security-architect` | no |
| `ux-review` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `write-adr` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `write-migration` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-dev:migration-engineer` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-quality

5 skill. [Pagina del plugin](/foundry/it/plugins/quality/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `define-slo` | `/foundry-quality:define-slo [journey-name] [--window 28]` | `/foundry-quality:define-slo checkout --window 28` |
| `perf-budget` | `/foundry-quality:perf-budget [--baseline] [--gate] [--service <name>]` | `/foundry-quality:perf-budget --baseline --service orders-service` |
| `postmortem` | `/foundry-quality:postmortem [incident-id] [--sev 1]` | `/foundry-quality:postmortem INC-142 --sev 1` |
| `quarantine-flaky` | `/foundry-quality:quarantine-flaky [--detect] [--quarantine <spec>] [--audit]` | `/foundry-quality:quarantine-flaky --detect` |
| `test-plan` | `/foundry-quality:test-plan [requirements-path] [--area src/billing]` | `/foundry-quality:test-plan docs/requirements.md --area src/billing` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `define-slo` | Use when reliability is discussed without numbers, before promising an availability figure, when alerts are noisy or ignored, or when an SLA is being drafted. Produces docs/slo/<journey>.md plus alert definitions and runbook stubs. Do not use for component-level SLOs nobody's journey depends on. | requirement.v1 -> plan.v1 + docs/slo/<journey>.md |
| `perf-budget` | Use before a launch, after a latency regression, when performance work keeps being given back, or when someone asks "is this fast enough" without a number to answer it. Produces budgets.json, a measured noise floor, and a failing gate you can demonstrate. Do not use to profile or to design a load test. | measurements -> budgets.json + CI gate + finding.v1 |
| `postmortem` | Use after any SEV1, any SEV2 that ran long, any incident consuming more than 20% of an error budget, or any near miss worth learning from. Do not use to assign responsibility for an outage. | incident record -> docs/postmortems/<id>.md + .foundry/runbooks/<slug>.md + finding.v1 |
| `quarantine-flaky` | Use when CI is red for no reason, when people re-run builds to get them green, when retries are hiding instability, or before adding tests to a suite nobody trusts. Every quarantine entry gets a named owner, a 14-day deadline and one of exactly three exits. Do not use to make a build green by disabling tests. | ci history -> quarantine.json + finding.v1 |
| `test-plan` | Use when starting a test suite, when a release needs a defensible test scope, when coverage is being argued about without data, or when the suite is large but bugs still escape. Produces the not-tested list with a compensating control for every entry. Do not use for writing individual tests or for TDD discipline. | requirement.v1 -> plan.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `define-slo` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `perf-budget` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `postmortem` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `quarantine-flaky` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `test-plan` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-ai

4 skill. [Pagina del plugin](/foundry/it/plugins/ai/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `build-eval-suite` | `/foundry-ai:build-eval-suite [suite-name] [--from-traces path]` | `/foundry-ai:build-eval-suite support-bot --from-traces .foundry/traces/support-2026-11.jsonl` |
| `build-rag-pipeline` | `/foundry-ai:build-rag-pipeline [corpus-path] [--diagnose]` | `/foundry-ai:build-rag-pipeline docs/handbook --diagnose` |
| `design-agent-tools` | `/foundry-ai:design-agent-tools [agent-or-module-path]` | `/foundry-ai:design-agent-tools src/agents/billing` |
| `harden-prompt` | `/foundry-ai:harden-prompt [prompt-path-or-name]` | `/foundry-ai:harden-prompt prompts/summarise-ticket.md` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `build-eval-suite` | Use before claiming a prompt, model or pipeline change is an improvement, when quality is argued anecdotally, before a first release of an AI feature, or when a judge score is about to be trusted as a gate. Produces evals/<suite>/ and a CI job. | requirement.v1 -> plan.v1 + evals/<suite>/ |
| `build-rag-pipeline` | Use when starting a RAG feature, when a RAG system returns wrong or empty answers, before changing an embedding model or chunker, or when someone proposes fixing retrieval by editing the prompt. Produces docs/rag/<index>.md, a versioned query set and a CI retrieval gate. | requirement.v1 -> plan.v1 + docs/rag/<index>.md |
| `design-agent-tools` | Use before giving an agent its first tool, when an agent loops, retries, misuses arguments or takes an action nobody authorised, or when adding a write capability to an existing agent. | requirement.v1 -> plan.v1 + docs/agents/<agent>-tools.md |
| `harden-prompt` | Use before changing a live prompt, when output parsing fails intermittently, when a prompt lives inline in application code, or when a model upgrade is planned. | requirement.v1 -> review.v1 + prompts/<name>/v<N>.md |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `build-eval-suite` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `build-rag-pipeline` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `design-agent-tools` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `harden-prompt` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-data

4 skill. [Pagina del plugin](/foundry/it/plugins/data/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `evaluate-model` | `/foundry-data:evaluate-model [model-card] [--subgroup column]` | `/foundry-data:evaluate-model models/churn-v3.md --subgroup region` |
| `explore-dataset` | `/foundry-data:explore-dataset [dataset-path] [--question "..."]` | `/foundry-data:explore-dataset data/orders.csv --question "does the refund rate differ by channel?"` |
| `productionise-notebook` | `/foundry-data:productionise-notebook [notebook-or-script-path] [--target batch\|service\|scheduled\|jar]` | `/foundry-data:productionise-notebook notebooks/churn.ipynb --target batch` |
| `train-model` | `/foundry-data:train-model [dataset-profile] [--task classification\|regression\|forecasting\|ranking]` | `/foundry-data:train-model data/orders.profile.md --task classification` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `evaluate-model` | Use before a model is approved for production, before a stakeholder repeats an accuracy or R² number in a meeting, when a metric was picked before the problem was understood, or when subgroup or fairness performance has never been checked. Produces docs/models/<model>.evaluation.md. | plan.v1 (from train-model) -> review.v1 + docs/models/<model>.evaluation.md |
| `explore-dataset` | Use when starting a new analysis or ML project, when someone hands over a dataset with no documentation, before any modelling pipeline is built on top of it, or when a model's suspiciously high accuracy needs an explanation. Produces docs/data/<dataset>.profile.md and a leakage checklist. | requirement.v1 -> plan.v1 + docs/data/<dataset>.profile.md |
| `productionise-notebook` | Use when a notebook produces a result someone wants to rely on repeatedly, before a model or analysis moves from "someone's laptop" to a shared or scheduled environment, when a notebook cannot be re-run top-to-bottom and reproduce its own output, or when there is no plan for noticing when a shipped model goes stale. Produces src/<module>/, tests, a pinned environment manifest, and a monitoring checklist. | docs/models/<model>.card.md -> src/<module>/ + .foundry/runbooks/<model>-monitoring.md |
| `train-model` | Use when a dataset has already been explored and judged sufficient, before writing "the model achieves X%" anywhere, when someone proposes adding model complexity without a baseline comparison, or when a Java data-mining pipeline (regression trees, pattern mining) needs the same rigour as a Python one. Produces docs/models/<model>.card.md and a versioned training run. | plan.v1 (from explore-dataset) -> plan.v1 + docs/models/<model>.card.md |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `evaluate-model` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `mcp:blackboard_read` | `foundry-data:model-evaluator` | sì |
| `explore-dataset` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `foundry-data:data-analyst` | sì |
| `productionise-notebook` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `foundry-data:mlops-engineer` | no |
| `train-model` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `foundry-data:ml-engineer` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-ops

5 skill. [Pagina del plugin](/foundry/it/plugins/ops/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `containerise` | `/foundry-ops:containerise [--stack node\|angular\|java\|python] [--registry <host>] [--no-compose]` | `/foundry-ops:containerise --stack node --registry ghcr.io` |
| `deploy-strategy` | `/foundry-ops:deploy-strategy [service] [--strategy rolling\|blue-green\|canary] [--dry-run]` | `/foundry-ops:deploy-strategy orders-service --strategy canary --dry-run` |
| `provision-environment` | `/foundry-ops:provision-environment [env-name] [--cloud aws\|azure\|gcp] [--layer network\|data\|platform\|apps] [--plan-only]` | `/foundry-ops:provision-environment staging --cloud aws --layer network --plan-only` |
| `release` | `/foundry-ops:release [--bump auto\|major\|minor\|patch] [--promote <env>] [--dry-run]` | `/foundry-ops:release --bump auto --promote staging --dry-run` |
| `scaffold-pipeline` | `/foundry-ops:scaffold-pipeline [--type node\|angular\|maven\|gradle\|container] [--deploy k8s\|paas\|none] [--dry-run]` | `/foundry-ops:scaffold-pipeline --type node --deploy none --dry-run` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `containerise` | Use when a project needs its first container, when an image is oversized or slow to build, when it runs as root, or when SIGTERM handling and local dev parity need fixing. | repository -> Dockerfile + .dockerignore + compose.dev.yaml + review.v1 |
| `deploy-strategy` | Use before the first production deploy, after a bad rollout, when adopting progressive delivery, or when nobody can state how a rollback happens. | service + measurements -> manifests + .foundry/runbooks/rollback-<service>.md + adr.v1 |
| `provision-environment` | Use when adding staging or production, splitting a shared account, moving from local state to remote, or replacing long-lived cloud keys with OIDC federation. | environment request -> IaC root module + backend + identity + risk.v1 |
| `release` | Use when cutting a release, promoting a build between environments, or coordinating a multi-service release with version skew. | commit range -> version + CHANGELOG + tag + artefacts + handoff.v1 |
| `scaffold-pipeline` | Use when a repository has no CI, when CI covers only tests, or when an existing pipeline needs OIDC, SHA-pinned actions and least-privilege permissions. | repository -> .github/workflows/*.yml + plan.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `containerise` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `deploy-strategy` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `provision-environment` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `release` | `sonnet` | `medium` | solo tu | tutti gli strumenti |  | no |
| `scaffold-pipeline` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-pmo

12 skill. [Pagina del plugin](/foundry/it/plugins/pmo/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `forecast-delivery` | `/foundry-pmo:forecast-delivery [--items 45] [--periods 12] [--trials 10000] [--dora] [--diagnose]` | `/foundry-pmo:forecast-delivery --items 45 --periods 12 --dora` |
| `github-setup` | `/foundry-pmo:github-setup [--labels] [--milestones] [--project] [--protection] [--templates] [--all] [--dry-run]` | `/foundry-pmo:github-setup --labels --milestones --dry-run` |
| `groom-backlog` | `/foundry-pmo:groom-backlog [--milestone "M2"] [--limit 50] [--dry-run] [--close-stale]` | `/foundry-pmo:groom-backlog --milestone "M2" --limit 50 --dry-run` |
| `jira-setup` | `/foundry-pmo:jira-setup [--project KEY] [--types] [--workflow] [--fields] [--board] [--filters] [--all] [--dry-run]` | `/foundry-pmo:jira-setup --project ACME --workflow --board --dry-run` |
| `risk-review` | `/foundry-pmo:risk-review [--full] [--since 2026-07-27] [--escalate-only]` | `/foundry-pmo:risk-review --since 2026-11-24 --escalate-only` |
| `roadmap` | `/foundry-pmo:roadmap [--revise] [--horizon 2q] [--plan .foundry/blackboard/<wave>/roadmap-planner.json]` | `/foundry-pmo:roadmap --revise --horizon 2q` |
| `run-retrospective` | `/foundry-pmo:run-retrospective [--format timeline\|starfish\|5whys\|sailboat] [--check-previous] [--dry-run]` | `/foundry-pmo:run-retrospective --format starfish --check-previous` |
| `run-sprint` | `/foundry-pmo:run-sprint [--plan \| --daily \| --review \| --close] [--sprint "S14"] [--dry-run]` | `/foundry-pmo:run-sprint --plan --sprint "S14" --dry-run` |
| `slack-workflow` | `/foundry-pmo:slack-workflow [--design] [--audit] [--incident] [--channel "#alerts-api"] [--dry-run]` | `/foundry-pmo:slack-workflow --design --channel "#alerts-api" --dry-run` |
| `status-report` | `/foundry-pmo:status-report [--milestone "M2"] [--since 2026-08-13] [--plan .foundry/blackboard/<wave>/roadmap-planner.json]` | `/foundry-pmo:status-report --milestone "M2" --since 2026-11-24` |
| `sync-tracker` | `/foundry-pmo:sync-tracker [--provider github\|jira\|linear\|gitlab] [--project KEY] [--since 90d] [--no-history] [--dry-run]` | `/foundry-pmo:sync-tracker --provider github --since 90d --dry-run` |
| `write-requirements` | `/foundry-pmo:write-requirements [--from docs/notes.md] [--kind nfr] [--check-only]` | `/foundry-pmo:write-requirements --from docs/notes.md --kind nfr` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `forecast-delivery` | Use before committing to a deadline, when a stakeholder asks for a date, when setting WIP limits, or when a board is slow for unclear reasons. Not for cost estimation, not for facilitating ceremonies, not for reading a tracker's API. | tracker-item.v1 + plan.v1 -> review.v1 with a forecast distribution |
| `github-setup` | Use when starting a repository or bringing an existing one under governance. Not for CI pipeline design, deployment, or secret management. | plan.v1 -> GitHub repository configuration + handoff.v1 |
| `groom-backlog` | Use before a sprint or milestone starts, or whenever the top of the backlog cannot be pulled. Not for roadmap planning or writing requirements from scratch. | live tracker + requirement.v1 -> plan.v1 (ready queue) + gh mutations |
| `jira-setup` | Use when starting a Jira project, when a board's states cannot be mapped, or when reports disagree with the board. Not for GitHub governance, not for deciding process, not for writing requirements. | plan.v1 -> Jira project configuration + handoff.v1 |
| `risk-review` | Use at a milestone gate, on a fixed cadence, or after any event that changed the plan. Not for security threat modelling or legal rulings. | plan.v1 + prior risk.v1 + repo signals -> updated risk.v1 + escalations |
| `roadmap` | Use when starting a project, planning a quarter, or when a re-planning trigger has fired and the existing roadmap must be revised rather than rewritten. Not for sprint planning or task breakdown. | requirement.v1 + capacity -> plan.v1 + ROADMAP.md |
| `run-retrospective` | Use at the end of a Sprint or iteration, after a painful delivery, or when the same complaint keeps returning. Not for production incident postmortems, not for evaluating people, and not for deciding scope. | tracker-item.v1 + team input -> review.v1 with one owned action |
| `run-sprint` | Use to start, run or close a Sprint, or to repair one that produced no usable Increment. Not for ordering the backlog, writing requirements, forecasting a release date, or configuring a board. | plan.v1 + tracker-item.v1 -> Sprint Goal, Sprint Backlog, review.v1 |
| `slack-workflow` | Use when connecting a tracker, pipeline or alerting system to Slack, before granting a bot token, or when a channel has become unreadable. Not for Slack app development, not for deciding what to build, not for reading channel history out of curiosity. | handoff.v1 + risk.v1 -> Slack configuration + handoff.v1 |
| `status-report` | Use for a periodic report, a milestone checkpoint, or a stakeholder update. Never assembled from narrative memory. | plan.v1 + live repository data -> docs/status/YYYY-MM-DD-status.md + handoff.v1 |
| `sync-tracker` | Use before any forecast, sprint report or tracker migration, and whenever a project's work lives somewhere other than GitHub. Not for deciding priority, not for repository governance, not for posting notifications. | live tracker -> tracker-item.v1[] + handoff.v1 |
| `write-requirements` | Use before planning or building anything whose success criteria are not yet written down. Not for roadmap sequencing or backlog mechanics. | stakeholder intent -> requirement.v1 + docs/requirements/*.md |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `forecast-delivery` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-pmo:flow-analyst` | no |
| `github-setup` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-pmo:github-operator` | no |
| `groom-backlog` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-pmo:backlog-manager` | no |
| `jira-setup` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-pmo:tracker-operator` | no |
| `risk-review` | `opus` | `high` | tu o Claude | tutti gli strumenti | `foundry-pmo:risk-manager` | no |
| `roadmap` | `opus` | `high` | tu o Claude | tutti gli strumenti | `foundry-pmo:roadmap-planner` | no |
| `run-retrospective` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-pmo:scrum-facilitator` | no |
| `run-sprint` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-pmo:scrum-facilitator` | no |
| `slack-workflow` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-pmo:slack-operator` | no |
| `status-report` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-pmo:delivery-reporter` | sì |
| `sync-tracker` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-pmo:tracker-operator` | no |
| `write-requirements` | `opus` | `high` | tu o Claude | tutti gli strumenti | `foundry-pmo:requirements-analyst` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-business

7 skill. [Pagina del plugin](/foundry/it/plugins/business/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-agent-fleet` | `/foundry-business:audit-agent-fleet [<agents-dir>...] [--roster <file>] [--root <project>] [--names <file>]` | `/foundry-business:audit-agent-fleet .claude/agents --roster fleet-roster.json --root .` |
| `compute-metrics` | `/foundry-business:compute-metrics [<metric name>] [--root <project>]` | `/foundry-business:compute-metrics trial-conversion --root .` |
| `design-role-fleet` | `/foundry-business:design-role-fleet [--wave <id>] [--functions <file>]` | `/foundry-business:design-role-fleet --wave w1 --functions functions.json` |
| `frame-strategy` | `/foundry-business:frame-strategy "<question>" \| <case-id> [--check]` | `/foundry-business:frame-strategy "Which customers do we build the first paid version for?"` |
| `grade-evidence` | `/foundry-business:grade-evidence <claims.json>` | `/foundry-business:grade-evidence claims.json` |
| `map-process` | `/foundry-business:map-process "<process>" \| <process-id> [--check]` | `/foundry-business:map-process "Send the monthly invoices"` |
| `review-decisions` | `/foundry-business:review-decisions [--root <project>] [--on YYYY-MM-DD]` | `/foundry-business:review-decisions --root . --on 2026-12-08` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-agent-fleet` | Use when you inherit or review a multi-agent setup, before adding roles, after a protocol change to check how many files still carry the old rule, or on a schedule. Not for permission rules, hooks or MCP configuration (use foundry-core audit-agent-surface), application code, or designing new roles (use design-role-fleet). | agent definitions + parked items -> measured drift report |
| `compute-metrics` | Use when a report, review or key result names a number such as churn, conversion, revenue or activation, when two documents disagree on one, or when someone asks what a metric means here. Missing data is reported as not measured, never as zero. Not for statistics on a dataset (foundry-data) or for accounting figures that need a person's sign-off. | metric registry + CSV export -> value with window, row count and file hash |
| `design-role-fleet` | Use before adding, splitting or merging roles in a multi-agent setup, when a business function has no owner, or when a proposed role cannot name the artifact it will produce this month. Not for writing role files, hiring people, orchestrating waves or auditing an existing fleet (use audit-agent-fleet). | work inventory -> plan.v1 (roles, perimeters, dormancy) |
| `frame-strategy` | Use when someone asks which market, customer, product or direction to pick, whether to stop something, or wants to see an earlier choice and its reason. Never chooses, and never signs for the person. Not for choosing a technology (foundry-research evaluate-technology), a full financial plan (foundry-economics business-plan), positioning text (foundry-growth), or reviewing decisions already past their date (review-decisions). | a question + the project's evidence -> strategy-cases, strategy-options and strategy-scores, checked |
| `grade-evidence` | Use before a claim about market size, demand, competitors or a pricing assumption is used to decide anything, when an evidence list is being assembled or reviewed, or when a claim's source is unclear. Not for substantiating outbound marketing copy (the foundry-growth guard-claims hook), statistical analysis (foundry-data) or running interviews. | claims.json -> grade table with UNKNOWN and exclusions |
| `map-process` | Use when a recurring task stalls, takes longer than anyone can explain, depends on one person's memory, or before automating it. Not for writing the runbook itself (foundry-core runbook), measuring a delivery board (foundry-pmo flow-analyst), or designing agent roles (design-role-fleet). | a recurring task as people describe it -> processes and process-steps, checked |
| `review-decisions` | Use on a weekly schedule, when review-due reports overdue items, or before a decision is cited as settled. Writes nothing without a measurement. Not for authoring architecture decisions (foundry-dev write-adr), legal conclusions (foundry-legal) or financial verification (foundry-economics). | docs/adr + parked items -> measured outcomes and dispositions |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-agent-fleet` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`; Strumenti vietati: `Write`, `Edit` |  | no |
| `compute-metrics` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)` |  | no |
| `design-role-fleet` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `mcp:blackboard_write`; Strumenti vietati: `Write`, `Edit` |  | no |
| `frame-strategy` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `grade-evidence` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`; Strumenti vietati: `Write`, `Edit` |  | no |
| `map-process` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `review-decisions` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `mcp:memory_write` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-economics

6 skill. [Pagina del plugin](/foundry/it/plugins/economics/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `ai-spend-report` | `/foundry-economics:ai-spend-report [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--model <id>]` | `/foundry-economics:ai-spend-report --since 2026-11-01 --until 2026-11-30` |
| `budget-tracking` | `/foundry-economics:budget-tracking [setup\|review] [--period YYYY-MM]` | `/foundry-economics:budget-tracking review --period 2026-11` |
| `business-plan` | `/foundry-economics:business-plan [venture or product name] [--horizon 5] [--rate 0.12]` | `/foundry-economics:business-plan "Acme Invoicing" --horizon 5 --rate 0.12` |
| `cash-forecast` | `/foundry-economics:cash-forecast [--weeks N]` | `/foundry-economics:cash-forecast --weeks 13` |
| `estimate-project` | `/foundry-economics:estimate-project [scope or path to plan.v1] [--class order-of-magnitude\|budgetary\|definitive]` | `/foundry-economics:estimate-project docs/scope.md --class budgetary` |
| `tco-model` | `/foundry-economics:tco-model [system or option name] [--horizon 5] [--rate 0.08]` | `/foundry-economics:tco-model "self-hosted Postgres" --horizon 5 --rate 0.08` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `ai-spend-report` | Use when asked what Claude Code is costing, which agent is expensive, whether a model downgrade is safe, or whether the memory system pays for itself. Reads prices only from pricing.json and reports token counts with no money when it is absent. | events.jsonl + pricing.json -> estimate.v1 |
| `budget-tracking` | Use when a project has a budget and someone must know whether it will hold, when a monthly cost review is due, when a variance needs explaining, or when a re-baseline is being proposed. Turns a one-off estimate into a control instrument. | estimate.v1 -> estimate.v1 + risk.v1 |
| `business-plan` | Use for build-or-not decisions, board and funding papers, new product lines, and any argument that ends in "it will pay for itself". | estimate.v1 -> estimate.v1 + risk.v1 |
| `cash-forecast` | Use when asked "how long does our money last", "can we pay salaries in March", "what if a client pays less", or before a hire, a purchase or a loan talk. Every sum is made by a tested script, never by the model. | bank export + cash-plan.json -> cash-forecast.json + cash-forecast.md |
| `estimate-project` | Use when asked how much something will cost or how long it will take, when a plan needs numbers before commitment, or when an existing estimate must be re-baselined. | plan.v1 -> estimate.v1 |
| `tco-model` | Use for build-vs-buy decisions, vendor comparisons, architecture choices with different run-cost profiles, and any time someone quotes a build cost as if it were the cost. | estimate.v1 -> estimate.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `ai-spend-report` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-economics:ai-cost-controller` | sì |
| `budget-tracking` | `opus` | `high` | tu o Claude | tutti gli strumenti | `foundry-economics:cost-engineer` | no |
| `business-plan` | `opus` | `high` | tu o Claude | tutti gli strumenti | `foundry-economics:business-case-analyst` | no |
| `cash-forecast` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `estimate-project` | `opus` | `high` | tu o Claude | tutti gli strumenti | `foundry-economics:cost-engineer` | no |
| `tco-model` | `opus` | `high` | tu o Claude | tutti gli strumenti | `foundry-economics:cost-engineer` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-tax

1 skill. [Pagina del plugin](/foundry/it/plugins/tax/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `prepare-tax-questions` | `/foundry-tax:prepare-tax-questions [year or period]` | `/foundry-tax:prepare-tax-questions 2026` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `prepare-tax-questions` | Use when someone asks "what do I have to pay and when", "can I deduct this", "do I charge VAT to this customer", before a meeting with the accountant, or at the first sale, employee or server in a new country. | contracts + official pages -> tax-positions + obligations registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `prepare-tax-questions` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-deals

1 skill. [Pagina del plugin](/foundry/it/plugins/deals/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `build-data-room` | `/foundry-deals:build-data-room [sale\|purchase\|funding]` | `/foundry-deals:build-data-room sale` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `build-data-room` | Use when someone says "we are selling", "a buyer wants to look at our documents", "prepare the data room" or "are we ready for due diligence". | project documents -> .foundry/registers/data-room.json |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `build-data-room` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-legal

5 skill. [Pagina del plugin](/foundry/it/plugins/legal/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `accessibility-statement` | `/foundry-legal:accessibility-statement [--instrument en301549\|section508\|wcag] [--scope path-or-url-pattern] [--audit-existing]` | `/foundry-legal:accessibility-statement --instrument en301549 --scope https://example.com/app/*` |
| `compliance-scan` | `/foundry-legal:compliance-scan [--packs eu,it,global-baseline] [--profile path] [--theme privacy\|ai\|accessibility\|licensing] [--dry-run]` | `/foundry-legal:compliance-scan --packs eu,it,global-baseline --theme privacy` |
| `entity-register` | `/foundry-legal:entity-register [entity name]` | `/foundry-legal:entity-register "Example S.r.l."` |
| `licence-audit` | `/foundry-legal:licence-audit [--conveyance saas\|binary\|container\|onprem\|library] [--notice-only] [--fail-on copyleft\|unknown]` | `/foundry-legal:licence-audit --conveyance saas --fail-on copyleft` |
| `privacy-review` | `/foundry-legal:privacy-review [path] [--flow entry\|storage\|logs\|deletion\|rights\|transfers] [--store-inventory-only]` | `/foundry-legal:privacy-review src --flow deletion` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `accessibility-statement` | Use before publishing or refreshing a statement, before a tender accessibility section, or after an accessibility complaint. Not legal advice. | audit evidence -> conformance claim + accessibility statement draft |
| `compliance-scan` | Use when asked whether a project is compliant with GDPR, the EU AI Act, SOC 2, WCAG or any packaged framework, before a tender or a security questionnaire, or after a material architecture change. Not legal advice. | project + packs/*.json -> compliance-check.v1[] + gap report |
| `entity-register` | Use when someone asks "what does my company have to file", "when are the accounts due", after a company is formed, moved or closed, or when a new country is added. It files and signs nothing. Not for contracts, for tax returns or for checking code against a law (compliance-scan). Not legal advice. | register extracts + official pages read today -> legal-entities.json and rows of obligations.json, checked |
| `licence-audit` | Use before a release, before funding or acquisition diligence, when adding a dependency with an unfamiliar licence, or when a customer asks for a licence report. Not legal advice. | lockfiles + artefact -> SBOM + licence inventory + conflicts + NOTICE draft |
| `privacy-review` | Use before launching a feature that touches personal data, when writing or updating a DPIA, when a data subject request cannot be fulfilled, or when preparing a record of processing activities. Not legal advice. | codebase -> store inventory + data flow map + compliance-check.v1[] |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `accessibility-statement` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `foundry-legal:accessibility-compliance-analyst` | sì |
| `compliance-scan` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `foundry-legal:compliance-engine` | sì |
| `entity-register` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `licence-audit` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `foundry-legal:licence-analyst` | sì |
| `privacy-review` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `foundry-legal:privacy-engineer` | sì |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-growth

6 skill. [Pagina del plugin](/foundry/it/plugins/growth/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-personal-brand` | `/foundry-growth:audit-personal-brand [--for hiring\|clients\|collaborators\|speaking]` | `/foundry-growth:audit-personal-brand --for speaking` |
| `build-audience` | `/foundry-growth:build-audience [--hours-per-week N] [--horizon 12w] [--no-list]` | `/foundry-growth:build-audience --hours-per-week 4 --horizon 12w` |
| `find-collaborators` | `/foundry-growth:find-collaborators [--gap skill\|capacity\|credibility\|access] [--trial]` | `/foundry-growth:find-collaborators --gap capacity --trial` |
| `plan-launch` | `/foundry-growth:plan-launch [--date YYYY-MM-DD] [--channel <name>,<name>]` | `/foundry-growth:plan-launch --date 2027-02-10 --channel hackernews,devto` |
| `position-project` | `/foundry-growth:position-project [--against <alternative>] [--audience <segment>]` | `/foundry-growth:position-project --against "a shell script" --audience "solo maintainers"` |
| `prepare-fundraise` | `/foundry-growth:prepare-fundraise [--type grant\|angel\|vc\|sponsorship\|bootstrap]` | `/foundry-growth:prepare-fundraise --type grant` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-personal-brand` | Use before a job search, a funding round, a CFP submission or a collaboration approach, when what a stranger finds no longer matches what you can do, or when your best work is invisible. Produces docs/growth/personal-brand.md. | requirement.v1 -> review.v1 + docs/growth/personal-brand.md |
| `build-audience` | Use when a project has shipped and nobody knows it exists, when publishing started and then stopped, when someone asks what to write about, or when nobody can say which number would prove the publishing is working. Produces docs/growth/audience-plan.md and plan.v1. | adr.v1 (positioning) -> plan.v1 + docs/growth/audience-plan.md |
| `find-collaborators` | Use when a project has outgrown one person, when a needed skill is missing, when looking for a co-founder, co-maintainer, co-author or research partner, before sending any outreach, or when a previous collaboration ended badly and the next one must not. Produces docs/growth/collaborators.md. Refuses scraped lists and mass identical messages, and hands contracts, IP assignment and employment classification to foundry-legal. | requirement.v1 -> plan.v1 + docs/growth/collaborators.md |
| `plan-launch` | Use when a launch date is being discussed, before anything is announced publicly, after a previous launch landed flat, or when someone asks where to post this. Produces docs/growth/launch-plan.md and plan.v1. Concludes "not ready, postpone" when the gate is red. | adr.v1 (positioning) -> plan.v1 + docs/growth/launch-plan.md |
| `position-project` | Use before a landing page, launch, pitch or README rewrite, when the current description would fit three other projects, or when two people on the team answer "who is this for" differently. Produces docs/growth/positioning.md and an adr.v1. | repository + requirement.v1 -> adr.v1 + docs/growth/positioning.md |
| `prepare-fundraise` | Use before approaching any funder, when a grant call or programme is being considered, when a deck exists but has never been stress-tested, or when someone asks "are we ready to raise". Produces docs/growth/fundraising/. | requirement.v1 -> review.v1 + docs/growth/fundraising/ |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-personal-brand` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search`, `mcp:memory_write` | `foundry-growth:personal-brand-strategist` | no |
| `build-audience` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search`, `mcp:memory_write`, `mcp:runbook_list`, `mcp:runbook_get` | `foundry-growth:audience-builder` | no |
| `find-collaborators` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-growth:collaborator-scout` | no |
| `plan-launch` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-growth:launch-strategist` | no |
| `position-project` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `foundry-growth:positioning-strategist` | no |
| `prepare-fundraise` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search` | `foundry-growth:fundraising-strategist` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-people

1 skill. [Pagina del plugin](/foundry/it/plugins/people/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `plan-capacity` | `/foundry-people:plan-capacity [--plan <path>] [--check]` | `/foundry-people:plan-capacity --plan ROADMAP.md` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `plan-capacity` | Use before committing to a milestone, when a plan leans on one person, or when someone asks what is missing to deliver it. Never rates, ranks or compares people, and never says who to hire, keep or let go. Not for finding a collaborator (foundry-growth find-collaborators), forecasting a date (foundry-pmo forecast-delivery), or designing agent roles (foundry-business design-role-fleet). | a plan + what holders can show -> skill-needs, skill-holders and skills-held, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `plan-capacity` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-assurance

3 skill. [Pagina del plugin](/foundry/it/plugins/assurance/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `plan-internal-audit` | `/foundry-assurance:plan-internal-audit [year]` | `/foundry-assurance:plan-internal-audit 2027` |
| `prepare-audit-file` | `/foundry-assurance:prepare-audit-file [request list file]` | `/foundry-assurance:prepare-audit-file audit/request-list.csv` |
| `test-controls` | `/foundry-assurance:test-controls [control]` | `/foundry-assurance:test-controls "payments are approved by a second person"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `plan-internal-audit` | Use for a yearly internal audit plan, when someone asks "what should we check first", or when a planned examination is late. Not for testing one control (test-controls), for the documents an examiner asked for (prepare-audit-file) or for a review of code (foundry-core audit sweep). | the owner's answers + project files -> .foundry/registers/audit-units.json, checked |
| `prepare-audit-file` | Use when someone sends a request list ("prepared by client", PBC list, documents for the audit, documents for the grant check) or when an examination has a date. It sends nothing and gives no opinion. Not for testing whether a control works (test-controls), for deciding what to examine (plan-internal-audit) or for checking code against a law (foundry-legal compliance-scan). | request list + project files -> .foundry/registers/audit-requests.json, checked |
| `test-controls` | Use when someone asks "does this approval really happen", "test our controls", or before an examiner tests them. The person chooses the sample; this skill never picks or sizes one. Not for collecting requested documents (prepare-audit-file), for deciding what to examine (plan-internal-audit) or for testing software (foundry-quality test-plan). | one control + its records -> .foundry/registers/control-tests.json, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `plan-internal-audit` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-audit-file` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `test-controls` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-risk

3 skill. [Pagina del plugin](/foundry/it/plugins/risk/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `enterprise-risk-register` | `/foundry-risk:enterprise-risk-register [--review]` | `/foundry-risk:enterprise-risk-register --review` |
| `map-obligations` | `/foundry-risk:map-obligations [law, contract or area]` | `/foundry-risk:map-obligations contracts/example-customer.pdf` |
| `plan-continuity` | `/foundry-risk:plan-continuity [activity]` | `/foundry-risk:plan-continuity "taking orders"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `enterprise-risk-register` | Use when someone asks "what could go wrong with the company", before a board meeting, a loan, an insurance renewal or a new market, and when a review day has passed. Not for the risks of one project's delivery (foundry-pmo risk-review), for security threats in a system (foundry-dev threat-model) or for deciding whether a law applies. | the owner's answers + project files -> .foundry/registers/enterprise-risks.json, checked |
| `map-obligations` | Use when someone asks "which rules apply to us and are we doing something about each", before an inspection, a big customer's questionnaire or a new market, or when a law or a contract changed. Not for assessing code against a packaged law (foundry-legal compliance-scan), for due dates (the obligations calendar) or for deciding what a law requires. Not legal advice. | sources read today + the owner's answers -> .foundry/registers/obligation-controls.json, checked |
| `plan-continuity` | Use when someone asks "what happens if the supplier, the server or the only person who knows goes away", for a continuity plan a customer asked for, or when a recovery exercise is old. Not for service targets of software (foundry-quality define-slo), an incident that is happening now, or backup configuration. | the owner's answers + exercise records -> .foundry/registers/critical-activities.json, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `enterprise-risk-register` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `map-obligations` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `plan-continuity` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-sales

1 skill. [Pagina del plugin](/foundry/it/plugins/sales/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `check-promotions` | `/foundry-sales:check-promotions [shop export file]` | `/foundry-sales:check-promotions exports/products.csv` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-promotions` | Use before publishing a discount or a coupon, when two offers can be combined, or after exporting a product catalogue. It sets no price, publishes nothing and contacts no customer. Not for what to charge (foundry-economics business-plan) or the wording of the announcement. | price list and offers -> registers, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-promotions` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-support

1 skill. [Pagina del plugin](/foundry/it/plugins/support/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `report-experience` | `/foundry-support:report-experience [study file]` | `/foundry-support:report-experience study.json` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `report-experience` | Use before quoting a satisfaction score in a report, a page or a message, after exporting survey answers, or when someone gives a score with no file behind it. It sends no survey and contacts no customer. Not for research with a brief and a sample (foundry-research report-survey). | raw answers and study -> figures with their base |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `report-experience` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-marketing

3 skill. [Pagina del plugin](/foundry/it/plugins/marketing/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `design-image-set` | `/foundry-marketing:design-image-set [image set folder]` | `/foundry-marketing:design-image-set social/release-card` |
| `prepare-post` | `/foundry-marketing:prepare-post [package folder]` | `/foundry-marketing:prepare-post social/post-2027-01-12` |
| `prepare-video` | `/foundry-marketing:prepare-video [video folder or subtitle file]` | `/foundry-marketing:prepare-video social/demo-video` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `design-image-set` | Use when images leave the project to be looked at. It calls no image generator. Not for interface design (foundry-dev), a logo or brand direction, video, or print colour. | message and formats -> SVG sources, exports, measurements |
| `prepare-post` | Use for a release announcement, a LinkedIn, X or Mastodon post, or a post with a video or images, and before publishing text someone else drafted. It publishes, sends and schedules nothing. Not for launch timing (foundry-growth plan-launch), a publishing cadence (build-audience) or making images and video. | brief and sources -> post package, checked |
| `prepare-video` | Use for a demo, a release or vertical video, or to check SRT and VTT files. It renders, generates and publishes nothing. Not for a post's text (prepare-post) or images (design-image-set). | brief and finished file -> script, storyboard, subtitles, delivery checks |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `design-image-set` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-post` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-video` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-games

1 skill. [Pagina del plugin](/foundry/it/plugins/games/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `verify-game` | `/foundry-games:verify-game [Godot project folder]` | `/foundry-games:verify-game ./my-game` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `verify-game` | Check a Godot 4 game before saying it works or releasing it. One check starts it without a window and reads the log instead of the exit code, so that a script error, a lost resource, an empty test run, an early end or a hang is not reported as success. The other asks that every image, sound, font and model has an author, a source and a licence, finds res:// paths that are missing or differ in capital letters, and writes the credits page. Godot only; not for Unity, Unreal or web games, and it does not judge whether a game is good. | Godot project folder -> run result and asset result (0/1/2), credits page |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `verify-game` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-oss

5 skill. [Pagina del plugin](/foundry/it/plugins/oss/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `bootstrap-oss` | `/foundry-oss:bootstrap-oss [repo-path] [--band B0\|B1\|B2\|B3] [--dry-run]` | `/foundry-oss:bootstrap-oss . --band B1 --dry-run` |
| `rfc` | `/foundry-oss:rfc <new\|discuss\|decide\|record> [rfc-number-or-slug]` | `/foundry-oss:rfc new retry-budget` |
| `security-advisory` | `/foundry-oss:security-advisory <intake\|score\|plan\|publish> [report-id]` | `/foundry-oss:security-advisory intake report-2026-014` |
| `triage-inbox` | `/foundry-oss:triage-inbox [--limit 100] [--since 30d] [--apply\|--dry-run] [--only issues\|prs]` | `/foundry-oss:triage-inbox --limit 50 --since 30d --dry-run --only issues` |
| `version-bump` | `/foundry-oss:version-bump [--from <tag>] [--to HEAD] [--write-changelog]` | `/foundry-oss:version-bump --from v0.2.8 --to HEAD --write-changelog` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `bootstrap-oss` | Use when a repository is going public, when its community files are missing or stale, or when an audit reports a governance gap. Not for triaging issues or cutting a release. | repository state -> tailored community health files |
| `rfc` | Use when a change needs a major release, adds a dependency, changes a format or a default, or is too large to review as a pull request. Not for bug fixes, docs or refactors with no observable change. | proposal -> accepted/rejected RFC + adr.v1 + fact.v1 |
| `security-advisory` | Use when a vulnerability is reported privately, when one is found internally, or when a public issue turns out to contain an undisclosed flaw. Not for routine bug triage or for publishing a normal release. | private vulnerability report -> fix, GHSA advisory, credited disclosure |
| `triage-inbox` | Use for a backlog sweep, a triage rota shift, or before a release when the inbox must be cleared. Not for fixing the bugs, reviewing code, or changing policy. | open issues + PRs -> review.v1 + prioritised action script |
| `version-bump` | Use before tagging a release, when reviewing whether a change is breaking, or when a release-please style bot proposes a version you do not trust. Not for publishing, tagging or signing artifacts. | git diff -> version decision (review.v1) + CHANGELOG + migration guide |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `bootstrap-oss` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `rfc` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `security-advisory` | `sonnet` | `medium` | solo tu | tutti gli strumenti |  | no |
| `triage-inbox` | `sonnet` | `medium` | tu o Claude | Strumenti vietati: `Edit` |  | no |
| `version-bump` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-security

1 skill. [Pagina del plugin](/foundry/it/plugins/security/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `triage-alerts` | `/foundry-security:triage-alerts` (nessun argomento) | `/foundry-security:triage-alerts` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `triage-alerts` | Use when alerts arrive and nobody can tell the ignored ones from the judged ones. Defensive only, it reads saved alerts and logs, changes nothing and probes nothing. Not for writing detection rules or running an incident. | saved alerts -> alert-queue register, escalations as handoffs |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `triage-alerts` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `mcp:blackboard_write`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-service

1 skill. [Pagina del plugin](/foundry/it/plugins/service/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `transition-to-run` | `/foundry-service:transition-to-run` (nessun argomento) | `/foundry-service:transition-to-run` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `transition-to-run` | Use before declaring a system in service, or when a system others use has no written contract. Not for writing the objectives (use define-slo), deploying, or running an incident. | landscape, runbooks and SLO files -> services and readiness registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `transition-to-run` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-platforms

1 skill. [Pagina del plugin](/foundry/it/plugins/platforms/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `record-platform` | `/foundry-platforms:record-platform` (nessun argomento) | `/foundry-platforms:record-platform` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `record-platform` | Use before working on a packaged platform or before the vendor's next release. It reads project files only and never signs in to a tenant. | repository and owner answers -> platform-profile and customisations registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `record-platform` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## foundry-workflow

7 skill. [Pagina del plugin](/foundry/it/plugins/workflow/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `debug-root-cause` | `/foundry-workflow:debug-root-cause [failing command or symptom]` | `/foundry-workflow:debug-root-cause "npm test -- auth fails with a 500"` |
| `finish-branch` | `/foundry-workflow:finish-branch [base-branch]` | `/foundry-workflow:finish-branch main` |
| `receive-review` | `/foundry-workflow:receive-review [review.v2 file or pull request]` | `/foundry-workflow:receive-review .foundry/blackboard/feat-csv-1a2b3c4/code-reviewer.json` |
| `request-review` | `/foundry-workflow:request-review [base-ref]` | `/foundry-workflow:request-review main` |
| `shape-change` | `/foundry-workflow:shape-change [what you want to change]` | `/foundry-workflow:shape-change "export a report as CSV"` |
| `test-first` | `/foundry-workflow:test-first [behaviour to implement]` | `/foundry-workflow:test-first "quote a field that holds a comma"` |
| `write-plan` | `/foundry-workflow:write-plan [design record or requirement]` | `/foundry-workflow:write-plan .foundry/blackboard/feat-csv/shape-change.json` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `debug-root-cause` | Use when a test, build or running program misbehaves, or when a fix has already failed once. | symptom -> debug.v1 + regression test |
| `finish-branch` | Use when the work on a branch looks complete. | branch + reviews -> verdict |
| `receive-review` | Use when review comments arrive, from an agent or a person, before changing code. | review.v2 -> dispositions |
| `request-review` | Use after finishing a task or feature and before merging it. | commit range -> review.v2 |
| `shape-change` | Use when starting a feature or behaviour change whose design is not yet agreed. | request -> design.v1 |
| `test-first` | Use before writing code that changes behaviour, in any language. | behaviour -> test + code |
| `write-plan` | Use when a change takes more than one task or will be handed to another agent. | design.v1 -> plan.v2 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `debug-root-cause` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `finish-branch` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `receive-review` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `request-review` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `shape-change` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `test-first` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `write-plan` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
