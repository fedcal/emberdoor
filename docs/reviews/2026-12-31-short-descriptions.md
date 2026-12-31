# Short descriptions of the plugins

2026-12-31. This page lets a reviewer judge, by reading, whether two agents or two skills can still be told apart after
their descriptions were shortened.

## What changed

| | Before | After |
|---|---:|---:|
| Agents (32) | 4,054 | 1,631 |
| Skills (42) | 4,930 | 2,135 |
| **The three plugins** | **8,984** | **3,766** |
| All 35 plugins, with the session-start text, after these three | 35,769 | 30,551 |

Tokens are estimates at four characters each, from `emberdoor tokens --budget`. The ceiling is 5,000 and stays 5,000: with
every plugin enabled it is not met.

Each description now says what the asset is for, when to use it and, where another one is close, which to use instead.
At most 200 characters. The earlier description is kept whole in the body, under "What it covers and when to use it", so no
rule was lost. It is read only when the asset is used. `emberdoor-core:emberdoor-init` was not changed:
the model cannot choose it. The command still counts it, about 80 tokens in both columns.

One commit for each plugin and kind, so that each can be reverted alone.

## What was not measured

**Nobody ran a model to see whether the right agent or skill is still chosen.** The figures below compare words only.

## What an independent reading found

A reviewer read 40 ordinary requests, 20 in English and 20 in Italian, against the earlier descriptions and the first short
ones. 33 led to the same right place, 4 were weaker and 3 were wrong: both questions about an OAuth flow led to
`protocol-engineer`, and data retention led to `privacy-engineer`. Five descriptions were then rewritten:
`identity-engineer`, `protocol-engineer`, `database-architect`, `contract-tester` and `sre-planner`. The figures on this page
are those after the repair. The 40 requests were not read again after it.

The requests are kept in `evals/activation/choice.v1.jsonl`, with that first reading, for a later measurement with a model.

## The close pairs

The figure is the cosine between the words of two names and descriptions, rare words counting more. It leaves out the
sentences that say what an asset is not for and, in the "after" column, the names of other assets. A pair is listed when it
reaches 0.15 before or after. That threshold is a judgement. A shorter text often scores higher because one shared word
weighs more, so a rise is a reason to read the pair, not a defect.

76 pairs, 2 of them doubtful.

| Kind | One | The other | Before | After | Words that tell them apart |
|---|---|---|---:|---:|---|
| skill | `dev:angular-component` | `dev:find-existing-code` | 0.14 | 0.18 | **Doubtful.** "creates one Angular component" against "code that already does the job"; both are right before a new component, and the order is not said |
| agent | `dev:typescript-engineer` | `mobile:mobile-engineer` | 0.32 | 0.10 | **Doubtful.** "libraries, CLIs, Vue, Svelte" against "Android, iOS, React Native"; neither names the other |
| agent | `dev:fastapi-engineer` | `dev:python-engineer` | 0.35 | 0.53 | "FastAPI service" against "Python without FastAPI"; each names the other |
| skill | `dev:design-palette` | `dev:design-tokens` | 0.23 | 0.45 | "choosing colours" against "colours in code"; each names the other |
| agent | `dev:accessibility-engineer` | `legal:accessibility-compliance-analyst` | 0.27 | 0.42 | "tests and fixes" against "legal conformance claim"; the first names the second |
| agent | `dev:domain-modeler` | `research:domain-researcher` | 0.29 | 0.42 | "software boundaries" against "unknown business"; the first names the second |
| agent | `dev:database-architect` | `dev:migration-engineer` | 0.19 | 0.39 | "creating a table" against "a live database"; each names the other |
| agent | `dev:angular-engineer` | `dev:typescript-engineer` | 0.16 | 0.37 | "depends on @angular/core" against "without Angular"; the first names the second |
| agent | `dev:service-versioning-engineer` | `quality:contract-tester` | 0.22 | 0.31 | "API versions, deprecation windows" against "tests from the consumer's side"; each names the other |
| skill | `core:token-budget` | `economics:ai-spend-report` | 0.31 | 0.32 | "a session feels expensive" against "a spend report"; the first names the second |
| skill | `dev:audit-accessibility` | `legal:accessibility-statement` | 0.17 | 0.31 | "audits a page" against "publish a conformance claim"; the first names the second |
| agent | `dev:frontend-performance-engineer` | `quality:performance-engineer` | 0.10 | 0.28 | "web pages" against "backend"; each names the other |
| agent | `dev:react-next-engineer` | `mobile:mobile-engineer` | 0.30 | 0.27 | "React and Next.js" against "React Native"; the first names the second |
| agent | `core:memory-curator` | `core:runbook-author` | 0.07 | 0.27 | "project facts" against "a runbook"; what they share is the warning that neither sees the session |
| agent | `quality:e2e-engineer` | `support:journey-designer` | 0.14 | 0.26 | "browser tests" against "customer journey map" |
| skill | `quality:quarantine-flaky` | `workflow:test-first` | 0.12 | 0.26 | "flaky, CI is red for no reason" against "red before the code exists" |
| skill | `core:contracts` | `dev:design-api-contract` | 0.26 | 0.25 | "Emberdoor artifact, blackboard" against "HTTP or event API"; the first names the second |
| skill | `core:diagnose-session` | `core:token-budget` | 0.17 | 0.24 | "one finished session, from its transcript" against "what lowers them"; the first names the second |
| agent | `dev:angular-engineer` | `dev:react-next-engineer` | 0.15 | 0.23 | "@angular/core" against "React and Next.js"; the first names the second |
| skill | `dev:design-api-contract` | `dev:evolve-schema` | 0.17 | 0.23 | "before the code" against "published"; each names the other |
| skill | `dev:keep-technology-registers` | `research:technology-roadmap` | 0.15 | 0.23 | "systems, technical debt" against "a plan by month"; both speak of retiring a system; the first names the second |
| agent | `dev:react-next-engineer` | `dev:typescript-engineer` | 0.46 | 0.22 | "React, Next.js, .tsx" against "without Angular or React"; each names the other |
| skill | `dev:evolve-schema` | `research:api-reference` | 0.16 | 0.22 | "without breaking consumers" against "generate reference documentation" |
| skill | `core:token-budget` | `office:office` | 0.14 | 0.22 | "where the tokens go" against "which agents are working" |
| skill | `core:request-sign-off` | `tax:prepare-tax-questions` | 0.19 | 0.21 | "signer, signed text" against "questions for the tax adviser" |
| skill | `quality:define-slo` | `security:triage-alerts` | 0.20 | 0.18 | "SLO, error budget" against "security alert" |
| skill | `dev:design-mobile-first` | `mobile:check-mobile` | 0.11 | 0.19 | "a page, responsive layout" against "a mobile app, a store release"; the first names the second |
| agent | `quality:observability-engineer` | `quality:sre-planner` | 0.12 | 0.19 | "telemetry" against "SLOs, on-call, noisy alerts"; the second names the first |
| agent | `dev:integration-architect` | `dev:protocol-engineer` | 0.00 | 0.19 | "retries, outbox, sagas" against "wire protocol, RFC"; each names the other |
| skill | `core:diagnose-session` | `office:office` | 0.18 | 0.19 | "finished session" against "agents working now" |
| skill | `pmo:risk-review` | `quality:test-plan` | 0.12 | 0.19 | "risk register, milestone gate" against "test plan" |
| skill | `core:request-sign-off` | `legal:keep-contracts` | 0.25 | 0.18 | "before its signer" against "renewal, last day to give notice" |
| skill | `core:request-sign-off` | `legal:review-contract` | 0.17 | 0.18 | "finished, ready to sign" against "a draft against your own playbook" |
| agent | `dev:angular-engineer` | `workflow:code-reviewer` | 0.03 | 0.18 | "@angular/core" against "review package" |
| skill | `dev:security-review` | `workflow:request-review` | 0.11 | 0.18 | "flaws an attacker can use" against "a fresh reviewer with what was asked for" |
| skill | `quality:test-plan` | `security:authorise-security-test` | 0.23 | 0.17 | "acceptance criteria" against "written permission for a security test" |
| skill | `dev:api-deprecation` | `dev:design-api-contract` | 0.21 | 0.17 | "withdraws" against "designs, before the code" |
| agent | `dev:spring-engineer` | `platforms:platform-configuration-engineer` | 0.19 | 0.17 | "Spring class" against "metadata of a packaged platform" |
| skill | `core:token-budget` | `dev:design-tokens` | 0.10 | 0.17 | "tokens of a Claude Code session" against "colours and spacing" |
| skill | `dev:design-direction` | `research:docs-site` | 0.12 | 0.17 | "new site, before any code" against "documentation site" |
| skill | `business:map-process` | `core:runbook` | 0.14 | 0.17 | "who does it, minutes of waiting" against "deploy, release, migration, incident" |
| skill | `dev:ux-review` | `workflow:receive-review` | 0.09 | 0.17 | "usability of a flow" against "review comments arrive" |
| agent | `dev:frontend-performance-engineer` | `ops:pipeline-engineer` | 0.17 | 0.17 | "web pages" against "GitHub Actions pipelines" |
| skill | `dev:security-review` | `people:review-access` | 0.12 | 0.17 | "flaws in code" against "accounts of joiners and leavers" |
| skill | `business:audit-agent-fleet` | `core:audit-agent-surface` | 0.07 | 0.17 | "role definitions, drift" against "permissions, hooks, ways in" |
| agent | `dev:angular-engineer` | `mobile:mobile-engineer` | 0.06 | 0.16 | "@angular/core" against "Android, iOS" |
| skill | `dev:check-rendered-page` | `dev:design-direction` | 0.21 | 0.16 | "finished page" against "before any code" |
| agent | `core:memory-curator` | `economics:ai-cost-controller` | 0.20 | 0.16 | "stores and retires facts" against "what Claude Code costs" |
| skill | `dev:design-direction` | `growth:check-claim-sources` | 0.17 | 0.16 | "before any code" against "a number without a source" |
| skill | `dev:design-api-contract` | `research:api-reference` | 0.17 | 0.16 | "before the code" against "from the source of truth" |
| skill | `ai:build-rag-pipeline` | `dev:optimise-query` | 0.10 | 0.16 | "retrieval pipeline" against "slow query, EXPLAIN" |
| skill | `dev:angular-component` | `dev:audit-accessibility` | 0.07 | 0.16 | "creates or reworks" against "audits against WCAG" |
| skill | `business:track-benefits` | `core:memory` | 0.04 | 0.16 | "benefit it was paid for" against "what was decided before" |
| skill | `dev:design-tokens` | `economics:ai-spend-report` | 0.09 | 0.16 | "colours and spacing" against "AI and token spend" |
| skill | `dev:check-rendered-page` | `dev:design-mobile-first` | 0.23 | 0.15 | "finished page" against "plans a page"; the second names the first |
| skill | `core:runbook` | `ops:deploy-strategy` | 0.12 | 0.15 | "finds, follows, writes a runbook" against "rolling update, blue-green or canary" |
| skill | `core:contracts` | `dev:evolve-schema` | 0.14 | 0.15 | "Emberdoor artifact" against "published API or event schema" |
| agent | `dev:service-versioning-engineer` | `ops:release-engineer` | 0.24 | 0.14 | "another team's code can see" against "changelogs, tagging, promoting" |
| skill | `ai:build-eval-suite` | `quality:test-plan` | 0.19 | 0.14 | "LLM or agent feature" against "acceptance criteria of a suite" |
| skill | `core:contracts` | `legal:keep-contracts` | 0.18 | 0.13 | "Emberdoor artifact, schema" against "term, renewal"; the word "contract" alone does not tell them apart |
| skill | `dev:design-typography` | `marketing:design-image-set` | 0.17 | 0.13 | "fonts of a site" against "a set of images" |
| skill | `core:handoff` | `workflow:write-plan` | 0.17 | 0.13 | "finishing or pausing work" against "before the work starts" |
| skill | `pmo:write-requirements` | `quality:test-plan` | 0.20 | 0.12 | "elicit requirements" against "test plan" |
| skill | `dev:api-deprecation` | `dev:evolve-schema` | 0.16 | 0.12 | "must go" against "without breaking consumers"; each names the other |
| skill | `assurance:test-controls` | `quality:test-plan` | 0.20 | 0.11 | "a control really ran over a period" against "acceptance criteria of a suite" |
| skill | `core:contracts` | `risk:map-obligations` | 0.19 | 0.11 | "Emberdoor artifact" against "rules a business must follow" |
| skill | `core:memory` | `economics:ai-spend-report` | 0.19 | 0.10 | "what was decided before" against "spend" |
| agent | `quality:e2e-engineer` | `quality:test-strategist` | 0.17 | 0.08 | "builds browser tests" against "writes no tests" |
| agent | `quality:contract-tester` | `quality:test-strategist` | 0.18 | 0.05 | "contract between two services" against "what to test, at which level" |
| agent | `dev:fastapi-engineer` | `dev:spring-engineer` | 0.16 | 0.04 | "FastAPI" against "Spring Boot" |
| skill | `dev:python-service` | `dev:spring-endpoint` | 0.16 | 0.03 | "FastAPI" against "Spring Boot" |
| agent | `dev:typescript-engineer` | `workflow:code-reviewer` | 0.22 | 0.02 | "writes and reviews TypeScript" against "judges a review package" |
| skill | `dev:angular-component` | `dev:design-tokens` | 0.17 | 0.00 | "one Angular component" against "design tokens in code" |
| skill | `core:memory` | `core:token-budget` | 0.16 | 0.00 | "project facts" against "tokens of a session" |
| agent | `core:emberdoor-orchestrator` | `legal:contract-reviewer` | 0.16 | 0.00 | "specialist agents in waves" against "one contract draft" |
| skill | `core:contracts` | `dev:threat-model` | 0.15 | 0.00 | "Emberdoor artifact" against "trust boundaries" |

Some skills and agents of these plugins do the same job on purpose: the skill is the procedure followed in the session, the
agent does it in its own context. They are `threat-model` and `security-architect`, `security-review` and
`appsec-reviewer`, `audit-accessibility` and `accessibility-engineer`, `write-migration` and `migration-engineer`,
`write-adr` and `solution-architect`, `ux-review` and `ux-architect`, `orchestrate` and `emberdoor-orchestrator`, `memory`
and `memory-curator`, `runbook` and `runbook-author`, `define-slo` and `sre-planner`, `perf-budget` and
`performance-engineer`, `quarantine-flaky` and `e2e-engineer`, `test-plan` and `test-strategist`. Their descriptions do not
say which of the two to take, and the earlier ones did not either.

## The other plugins

On the same day the descriptions of the other plugins were shortened in the same way: 199 files in 31 plugins.
`emberdoor-workflow` had short ones already. `emberdoor-oss:security-advisory` and `emberdoor-ops:release` were not changed:
the model cannot choose them.

| After group | Plugins | Descriptions of all 35 plugins |
|---|---|---:|
| start | core, dev and quality already short | 30,464 |
| 1 | accounting, economics, tax, deals, risk, procurement, assurance | 28,288 |
| 2 | growth, marketing, sales, support, service, people, business | 23,224 |
| 3 | legal, standards, sustainability, security, oss, research | 19,664 |
| 4 | ai, data, ops, infra, platforms, delivery, mobile | 16,934 |
| 5 | pmo, games, graph, office | 14,999 |

With the session-start text: 15,086. The ceiling of 5,000 is still not met with every plugin enabled. The names alone, with no
description, are about 2,529.

**No reader has tried requests on these 199 texts yet, and no model was run.** The 40 requests above are nearly all about the first
three plugins. A script checked that the earlier text is whole in each body and that nothing else in the 199 files changed.

The closest pairs over all plugins, with a similar measure (its figures are not comparable with those of the table above):

| Before | After | Kind and pair | Words in common |
|---:|---:|---|---|
| 0.50 | 0.53 | agent dev:fastapi-engineer / dev:python-engineer | fastapi engineer writ review any servic python |
| 0.33 | 0.52 | agent dev:accessibility-engineer / legal:accessibility-compliance-analyst | accessibility conformanc claim complianc analyst |
| 0.46 | 0.47 | agent dev:frontend-performance-engineer / quality:performance-engineer | frontend performanc engineer spe web pag backend |
| 0.45 | 0.43 | agent dev:angular-engineer / dev:typescript-engineer | angular engineer writ review react next typescript |
| 0.44 | 0.42 | skill dev:design-palette / dev:design-tokens | design palett colour dark check contrast cod token |
| 0.42 | 0.41 | agent quality:observability-engineer / quality:sre-planner | observability engineer alert incident slo sr planner |
| 0.43 | 0.41 | agent dev:react-next-engineer / dev:typescript-engineer | react next engineer writ tsx typescript |
| 0.30 | 0.41 | skill dev:audit-accessibility / legal:accessibility-statement | audit accessibility publish conformanc claim statement |
| 0.34 | 0.40 | skill legal:keep-contracts / procurement:keep-vendors | keep renewal notic renew soon |
| 0.40 | 0.39 | agent dev:database-architect / dev:migration-engineer | databas architect design schema tabl liv migr engineer |
| 0.31 | 0.34 | agent dev:angular-engineer / dev:react-next-engineer | engineer writ cod includ react next typescript |
| 0.31 | 0.33 | agent dev:integration-architect / dev:protocol-engineer | integr architect wir protocol engineer |
| 0.32 | 0.33 | skill dev:design-api-contract / dev:evolve-schema | design api contract event chang publish evolv schema |
| 0.22 | 0.32 | agent dev:domain-modeler / research:domain-researcher | domain busines learn unknown researcher |
| 0.32 | 0.31 | agent dev:appsec-reviewer / dev:security-architect | appsec reviewer security flaw cod design architect |
| 0.21 | 0.31 | skill core:token-budget / economics:ai-spend-report | token claud cod expensiv spend report |
| 0.32 | 0.31 | agent dev:service-versioning-engineer / quality:contract-tester | servic version engineer chang test contract tester |
| 0.25 | 0.30 | agent dev:react-next-engineer / mobile:mobile-engineer | react engineer incubat chang nativ mobil |
| 0.26 | 0.29 | agent business:strategy-analyst / procurement:sourcing-analyst | analyst criteria fix chosen |
| 0.14 | 0.28 | skill pmo:groom-backlog / pmo:run-sprint | real clos sprint start |

Two pairs came closer and do not name each other: `pmo:groom-backlog` / `pmo:run-sprint` in the first direction, and
`business:strategy-analyst` / `procurement:sourcing-analyst`. What tells them apart is "splitting, estimating, ordering" against
"goal, daily, review", and "strategic options" against "suppliers' offers".
