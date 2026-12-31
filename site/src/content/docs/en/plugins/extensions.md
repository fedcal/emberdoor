---
title: Extensions
description: The plugins beyond emberdoor-core, emberdoor-dev and emberdoor-quality, with the page for each. They are optional and independent of the gates.
sidebar:
  order: 20
last_reviewed: "2026-12-24"
---

Extensions are the Emberdoor plugins other than [`emberdoor-core`](/en/plugins/core/),
[`emberdoor-dev`](/en/plugins/dev/) and [`emberdoor-quality`](/en/plugins/quality/).
Nothing was removed. The gates and contracts live in `emberdoor-core`; an extension adds agents and
skills for one domain.

## Install and enable one

<!-- count-exempt -->
Install and enable each extension separately. Every extension ships disabled, so installing it is
not enough:

```text title="Claude Code prompt"
/plugin install emberdoor-ops@emberdoor
/plugin enable  emberdoor-ops@emberdoor
```

Replace `emberdoor-ops` with the plugin you want. Each extension declares `dependencies: [emberdoor-core]`,
so installing one pulls the kernel.

## What each extension covers

Every plugin page lists its agents (model, effort, turn limit, tool restrictions, output contract and blackboard path), its skills (exact slash command and one example) and its hooks. The same data for all plugins is in the [agents](/en/reference/agents/) and [skills](/en/reference/skills/) references.

| Plugin | Covers |
|---|---|
| [`emberdoor-research`](/en/plugins/research/) | domain research, technology evaluation, documentation engineering |
| [`emberdoor-ai`](/en/plugins/ai/) | RAG pipelines, LLM evaluation, agent architecture, prompt engineering |
| [`emberdoor-data`](/en/plugins/data/) | exploratory analysis, model training and evaluation, MLOps |
| [`emberdoor-workflow`](/en/plugins/workflow/) | design, planning, test-first, debugging, review, finishing a branch (incubating) |
| [`emberdoor-ops`](/en/plugins/ops/) | GitHub Actions, containers, Kubernetes, Terraform, cloud and PaaS, releases |
| [`emberdoor-mobile`](/en/plugins/mobile/) | checks for Android, iOS, React Native, Flutter, store listings and release plans (incubating) |
| [`emberdoor-pmo`](/en/plugins/pmo/) | roadmap, backlog, requirements, risk, GitHub operations, reporting |
| [`emberdoor-business`](/en/plugins/business/) | agent-fleet governance: role design, action ledger, decision review, evidence grading |
| [`emberdoor-economics`](/en/plugins/economics/) | cost engineering, FinOps, AI spend, business cases, funding |
| [`emberdoor-legal`](/en/plugins/legal/) | compliance engine and jurisdiction packs |
| [`emberdoor-growth`](/en/plugins/growth/) | positioning, launch, audience, fundraising narrative |
| [`emberdoor-oss`](/en/plugins/oss/) | governance, RFC process, triage, semantic versioning, security advisories |
| [`emberdoor-delivery`](/en/plugins/delivery/) | incubating: a check of the delivery your own platforms run |
| [`emberdoor-security`](/en/plugins/security/) | Defensive security operations: the alert queue, vulnerability triage, the record of an incident and a check of the written permission for an active test. |
| [`emberdoor-infra`](/en/plugins/infra/) | Servers: backups proven by a tried restore, and what is missing on a Linux host. |
| [`emberdoor-standards`](/en/plugins/standards/) | Which files still cite a withdrawn edition of a standard, with a dated list to check them against. |
| [`emberdoor-service`](/en/plugins/service/) | Service management: service definitions and the readiness review. |
| [`emberdoor-platforms`](/en/plugins/platforms/) | Vendor platforms: platform profile and customisation register. |
| [`emberdoor-people`](/en/plugins/people/) | Skills and hours: what a plan needs, who can show it, what is missing. It never rates a person. |
| [`emberdoor-tax`](/en/plugins/tax/) | Tax: the facts, dated texts, dates and questions to take to the adviser. It gives no tax advice. |
| [`emberdoor-deals`](/en/plugins/deals/) | Prepare a sale, a purchase or a funding round: the data room, with every document answered for. |
| [`emberdoor-accounting`](/en/plugins/accounting/) | Bookkeeping checked to the last cent before the accountant sees it. It files nothing. |
| [`emberdoor-assurance`](/en/plugins/assurance/) | The file for an examination: requests, control tests, audit plan. |
| [`emberdoor-risk`](/en/plugins/risk/) | Risks, obligations and continuity of the whole business. |
| [`emberdoor-sales`](/en/plugins/sales/) | Checks prices and offers against the floor you set. Incubating: it sets no price. |
| [`emberdoor-support`](/en/plugins/support/) | Satisfaction figures from raw answers, with their base. Incubating: it speaks to no customer. |
| [`emberdoor-marketing`](/en/plugins/marketing/) | Checks for posts, images and videos before a person publishes them. |
| [`emberdoor-games`](/en/plugins/games/) | Checks for a Godot game: a run that can be believed and a licence for every asset. |
| [`emberdoor-office`](/en/plugins/office/) | Shows which agents are working, on what tool and who waits. It only looks. |

`node scripts/validate-assets.mjs` checks the structure of extension agents and skills, not how they behave. See [Limits](/en/start/limits/).
