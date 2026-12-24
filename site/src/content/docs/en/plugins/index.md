---
title: "Plugins"
description: "Every Foundry plugin presented as the department it is, grouped by kind, with its status, default enablement and the agents and skills it ships."
sidebar:
  order: 0
last_reviewed: "2026-12-24"
---

Foundry ships 26 plugins. Each one is a department: a set of agents and skills for one kind of work. `foundry-core` is the kernel the others share. This page is generated from each plugin's `plugin.json` and directory tree.

## Kernel

The shared base every department runs on.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`foundry-core`](/foundry/en/plugins/core/) | The kernel: the gates, the contracts between agents, governed memory and the `foundry` command. | stable | yes | 4 | 10 |

## Technical departments

Build, test, ship and run the software.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`foundry-dev`](/foundry/en/plugins/dev/) | Engineering: architecture, API design, security, integrations, UX and accessibility. | stable | no | 19 | 20 |
| [`foundry-quality`](/foundry/en/plugins/quality/) | Test strategy, contract and end-to-end testing, performance, observability and reliability. | stable | no | 6 | 5 |
| [`foundry-workflow`](/foundry/en/plugins/workflow/) | Engineering habits for any stack: design, planning, test-first work, debugging, review and finishing a branch. | incubating | no | 1 | 7 |
| [`foundry-ops`](/foundry/en/plugins/ops/) | Delivery and deploy: pipelines, containers, Kubernetes, Terraform, cloud and releases. | stable | no | 6 | 5 |
| [`foundry-ai`](/foundry/en/plugins/ai/) | AI engineering: retrieval pipelines, LLM evaluation, prompts and agent design. | stable | no | 4 | 4 |
| [`foundry-data`](/foundry/en/plugins/data/) | Data science and classical machine learning: analysis, training, evaluation and MLOps. | stable | no | 4 | 4 |
| [`foundry-security`](/foundry/en/plugins/security/) | Defensive security operations: the alert queue and its escalations. | incubating | no | 0 | 1 |
| [`foundry-service`](/foundry/en/plugins/service/) | Service management: service definitions and the readiness review. | incubating | no | 0 | 1 |
| [`foundry-platforms`](/foundry/en/plugins/platforms/) | Vendor platforms: platform profile and customisation register. | incubating | no | 0 | 1 |
| [`foundry-games`](/foundry/en/plugins/games/) | Checks for a Godot game: a run that can be believed and a licence for every asset. | incubating | no | 0 | 1 |

## Economic and management departments

Cost, plan and govern the work.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`foundry-economics`](/foundry/en/plugins/economics/) | Cash forecast, cost engineering, business cases, AI spend and funding. | stable | no | 5 | 6 |
| [`foundry-tax`](/foundry/en/plugins/tax/) | Tax: the facts, dated texts, dates and questions to take to the adviser. It gives no tax advice. | incubating | no | 0 | 1 |
| [`foundry-deals`](/foundry/en/plugins/deals/) | Prepare a sale, a purchase or a funding round: the data room, with every document answered for. | incubating | no | 0 | 1 |
| [`foundry-pmo`](/foundry/en/plugins/pmo/) | Project management: roadmap, backlog, requirements, risk, flow metrics and reporting. | stable | no | 10 | 12 |
| [`foundry-business`](/foundry/en/plugins/business/) | Governance of a business run as an agent fleet: role design, action ledger, decision review. | stable | no | 3 | 7 |
| [`foundry-people`](/foundry/en/plugins/people/) | Skills and hours: what a plan needs, who can show it, what is missing. It never rates a person. | incubating | no | 0 | 1 |

## Social and community departments

Position the project and run it with other people.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`foundry-growth`](/foundry/en/plugins/growth/) | Positioning, launch, audience and fundraising for the project around the code. | stable | no | 6 | 6 |
| [`foundry-sales`](/foundry/en/plugins/sales/) | Checks prices and offers against the floor you set. Incubating: it sets no price. | incubating | no | 0 | 1 |
| [`foundry-support`](/foundry/en/plugins/support/) | Satisfaction figures from raw answers, with their base. Incubating: it speaks to no customer. | incubating | no | 0 | 1 |
| [`foundry-marketing`](/foundry/en/plugins/marketing/) | Checks for posts, images and videos before a person publishes them. | incubating | no | 0 | 3 |
| [`foundry-oss`](/foundry/en/plugins/oss/) | Open source governance: contribution workflow, RFCs, issue triage, versioning, security advisories. | stable | no | 4 | 5 |

## Knowledge and compliance departments

Establish what is true and what is allowed.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`foundry-research`](/foundry/en/plugins/research/) | Domain research, technology evaluation and documentation engineering. | stable | no | 5 | 7 |
| [`foundry-legal`](/foundry/en/plugins/legal/) | Compliance engine with jurisdiction packs. | stable | no | 5 | 5 |
| [`foundry-assurance`](/foundry/en/plugins/assurance/) | The file for an examination: requests, control tests, audit plan. | incubating | no | 0 | 3 |
| [`foundry-risk`](/foundry/en/plugins/risk/) | Risks, obligations and continuity of the whole business. | incubating | no | 0 | 3 |

## How to read the status

Status is the value `metadata.foundry.status` in the plugin manifest. It describes the maturity of the interface, not an evaluated outcome: no outcome run has measured what any department produces. [Limits](/foundry/en/start/limits/) lists what is and is not measured. Only `foundry-core` is enabled when installed; enable each other plugin yourself, as described on [Extensions](/foundry/en/plugins/extensions/).
