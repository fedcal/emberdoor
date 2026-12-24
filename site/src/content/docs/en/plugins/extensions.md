---
title: Extensions
description: The plugins beyond foundry-core, foundry-dev and foundry-quality, with the page for each. They are optional and independent of the gates.
sidebar:
  order: 20
last_reviewed: "2026-12-08"
---

Extensions are the Foundry plugins outside the showcase of [`foundry-core`](/foundry/en/plugins/core/),
[`foundry-dev`](/foundry/en/plugins/dev/) and [`foundry-quality`](/foundry/en/plugins/quality/).
Nothing was removed. The gates and contracts live in `foundry-core`; an extension adds agents and
skills for one domain.

## Install and enable one

<!-- count-exempt -->
Install and enable each extension separately. Every extension ships disabled, so installing it is
not enough:

```text title="Claude Code prompt"
/plugin install foundry-ops@foundry
/plugin enable  foundry-ops@foundry
```

Replace `foundry-ops` with the plugin you want. Each extension declares `dependencies: [foundry-core]`,
so installing one pulls the kernel.

## What each extension covers

Every plugin page lists its agents (model, effort, turn limit, tool restrictions, output contract and blackboard path), its skills (exact slash command and one example) and its hooks. The same data for all plugins is in the [agents](/foundry/en/reference/agents/) and [skills](/foundry/en/reference/skills/) references.

| Plugin | Covers |
|---|---|
| [`foundry-research`](/foundry/en/plugins/research/) | domain research, technology evaluation, documentation engineering |
| [`foundry-ai`](/foundry/en/plugins/ai/) | RAG pipelines, LLM evaluation, agent architecture, prompt engineering |
| [`foundry-data`](/foundry/en/plugins/data/) | exploratory analysis, model training and evaluation, MLOps |
| [`foundry-workflow`](/foundry/en/plugins/workflow/) | design, planning, test-first, debugging, review, finishing a branch (incubating) |
| [`foundry-ops`](/foundry/en/plugins/ops/) | GitHub Actions, containers, Kubernetes, Terraform, cloud and PaaS, releases |
| [`foundry-pmo`](/foundry/en/plugins/pmo/) | roadmap, backlog, requirements, risk, GitHub operations, reporting |
| [`foundry-business`](/foundry/en/plugins/business/) | agent-fleet governance: role design, action ledger, decision review, evidence grading |
| [`foundry-economics`](/foundry/en/plugins/economics/) | cost engineering, FinOps, AI spend, business cases, funding |
| [`foundry-legal`](/foundry/en/plugins/legal/) | compliance engine and jurisdiction packs |
| [`foundry-growth`](/foundry/en/plugins/growth/) | positioning, launch, audience, fundraising narrative |
| [`foundry-oss`](/foundry/en/plugins/oss/) | governance, RFC process, triage, semantic versioning, security advisories |
| [`foundry-delivery`](/foundry/en/plugins/delivery/) | incubating: a check of the delivery your own platforms run |

`node scripts/validate-assets.mjs` checks the structure of extension agents and skills, not how they behave. See [Limits](/foundry/en/start/limits/).
