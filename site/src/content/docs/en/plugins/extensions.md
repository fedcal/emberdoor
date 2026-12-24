---
title: Extensions
description: The plugins beyond emberdoor-core, emberdoor-dev and emberdoor-quality, with the page for each. They are optional and independent of the gates.
sidebar:
  order: 20
last_reviewed: "2026-12-08"
---

Extensions are the Emberdoor plugins outside the showcase of [`emberdoor-core`](/en/plugins/core/),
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
| [`emberdoor-pmo`](/en/plugins/pmo/) | roadmap, backlog, requirements, risk, GitHub operations, reporting |
| [`emberdoor-business`](/en/plugins/business/) | agent-fleet governance: role design, action ledger, decision review, evidence grading |
| [`emberdoor-economics`](/en/plugins/economics/) | cost engineering, FinOps, AI spend, business cases, funding |
| [`emberdoor-legal`](/en/plugins/legal/) | compliance engine and jurisdiction packs |
| [`emberdoor-growth`](/en/plugins/growth/) | positioning, launch, audience, fundraising narrative |
| [`emberdoor-oss`](/en/plugins/oss/) | governance, RFC process, triage, semantic versioning, security advisories |
| [`emberdoor-delivery`](/en/plugins/delivery/) | incubating: a check of the delivery your own platforms run |

`node scripts/validate-assets.mjs` checks the structure of extension agents and skills, not how they behave. See [Limits](/en/start/limits/).
