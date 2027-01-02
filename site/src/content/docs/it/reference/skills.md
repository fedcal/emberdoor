---
title: Skill
description: "Ogni skill Emberdoor: il comando slash con il suo argument hint, un esempio, impostazioni di esecuzione e input/output, generati dai file delle skill."
sidebar:
  order: 12
last_reviewed: "2027-01-02"
---

174 skill sono distribuite con i plugin. Questa pagina è generata dal frontmatter di ogni `plugins/<plugin>/skills/<name>/SKILL.md` e da `site/scripts/data/skill-examples.json`; non modificarla a mano. Rigenerala con `node site/scripts/gen-skills.mjs`; la CI la esegue con `--check`.

Una skill si invoca come `/<plugin>:<skill> <argomenti>`. Nella colonna Invocazione `<x>` è obbligatorio e `[x]` è opzionale. Le skill che non impostano `model` o `effort` li ereditano dalla sessione.

## emberdoor-core

12 skill. [Pagina del plugin](/it/plugins/core/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `analyse-task` | `/emberdoor-core:analyse-task [key] [short\|full\|deep] [analysis\|analysis-changes\|draft]` | `/emberdoor-core:analyse-task PRE-70 full` |
| `audit-agent-surface` | `/emberdoor-core:audit-agent-surface [--scope user\|project\|all] [--path <dir>] [--fix] [--json]` | `/emberdoor-core:audit-agent-surface --scope project --json` |
| `contracts` | `/emberdoor-core:contracts list \| validate <schema> <path> \| new <name>` | `/emberdoor-core:contracts validate adr.v1 .emberdoor/blackboard/w1/solution-architect.json` |
| `develop-task` | `/emberdoor-core:develop-task [key] tests\|code\|documents\|checks\|changes\|prepare-release` | `/emberdoor-core:develop-task PRE-70 tests` |
| `diagnose-session` | `/emberdoor-core:diagnose-session <transcript.jsonl> [--excerpts] [--json] [--out <file>]` | `/emberdoor-core:diagnose-session ~/.claude/projects/my-project/session.jsonl --json` |
| `emberdoor-init` | `/emberdoor-core:emberdoor-init [profile]` | `/emberdoor-core:emberdoor-init angular-spring-enterprise` |
| `handoff` | `/emberdoor-core:handoff` (nessun argomento) | `/emberdoor-core:handoff` |
| `memory` | `/emberdoor-core:memory capture \| recall <query> \| prune \| index` | `/emberdoor-core:memory recall retry policy` |
| `orchestrate` | `/emberdoor-core:orchestrate [playbook] [goal]` | `/emberdoor-core:orchestrate feature-delivery "add CSV export to the orders page"` |
| `request-sign-off` | `/emberdoor-core:request-sign-off <file>` | `/emberdoor-core:request-sign-off docs/terms.md` |
| `runbook` | `/emberdoor-core:runbook list \| get <slug> \| write <slug>` | `/emberdoor-core:runbook get publish-release` |
| `token-budget` | `/emberdoor-core:token-budget [report \| plan \| audit]` | `/emberdoor-core:token-budget report` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `analyse-task` | Analyse one task before any code and write docs/tasks/<key>/analysis.md, with twelve parts, numbered conditions with two proofs each, at most five questions, and the table of what the task touches. Also turns a person's remarks into a new version. Started by the desktop app or by name. Not for developing, for several tasks at once, or for a question about the code. | task -> docs/tasks/<key>/analysis.md + handoff |
| `audit-agent-surface` | Use before trusting a machine with autonomous work, before or after installing a plugin or MCP server from anywhere, when permission mode has been loosened, or as a periodic check. Not for auditing application code, dependencies or infrastructure. | agent configuration -> finding.v1[] + review.v1 |
| `contracts` | Use when writing to the blackboard, when a contract validation error appears, or when designing a new agent's output. | artifact -> validation result |
| `develop-task` | Use when an analysis is approved and its work is to begin or go on, by name or from the desktop app. Not for work without an approved analysis, merging or publishing. | approved analysis -> one phase of the work + handoff |
| `diagnose-session` | Use when a session was slow, expensive, stuck or ignored its plan. Not for debugging code or billing; nothing leaves the machine. | transcript.jsonl + metrics log -> review.v1 with file:line evidence |
| `emberdoor-init` | Use when a project has no .emberdoor directory yet, when `emberdoor.mjs doctor` reports missing state, or when the user asks to set up Emberdoor here. | project -> .emberdoor state |
| `handoff` | Use when finishing a delegated task, ending a wave, or pausing work that someone else will resume. | work -> handoff.v2 |
| `memory` | Use when a decision or constraint has just been established, when you need to know what was decided before, or when the memory index exceeds its token budget. | session -> fact.v1 |
| `orchestrate` | Use when a task needs several specialists working in parallel with gates between stages, or when the user asks to orchestrate, fan out, or run a full cycle. | goal -> plan.v1 -> handoff.v2 per wave |
| `request-sign-off` | Use when terms, a tax or legal draft or any outward text is ready, or when someone asks who approved a document. Not for code review. | document -> .emberdoor/registers/sign-offs.json row |
| `runbook` | Use BEFORE starting any recurring or error-prone task (deploy, release, migration, incident, audit), and immediately AFTER finishing one that someone will repeat. | procedure -> .emberdoor/runbooks/<slug>.md |
| `token-budget` | Use when a session feels expensive, before starting long work, or when the user asks about cost, token usage or context pressure. | project -> token report |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `analyse-task` | ereditato | ereditato | solo tu | tutti gli strumenti |  | no |
| `audit-agent-surface` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `contracts` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |
| `develop-task` | ereditato | ereditato | solo tu | tutti gli strumenti |  | no |
| `diagnose-session` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `emberdoor-init` | ereditato | ereditato | solo tu | tutti gli strumenti |  | no |
| `handoff` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |
| `memory` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `orchestrate` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `request-sign-off` | ereditato | ereditato | tu o Claude | Strumenti consentiti: `Read`, `Bash(emberdoor.mjs notice list)`, `Bash(emberdoor.mjs notice check *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `Bash(emberdoor.mjs signoff check *)`, `Bash(emberdoor.mjs decisions)`; Strumenti vietati: `Bash(emberdoor decide *)`, `Bash(emberdoor.mjs decide *)` |  | no |
| `runbook` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `token-budget` | `haiku` | `low` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-research

9 skill. [Pagina del plugin](/it/plugins/research/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `api-reference` | `/emberdoor-research:api-reference [--audit \| --generate] [--source openapi\|javadoc\|typedoc\|cli]` | `/emberdoor-research:api-reference --audit --source openapi` |
| `docs-site` | `/emberdoor-research:docs-site [--audit \| --bootstrap] [--path docs/]` | `/emberdoor-research:docs-site --audit --path docs/` |
| `evaluate-technology` | `/emberdoor-research:evaluate-technology <decision to make> [--candidates a,b,c] [--budget-searches N]` | `/emberdoor-research:evaluate-technology "message queue for order events" --candidates kafka,rabbitmq,sqs` |
| `report-survey` | `/emberdoor-research:report-survey [study file]` | `/emberdoor-research:report-survey study.json` |
| `research-domain` | `/emberdoor-research:research-domain <domain or research question> [--jurisdiction XX] [--budget-searches N]` | `/emberdoor-research:research-domain "freight invoicing" --jurisdiction IT` |
| `synthesise-interviews` | `/emberdoor-research:synthesise-interviews <study.json> [--check]` | `/emberdoor-research:synthesise-interviews study/checkout.json --check` |
| `technology-roadmap` | `/emberdoor-research:technology-roadmap` (nessun argomento) | `/emberdoor-research:technology-roadmap` |
| `write-policy-brief` | `/emberdoor-research:write-policy-brief <consultation document or question> [--check <brief.md>]` | `/emberdoor-research:write-policy-brief consultations/data-access.md` |
| `write-readme` | `/emberdoor-research:write-readme [path/to/README.md] [--audit]` | `/emberdoor-research:write-readme README.md --audit` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `api-reference` | Use when reference material is hand-written, drifting, incomplete, or when a public API has no machine-readable contract. Enforces the rule that reference is generated and never hand-maintained. Not for tutorials, how-to guides or explanation pages. | source of truth -> generated reference + review.v1 |
| `docs-site` | Use when a project has scattered markdown, a wiki nobody trusts, or a docs site with no owner and no build gates. Produces a plan.v1 with machine-checkable gates, or a review.v1 when auditing. Not for writing page prose and not for generating API reference. | repository -> plan.v1 \| review.v1 |
| `evaluate-technology` | Use when choosing a framework, database, queue, auth provider, observability vendor or any dependency that will be expensive to remove. Fixes weights before scoring, measures maintenance signals instead of citing popularity, resolves licence compatibility from the repository LICENSE, prices operational burden and exit cost in days, then attacks its own result. Not for reversible choices like a formatter or a one-file utility. | requirement.v1 -> adr.v1 + fact.v1[constraint] |
| `report-survey` | Use when reporting a user survey, a questionnaire or a poll, or before quoting "x% of users" anywhere. It sends no survey and contacts nobody. Not for satisfaction scores tracked over time (emberdoor-support report-experience). | raw responses and study -> figures with n and base |
| `research-domain` | Use when the team cannot name the users, the workflow being replaced, or the domain vocabulary. Fixes the questions first, searches several distinct angles, records every claim with a source tier and two dates, resolves contradictions by rule, and synthesises a domain brief plus fact.v1 entries of type domain and glossary. Not for competitor analysis, pricing, or usability research on an existing product. | research question -> domain brief + fact.v1[] |
| `synthesise-interviews` | Use before interviews or usability sessions, when notes must become findings, or when an insight has no quote behind it. Personal data stays in the project, and participants are codes. Never invents a quote or a participant. Not for survey percentages (report-survey), for grading a business claim (emberdoor-business grade-evidence), or for learning a business domain (research-domain). | a question + transcripts -> plan and located insights, checked |
| `technology-roadmap` | Use when a project has accepted decisions and no single plan of them, or a dependency is reaching end of life. Not for comparing candidates (use evaluate-technology) or for a delivery plan. | accepted ADRs -> technology-roadmap register |
| `write-policy-brief` | Use when a public body asks for comments, when a team must take a public position, or when a decision maker needs two pages. The position is the user's. Never says what a law requires except as a quotation. Not for learning a domain (research-domain), for a tender answer (emberdoor-sales), or for legal advice (emberdoor-legal). | a consultation document + sources -> a brief in four parts, checked |
| `write-readme` | Use when a project has no README, a README that is a wall of badges and marketing, or one where a newcomer cannot get a working result. Includes an anti-pattern list and a measurable first-success gate. Not for full documentation sites and not for API reference. | repository -> README.md + review.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `api-reference` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `docs-site` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `evaluate-technology` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` |  | no |
| `report-survey` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `research-domain` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-research:domain-researcher` | sì |
| `synthesise-interviews` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `technology-roadmap` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `write-policy-brief` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `write-readme` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-dev

27 skill. [Pagina del plugin](/it/plugins/dev/)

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

## emberdoor-quality

5 skill. [Pagina del plugin](/it/plugins/quality/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `define-slo` | `/emberdoor-quality:define-slo [journey-name] [--window 28]` | `/emberdoor-quality:define-slo checkout --window 28` |
| `perf-budget` | `/emberdoor-quality:perf-budget [--baseline] [--gate] [--service <name>]` | `/emberdoor-quality:perf-budget --baseline --service orders-service` |
| `postmortem` | `/emberdoor-quality:postmortem [incident-id] [--sev 1]` | `/emberdoor-quality:postmortem INC-142 --sev 1` |
| `quarantine-flaky` | `/emberdoor-quality:quarantine-flaky [--detect] [--quarantine <spec>] [--audit]` | `/emberdoor-quality:quarantine-flaky --detect` |
| `test-plan` | `/emberdoor-quality:test-plan [requirements-path] [--area src/billing]` | `/emberdoor-quality:test-plan docs/requirements.md --area src/billing` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `define-slo` | Use when reliability is discussed without numbers, before promising an availability figure, when alerts are noisy or ignored, or when an SLA is being drafted. Produces docs/slo/<journey>.md plus alert definitions and runbook stubs. Do not use for component-level SLOs nobody's journey depends on. | requirement.v1 -> plan.v1 + docs/slo/<journey>.md |
| `perf-budget` | Use before a launch, after a latency regression, when performance work keeps being given back, or when someone asks "is this fast enough" without a number to answer it. Produces budgets.json, a measured noise floor, and a failing gate you can demonstrate. Do not use to profile or to design a load test. | measurements -> budgets.json + CI gate + finding.v1 |
| `postmortem` | Use after any SEV1, any SEV2 that ran long, any incident consuming more than 20% of an error budget, or any near miss worth learning from. Do not use to assign responsibility for an outage. | incident record -> docs/postmortems/<id>.md + .emberdoor/runbooks/<slug>.md + finding.v1 |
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

## emberdoor-ai

4 skill. [Pagina del plugin](/it/plugins/ai/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `build-eval-suite` | `/emberdoor-ai:build-eval-suite [suite-name] [--from-traces path]` | `/emberdoor-ai:build-eval-suite support-bot --from-traces .emberdoor/traces/support-2026-11.jsonl` |
| `build-rag-pipeline` | `/emberdoor-ai:build-rag-pipeline [corpus-path] [--diagnose]` | `/emberdoor-ai:build-rag-pipeline docs/handbook --diagnose` |
| `design-agent-tools` | `/emberdoor-ai:design-agent-tools [agent-or-module-path]` | `/emberdoor-ai:design-agent-tools src/agents/billing` |
| `harden-prompt` | `/emberdoor-ai:harden-prompt [prompt-path-or-name]` | `/emberdoor-ai:harden-prompt prompts/summarise-ticket.md` |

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

## emberdoor-data

5 skill. [Pagina del plugin](/it/plugins/data/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `evaluate-model` | `/emberdoor-data:evaluate-model [model-card] [--subgroup column]` | `/emberdoor-data:evaluate-model models/churn-v3.md --subgroup region` |
| `explore-dataset` | `/emberdoor-data:explore-dataset [dataset-path] [--question "..."]` | `/emberdoor-data:explore-dataset data/orders.csv --question "does the refund rate differ by channel?"` |
| `productionise-notebook` | `/emberdoor-data:productionise-notebook [notebook-or-script-path] [--target batch\|service\|scheduled\|jar]` | `/emberdoor-data:productionise-notebook notebooks/churn.ipynb --target batch` |
| `run-experiment` | `/emberdoor-data:run-experiment <registration.json> [--size \| --export <file.csv>]` | `/emberdoor-data:run-experiment experiments/signup.json --export exports/signup.csv` |
| `train-model` | `/emberdoor-data:train-model [dataset-profile] [--task classification\|regression\|forecasting\|ranking]` | `/emberdoor-data:train-model data/orders.profile.md --task classification` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `evaluate-model` | Use before a model is approved for production, before a stakeholder repeats an accuracy or R² number in a meeting, when a metric was picked before the problem was understood, or when subgroup or fairness performance has never been checked. Produces docs/models/<model>.evaluation.md. | plan.v1 (from train-model) -> review.v1 + docs/models/<model>.evaluation.md |
| `explore-dataset` | Use when starting a new analysis or ML project, when someone hands over a dataset with no documentation, before any modelling pipeline is built on top of it, or when a model's suspiciously high accuracy needs an explanation. Produces docs/data/<dataset>.profile.md and a leakage checklist. | requirement.v1 -> plan.v1 + docs/data/<dataset>.profile.md |
| `productionise-notebook` | Use when a notebook produces a result someone wants to rely on repeatedly, before a model or analysis moves from "someone's laptop" to a shared or scheduled environment, when a notebook cannot be re-run top-to-bottom and reproduce its own output, or when there is no plan for noticing when a shipped model goes stale. Produces src/<module>/, tests, a pinned environment manifest, and a monitoring checklist. | docs/models/<model>.card.md -> src/<module>/ + .emberdoor/runbooks/<model>-monitoring.md |
| `run-experiment` | Use when someone plans an A/B test, asks how many users it needs, wants to stop one early, or shares a winning variant. Never gives a verdict before the registered size, and never a bare p-value. Not for exploring past data (explore-dataset), for training or judging a model (evaluate-model), or for more than two variants. | a hypothesis -> a committed registration, then an effect with its interval |
| `train-model` | Use when a dataset has already been explored and judged sufficient, before writing "the model achieves X%" anywhere, when someone proposes adding model complexity without a baseline comparison, or when a Java data-mining pipeline (regression trees, pattern mining) needs the same rigour as a Python one. Produces docs/models/<model>.card.md and a versioned training run. | plan.v1 (from explore-dataset) -> plan.v1 + docs/models/<model>.card.md |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `evaluate-model` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `mcp:blackboard_read` | `emberdoor-data:model-evaluator` | sì |
| `explore-dataset` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `emberdoor-data:data-analyst` | sì |
| `productionise-notebook` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `emberdoor-data:mlops-engineer` | no |
| `run-experiment` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `train-model` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `emberdoor-data:ml-engineer` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-ops

5 skill. [Pagina del plugin](/it/plugins/ops/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `containerise` | `/emberdoor-ops:containerise [--stack node\|angular\|java\|python] [--registry <host>] [--no-compose]` | `/emberdoor-ops:containerise --stack node --registry ghcr.io` |
| `deploy-strategy` | `/emberdoor-ops:deploy-strategy [service] [--strategy rolling\|blue-green\|canary] [--dry-run]` | `/emberdoor-ops:deploy-strategy orders-service --strategy canary --dry-run` |
| `provision-environment` | `/emberdoor-ops:provision-environment [env-name] [--cloud aws\|azure\|gcp] [--layer network\|data\|platform\|apps] [--plan-only]` | `/emberdoor-ops:provision-environment staging --cloud aws --layer network --plan-only` |
| `release` | `/emberdoor-ops:release [--bump auto\|major\|minor\|patch] [--promote <env>] [--dry-run]` | `/emberdoor-ops:release --bump auto --promote staging --dry-run` |
| `scaffold-pipeline` | `/emberdoor-ops:scaffold-pipeline [--type node\|angular\|maven\|gradle\|container] [--deploy k8s\|paas\|none] [--dry-run]` | `/emberdoor-ops:scaffold-pipeline --type node --deploy none --dry-run` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `containerise` | Use when a project needs its first container, when an image is oversized or slow to build, when it runs as root, or when SIGTERM handling and local dev parity need fixing. | repository -> Dockerfile + .dockerignore + compose.dev.yaml + review.v1 |
| `deploy-strategy` | Use before the first production deploy, after a bad rollout, when adopting progressive delivery, or when nobody can state how a rollback happens. | service + measurements -> manifests + .emberdoor/runbooks/rollback-<service>.md + adr.v1 |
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

## emberdoor-pmo

12 skill. [Pagina del plugin](/it/plugins/pmo/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `forecast-delivery` | `/emberdoor-pmo:forecast-delivery [--items 45] [--periods 12] [--trials 10000] [--dora] [--diagnose]` | `/emberdoor-pmo:forecast-delivery --items 45 --periods 12 --dora` |
| `github-setup` | `/emberdoor-pmo:github-setup [--labels] [--milestones] [--project] [--protection] [--templates] [--all] [--dry-run]` | `/emberdoor-pmo:github-setup --labels --milestones --dry-run` |
| `groom-backlog` | `/emberdoor-pmo:groom-backlog [--milestone "M2"] [--limit 50] [--dry-run] [--close-stale]` | `/emberdoor-pmo:groom-backlog --milestone "M2" --limit 50 --dry-run` |
| `jira-setup` | `/emberdoor-pmo:jira-setup [--project KEY] [--types] [--workflow] [--fields] [--board] [--filters] [--all] [--dry-run]` | `/emberdoor-pmo:jira-setup --project ACME --workflow --board --dry-run` |
| `risk-review` | `/emberdoor-pmo:risk-review [--full] [--since 2026-07-27] [--escalate-only]` | `/emberdoor-pmo:risk-review --since 2026-11-24 --escalate-only` |
| `roadmap` | `/emberdoor-pmo:roadmap [--revise] [--horizon 2q] [--plan .emberdoor/blackboard/<wave>/roadmap-planner.json]` | `/emberdoor-pmo:roadmap --revise --horizon 2q` |
| `run-retrospective` | `/emberdoor-pmo:run-retrospective [--format timeline\|starfish\|5whys\|sailboat] [--check-previous] [--dry-run]` | `/emberdoor-pmo:run-retrospective --format starfish --check-previous` |
| `run-sprint` | `/emberdoor-pmo:run-sprint [--plan \| --daily \| --review \| --close] [--sprint "S14"] [--dry-run]` | `/emberdoor-pmo:run-sprint --plan --sprint "S14" --dry-run` |
| `slack-workflow` | `/emberdoor-pmo:slack-workflow [--design] [--audit] [--incident] [--channel "#alerts-api"] [--dry-run]` | `/emberdoor-pmo:slack-workflow --design --channel "#alerts-api" --dry-run` |
| `status-report` | `/emberdoor-pmo:status-report [--milestone "M2"] [--since 2026-08-13] [--plan .emberdoor/blackboard/<wave>/roadmap-planner.json]` | `/emberdoor-pmo:status-report --milestone "M2" --since 2026-11-24` |
| `sync-tracker` | `/emberdoor-pmo:sync-tracker [--provider github\|jira\|linear\|gitlab] [--project KEY] [--since 90d] [--no-history] [--dry-run]` | `/emberdoor-pmo:sync-tracker --provider github --since 90d --dry-run` |
| `write-requirements` | `/emberdoor-pmo:write-requirements [--from docs/notes.md] [--kind nfr] [--check-only]` | `/emberdoor-pmo:write-requirements --from docs/notes.md --kind nfr` |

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
| `forecast-delivery` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:flow-analyst` | no |
| `github-setup` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:github-operator` | no |
| `groom-backlog` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:backlog-manager` | no |
| `jira-setup` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:tracker-operator` | no |
| `risk-review` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:risk-manager` | no |
| `roadmap` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:roadmap-planner` | no |
| `run-retrospective` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:scrum-facilitator` | no |
| `run-sprint` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:scrum-facilitator` | no |
| `slack-workflow` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:slack-operator` | no |
| `status-report` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:delivery-reporter` | sì |
| `sync-tracker` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:tracker-operator` | no |
| `write-requirements` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:requirements-analyst` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-business

16 skill. [Pagina del plugin](/it/plugins/business/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-agent-fleet` | `/emberdoor-business:audit-agent-fleet [<agents-dir>...] [--roster <file>] [--root <project>] [--names <file>]` | `/emberdoor-business:audit-agent-fleet .claude/agents --roster fleet-roster.json --root .` |
| `check-change-message` | `/emberdoor-business:check-change-message <fact-sheet> [<variants glob>]` | `/emberdoor-business:check-change-message comms/facts.md "comms/audience-*.md"` |
| `compute-metrics` | `/emberdoor-business:compute-metrics [<metric name>] [--root <project>]` | `/emberdoor-business:compute-metrics trial-conversion --root .` |
| `deliberate-decision` | `/emberdoor-business:deliberate-decision "<question>" \| <record.json> --check` | `/emberdoor-business:deliberate-decision "Do we raise the price in spring?"` |
| `design-role-fleet` | `/emberdoor-business:design-role-fleet [--wave <id>] [--functions <file>]` | `/emberdoor-business:design-role-fleet --wave w1 --functions functions.json` |
| `frame-strategy` | `/emberdoor-business:frame-strategy "<question>" \| <case-id> [--check]` | `/emberdoor-business:frame-strategy "Which customers do we build the first paid version for?"` |
| `grade-evidence` | `/emberdoor-business:grade-evidence <claims.json>` | `/emberdoor-business:grade-evidence claims.json` |
| `map-process` | `/emberdoor-business:map-process "<process>" \| <process-id> [--check]` | `/emberdoor-business:map-process "Send the monthly invoices"` |
| `plan-combination` | `/emberdoor-business:plan-combination "<what becomes what>" [--check]` | `/emberdoor-business:plan-combination "tool-b into tool-a"` |
| `prepare-board-pack` | `/emberdoor-business:prepare-board-pack <pack.md> [--check]` | `/emberdoor-business:prepare-board-pack board/2027-01-20.md` |
| `review-decisions` | `/emberdoor-business:review-decisions [--root <project>] [--on YYYY-MM-DD]` | `/emberdoor-business:review-decisions --root . --on 2026-12-08` |
| `review-portfolio` | `/emberdoor-business:review-portfolio [--ideas] [--check]` | `/emberdoor-business:review-portfolio --ideas` |
| `run-premortem` | `/emberdoor-business:run-premortem <plan or ADR> [--check]` | `/emberdoor-business:run-premortem docs/adr/0042-raise-the-price.md` |
| `set-decision-rights` | `/emberdoor-business:set-decision-rights [--check]` | `/emberdoor-business:set-decision-rights --check` |
| `set-objectives` | `/emberdoor-business:set-objectives [--period <name>] [--check]` | `/emberdoor-business:set-objectives --period 2027-Q1` |
| `track-benefits` | `/emberdoor-business:track-benefits [--health] [--check]` | `/emberdoor-business:track-benefits --health` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-agent-fleet` | Use when you inherit or review a multi-agent setup, before adding roles, after a protocol change to check how many files still carry the old rule, or on a schedule. Not for permission rules, hooks or MCP configuration (use emberdoor-core audit-agent-surface), application code, or designing new roles (use design-role-fleet). | agent definitions + parked items -> measured drift report |
| `check-change-message` | Use before a reorganisation, a price change, a move, an incident note or a launch is announced to more than one audience. Sends nothing. Not for proving a marketing claim (emberdoor-growth check-claim-sources), or for finding which departments a change touches (emberdoor-core impact). | one fact sheet + texts for each audience -> figures and dates that do not agree |
| `compute-metrics` | Use when a report, review or key result names a number such as churn, conversion, revenue or activation, when two documents disagree on one, or when someone asks what a metric means here. Missing data is reported as not measured, never as zero. Not for statistics on a dataset (emberdoor-data) or for accounting figures that need a person's sign-off. | metric registry + CSV export -> value with window, row count and file hash |
| `deliberate-decision` | Use when a decision touches several departments, when every option hurts, or when one voice has been winning. Costs several agent runs. Never decides. Not for options with weighted scores (frame-strategy), for a technology choice (emberdoor-research evaluate-technology), or for a decision that is cheap to undo. | a question -> .emberdoor/deliberations/<name>.json, checked |
| `design-role-fleet` | Use before adding, splitting or merging roles in a multi-agent setup, when a business function has no owner, or when a proposed role cannot name the artifact it will produce this month. Not for writing role files, hiring people, orchestrating waves or auditing an existing fleet (use audit-agent-fleet). | work inventory -> plan.v1 (roles, perimeters, dormancy) |
| `frame-strategy` | Use when someone asks which market, customer, product or direction to pick, whether to stop something, or wants to see an earlier choice and its reason. Never chooses, and never signs for the person. Not for choosing a technology (emberdoor-research evaluate-technology), a full financial plan (emberdoor-economics business-plan), positioning text (emberdoor-growth), or reviewing decisions already past their date (review-decisions). | a question + the project's evidence -> strategy-cases, strategy-options and strategy-scores, checked |
| `grade-evidence` | Use before a claim about market size, demand, competitors or a pricing assumption is used to decide anything, when an evidence list is being assembled or reviewed, or when a claim's source is unclear. Not for substantiating outbound marketing copy (the emberdoor-growth guard-claims hook), statistical analysis (emberdoor-data) or running interviews. | claims.json -> grade table with UNKNOWN and exclusions |
| `map-process` | Use when a recurring task stalls, takes longer than anyone can explain, depends on one person's memory, or before automating it. Not for writing the runbook itself (emberdoor-core runbook), measuring a delivery board (emberdoor-pmo flow-analyst), or designing agent roles (design-role-fleet). | a recurring task as people describe it -> processes and process-steps, checked |
| `plan-combination` | Use before a merger of projects, a maintainer hand-over or a split. Never transfers a name, a repository or an access by itself, and never values the deal. Not for the records of a company transaction (emberdoor-deals), for extracting a service from code (emberdoor-dev decompose-service), or for finding the partner (emberdoor-growth find-collaborators). | a decision to combine or separate -> combination-items register and a plan in waves |
| `prepare-board-pack` | Use before a board, partners' or association committee meeting, or to check a pack somebody else wrote. Writes no figure it was not given and sends nothing. Not for a project status report (emberdoor-pmo status-report), for the money model (emberdoor-economics business-plan), or for taking the decision (deliberate-decision). | registers, decisions and exports of the project -> one board pack in six parts, checked |
| `review-decisions` | Use on a weekly schedule, when review-due reports overdue items, or before a decision is cited as settled. Writes nothing without a measurement. Not for authoring architecture decisions (emberdoor-dev write-adr), legal conclusions (emberdoor-legal) or financial verification (emberdoor-economics). | docs/adr + parked items -> measured outcomes and dispositions |
| `review-portfolio` | Use when somebody has more projects than hours, when a project continues out of habit, or when an idea is being built and nobody tested it. Never decides, and never ranks people. Not for choosing between options of one question (frame-strategy), for a delivery backlog (emberdoor-pmo groom-backlog), or for the design of an experiment (emberdoor-data run-experiment). | projects + hours + ideas -> portfolio and idea-funnel registers, checked |
| `run-premortem` | Use before committing to a plan, a launch, a price or a budget, or when a plan rests on something nobody checked. Never says that a plan will work. Not for a security threat model (emberdoor-dev threat-model), for the regular review of known risks (emberdoor-pmo risk-review), or for an incident that happened (emberdoor-quality postmortem). | a plan -> assumptions register and risk.v1 files, checked |
| `set-decision-rights` | Use when two people think a decision is theirs, when nobody does, when everything waits for one person, or before agents get more freedom. Never gives a right to anybody by itself. Not for permissions in software (emberdoor-dev identity-engineer), for open source governance (emberdoor-oss governance-architect), or for designing agent roles (design-role-fleet). | types of decision -> decision-rights register, compared with docs/adr |
| `set-objectives` | Use when a team sets or reviews goals or OKRs, when a goal has no number, or when nobody can say which goal a piece of work serves. Never chooses a goal, and never types a grade. Not for choosing a direction (frame-strategy), for defining a metric (compute-metrics), for a delivery plan (emberdoor-pmo roadmap), or for rating people. | goals in words -> objectives and key-results registers, checked, with computed grades |
| `track-benefits` | Use when a programme is approved, when a milestone is called done, or when somebody asks whether a finished project was worth it. Keeps delivered and worked as two facts. Never reports a benefit nobody measured as met. Not for writing a status report (emberdoor-pmo status-report), for goals with no initiative (set-objectives), or for the money model (emberdoor-economics business-plan). | plan.v1 + key-results -> benefits and programme-checks registers, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-agent-fleet` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`; Strumenti vietati: `Write`, `Edit` |  | no |
| `check-change-message` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `compute-metrics` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `deliberate-decision` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `design-role-fleet` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `mcp:blackboard_write`; Strumenti vietati: `Write`, `Edit` |  | no |
| `frame-strategy` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `grade-evidence` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`; Strumenti vietati: `Write`, `Edit` |  | no |
| `map-process` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `plan-combination` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `prepare-board-pack` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `review-decisions` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `mcp:memory_write` |  | no |
| `review-portfolio` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `run-premortem` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `set-decision-rights` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `set-objectives` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `track-benefits` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-economics

7 skill. [Pagina del plugin](/it/plugins/economics/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `ai-spend-report` | `/emberdoor-economics:ai-spend-report [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--model <id>]` | `/emberdoor-economics:ai-spend-report --since 2026-11-01 --until 2026-11-30` |
| `budget-tracking` | `/emberdoor-economics:budget-tracking [setup\|review] [--period YYYY-MM]` | `/emberdoor-economics:budget-tracking review --period 2026-11` |
| `business-plan` | `/emberdoor-economics:business-plan [venture or product name] [--horizon 5] [--rate 0.12]` | `/emberdoor-economics:business-plan "Acme Invoicing" --horizon 5 --rate 0.12` |
| `cash-forecast` | `/emberdoor-economics:cash-forecast [--weeks N]` | `/emberdoor-economics:cash-forecast --weeks 13` |
| `estimate-project` | `/emberdoor-economics:estimate-project [scope or path to plan.v1] [--class order-of-magnitude\|budgetary\|definitive]` | `/emberdoor-economics:estimate-project docs/scope.md --class budgetary` |
| `review-cost-base` | `/emberdoor-economics:review-cost-base [--check]` | `/emberdoor-economics:review-cost-base --check` |
| `tco-model` | `/emberdoor-economics:tco-model [system or option name] [--horizon 5] [--rate 0.08]` | `/emberdoor-economics:tco-model "self-hosted Postgres" --horizon 5 --rate 0.08` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `ai-spend-report` | Use when asked what Claude Code is costing, which agent is expensive, whether a model downgrade is safe, or whether the memory system pays for itself. Reads prices only from pricing.json and reports token counts with no money when it is absent. | events.jsonl + pricing.json -> estimate.v1 |
| `budget-tracking` | Use when a project has a budget and someone must know whether it will hold, when a monthly cost review is due, when a variance needs explaining, or when a re-baseline is being proposed. Turns a one-off estimate into a control instrument. | estimate.v1 -> estimate.v1 + risk.v1 |
| `business-plan` | Use for build-or-not decisions, board and funding papers, new product lines, and any argument that ends in "it will pay for itself". | estimate.v1 -> estimate.v1 + risk.v1 |
| `cash-forecast` | Use when asked "how long does our money last", "can we pay salaries in March", "what if a client pays less", or before a hire, a purchase or a loan talk. Every sum is made by a tested script, never by the model. | bank export + cash-plan.json -> cash-forecast.json + cash-forecast.md |
| `estimate-project` | Use when asked how much something will cost or how long it will take, when a plan needs numbers before commitment, or when an existing estimate must be re-baselined. | plan.v1 -> estimate.v1 |
| `review-cost-base` | Use when costs grew and nobody knows why, before a budget, or when money is short. Totals stay apart by currency. Never cancels or cuts anything. Not for the cloud bill in detail (finops-analyst), for a budget against actuals (budget-tracking), or for the weekly cash position (prepare-cash-forecast). | a spend export -> cost-lines register, checked, with yearly totals by class |
| `tco-model` | Use for build-vs-buy decisions, vendor comparisons, architecture choices with different run-cost profiles, and any time someone quotes a build cost as if it were the cost. | estimate.v1 -> estimate.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `ai-spend-report` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-economics:ai-cost-controller` | sì |
| `budget-tracking` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-economics:cost-engineer` | no |
| `business-plan` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-economics:business-case-analyst` | no |
| `cash-forecast` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `estimate-project` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-economics:cost-engineer` | no |
| `review-cost-base` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `tco-model` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-economics:cost-engineer` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-accounting

2 skill. [Pagina del plugin](/it/plugins/accounting/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `close-period` | `/emberdoor-accounting:close-period <period, for example 2026-01>` | `/emberdoor-accounting:close-period 2026-01` |
| `keep-journal` | `/emberdoor-accounting:keep-journal [folder of documents, or an export]` | `/emberdoor-accounting:keep-journal invoices/2026-01` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `close-period` | Use when someone asks "close January", "is the month ready for the accountant", "reconcile the bank", or "why does the trial balance differ". Every sum is made by a tested script, never by the model. | journal + trial-balance + account-reconciliations registers -> a closed period in journal-seals |
| `keep-journal` | Use when someone asks "record these invoices", "check my bookkeeping before I send it to the accountant", "why does this not balance", "correct this entry", or hands over a pile of receipts. Every sum is made by a tested script, never by the model. | documents or an export -> journal + chart-of-accounts + accounting-periods registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `close-period` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `keep-journal` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-tax

1 skill. [Pagina del plugin](/it/plugins/tax/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `prepare-tax-questions` | `/emberdoor-tax:prepare-tax-questions [year or period]` | `/emberdoor-tax:prepare-tax-questions 2026` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `prepare-tax-questions` | Use when someone asks "what do I have to pay and when", "can I deduct this", "do I charge VAT to this customer", before a meeting with the accountant, or at the first sale, employee or server in a new country. | contracts + official pages -> tax-positions + obligations registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `prepare-tax-questions` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-procurement

2 skill. [Pagina del plugin](/it/plugins/procurement/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `keep-vendors` | `/emberdoor-procurement:keep-vendors [--check] [--spend file.csv] [--availability file.csv]` | `/emberdoor-procurement:keep-vendors --check --spend exports/spend.csv` |
| `run-sourcing-event` | `/emberdoor-procurement:run-sourcing-event "<what you need>" [--check]` | `/emberdoor-procurement:run-sourcing-event "customers get every message we send"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `keep-vendors` | Use when someone asks "what renews soon", "who has our customers' data", "what do we pay for twice", before publishing a list of sub-processors, or once a month. It cancels, pays and claims nothing. Not for reading a contract against your positions (emberdoor-legal review-contract), or for choosing a technology (emberdoor-research evaluate-technology). | contracts, invoices and exports -> vendors and service-terms registers, checked |
| `run-sourcing-event` | Use before buying a service or changing supplier, when one offer is on the table and nobody asked for another, or when somebody must explain a choice later. Never orders, pays, or writes to a supplier. Not for choosing a technology (emberdoor-research evaluate-technology), for reading the contract (emberdoor-legal review-contract), or for the supplier list (keep-vendors). | a need + offers -> four sourcing registers, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `keep-vendors` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/dpa-check.mjs *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/vendor-score.mjs *)`; Strumenti vietati: `mcp__*` |  | no |
| `run-sourcing-event` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-sustainability

2 skill. [Pagina del plugin](/it/plugins/sustainability/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `inventory-emissions` | `/emberdoor-sustainability:inventory-emissions <activity.csv> [--factors <factors.json>]` | `/emberdoor-sustainability:inventory-emissions data/activity-2026.csv` |
| `set-sustainability-targets` | `/emberdoor-sustainability:set-sustainability-targets [--check]` | `/emberdoor-sustainability:set-sustainability-targets --check` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `inventory-emissions` | Use when somebody asks for the footprint of a project, a service or a year, or before a climate claim goes into public copy. Ships no factor, converts no unit and fills no gap. Not for cloud cost (emberdoor-economics finops-analyst), for targets (set-sustainability-targets), or for the claim itself (emberdoor-growth). | activity CSV + dated factors -> an inventory with its missing rows named |
| `set-sustainability-targets` | Use when a funder, a tender or a customer asks what you do for the environment, or before anybody writes a public target. Never says that a project follows a framework or a law. Not for the emissions figures (inventory-emissions), for a management system standard (emberdoor-standards), or for public copy (emberdoor-growth). | what the project does + evidence -> materiality-topics and reduction-targets registers, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `inventory-emissions` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `set-sustainability-targets` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-deals

1 skill. [Pagina del plugin](/it/plugins/deals/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `build-data-room` | `/emberdoor-deals:build-data-room [sale\|purchase\|funding]` | `/emberdoor-deals:build-data-room sale` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `build-data-room` | Use when someone says "we are selling", "a buyer wants to look at our documents", "prepare the data room" or "are we ready for due diligence". | project documents -> .emberdoor/registers/data-room.json |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `build-data-room` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-legal

7 skill. [Pagina del plugin](/it/plugins/legal/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `accessibility-statement` | `/emberdoor-legal:accessibility-statement [--instrument en301549\|section508\|wcag] [--scope path-or-url-pattern] [--audit-existing]` | `/emberdoor-legal:accessibility-statement --instrument en301549 --scope https://example.com/app/*` |
| `compliance-scan` | `/emberdoor-legal:compliance-scan [--packs eu,it,global-baseline] [--profile path] [--theme privacy\|ai\|accessibility\|licensing] [--dry-run]` | `/emberdoor-legal:compliance-scan --packs eu,it,global-baseline --theme privacy` |
| `entity-register` | `/emberdoor-legal:entity-register [entity name]` | `/emberdoor-legal:entity-register "Example S.r.l."` |
| `keep-contracts` | `/emberdoor-legal:keep-contracts [contract file] [--check]` | `/emberdoor-legal:keep-contracts contracts/hosting.md` |
| `licence-audit` | `/emberdoor-legal:licence-audit [--conveyance saas\|binary\|container\|onprem\|library] [--notice-only] [--fail-on copyleft\|unknown]` | `/emberdoor-legal:licence-audit --conveyance saas --fail-on copyleft` |
| `privacy-review` | `/emberdoor-legal:privacy-review [path] [--flow entry\|storage\|logs\|deletion\|rights\|transfers] [--store-inventory-only]` | `/emberdoor-legal:privacy-review src --flow deletion` |
| `review-contract` | `/emberdoor-legal:review-contract <contract file> [--buying\|--selling]` | `/emberdoor-legal:review-contract drafts/supplier-agreement.md --buying` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `accessibility-statement` | Use before publishing or refreshing a statement, before a tender accessibility section, or after an accessibility complaint. Not legal advice. | audit evidence -> conformance claim + accessibility statement draft |
| `compliance-scan` | Use when asked whether a project is compliant with GDPR, the EU AI Act, SOC 2, WCAG or any packaged framework, before a tender or a security questionnaire, or after a material architecture change. Not legal advice. | project + packs/*.json -> compliance-check.v1[] + gap report |
| `entity-register` | Use when someone asks "what does my company have to file", "when are the accounts due", after a company is formed, moved or closed, or when a new country is added. It files and signs nothing. Not for contracts, for tax returns or for checking code against a law (compliance-scan). Not legal advice. | register extracts + official pages read today -> legal-entities.json and rows of obligations.json, checked |
| `keep-contracts` | Use when a contract is signed, when someone asks "what renews soon", "can we still cancel this" or "which law applies", and once a month as a sweep. It gives no notice, signs nothing and does not say what a clause means. Not for reading a draft against your positions (review-contract), for suppliers' data and prices (emberdoor-procurement keep-vendors), or for company filings (entity-register). Not legal advice. | signed contracts -> contracts.json and rows of obligations.json, checked |
| `licence-audit` | Use before a release, before funding or acquisition diligence, when adding a dependency with an unfamiliar licence, or when a customer asks for a licence report. Not legal advice. | lockfiles + artefact -> SBOM + licence inventory + conflicts + NOTICE draft |
| `privacy-review` | Use before launching a feature that touches personal data, when writing or updating a DPIA, when a data subject request cannot be fulfilled, or when preparing a record of processing activities. Not legal advice. | codebase -> store inventory + data flow map + compliance-check.v1[] |
| `review-contract` | Use before signing a supplier or customer agreement, or when a counterparty sends its own paper. Stops when there is no playbook. It never says a clause is valid, lawful or enforceable, and it drafts nothing to sign. Not for the dates of signed contracts (keep-contracts) or for checking code against a law (compliance-scan). Not legal advice. | contract text + contract-playbook register -> review.v1, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `accessibility-statement` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:accessibility-compliance-analyst` | sì |
| `compliance-scan` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:compliance-engine` | sì |
| `entity-register` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `keep-contracts` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `licence-audit` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:licence-analyst` | sì |
| `privacy-review` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-legal:privacy-engineer` | sì |
| `review-contract` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs notice check *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/contract-review-check.mjs *)`, `mcp:blackboard_write` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-growth

7 skill. [Pagina del plugin](/it/plugins/growth/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-personal-brand` | `/emberdoor-growth:audit-personal-brand [--for hiring\|clients\|collaborators\|speaking]` | `/emberdoor-growth:audit-personal-brand --for speaking` |
| `build-audience` | `/emberdoor-growth:build-audience [--hours-per-week N] [--horizon 12w] [--no-list]` | `/emberdoor-growth:build-audience --hours-per-week 4 --horizon 12w` |
| `check-claim-sources` | `/emberdoor-growth:check-claim-sources <file or folder> [--sources claims.json]` | `/emberdoor-growth:check-claim-sources dist --sources claims.json` |
| `find-collaborators` | `/emberdoor-growth:find-collaborators [--gap skill\|capacity\|credibility\|access] [--trial]` | `/emberdoor-growth:find-collaborators --gap capacity --trial` |
| `plan-launch` | `/emberdoor-growth:plan-launch [--date YYYY-MM-DD] [--channel <name>,<name>]` | `/emberdoor-growth:plan-launch --date 2027-02-10 --channel hackernews,devto` |
| `position-project` | `/emberdoor-growth:position-project [--against <alternative>] [--audience <segment>]` | `/emberdoor-growth:position-project --against "a shell script" --audience "solo maintainers"` |
| `prepare-fundraise` | `/emberdoor-growth:prepare-fundraise [--type grant\|angel\|vc\|sponsorship\|bootstrap]` | `/emberdoor-growth:prepare-fundraise --type grant` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-personal-brand` | Use before a job search, a funding round, a CFP submission or a collaboration approach, when what a stranger finds no longer matches what you can do, or when your best work is invisible. Produces docs/growth/personal-brand.md. | requirement.v1 -> review.v1 + docs/growth/personal-brand.md |
| `build-audience` | Use when a project has shipped and nobody knows it exists, when publishing started and then stopped, when someone asks what to write about, or when nobody can say which number would prove the publishing is working. Produces docs/growth/audience-plan.md and plan.v1. | adr.v1 (positioning) -> plan.v1 + docs/growth/audience-plan.md |
| `check-claim-sources` | Use before a landing page is published, when a page or template was filled with sample figures or testimonials, or when asked whether the site invents numbers or reviews. Not for judging whether a claim is true, legal advice or outbound text as it is written (the guard-claims hook). | built page or sources + claims.json -> unsourced claims with their place + empty slots for the owner |
| `find-collaborators` | Use when a project has outgrown one person, when a needed skill is missing, when looking for a co-founder, co-maintainer, co-author or research partner, before sending any outreach, or when a previous collaboration ended badly and the next one must not. Produces docs/growth/collaborators.md. Refuses scraped lists and mass identical messages, and hands contracts, IP assignment and employment classification to emberdoor-legal. | requirement.v1 -> plan.v1 + docs/growth/collaborators.md |
| `plan-launch` | Use when a launch date is being discussed, before anything is announced publicly, after a previous launch landed flat, or when someone asks where to post this. Produces docs/growth/launch-plan.md and plan.v1. Concludes "not ready, postpone" when the gate is red. | adr.v1 (positioning) -> plan.v1 + docs/growth/launch-plan.md |
| `position-project` | Use before a landing page, launch, pitch or README rewrite, when the current description would fit three other projects, or when two people on the team answer "who is this for" differently. Produces docs/growth/positioning.md and an adr.v1. | repository + requirement.v1 -> adr.v1 + docs/growth/positioning.md |
| `prepare-fundraise` | Use before approaching any funder, when a grant call or programme is being considered, when a deck exists but has never been stress-tested, or when someone asks "are we ready to raise". Produces docs/growth/fundraising/. | requirement.v1 -> review.v1 + docs/growth/fundraising/ |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-personal-brand` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search`, `mcp:memory_write` | `emberdoor-growth:personal-brand-strategist` | no |
| `build-audience` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search`, `mcp:memory_write`, `mcp:runbook_list`, `mcp:runbook_get` | `emberdoor-growth:audience-builder` | no |
| `check-claim-sources` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `find-collaborators` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-growth:collaborator-scout` | no |
| `plan-launch` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-growth:launch-strategist` | no |
| `position-project` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-growth:positioning-strategist` | no |
| `prepare-fundraise` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search` | `emberdoor-growth:fundraising-strategist` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-people

4 skill. [Pagina del plugin](/it/plugins/people/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `check-hiring` | `/emberdoor-people:check-hiring [ad.md ...] [--screening <folder>]` | `/emberdoor-people:check-hiring jobs/backend-engineer.md --screening prompts` |
| `plan-capacity` | `/emberdoor-people:plan-capacity [--plan <path>] [--check]` | `/emberdoor-people:plan-capacity --plan ROADMAP.md` |
| `plan-learning` | `/emberdoor-people:plan-learning <id of the need>` | `/emberdoor-people:plan-learning postgres-m3` |
| `review-access` | `/emberdoor-people:review-access [--campaign <name>] [--check]` | `/emberdoor-people:review-access --campaign 2027-Q1` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-hiring` | Use before publishing a job ad, before using a tool or a prompt in hiring, and when pay bands change. It never reads, ranks or compares applicants, and never says who to hire. Not for an opinion on employment law, or for assessing the whole project against a law (emberdoor-legal compliance-scan). Not legal advice. | job ads, pay-bands register, hiring scripts -> findings and signal.v1 |
| `plan-capacity` | Use before committing to a milestone, when a plan leans on one person, or when someone asks what is missing to deliver it. Never rates, ranks or compares people, and never says who to hire, keep or let go. Not for finding a collaborator (emberdoor-growth find-collaborators), forecasting a date (emberdoor-pmo forecast-delivery), or designing agent roles (emberdoor-business design-role-fleet). | a plan + what holders can show -> skill-needs, skill-holders and skills-held, checked |
| `plan-learning` | Use when plan-capacity named a skill nobody holds and somebody has chosen to learn it. Stops when the skill has no recorded gap. It rates nobody and recommends no course as a requirement. Not for finding the gaps (plan-capacity) or a person who already has the skill (emberdoor-growth find-collaborators). | one gap of skills-held -> plan.v1 with exercises and checks |
| `review-access` | Use when somebody joins or leaves, before an audit, or when a review period you set has passed. It opens no system and revokes nothing. Not for file permissions of a server (emberdoor-infra), for access control in code (emberdoor-dev appsec-reviewer), or for rating people. | account exports + decisions -> joiners-leavers, access-campaigns and access-decisions, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-hiring` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `plan-capacity` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `plan-learning` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `review-access` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-assurance

3 skill. [Pagina del plugin](/it/plugins/assurance/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `plan-internal-audit` | `/emberdoor-assurance:plan-internal-audit [year]` | `/emberdoor-assurance:plan-internal-audit 2027` |
| `prepare-audit-file` | `/emberdoor-assurance:prepare-audit-file [request list file]` | `/emberdoor-assurance:prepare-audit-file audit/request-list.csv` |
| `test-controls` | `/emberdoor-assurance:test-controls [control]` | `/emberdoor-assurance:test-controls "payments are approved by a second person"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `plan-internal-audit` | Use for a yearly internal audit plan, when someone asks "what should we check first", or when a planned examination is late. Not for testing one control (test-controls), for the documents an examiner asked for (prepare-audit-file) or for a review of code (emberdoor-core audit sweep). | the owner's answers + project files -> .emberdoor/registers/audit-units.json, checked |
| `prepare-audit-file` | Use when someone sends a request list ("prepared by client", PBC list, documents for the audit, documents for the grant check) or when an examination has a date. It sends nothing and gives no opinion. Not for testing whether a control works (test-controls), for deciding what to examine (plan-internal-audit) or for checking code against a law (emberdoor-legal compliance-scan). | request list + project files -> .emberdoor/registers/audit-requests.json, checked |
| `test-controls` | Use when someone asks "does this approval really happen", "test our controls", or before an examiner tests them. The person chooses the sample; this skill never picks or sizes one. Not for collecting requested documents (prepare-audit-file), for deciding what to examine (plan-internal-audit) or for testing software (emberdoor-quality test-plan). | one control + its records -> .emberdoor/registers/control-tests.json, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `plan-internal-audit` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-audit-file` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `test-controls` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-risk

3 skill. [Pagina del plugin](/it/plugins/risk/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `enterprise-risk-register` | `/emberdoor-risk:enterprise-risk-register [--review]` | `/emberdoor-risk:enterprise-risk-register --review` |
| `map-obligations` | `/emberdoor-risk:map-obligations [law, contract or area]` | `/emberdoor-risk:map-obligations contracts/example-customer.pdf` |
| `plan-continuity` | `/emberdoor-risk:plan-continuity [activity]` | `/emberdoor-risk:plan-continuity "taking orders"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `enterprise-risk-register` | Use when someone asks "what could go wrong with the company", before a board meeting, a loan, an insurance renewal or a new market, and when a review day has passed. Not for the risks of one project's delivery (emberdoor-pmo risk-review), for security threats in a system (emberdoor-dev threat-model) or for deciding whether a law applies. | the owner's answers + project files -> .emberdoor/registers/enterprise-risks.json, checked |
| `map-obligations` | Use when someone asks "which rules apply to us and are we doing something about each", before an inspection, a big customer's questionnaire or a new market, or when a law or a contract changed. Not for assessing code against a packaged law (emberdoor-legal compliance-scan), for due dates (the obligations calendar) or for deciding what a law requires. Not legal advice. | sources read today + the owner's answers -> .emberdoor/registers/obligation-controls.json, checked |
| `plan-continuity` | Use when someone asks "what happens if the supplier, the server or the only person who knows goes away", for a continuity plan a customer asked for, or when a recovery exercise is old. Not for service targets of software (emberdoor-quality define-slo), an incident that is happening now, or backup configuration. | the owner's answers + exercise records -> .emberdoor/registers/critical-activities.json, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `enterprise-risk-register` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `map-obligations` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `plan-continuity` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-sales

1 skill. [Pagina del plugin](/it/plugins/sales/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `check-promotions` | `/emberdoor-sales:check-promotions [shop export file]` | `/emberdoor-sales:check-promotions exports/products.csv` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-promotions` | Use before publishing a discount or a coupon, when two offers can be combined, or after exporting a product catalogue. It sets no price, publishes nothing and contacts no customer. Not for what to charge (emberdoor-economics business-plan) or the wording of the announcement. | price list and offers -> registers, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-promotions` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-support

1 skill. [Pagina del plugin](/it/plugins/support/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `report-experience` | `/emberdoor-support:report-experience [study file]` | `/emberdoor-support:report-experience study.json` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `report-experience` | Use before quoting a satisfaction score in a report, a page or a message, after exporting survey answers, or when someone gives a score with no file behind it. It sends no survey and contacts no customer. Not for research with a brief and a sample (emberdoor-research report-survey). | raw answers and study -> figures with their base |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `report-experience` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-marketing

3 skill. [Pagina del plugin](/it/plugins/marketing/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `design-image-set` | `/emberdoor-marketing:design-image-set [image set folder]` | `/emberdoor-marketing:design-image-set social/release-card` |
| `prepare-post` | `/emberdoor-marketing:prepare-post [package folder]` | `/emberdoor-marketing:prepare-post social/post-2027-01-12` |
| `prepare-video` | `/emberdoor-marketing:prepare-video [video folder or subtitle file]` | `/emberdoor-marketing:prepare-video social/demo-video` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `design-image-set` | Use when images leave the project to be looked at. It calls no image generator. Not for interface design (emberdoor-dev), a logo or brand direction, video, or print colour. | message and formats -> SVG sources, exports, measurements |
| `prepare-post` | Use for a release announcement, a LinkedIn, X or Mastodon post, or a post with a video or images, and before publishing text someone else drafted. It publishes, sends and schedules nothing. Not for launch timing (emberdoor-growth plan-launch), a publishing cadence (build-audience) or making images and video. | brief and sources -> post package, checked |
| `prepare-video` | Use for a demo, a release or vertical video, or to check SRT and VTT files. It renders, generates and publishes nothing. Not for a post's text (prepare-post) or images (design-image-set). | brief and finished file -> script, storyboard, subtitles, delivery checks |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `design-image-set` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-post` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-video` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-games

1 skill. [Pagina del plugin](/it/plugins/games/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `verify-game` | `/emberdoor-games:verify-game [Godot project folder]` | `/emberdoor-games:verify-game ./my-game` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `verify-game` | Check a Godot 4 game before saying it works or releasing it. One check starts it without a window and reads the log instead of the exit code, so that a script error, a lost resource, an empty test run, an early end or a hang is not reported as success. The other asks that every image, sound, font and model has an author, a source and a licence, finds res:// paths that are missing or differ in capital letters, and writes the credits page. Godot only; not for Unity, Unreal or web games, and it does not judge whether a game is good. | Godot project folder -> run result and asset result (0/1/2), credits page |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `verify-game` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-mobile

1 skill. [Pagina del plugin](/it/plugins/mobile/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `check-mobile` | `/emberdoor-mobile:check-mobile [project folder]` | `/emberdoor-mobile:check-mobile ./my-app` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-mobile` | Use before a store submission or when writing a mobile release plan. It reads repository files only; it uploads and publishes nothing. | project folder -> findings per row, exit 0/1/2 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-mobile` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-office

1 skill. [Pagina del plugin](/it/plugins/office/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `office` | `/emberdoor-office:office [show \| open \| mockups \| check \| export <session>]` | `/emberdoor-office:office show` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `office` | Use when someone asks who is working, whether an agent is stuck or asked something, what a past session did, or to see mockups side by side. Not for judging the work of an agent, and not for commanding one. | local event record -> who is working, as text (0/1/2) |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `office` | `haiku` | `low` | tu o Claude | Strumenti consentiti: `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/office-record.mjs *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/office.mjs *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/companion.mjs *)`; Strumenti vietati: `mcp__*`, `Write`, `Edit`, `NotebookEdit` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-oss

5 skill. [Pagina del plugin](/it/plugins/oss/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `bootstrap-oss` | `/emberdoor-oss:bootstrap-oss [repo-path] [--band B0\|B1\|B2\|B3] [--dry-run]` | `/emberdoor-oss:bootstrap-oss . --band B1 --dry-run` |
| `rfc` | `/emberdoor-oss:rfc <new\|discuss\|decide\|record> [rfc-number-or-slug]` | `/emberdoor-oss:rfc new retry-budget` |
| `security-advisory` | `/emberdoor-oss:security-advisory <intake\|score\|plan\|publish> [report-id]` | `/emberdoor-oss:security-advisory intake report-2026-014` |
| `triage-inbox` | `/emberdoor-oss:triage-inbox [--limit 100] [--since 30d] [--apply\|--dry-run] [--only issues\|prs]` | `/emberdoor-oss:triage-inbox --limit 50 --since 30d --dry-run --only issues` |
| `version-bump` | `/emberdoor-oss:version-bump [--from <tag>] [--to HEAD] [--write-changelog]` | `/emberdoor-oss:version-bump --from v0.2.8 --to HEAD --write-changelog` |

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

## emberdoor-security

10 skill. [Pagina del plugin](/it/plugins/security/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `authorise-security-test` | `/emberdoor-security:authorise-security-test` (nessun argomento) | `/emberdoor-security:authorise-security-test` |
| `check-cloud-and-cryptography` | `/emberdoor-security:check-cloud-and-cryptography` (nessun argomento) | `/emberdoor-security:check-cloud-and-cryptography` |
| `check-detection-rules` | `/emberdoor-security:check-detection-rules` (nessun argomento) | `/emberdoor-security:check-detection-rules` |
| `plan-security-programme` | `/emberdoor-security:plan-security-programme` (nessun argomento) | `/emberdoor-security:plan-security-programme` |
| `record-incident` | `/emberdoor-security:record-incident [incident-id]` | `/emberdoor-security:record-incident inc-1` |
| `rehearse-an-attack` | `/emberdoor-security:rehearse-an-attack` (nessun argomento) | `/emberdoor-security:rehearse-an-attack` |
| `run-test-phase` | `/emberdoor-security:run-test-phase` (nessun argomento) | `/emberdoor-security:run-test-phase` |
| `triage-alerts` | `/emberdoor-security:triage-alerts` (nessun argomento) | `/emberdoor-security:triage-alerts` |
| `triage-vulnerabilities` | `/emberdoor-security:triage-vulnerabilities` (nessun argomento) | `/emberdoor-security:triage-vulnerabilities` |
| `write-test-rules` | `/emberdoor-security:write-test-rules` (nessun argomento) | `/emberdoor-security:write-test-rules` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `authorise-security-test` | Use before anybody prepares a scan, a penetration test or any test that touches a running system, and when someone asks "may we test this". Without a covered test it stops. It prepares no test, runs none and contacts nothing. Not for reviewing source code or saved files, which need no permission. | signed document, planned test -> test-authorisations and security-tests registers, covered or not with reasons |
| `check-cloud-and-cryptography` | Use for a cloud posture review, before applying a plan, or when somebody asks which cryptography a project uses. It reads files only, never an account. | saved plan or export, source tree -> forbidden settings, inventory of cryptography, exit codes |
| `check-detection-rules` | Use when detection rules are written, imported or changed, or when a new ATT&CK release comes out. It reads files only, downloads nothing and runs no rule. Not for judging whether a rule catches what it promises, and not for triaging the alerts it fires. | Sigma rules, saved ATT&CK release -> findings per rule file |
| `plan-security-programme` | Use when security work is spread over several reviews, when somebody asks what to fix first or which risks we accept, and before a planning meeting. It decides nothing for the user and does not look for new problems. | risk.v1, finding.v1, review.v1 on the blackboard -> register security-programme, ordered list with exit code, plan.v1 |
| `record-incident` | Use when an account, a machine or data may be in the wrong hands, when somebody asks "do we have to report this", or to put a finished incident in order. It changes no system, sends nothing and never decides whether a notification is due. Not for an outage with no sign of an intruder, and not for the review afterwards, which emberdoor-quality's postmortem does. | what people saw, decided and collected -> incidents, incident-timeline, incident-evidence, evidence-handling and incident-notices registers, gaps and deadlines |
| `rehearse-an-attack` | Use for threat hunting, incident exercises and purple teaming. It attacks nothing and replays nothing on a system. | saved logs, incident runbook, findings and alerts -> hunt, exercise and detection records with exit codes, review.v1 and plan.v1 of an exercise |
| `run-test-phase` | Use only when a written permission is recorded and a test is planned under it. A program refuses, and this skill with it, when no permission covers the test now. It gives no commands, payloads or ways to avoid detection. | planned test, phase -> checklist of the phase or a refusal, rows of test-findings |
| `triage-alerts` | Use when alerts arrive and nobody can tell the ignored ones from the judged ones. Defensive only, it reads saved alerts and logs, changes nothing and probes nothing. Not for writing detection rules or running an incident. | saved alerts -> alert-queue register, escalations as handoffs |
| `triage-vulnerabilities` | Use when a scanner report, a provider notice or an advisory arrives and nobody can tell which entries matter. It scans nothing, downloads nothing and changes no machine. Not for dependencies of your own code, which emberdoor-dev's supply-chain-guardian triages. | saved vulnerability report, saved KEV and EPSS lists -> vulnerabilities register, three groups, finding.v1 for what can be reached |
| `write-test-rules` | Use before a penetration test or a red-team exercise is agreed, when somebody asks for rules of engagement, and when a test ends. It signs nothing, permits nothing and runs no test. | answers of the two sides, record of the runs -> test-rules and test-findings registers, document to sign, report |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `authorise-security-test` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `check-cloud-and-cryptography` | `sonnet` | `low` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `check-detection-rules` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `plan-security-programme` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `mcp:blackboard_write` |  | no |
| `record-incident` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `rehearse-an-attack` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `mcp:blackboard_write` |  | no |
| `run-test-phase` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)` |  | no |
| `triage-alerts` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `mcp:blackboard_write`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `triage-vulnerabilities` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `write-test-rules` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-infra

4 skill. [Pagina del plugin](/it/plugins/infra/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `audit-linux-host` | `/emberdoor-infra:audit-linux-host [export folder]` | `/emberdoor-infra:audit-linux-host host-export` |
| `audit-windows-policy` | `/emberdoor-infra:audit-windows-policy [export folder]` | `/emberdoor-infra:audit-windows-policy exports/srv-files-01` |
| `prepare-first-boot` | `/emberdoor-infra:prepare-first-boot` (nessun argomento) | `/emberdoor-infra:prepare-first-boot` |
| `prove-backups` | `/emberdoor-infra:prove-backups [system]` | `/emberdoor-infra:prove-backups "orders database"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `audit-linux-host` | Use before a server goes live, after changing SSH or the firewall, or when nobody knows how a server was set up. It never connects to a host. Not for Windows Server, Kubernetes or Terraform environments. | output saved on the host -> missing rules with source, date and fix |
| `audit-windows-policy` | Use before a Windows server goes live, after a change of Group Policy, or when nobody knows how a server was set up. It reads four saved files and never connects to a server. Not for Linux hosts, which audit-linux-host reads, and not for Entra ID or cloud settings. | four files saved on the server, the project's own policy -> settings that differ, legacy LAPS |
| `prepare-first-boot` | Use when renting a single VPS or writing its user data. It reads a file, creates no server and connects to nothing. Not for a server that already runs, which audit-linux-host reads, and not for environments of several machines, which emberdoor-ops provisions with Terraform or OpenTofu. | questions about one new server -> cloud-init user data, checked before use |
| `prove-backups` | Use when someone says "we have backups", before a risky migration or upgrade, when a customer or an auditor asks for restore evidence, or when the last restore is old. The log of the backup job, named in jobRecord of the same row, is never accepted as proof. It runs no backup and no restore. Not for recovery objectives of a whole business (emberdoor-risk plan-continuity). | restore records + the owner's answers -> .emberdoor/registers/backups.json, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `audit-linux-host` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`; Strumenti vietati: `mcp__*` |  | no |
| `audit-windows-policy` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `prepare-first-boot` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob` |  | no |
| `prove-backups` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-service

2 skill. [Pagina del plugin](/it/plugins/service/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `review-service` | `/emberdoor-service:review-service` (nessun argomento) | `/emberdoor-service:review-service` |
| `transition-to-run` | `/emberdoor-service:transition-to-run` (nessun argomento) | `/emberdoor-service:transition-to-run` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `review-service` | Use for a monthly service review, after a deployment, or when the same thing broke twice. It deploys and repairs nothing. | tracker-item.v1 export, incident rows, addresses to look at -> report, live check, problems register, exit codes |
| `transition-to-run` | Use before declaring a system in service, or when a system others use has no written contract. Not for writing the objectives (use define-slo), deploying, or running an incident. | landscape, runbooks and SLO files -> services and readiness registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `review-service` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `transition-to-run` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-platforms

1 skill. [Pagina del plugin](/it/plugins/platforms/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `record-platform` | `/emberdoor-platforms:record-platform` (nessun argomento) | `/emberdoor-platforms:record-platform` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `record-platform` | Use before working on a packaged platform or before the vendor's next release. It reads project files only and never signs in to a tenant. | repository and owner answers -> platform-profile and customisations registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `record-platform` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-standards

1 skill. [Pagina del plugin](/it/plugins/standards/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `check-editions` | `/emberdoor-standards:check-editions [folder or file]` | `/emberdoor-standards:check-editions docs` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-editions` | Use when someone asks "do our documents cite old standards", before a tender, a policy or a contract that names standards goes out, or when an entry of the list is past its day. Not for deciding whether a standard or a law applies, for assessing a project against one (emberdoor-legal compliance-scan), or for the text of a standard, which is a protected work. | project files + the dated standards list -> files that cite a withdrawn edition, entries to read again |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-editions` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-workflow

7 skill. [Pagina del plugin](/it/plugins/workflow/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `debug-root-cause` | `/emberdoor-workflow:debug-root-cause [failing command or symptom]` | `/emberdoor-workflow:debug-root-cause "npm test -- auth fails with a 500"` |
| `finish-branch` | `/emberdoor-workflow:finish-branch [base-branch]` | `/emberdoor-workflow:finish-branch main` |
| `receive-review` | `/emberdoor-workflow:receive-review [review.v2 file or pull request]` | `/emberdoor-workflow:receive-review .emberdoor/blackboard/feat-csv-1a2b3c4/code-reviewer.json` |
| `request-review` | `/emberdoor-workflow:request-review [base-ref]` | `/emberdoor-workflow:request-review main` |
| `shape-change` | `/emberdoor-workflow:shape-change [what you want to change]` | `/emberdoor-workflow:shape-change "export a report as CSV"` |
| `test-first` | `/emberdoor-workflow:test-first [behaviour to implement]` | `/emberdoor-workflow:test-first "quote a field that holds a comma"` |
| `write-plan` | `/emberdoor-workflow:write-plan [design record or requirement]` | `/emberdoor-workflow:write-plan .emberdoor/blackboard/feat-csv/shape-change.json` |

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

## emberdoor-delivery

1 skill. [Pagina del plugin](/it/plugins/delivery/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `check-delivery` | `/emberdoor-delivery:check-delivery [--online]` | `/emberdoor-delivery:check-delivery --online` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-delivery` | Use when a project is about to get its first environments, when nobody can say whether the approval of production is enforced, or before a release. Do not use it to deploy, to approve, to write a pipeline or to change a platform's settings. | project + tenant.v1 -> delivery check report |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-delivery` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.

## emberdoor-graph

1 skill. [Pagina del plugin](/it/plugins/graph/)

| Skill | Invocazione | Esempio |
|---|---|---|
| `query-project-graph` | `/emberdoor-graph:query-project-graph impact <file>... \| importers\|imports\|show\|outline <file> \| path <a> <b> \| find <text> \| stats \| status \| build` | `/emberdoor-graph:query-project-graph impact src/orders.ts` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `query-project-graph` | Use before moving, deleting or changing a file others may import, before reading many files to orient, or to list what a branch reaches. Imports are read for JavaScript, TypeScript, Python and Java. Not for symbol or call analysis; an empty answer is not proof that nothing depends on a file. | project tree -> graph.v1 -> lines with path:line |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `query-project-graph` | `sonnet` | `low` | tu o Claude | Strumenti consentiti: `Read`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/graph.mjs" *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
