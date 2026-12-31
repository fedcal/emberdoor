---
title: "Plugins"
description: "Every Emberdoor plugin presented as the department it is, grouped by kind, with its status, default enablement and the agents and skills it ships."
sidebar:
  order: 0
last_reviewed: "2026-12-31"
---

Emberdoor ships 37 plugins. Each one is a department: a set of agents and skills for one kind of work. `emberdoor-core` is the kernel the others share. This page is generated from each plugin's `plugin.json` and directory tree.

## Kernel

The shared base every department runs on.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`emberdoor-core`](/en/plugins/core/) | The kernel: the gates, the contracts between agents, governed memory and the `emberdoor` command. | stable | yes | 4 | 10 |

## Technical departments

Build, test, ship and run the software.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`emberdoor-dev`](/en/plugins/dev/) | Engineering: architecture, API design, security, integrations, UX and accessibility. | stable | no | 22 | 27 |
| [`emberdoor-quality`](/en/plugins/quality/) | Test strategy, contract and end-to-end testing, performance, observability and reliability. | stable | no | 6 | 5 |
| [`emberdoor-workflow`](/en/plugins/workflow/) | Engineering habits for any stack: design, planning, test-first work, debugging, review and finishing a branch. | incubating | no | 1 | 7 |
| [`emberdoor-ops`](/en/plugins/ops/) | Delivery and deploy: pipelines, containers, Kubernetes, Terraform, cloud and releases. | stable | no | 6 | 5 |
| [`emberdoor-delivery`](/en/plugins/delivery/) | Incubating. A check of the delivery the user's own platforms run: what is missing, not enforced or paid. | incubating | no | 0 | 1 |
| [`emberdoor-ai`](/en/plugins/ai/) | AI engineering: retrieval pipelines, LLM evaluation, prompts and agent design. | stable | no | 4 | 4 |
| [`emberdoor-data`](/en/plugins/data/) | Data science and classical machine learning: analysis, training, evaluation and MLOps. | stable | no | 4 | 5 |
| [`emberdoor-security`](/en/plugins/security/) | Defensive security operations: the alert queue, vulnerability triage, the record of an incident and a check of the written permission for an active test. | incubating | no | 1 | 4 |
| [`emberdoor-infra`](/en/plugins/infra/) | Servers: backups proven by a tried restore, and what is missing on a Linux host. | incubating | no | 0 | 2 |
| [`emberdoor-service`](/en/plugins/service/) | Service management: service definitions and the readiness review. | incubating | no | 1 | 1 |
| [`emberdoor-platforms`](/en/plugins/platforms/) | Vendor platforms: platform profile and customisation register. | incubating | no | 2 | 1 |
| [`emberdoor-games`](/en/plugins/games/) | Checks for a Godot game: a run that can be believed and a licence for every asset. | incubating | no | 0 | 1 |
| [`emberdoor-mobile`](/en/plugins/mobile/) | Incubating. Checks for Android, iOS, React Native, Flutter, store listings and release plans. | incubating | no | 1 | 1 |
| [`emberdoor-office`](/en/plugins/office/) | Shows which agents are working, on what tool and who waits. It only looks. | incubating | no | 0 | 1 |
| [`emberdoor-graph`](/en/plugins/graph/) | Incubating. What depends on a file and what a change touches, with the line behind every link. | incubating | no | 0 | 1 |
| [`emberdoor-robotics`](/en/plugins/robotics/) | Robot software and firmware: package checks, a simulation gate, a use case in four steps. It has no command to move a machine. | incubating | no | 2 | 4 |

## Economic and management departments

Cost, plan and govern the work.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`emberdoor-economics`](/en/plugins/economics/) | Cash forecast, cost engineering, business cases, AI spend and funding. | stable | no | 6 | 7 |
| [`emberdoor-accounting`](/en/plugins/accounting/) | Bookkeeping checked to the last cent before the accountant sees it. It files nothing. | incubating | no | 2 | 2 |
| [`emberdoor-tax`](/en/plugins/tax/) | Tax: the facts, dated texts, dates and questions to take to the adviser. It gives no tax advice. | incubating | no | 1 | 1 |
| [`emberdoor-procurement`](/en/plugins/procurement/) | Suppliers: owner, data, agreement, renewal and notice, and what a missed service level is worth. | incubating | no | 1 | 2 |
| [`emberdoor-deals`](/en/plugins/deals/) | Prepare a sale, a purchase or a funding round: the data room, with every document answered for. | incubating | no | 1 | 1 |
| [`emberdoor-pmo`](/en/plugins/pmo/) | Project management: roadmap, backlog, requirements, risk, flow metrics and reporting. | stable | no | 10 | 12 |
| [`emberdoor-business`](/en/plugins/business/) | Governance of a business run as an agent fleet: role design, action ledger, decision review. | stable | no | 7 | 15 |
| [`emberdoor-people`](/en/plugins/people/) | Skill gaps, learning plans, job ad pay checks and access reviews. It never rates a person. | incubating | no | 1 | 4 |
| [`emberdoor-sustainability`](/en/plugins/sustainability/) | Environmental topics, targets from a baseline, and an emissions inventory from your own data. | incubating | no | 1 | 2 |

## Social and community departments

Position the project and run it with other people.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`emberdoor-growth`](/en/plugins/growth/) | Positioning, launch, audience and fundraising for the project around the code. | stable | no | 6 | 7 |
| [`emberdoor-sales`](/en/plugins/sales/) | Checks prices and offers against the floor you set. Incubating: it sets no price. | incubating | no | 2 | 1 |
| [`emberdoor-support`](/en/plugins/support/) | Satisfaction figures from raw answers, with their base. Incubating: it speaks to no customer. | incubating | no | 2 | 1 |
| [`emberdoor-marketing`](/en/plugins/marketing/) | Checks for posts, images and videos before a person publishes them. | incubating | no | 7 | 3 |
| [`emberdoor-oss`](/en/plugins/oss/) | Open source governance: contribution workflow, RFCs, issue triage, versioning, security advisories. | stable | no | 4 | 5 |

## Knowledge and compliance departments

Establish what is true and what is allowed.

| Plugin | What it covers | Status | Enabled on install | Agents | Skills |
|---|---|---|---|---|---|
| [`emberdoor-research`](/en/plugins/research/) | Domain research, technology evaluation and documentation engineering. | stable | no | 6 | 9 |
| [`emberdoor-legal`](/en/plugins/legal/) | Compliance engine with jurisdiction packs. | stable | no | 7 | 7 |
| [`emberdoor-assurance`](/en/plugins/assurance/) | The file for an examination: requests, control tests, audit plan. | incubating | no | 3 | 3 |
| [`emberdoor-risk`](/en/plugins/risk/) | Risks, obligations and continuity of the whole business. | incubating | no | 2 | 3 |
| [`emberdoor-standards`](/en/plugins/standards/) | Which files still cite a withdrawn edition of a standard, with a dated list to check them against. | incubating | no | 0 | 1 |
| [`emberdoor-industry`](/en/plugins/industry/) | What an industry expects: its questions, its records, checks on them. | incubating | no | 3 | 6 |

## How to read the status

Status is the value `metadata.emberdoor.status` in the plugin manifest. It describes the maturity of the interface, not an evaluated outcome: no outcome run has measured what any department produces. [Limits](/en/start/limits/) lists what is and is not measured. Only `emberdoor-core` is enabled when installed; enable each other plugin yourself, as described on [Extensions](/en/plugins/extensions/).
