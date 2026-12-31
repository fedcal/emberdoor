---
title: emberdoor-quality
description: Test strategy, contract and end-to-end testing, performance engineering, observability and SRE practice.
sidebar:
  order: 4
last_reviewed: "2026-12-08"
---

`emberdoor-quality` is for engineers who own a test suite, a pipeline or an on-call rota and need to decide what to test and what to leave untested, keep suites green for real reasons, fail the build on a performance regression, and turn user journeys into SLOs with an error-budget policy that has consequences. It ships 6 agents and 5 skills.

Test-first, debugging and completion discipline are Emberdoor's own: each agent and skill states the rule it applies in its own text. No other plugin is needed.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-quality@emberdoor
/plugin enable emberdoor-quality@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- Nobody can say what the suite is for, or coverage is chased as a number.
- CI is red for reasons unrelated to the change and people re-run builds to get green.
- A latency or bundle-size regression shipped because nothing measured it.
- Reliability is discussed in adjectives instead of a target, a window and an error budget.

## Choose the agent

| If the question is… | Use | Not |
|---|---|---|
| what to test, at which level, what to leave untested | `test-strategist` | `e2e-engineer` |
| E2E suites that are slow, flaky or distrusted; a new critical journey | `e2e-engineer` | `test-strategist` (strategy, not suites) |
| two independently deployed components exchange data; an API change is about to ship | `contract-tester` | `e2e-engineer` |
| backend latency, throughput, capacity, a CI regression gate on percentiles | `performance-engineer` | `emberdoor-dev:frontend-performance-engineer` (Core Web Vitals) |
| an incident that could not be diagnosed from telemetry; traces, logs, cardinality | `observability-engineer` | `sre-planner` (targets, not instrumentation) |
| SLIs, SLOs, error budget, burn-rate alerts, postmortems, toil | `sre-planner` | `observability-engineer` |

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `contract-tester` | `sonnet` | `medium` | 70 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `e2e-engineer` | `sonnet` | `medium` | 70 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `observability-engineer` | `sonnet` | `medium` | 70 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `performance-engineer` | `opus` | `high` | 80 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch`, `Skill` | memory: project |
| `sre-planner` | `opus` | `high` | 80 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch`, `Skill` | memory: project |
| `test-strategist` | `opus` | `high` | 80 | only `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `Skill`, `mcp:blackboard_write`; disallowed tools: `Edit` | memory: project |

| Agent | Use it when | Writes |
|---|---|---|
| `contract-tester` | Use when two independently deployed components exchange data, when an API change is about to ship, when integration environments are the only place bugs surface, or when E2E tests are being used as a de-facto integration check. Not for end-to-end journeys and not for load testing. | `review.v1` → `.emberdoor/blackboard/<wave>/contract-tester.json` |
| `e2e-engineer` | Use when E2E tests are slow, flaky or distrusted, when adding a critical journey, or when a release is gated on browser tests. Not for unit or contract testing and not for load testing. | `review.v1` → `.emberdoor/blackboard/<wave>/e2e-engineer.json` |
| `observability-engineer` | Use when an incident could not be diagnosed from telemetry, when adding a service, when logs are unsearchable, when metric cardinality is exploding, or when alerts are being ignored. Not for SLO targets and not for load testing. | `review.v1` → `.emberdoor/blackboard/<wave>/observability-engineer.json` |
| `performance-engineer` | Use before a launch, when latency regressed, when capacity planning, or when someone proposes an optimisation. Not for frontend Core Web Vitals and not for functional testing. | `finding.v1` → `.emberdoor/blackboard/<wave>/performance-engineer.json` |
| `sre-planner` | Use when reliability is discussed without numbers, when alerts are noisy or ignored, when on-call is unsustainable, after an incident, or before committing to an availability figure. Not for instrumentation mechanics and not for load testing. | `plan.v1` → `.emberdoor/blackboard/<wave>/sre-planner.json` |
| `test-strategist` | Use before writing a test suite, when a suite is slow or distrusted, when coverage is being argued about, or when a bug class keeps escaping. Not for writing the tests themselves and not for TDD discipline. | `plan.v1` → `.emberdoor/blackboard/<wave>/test-strategist.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `define-slo` | `/emberdoor-quality:define-slo [journey-name] [--window 28]` | `/emberdoor-quality:define-slo checkout --window 28` |
| `perf-budget` | `/emberdoor-quality:perf-budget [--baseline] [--gate] [--service <name>]` | `/emberdoor-quality:perf-budget --baseline --service orders-service` |
| `postmortem` | `/emberdoor-quality:postmortem [incident-id] [--sev 1]` | `/emberdoor-quality:postmortem INC-142 --sev 1` |
| `quarantine-flaky` | `/emberdoor-quality:quarantine-flaky [--detect] [--quarantine <spec>] [--audit]` | `/emberdoor-quality:quarantine-flaky --detect` |
| `test-plan` | `/emberdoor-quality:test-plan [requirements-path] [--area src/billing]` | `/emberdoor-quality:test-plan docs/requirements.md --area src/billing` |

| Skill | Use it when | Input → output |
|---|---|---|
| `define-slo` | Use when reliability is discussed without numbers, before promising an availability figure, when alerts are noisy or ignored, or when an SLA is being drafted. Produces docs/slo/<journey>.md plus alert definitions and runbook stubs. Do not use for component-level SLOs nobody's journey depends on. | requirement.v1 -> plan.v1 + docs/slo/<journey>.md |
| `perf-budget` | Use before a launch, after a latency regression, when performance work keeps being given back, or when someone asks "is this fast enough" without a number to answer it. Produces budgets.json, a measured noise floor, and a failing gate you can demonstrate. Do not use to profile or to design a load test. | measurements -> budgets.json + CI gate + finding.v1 |
| `postmortem` | Use after any SEV1, any SEV2 that ran long, any incident consuming more than 20% of an error budget, or any near miss worth learning from. Do not use to assign responsibility for an outage. | incident record -> docs/postmortems/<id>.md + .emberdoor/runbooks/<slug>.md + finding.v1 |
| `quarantine-flaky` | Use when CI is red for no reason, when people re-run builds to get them green, when retries are hiding instability, or before adding tests to a suite nobody trusts. Every quarantine entry gets a named owner, a 14-day deadline and one of exactly three exits. Do not use to make a build green by disabling tests. | ci history -> quarantine.json + finding.v1 |
| `test-plan` | Use when starting a test suite, when a release needs a defensible test scope, when coverage is being argued about without data, or when the suite is large but bugs still escape. Produces the not-tested list with a compensating control for every entry. Do not use for writing individual tests or for TDD discipline. | requirement.v1 -> plan.v1 |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `define-slo` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `perf-budget` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `postmortem` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `quarantine-flaky` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `test-plan` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Worked example 1: an SLO for the checkout journey

```text title="Claude Code prompt"
/emberdoor-quality:define-slo checkout --window 28
```

The skill runs on model `opus`. It needs real telemetry and says so when it has none. Steps:

1. State the journey as a user would ("I can place an order and see it confirmed").
2. Specify the SLI as a ratio and write down all four decisions; the query is run before publishing and its result recorded.
3. Justify the target with three inputs, all required: a measured baseline over at least 28 days, the point where users complain or leave, and the cost of the next nine in money or engineering months.
4. Write the error-budget policy before the budget is spent: under 50% consumed, normal operation; 50 to 75%, reliability work next cycle; 75 to 100%, non-essential deploys stop and a named person owns recovery; exhausted, freeze except reliability and security until the rolling window is back in budget; exhausted twice in a quarter, renegotiate the target. It needs an exemption path and signatures from a named engineering owner and a named product owner.
5. Define burn-rate alerts with `burn_rate = observed_error_ratio / (1 - target)`. Every alert links `.emberdoor/runbooks/<slug>.md` and names an owner; no raw-threshold alert is added on the same symptom; pages are capped at 2 per 12-hour shift. `node ${CLAUDE_SKILL_DIR}/scripts/slo-calc.mjs --target 99.9 --window 28` checks the arithmetic.
6. Write the document.

Output: `docs/slo/checkout.md` (review date at most 90 days out) and a `plan.v1` at `.emberdoor/blackboard/<wave>/define-slo.json` whose `outOfScope` names every journey left without an SLO.

## Worked example 2: detect and quarantine flaky tests

```text title="Claude Code prompt"
/emberdoor-quality:quarantine-flaky --detect
```

Flags: `--detect`, `--quarantine <spec>`, `--audit`. The one rule: never fix a flake with a sleep, a raised global timeout or a retry. Steps:

1. Detect mechanically: run the suite repeatedly and count failures per test; logs go to `.emberdoor/scratch/flake/`.
2. Quantify the failure rate before acting (parallelism-only failures mean shared state; failures after another test mean order dependence).
3. Classify the cause.
4. Quarantine with an owner and a deadline: tag the test, exclude it from the merge-blocking run, keep it running on a schedule, and append an entry to `test/quarantine.json`.
5. Enforce the budget in CI with a script that exits 1 when the file holds more than 3 tests, an entry has no owner or no deadline, is overdue or has no `failureRatePercent`.
6. Exit in exactly one of three ways: `fixed` (root cause in the commit message, then 20 consecutive scheduled runs with zero retries), `deleted` (with the id of the replacing test) or `escalated` (a `finding.v1` id, owner and due date; the deadline moves once).

Entries stay 90 days as history, then are archived.

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Hooks and gates that touch this plugin's work

This plugin registers no hooks. `emberdoor-core` acts on it ([hook reference](/en/reference/hooks/)): `validate-contract` checks `plan.v1` and `finding.v1` artifacts under `.emberdoor/blackboard/`; `subagent-firewall` denies a reply over 3 times `handoffSummaryTokenBudget` (900 tokens at the default 300); `guard-write` asks before writing to a `protectedPaths` match. The default list includes CI workflows and coverage-threshold configs, so a CI gate these skills add is a deliberate, confirmed edit.

## Configuration

No key is specific to this plugin. It follows `enforcement`, `protectedPaths` and `handoffSummaryTokenBudget` ([configuration reference](/en/reference/configuration/)).

## What else it ships

The two checks below. The shared checklist this plugin used to carry is gone: its rules are now written inside the assets that use them.

## Two checks you can run yourself

```bash
node <plugin>/scripts/check-alert-rules.mjs alerts/*.yml --root .
node <plugin>/scripts/check-pact.mjs pacts/web-api.json --consumer src
```

The first reads Prometheus alerting rules and names each alert with no `owner`, no runbook, or a runbook file that is not there. It opens no address.
The second names the fields that a contract asks for and the consumer never uses, and the interactions with no provider state. It does not run the provider.
Both end with `0` when nothing is missing, `1` when something is, `2` when they could not read it, for example labels written on one line the template of a Helm chart (render that first, and check the result), or a contract whose body is not JSON.

## Limits

- It does not write feature code; it writes tests, budgets, instrumentation and policy.
- Flake detection needs run history; with none there is nothing to quantify.
- A performance budget is only as good as its baseline. Run `perf-budget --baseline` on representative hardware or the gate fires on noise.
- Contract testing needs both sides. A provider that will not run verification in its own CI turns the consumer's expectations into documentation.
- `define-slo` without production telemetry is a guess, and the skill says so.
- Frontend Core Web Vitals belong to `emberdoor-dev:frontend-performance-engineer`; deployment to `emberdoor-ops`.
