---
title: emberdoor-pmo
description: "Roadmap and milestone governance, backlog health, requirements, risk, Scrum events, flow metrics, tracker operations and status reporting."
sidebar:
  order: 6
last_reviewed: "2026-12-08"
---

`emberdoor-pmo` is for engineering leads and project managers who need requirements, a roadmap, a backlog, a risk register and status that can be checked against the repository and the tracker. Every output is a contract artifact (`requirement.v1`, `plan.v1`, `risk.v1`, `tracker-item.v1`), so a roadmap or a risk register is machine-checkable instead of a slide. It ships 10 agents and 12 skills.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-pmo@emberdoor
/plugin enable emberdoor-pmo@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- Requirements exist only as conversation and "done" is decided afterwards.
- The roadmap has dates but no exit criteria, dependency analysis or stated capacity.
- The backlog holds items nobody will pick up and duplicates nobody noticed.
- Risks are discussed but have no owner, no probability times impact in money or time, and no review date.
- Someone is about to commit to one delivery date with no measured throughput behind it.
- Work lives in Jira, Linear or GitLab and every report is rebuilt by hand per tool.

## Choose the agent

| If the question is… | Use | Not |
|---|---|---|
| what the system must do, with testable criteria | `requirements-analyst` (`requirement.v1`) | `roadmap-planner` (sequencing), `backlog-manager` (grooming mechanics) |
| in what order, with what exit criteria and capacity | `roadmap-planner` (`plan.v1`) | `backlog-manager` (sprint-level breakdown is out of scope for the planner) |
| is the backlog healthy: splitting, definition of ready, WIP limits | `backlog-manager` | `requirements-analyst` |
| when will it be done | `flow-analyst` (a distribution, never one date) | `delivery-reporter` (reports; does not forecast) |
| what to tell stakeholders this week | `delivery-reporter` | `flow-analyst` |
| what could go wrong, owned and priced | `risk-manager` (`risk.v1`) | `security-architect` in `emberdoor-dev` (security threat modelling) |
| how to run Planning, Daily, Review, Retrospective | `scrum-facilitator` | `flow-analyst` |
| read or change issues in GitHub, Jira, Linear or GitLab | `tracker-operator` (`tracker-item.v1`) | `github-operator` (repository mechanics: labels, rulesets, Projects v2, branch protection) |
| which Slack channel, which events, which scopes | `slack-operator` | `delivery-reporter` |

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `backlog-manager` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `delivery-reporter` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `flow-analyst` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `github-operator` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `requirements-analyst` | `opus` | `high` | 80 | all tools | memory: project |
| `risk-manager` | `opus` | `high` | 80 | all tools | memory: project |
| `roadmap-planner` | `opus` | `high` | 80 | all tools | memory: project |
| `scrum-facilitator` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `slack-operator` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `tracker-operator` | `sonnet` | `medium` | 80 | all tools | memory: project |

| Agent | Use it when | Writes |
|---|---|---|
| `backlog-manager` | Use to keep a backlog healthy — splitting oversized items with SPIDR, enforcing definition of ready and definition of done, applying WIP limits, retiring ageing items, detecting duplicates, and rejecting anything without acceptance criteria. Works over the real issue tracker via gh. Do not use for roadmap sequencing, for eliciting requirements, or for writing status reports. | `plan.v1` → `.emberdoor/blackboard/<wave>/backlog-manager.json` |
| `delivery-reporter` | Use to produce a status report a stakeholder can act on — progress against plan.v1 read from real repository data, burn-up rather than burn-down, blockers with named owners and ageing, and a forecast expressed as a confidence range. Reports bad news early and plainly. Do not use for planning, re-sequencing, grooming, or deciding what to do about what it reports. | `handoff.v1` → `.emberdoor/blackboard/<wave>/delivery-reporter.json` |
| `flow-analyst` | Use to measure delivery empirically and forecast from history rather than from hope — cycle time and its distribution, throughput, work in progress, Little's Law, cumulative flow, ageing work in progress, DORA's five delivery metrics, and Monte Carlo forecasting over past throughput instead of a velocity multiplication. Answers "when will this be done" with a probability distribution and a stated confidence, and refuses to answer it with a single date. Use when a date is being committed to, when a board is slow for reasons nobody can name, when velocity is being reported upward, or when WIP limits are being set. Do not use to facilitate ceremonies, to order a backlog, or to read a tracker's API. | `review.v1` → `.emberdoor/blackboard/<wave>/flow-analyst.json` |
| `github-operator` | Use to run a GitHub repository through the gh CLI — label taxonomy, milestones, Projects v2 fields and views, branch protection and rulesets, issue and PR templates, required checks, automation workflows, and release publication. Every action is an exact, idempotent gh command. Do not use for writing requirements, planning roadmaps, or authoring application code. | `handoff.v1` → `.emberdoor/blackboard/<wave>/github-operator.json` |
| `requirements-analyst` | Use to turn stakeholder intent into verifiable requirement.v1 artifacts — user story mapping, Given/When/Then acceptance criteria, non-functional requirements with measurable targets, requirement-to-test-to-release traceability, and ambiguity detection that refuses words like "fast", "secure" or "user-friendly" until they carry a number. Do not use for roadmap sequencing, backlog grooming mechanics, or architecture decisions. | `requirement.v1` → `.emberdoor/blackboard/<wave>/requirements-analyst.json` |
| `risk-manager` | Use to build and maintain a risk register that is actually used — category-driven identification prompts, probability x impact quantified in money and time, mitigations with a named owner and a review date, detection signals, and escalation thresholds that fire automatically. Emits risk.v1. Do not use for security threat modelling, for legal rulings, or for narrating status. | `risk.v1` → `.emberdoor/blackboard/<wave>/risk-manager.json` |
| `roadmap-planner` | Use to build or revise a delivery roadmap that survives contact with reality — outcome-framed milestones with exit criteria, dependency and critical-path analysis, capacity-based sequencing, an explicit "not now" list, and named re-planning triggers. Emits plan.v1. Do not use for sprint-level task breakdown, for writing requirements, or for producing a status report on an existing plan. | `plan.v1` → `.emberdoor/blackboard/<wave>/roadmap-planner.json` |
| `scrum-facilitator` | Use to run or repair the Scrum events as the 2020 Scrum Guide defines them — Sprint Planning topics one/two/three, the Daily as a plan for the next 24 hours, Sprint Review as a working session with stakeholders, and the Retrospective as a commitment to one change. Diagnoses the named anti-patterns (a Sprint with no Sprint Goal, a Daily that is a status report to a manager, a Definition of Done nobody can evaluate, a Product Backlog with two owners) and reports whether what the team runs is Scrum, Kanban, or an unnamed hybrid whose rules nobody wrote down. Use when a team asks how to run a ceremony, when an event overruns or produces nothing, or before committing to a Sprint cadence. Do not use to order the backlog, to write requirements, to forecast a delivery date, or to configure a tracker. | `review.v1` → `.emberdoor/blackboard/<wave>/scrum-facilitator.json` |
| `slack-operator` | Use to make Slack a working surface for delivery rather than a notification dump — channel taxonomy and naming, which events deserve a message and which do not, incident channel protocol, thread discipline, Block Kit message design, app scopes and least privilege, and retention and export implications. Diagnoses alert fatigue by measuring what fraction of posted messages were ever acted on. Use when wiring a tracker, pipeline or alerting system into Slack, when a channel has become unreadable, or before granting a bot token. Do not use to write application code, to decide what to build, or as a general chat client. | `handoff.v1` → `.emberdoor/blackboard/<wave>/slack-operator.json` |
| `tracker-operator` | Use to read and mutate an issue tracker through one provider-independent interface — GitHub Issues, Jira Cloud, Linear or GitLab — detecting which provider a project actually uses, normalising every item into tracker-item.v1, and expressing each mutation as an exact idempotent command or API call. Owns board and sprint mechanics, JQL and GraphQL queries, field and state mapping, and the honest reporting of what a provider cannot represent. Use before any flow measurement, sprint report or cross-tracker migration. Do not use to decide scope or priority, to facilitate ceremonies, or to design a CI pipeline. | `tracker-item.v1` → `.emberdoor/blackboard/<wave>/tracker-operator.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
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

| Skill | Use it when | Input → output |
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

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `forecast-delivery` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-pmo:flow-analyst` | no |
| `github-setup` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-pmo:github-operator` | no |
| `groom-backlog` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-pmo:backlog-manager` | no |
| `jira-setup` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-pmo:tracker-operator` | no |
| `risk-review` | `opus` | `high` | you or Claude | all tools | `emberdoor-pmo:risk-manager` | no |
| `roadmap` | `opus` | `high` | you or Claude | all tools | `emberdoor-pmo:roadmap-planner` | no |
| `run-retrospective` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-pmo:scrum-facilitator` | no |
| `run-sprint` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-pmo:scrum-facilitator` | no |
| `slack-workflow` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-pmo:slack-operator` | no |
| `status-report` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-pmo:delivery-reporter` | yes |
| `sync-tracker` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-pmo:tracker-operator` | no |
| `write-requirements` | `opus` | `high` | you or Claude | all tools | `emberdoor-pmo:requirements-analyst` | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Worked example 1: forecast delivery for 45 remaining items

```text title="Claude Code prompt"
/emberdoor-pmo:forecast-delivery --items 45 --periods 12 --trials 10000 --diagnose
```

The skill runs in `flow-analyst` (model `sonnet`). Flags: `--items` remaining item count (asked for if absent, never assumed), `--periods` throughput history length (8 to 12 recommended), `--trials` simulation runs (at least 10 000), `--dora` report DORA's five delivery metrics, `--diagnose` explain a slow board.

1. Load `tracker-item.v1[]` from `.emberdoor/blackboard/<wave>/tracker-operator.json`, so run `tracker-operator` first. Checks: `flow.historyRead` true on most items (otherwise cycle time degrades to lead time, labelled); at least 6 complete periods (otherwise the forecast widens and is marked `low-confidence`); one `provider` (otherwise segment); `done` and `cancelled` distinguishable (otherwise stop). `cancelled` is excluded from throughput.
2. Describe the present: the throughput series itself, cycle time as p50, p85 and p95, WIP against team size, ageing WIP above the p85 line.
3. Monte Carlo: per trial, draw periods from the history with replacement until the remaining count is delivered, then report p50, p85 and p95 as calendar dates. The measured scope growth rate is added to the remaining count. A deterministic bracket (remaining items divided by p85 throughput, and by p15 throughput) runs alongside; a simulation outside it is investigated before publishing.
4. `--diagnose` works a fixed order and stops at the first explanation: WIP per person well above 1, one state dominating cycle time, large items in the tail, high `flow.blockedDays` (emits `risk.v1` for `risk-manager`), arrival rate above throughput.

Output: the report in the reply. The skill defines no blackboard artifact of its own; its input is the `tracker-operator` artifact. Use p85 for stakeholder commitments and p95 for contractual deadlines; p50 is internal only.

## Worked example 2: write requirements from meeting notes

```text title="Claude Code prompt"
/emberdoor-pmo:write-requirements --from docs/notes/checkout-2026-11.md --kind nfr
```

The skill runs in `requirements-analyst` (model `opus`). `--check-only` audits existing requirements without writing. Steps:

0. Read existing `.emberdoor/blackboard/*/requirements-analyst.json` so identifiers do not collide.
1. Map the user journey before decomposing it.
2. Strip solutions out of the stated intent.
3. Write each acceptance criterion as Given/When/Then.
4. For a non-functional requirement, fix four things, including a measurable number; "fast" or "secure" are rejected until they carry one.
5. Run the ambiguity checklist (including passive voice that hides the actor).
6. Prioritise (`priority`: `must` and below).
7. Add traceability in `tracesTo` (ADR, test, issue).
8. Validate each object with `contract_validate`, then write with `blackboard_write` to `.emberdoor/blackboard/<wave>/requirements-analyst.json`.

Each output object is a `requirement.v1` with `id`, `kind`, `title`, `userStory`, `acceptanceCriteria[]`, `priority`, `tracesTo[]` and `owner`.

## A change that other departments must know

A requirement or a backlog item that touches a price, personal data, a market or a policy names the departments that must act, in a
[`change-impact.v1` manifest](/en/how-to/trace-a-change/). `write-requirements`, `roadmap` and `groom-backlog` run one gate:

```bash
node scripts/impact-gate.mjs requirements.json --changes changes
```

| Exit | Meaning |
|---|---|
| 0 | Each item that touches one of the four cites a valid manifest (`impact:CHG-7`), or says `impact:none: <why>`, which is printed |
| 1 | An item is rejected: no manifest, one that is not valid, or one about another change |
| 2 | Could not measure: no file, no item, or a manifest that cannot be read |

It finds the subjects by their words, in English and Italian. An item that says it in other words is not seen, so the skills ask as well.

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Hooks and gates that touch this plugin's work

This plugin registers no hooks. `emberdoor-core` acts on it as follows ([hook reference](/en/reference/hooks/)):

- `validate-contract` checks each artifact under `.emberdoor/blackboard/` after it is written.
- `connector-gate` (PreToolUse on `mcp__.*`) classifies each MCP tool as `local`, `read`, `outward` or `irreversible` through `connectors.toolClasses`. `jira-setup`, `slack-workflow` and `sync-tracker` call such tools; a send into a channel or a ticket mutation is gated by that class.
- `subagent-firewall` caps an agent's reply at 3 times `handoffSummaryTokenBudget` (900 tokens at the default 300).
- `guard-bash` evaluates every `gh` command that `github-operator` runs through the Bash tool.

## Configuration

No key is specific to this plugin. Relevant core keys: `connectors` (`gate`, `toolClasses`), `handoffSummaryTokenBudget`, `enforcement` and `scale` ([configuration reference](/en/reference/configuration/)).

## Limits

- `github-operator` and `github-setup` need an authenticated `gh`; without it the agent describes the changes instead of applying them. `tracker-operator` covers GitHub, Jira Cloud, Linear and GitLab; Azure DevOps is not covered.
- Cycle time needs transition history. Where a tracker's changelog is unreadable, `flow.historyRead` is false and every figure degrades to lead time, labelled.
- Monte Carlo forecasting needs at least 6 complete periods; below that the interval widens and is marked `low-confidence`.
- `flow-analyst` refuses per-person metrics, velocity compared across teams, and a single committed date. These refusals are not configurable.
- `slack-operator` never posts to a channel that was not confirmed by name and treats `channels:history` as an audit-only scope.
- `delivery-reporter` burn-up is only as honest as the issue hygiene beneath it; bulk-closed sprints produce a clean and useless chart.
- Capacity-based sequencing needs a stated capacity; the agent asks instead of assuming a team size.
- It does not price work in money (that is `emberdoor-economics`) and does not run security threat models.
- The `startup-mvp` profile excludes this plugin: on a solo project with a short horizon it is overhead.
