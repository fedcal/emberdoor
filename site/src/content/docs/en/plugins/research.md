---
title: emberdoor-research
description: Domain research, technology evaluation, claim verification and documentation engineering.
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

`emberdoor-research` is for tech leads, architects and documentation owners who need an answer they can defend before design starts: who the users are and what the domain calls things, which technology to choose, whether one load-bearing claim is true, and whether a documentation site has owners and gates. It ships 6 agents and 9 skills. Four of the six agents (`docs-architect`, `domain-researcher`, `evidence-verifier`, `tech-scout`) have no `Write` or `Edit` tool and hand results over through the blackboard.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-research@emberdoor
/plugin enable emberdoor-research@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- The team cannot name the users, the workflow being replaced or the domain vocabulary.
- A framework, database, queue, auth provider or observability vendor has to be chosen and reversing it would be expensive.
- A number, a regulatory obligation or a compatibility guarantee is about to enter an ADR with no one having chased it to its source.
- A README nobody can follow, or a docs site with no information architecture, owner or build gate.

## Choose the agent

| If the question is… | Use | Not |
|---|---|---|
| who the users are, the incumbent workflow, domain terms, how software failed here before | `domain-researcher` (`fact.v1` of type `domain` and `glossary`) | `tech-scout` (it does not research competitors' pricing) |
| which technology, with licence, maintenance signals, exit cost | `tech-scout` (`adr.v1`) | `domain-researcher`; skip it for a formatter or any choice reversible in an afternoon |
| is this one claim true | `evidence-verifier` (returns `refuted` when the claim cannot be established) | any agent on a whole document |
| how should the docs be organised, owned and gated | `docs-architect` (`review.v1` for an audit, `plan.v1` for a bootstrap) | `technical-writer` |
| write or revise one page whose quadrant and audience are assigned | `technical-writer` | `docs-architect`; never hand-write reference that a generator can produce |

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `docs-architect` | `opus` | `high` | 80 | all tools except `Write`, `Edit`, `NotebookEdit` | memory: project |
| `domain-researcher` | `opus` | `high` | 90 | all tools except `Write`, `Edit`, `NotebookEdit` | memory: project |
| `evidence-verifier` | `opus` | `xhigh` | 80 | all tools except `Write`, `Edit`, `NotebookEdit` | memory: project |
| `tech-scout` | `opus` | `high` | 90 | all tools except `Write`, `Edit`, `NotebookEdit` | memory: project |
| `technical-writer` | `sonnet` | `medium` | 60 | all tools | isolation: worktree, memory: project |
| `technology-strategist` | `opus` | `high` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `docs-architect` | Use when documentation must become a system rather than a folder of markdown — designing the information architecture, mapping audiences to Diátaxis quadrants, choosing and wiring the docs-as-code toolchain, defining versioning and translation strategy, and assigning a named owner and review cadence to every page. Also use to audit an existing docs site against those criteria. Do not use to write or edit page prose; that is technical-writer. | `plan.v1` → `.emberdoor/blackboard/<wave>/docs-architect.json` |
| `domain-researcher` | Use before any code, schema or UI exists, when the team does not yet speak the language of the business it is automating. Establishes who the users actually are, the manual or incumbent workflow being replaced, the domain vocabulary with its real definitions, the regulatory frame, what practitioners themselves call good work, and the documented ways software in this domain has failed before. Emits a domain brief plus fact.v1 entries of type domain and glossary. Do not use for competitor pricing analysis, technology selection, or user-interface research on an existing product. | `fact.v1` → `.emberdoor/blackboard/<wave>/domain-researcher.json` |
| `evidence-verifier` | Use when a single claim is about to become load-bearing — a benchmark number in an ADR, a regulatory obligation, a compatibility guarantee, a vendor SLA, a "framework X supports Y" assertion, or any statistic quoted into a decision. Attempts to refute the claim rather than confirm it, chases every citation to its origin, and returns refuted whenever the claim cannot be established. Do not use to review whole documents, audit code, or check style; it verifies one claim at a time. | `finding.v1` → `.emberdoor/blackboard/<wave>/evidence-verifier.json` |
| `tech-scout` | Use when a technology must be chosen and living with the wrong choice would be expensive — a framework, database, queue, auth provider, observability vendor, or a dependency that will end up in every module. Scores candidates against maintenance signals, licence compatibility, operational burden and exit cost, then emits an adr.v1 recommendation that names the strongest argument against itself. Do not use for picking a formatter, a one-file utility library, or anything reversible in an afternoon. | `adr.v1` → `.emberdoor/blackboard/<wave>/tech-scout.json` |
| `technical-writer` | Use to write or revise a documentation page to a stated house style — task-oriented titles, one idea per paragraph, examples that actually run, no marketing language, terminology drawn from the project glossary. Works on a page whose Diátaxis quadrant and audience are already assigned. Do not use to decide site structure, navigation or ownership, and never to hand-write reference documentation that should be generated. | `review.v1` → `.emberdoor/blackboard/<wave>/technical-writer.json` |
| `technology-strategist` | Use when a project needs a dated view of which technologies it adopts, holds or retires, each pointing at a decision and a dated source. Do not use to compare candidates (tech-scout), decide an architecture (solution-architect) or plan delivery. | `handoff.v2` → `.emberdoor/blackboard/<wave>/technology-strategist.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `api-reference` | `/emberdoor-research:api-reference [--audit \| --generate] [--source openapi\|javadoc\|typedoc\|cli]` | `/emberdoor-research:api-reference --audit --source openapi` |
| `docs-site` | `/emberdoor-research:docs-site [--audit \| --bootstrap] [--path docs/]` | `/emberdoor-research:docs-site --audit --path docs/` |
| `evaluate-technology` | `/emberdoor-research:evaluate-technology <decision to make> [--candidates a,b,c] [--budget-searches N]` | `/emberdoor-research:evaluate-technology "message queue for order events" --candidates kafka,rabbitmq,sqs` |
| `report-survey` | `/emberdoor-research:report-survey [study file]` | `/emberdoor-research:report-survey study.json` |
| `research-domain` | `/emberdoor-research:research-domain <domain or research question> [--jurisdiction XX] [--budget-searches N]` | `/emberdoor-research:research-domain "freight invoicing" --jurisdiction IT` |
| `synthesise-interviews` | `/emberdoor-research:synthesise-interviews <study.json> [--check]` | `/emberdoor-research:synthesise-interviews study/checkout.json --check` |
| `technology-roadmap` | `/emberdoor-research:technology-roadmap` (no arguments) | `/emberdoor-research:technology-roadmap` |
| `write-policy-brief` | `/emberdoor-research:write-policy-brief <consultation document or question> [--check <brief.md>]` | `/emberdoor-research:write-policy-brief consultations/data-access.md` |
| `write-readme` | `/emberdoor-research:write-readme [path/to/README.md] [--audit]` | `/emberdoor-research:write-readme README.md --audit` |

| Skill | Use it when | Input → output |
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

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `api-reference` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `docs-site` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `evaluate-technology` | `opus` | `high` | you or Claude | Disallowed tools: `Write`, `Edit`, `NotebookEdit` |  | no |
| `report-survey` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `research-domain` | `opus` | `high` | you or Claude | Disallowed tools: `Write`, `Edit`, `NotebookEdit` | `emberdoor-research:domain-researcher` | yes |
| `synthesise-interviews` | `opus` | `high` | you or Claude | all tools |  | no |
| `technology-roadmap` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `write-policy-brief` | `opus` | `high` | you or Claude | all tools |  | no |
| `write-readme` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Worked example 1: audit a documentation site

```text title="Claude Code prompt"
/emberdoor-research:docs-site --audit --path docs/
```

`--audit` and `--bootstrap` are alternatives; `--path` points at the docs root. The skill runs on model `sonnet`. Step 0 inventories the tree before forming any opinion. It then evaluates twelve checks, each with a severity: audience coverage (`high`), quadrant purity (`medium`), navigation depth (`medium`), reference is generated (`critical`), build strictness (`high`, pass means exit 0 with no warnings and no network), link integrity (`high`), executable examples (`high`), prose gates (`medium`), accessibility (`high`), search (`medium`), versioning (`high`) and ownership and freshness (`critical`, including pages present in the tree but absent from CODEOWNERS).

Output: a `review.v1` with `dimension: documentation-system` at `.emberdoor/blackboard/<wave>/docs-architect.json`, one `finding.v1` per failed check, each with a `failureScenario` describing a real reader hitting the gap. `verdict` is `block` if any `critical` check fails. The skill validates with `contract_validate` and replies in at most 300 tokens. `--bootstrap` instead emits a `plan.v1` ordered ownership and CI gates first, structure second, content last, with every `gate` a command and an expected exit code.

To check only the Markdown sources, run the script the skill ships, `skills/docs-site/scripts/doc-consistency.mjs` in the plugin directory, with the docs folder as argument (`node <path to the script> docs`). It reports broken relative links and anchors, files no index reaches, ids defined twice, id ranges an index no longer covers and terms a decision retired. The last three need `.emberdoor/doc-consistency.json`. It exits 0 when clean, 1 on an error and 2 when it could not measure.

## Worked example 2: choose a message queue

```text title="Claude Code prompt"
/emberdoor-research:evaluate-technology "message queue for order events" --candidates kafka,rabbitmq,sqs
```

`--budget-searches N` caps web searches. The skill runs on model `opus`. Steps:

1. Fix dimensions and weights before naming candidates, recorded with a timestamp in `.emberdoor/scratch/<session>/weights.md`.
2. Source candidates, including the boring one.
3. Measure maintenance signals instead of citing popularity.
4. Resolve licence compatibility from the repository's own LICENSE.
5. Price operational burden and exit cost in days.
6. Score, then attack the result.
7. Emit an `adr.v1` through `blackboard_write` (agent `tech-scout`) to `.emberdoor/blackboard/<wave>/tech-scout.json`. Gate 7: the artifact validates, losing options are present and a line `Strongest argument against:` exists.

It refuses to recommend when the only argument for the leader is adoption or familiarity, when the project's own licence is unknown, when fewer than two structurally different candidates exist, when every score above 3 is unevidenced, or when the requirement has no measurable acceptance criterion. It reports the blocker instead.

## Survey reporting (incubating slice)

```bash
node plugins/emberdoor-research/scripts/report-survey.mjs --study study.json [--check report.md]
```

The study names a CSV of responses with an `origin` column (`human` or `synthetic`) and the closed
questions. Each percentage is printed with its n and base; synthetic rows never enter a figure; a
base under `research.survey.minBase` (no default) is suppressed and the run answers 2; a sample that is not a probability
sample is described as the people who answered, not the population. With `--check`, a percentage in
your text that no computation gives exits 1.

Limits: no weighting, no margin of error, no multiple-choice questions. A suppressed group can
sometimes be worked out from the total and the other groups. A typed percentage that happens to
equal another figure passes.

## A verdict on one claim

`node <plugin>/scripts/check-verdict.mjs <finding.v1 file>` reads the verdict that `evidence-verifier` hands in. It refuses a source from
the web with no address or no day it was read, a confirmed claim with one line of evidence, and a verdict that does not say when the
claim is false. It does not say whether the verdict is right.

## Before you ask people anything

`/emberdoor-research:plan-study` keeps two registers: `studies` (the decision, the objectives, the consent text, where answers live
and when they are deleted) and `study-questions` (each question with the objective it serves and who read its wording).

```bash
emberdoor.mjs register check studies
emberdoor.mjs register check study-questions
node <plugin>/scripts/check-study.mjs --study st-1 --answers raw.csv --report report.md
```

The last one finds a question that serves no objective and raw answers that git keeps. In the report it looks for e-mail addresses,
telephone numbers, the names in a column of the answers file, answers of three words or more, and quoted parts of an answer. It gives
the line and never prints what it found. A column it does not know gives 2, not measured: name it after its question, or look at it and add
`--no-names-in "<column>"` when it names nobody. A text file has no columns, so it gives 2 too. It says what it looked for, and never that nobody can be recognised: a name in no such
column, a job, a place or an answer told in other words is for a person to notice, as is a leading question.

## Interviews

`synthesise-interviews` plans a small study and writes insights that quote what people said. `insight-lint.mjs` opens each transcript and
looks for the words at the line or time given.

```bash
node scripts/insight-lint.mjs study/checkout.json
```

It exits `1` when an excerpt is not there, when too few people stand behind an insight, when the plan came after a session, or when a
participant is written as a name. It exits `2` when it cannot read a transcript, or while `research.insights` is not set, for example
`{ "minExcerpts": 3, "minParticipants": 2 }`. It never prints an excerpt.

## Policy briefs

`write-policy-brief` writes an answer to a public consultation in four parts: the question asked, the evidence, the position, what is not
known. `node scripts/brief-lint.mjs brief.md` exits `1` when a part is missing, when the position states a figure that the evidence does not hold, when a piece of evidence has no source tier, link or dates,
or when a sentence says what a law requires outside a quotation. It does not open the sources.

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Hooks and gates that touch this plugin's work

This plugin registers no hooks. `emberdoor-core` acts on it ([hook reference](/en/reference/hooks/)): `validate-contract` checks each `adr.v1`, `review.v1` and `fact.v1` file under `.emberdoor/blackboard/`; `subagent-firewall` denies a reply over 3 times `handoffSummaryTokenBudget` (900 tokens at the default 300), which is why these skills cap their own replies at 300 tokens; `guard-write` asks before writing a `protectedPaths` match such as a CI workflow.

## Configuration

No key is specific to this plugin. It follows `enforcement`, `protectedPaths` and `handoffSummaryTokenBudget` ([configuration reference](/en/reference/configuration/)); `memory_search` reads `memoryRetrieval`.

## Limits

- Every agent here has `WebSearch` and `WebFetch` and cites what it uses; whether they work depends on the session. Without web access the agents work from the repository and say so instead of inventing sources.
- `evidence-verifier` verifies one claim at a time; it is not a document reviewer, code auditor or style checker. It returns `refuted` for an unverifiable claim, so it will sometimes reject something true.
- `docs-architect` does not write prose and `technical-writer` does not decide structure, navigation or ownership.
- `tech-scout` does not pick a formatter or any one-file utility.
- `domain-researcher` does not do competitor pricing, technology selection or usability research on an existing product.
- Reference documentation that can be generated from OpenAPI, protobuf, Javadoc or TypeDoc is generated by `api-reference`, not written by hand.
- It does not write code (`emberdoor-dev`).
