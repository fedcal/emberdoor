---
title: emberdoor-economics
description: Project cost engineering, TCO and business cases, cloud FinOps, AI and token spend control, grant funding.
sidebar:
  order: 7
last_reviewed: "2026-12-31"
---

`emberdoor-economics` puts numbers on decisions: what work will cost, what a system costs to run,
what running the AI itself costs, and whether the thing is worth building at all.

Every estimate it produces is a three-point range with the assumptions written down, because a
single number presented without assumptions is a guess wearing a suit.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-economics@emberdoor
/plugin enable emberdoor-economics@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- Someone asks "how much will this cost", "how long will this take", "what is the TCO" or
  "are we on budget".
- The cloud bill is rising and nobody can attribute it to a feature or a request.
- You want to know what Claude Code itself is costing, which model an agent should use, or whether
  prompt caching is worth it.
- A grant budget, a public-call structure, timesheets or milestone reporting has to be prepared.

## When not to use it

- These are engineering estimates, not accounting. Nothing here is an audited financial statement
  or tax advice.
- It does not sequence work — that is `roadmap-planner` in `emberdoor-pmo`.
- Cloud cost analysis needs billing data. Without it, `finops-analyst` reasons about architecture,
  not about your actual bill.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `ai-cost-controller` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `business-case-analyst` | `opus` | `high` | 70 | all tools | memory: project |
| `cost-engineer` | `opus` | `high` | 60 | all tools | memory: project |
| `finops-analyst` | `opus` | `high` | 60 | all tools | memory: project |
| `funding-analyst` | `opus` | `high` | 60 | all tools | memory: project |
| `treasury-analyst` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `ai-cost-controller` | Use when asked "what is Claude Code costing us", "which model should this agent use", "is prompt caching worth it", "what token budget should this workflow get", or "is the Emberdoor memory system paying for itself". Attributes token spend per session, per feature and per agent from real metrics, treats model choice as an economic decision, computes cache break-even, and measures the memory system's saving. Reads prices only from pricing.json — never from memory. | `estimate.v1` → `.emberdoor/blackboard/<wave>/ai-cost-controller.json` |
| `business-case-analyst` | Use when deciding whether to build something, when a funding or board paper needs numbers, or when asked "is this worth it", "when do we break even", "what is the NPV", "what does a customer cost us to acquire and what are they worth". Builds P&L projection, cash flow, break-even, unit economics (CAC, LTV, payback, contribution margin), NPV/IRR at a stated discount rate, scenarios and a sensitivity table — and names the assumption that would most change the conclusion if wrong. | `estimate.v1` → `.emberdoor/blackboard/<wave>/business-case-analyst.json` |
| `cost-engineer` | Use when someone asks "how much will this cost", "how long will this take", "what is the TCO", "are we on budget", or wants a build-vs-buy number. Decomposes work into costed items, runs three-point PERT with explicit ranges, applies a reference-class sanity check against the project's own history, prices cost of delay, models multi-year TCO, and tracks consumption against budget with earned-value maths. Produces estimate.v1. | `estimate.v1` → `.emberdoor/blackboard/<wave>/cost-engineer.json` |
| `finops-analyst` | Use when the bill is rising, when someone asks "why is our cloud spend up", "what does a request cost us", "should we buy reserved capacity", "can we cut this environment", or when cost per tenant is needed for pricing. Builds unit economics, identifies the real cost drivers per service class, evaluates commitment vs on-demand, detects waste, sets up tagging and showback, and prices the operational risk that each saving buys. | `estimate.v1` → `.emberdoor/blackboard/<wave>/finops-analyst.json` |
| `funding-analyst` | Use when preparing a grant budget, structuring a project for a public call, setting up timesheets and evidence, planning milestone reporting, preparing for audit, or assessing whether work plausibly meets an R&D-type definition. Covers eligible vs ineligible cost structure, co-funding and aid intensity, audit trail and record retention. States the general principles and the questions to ask — never the current rates, thresholds or deadlines of any specific programme. | `compliance-check.v1` → `.emberdoor/blackboard/<wave>/funding-analyst.json` |
| `treasury-analyst` | Use when someone asks how long the money lasts, which week is lowest, or who is owed what, from a bank balance and expected receipts and payments. Do not use for a multi-year business case (business-case-analyst), cloud spend (finops-analyst), or to move money. | `handoff.v2` → `.emberdoor/blackboard/<wave>/treasury-analyst.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `ai-spend-report` | `/emberdoor-economics:ai-spend-report [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--model <id>]` | `/emberdoor-economics:ai-spend-report --since 2026-11-01 --until 2026-11-30` |
| `budget-tracking` | `/emberdoor-economics:budget-tracking [setup\|review] [--period YYYY-MM]` | `/emberdoor-economics:budget-tracking review --period 2026-11` |
| `business-plan` | `/emberdoor-economics:business-plan [venture or product name] [--horizon 5] [--rate 0.12]` | `/emberdoor-economics:business-plan "Acme Invoicing" --horizon 5 --rate 0.12` |
| `cash-forecast` | `/emberdoor-economics:cash-forecast [--weeks N]` | `/emberdoor-economics:cash-forecast --weeks 13` |
| `estimate-project` | `/emberdoor-economics:estimate-project [scope or path to plan.v1] [--class order-of-magnitude\|budgetary\|definitive]` | `/emberdoor-economics:estimate-project docs/scope.md --class budgetary` |
| `review-cost-base` | `/emberdoor-economics:review-cost-base [--check]` | `/emberdoor-economics:review-cost-base --check` |
| `tco-model` | `/emberdoor-economics:tco-model [system or option name] [--horizon 5] [--rate 0.08]` | `/emberdoor-economics:tco-model "self-hosted Postgres" --horizon 5 --rate 0.08` |

| Skill | Use it when | Input → output |
|---|---|---|
| `ai-spend-report` | Use when asked what Claude Code is costing, which agent is expensive, whether a model downgrade is safe, or whether the memory system pays for itself. Reads prices only from pricing.json and reports token counts with no money when it is absent. | events.jsonl + pricing.json -> estimate.v1 |
| `budget-tracking` | Use when a project has a budget and someone must know whether it will hold, when a monthly cost review is due, when a variance needs explaining, or when a re-baseline is being proposed. Turns a one-off estimate into a control instrument. | estimate.v1 -> estimate.v1 + risk.v1 |
| `business-plan` | Use for build-or-not decisions, board and funding papers, new product lines, and any argument that ends in "it will pay for itself". | estimate.v1 -> estimate.v1 + risk.v1 |
| `cash-forecast` | Use when asked "how long does our money last", "can we pay salaries in March", "what if a client pays less", or before a hire, a purchase or a loan talk. Every sum is made by a tested script, never by the model. | bank export + cash-plan.json -> cash-forecast.json + cash-forecast.md |
| `estimate-project` | Use when asked how much something will cost or how long it will take, when a plan needs numbers before commitment, or when an existing estimate must be re-baselined. | plan.v1 -> estimate.v1 |
| `review-cost-base` | Use when costs grew and nobody knows why, before a budget, or when money is short. Totals stay apart by currency. Never cancels or cuts anything. Not for the cloud bill in detail (finops-analyst), for a budget against actuals (budget-tracking), or for the weekly cash position (prepare-cash-forecast). | a spend export -> cost-lines register, checked, with yearly totals by class |
| `tco-model` | Use for build-vs-buy decisions, vendor comparisons, architecture choices with different run-cost profiles, and any time someone quotes a build cost as if it were the cost. | estimate.v1 -> estimate.v1 |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `ai-spend-report` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-economics:ai-cost-controller` | yes |
| `budget-tracking` | `opus` | `high` | you or Claude | all tools | `emberdoor-economics:cost-engineer` | no |
| `business-plan` | `opus` | `high` | you or Claude | all tools | `emberdoor-economics:business-case-analyst` | no |
| `cash-forecast` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `estimate-project` | `opus` | `high` | you or Claude | all tools | `emberdoor-economics:cost-engineer` | no |
| `review-cost-base` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `tco-model` | `opus` | `high` | you or Claude | all tools | `emberdoor-economics:cost-engineer` | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## The cost base

`review-cost-base` goes through what is paid for every month, quarter or year. Each row of the `cost-lines` register says what stops when
you stop paying, and what a person decided. `node scripts/cost-base-lint.mjs` prints a yearly total for each class and currency, and never
adds two currencies. It exits `1` for a line that stays and that nobody can explain, and `2` when a line has no readable amount or
currency, or one that can be read two ways (`12.000`): then there is no total.

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Cash, week by week

`cash-forecast` starts from the balance your bank shows and the receipts and payments you expect, each with
the reason it moves. Two scripts make and check the sums. The `creditors` register keeps whom you owe, with
the document. See [Forecast your cash](/en/how-to/forecast-your-cash/).

`cash-forecast-check.mjs --workpaper` keeps a clean forecast with the fingerprint of the files it comes from. If a week closes below
zero, the document lists questions for an insolvency professional, and `--signals` prints a notice for the people who work on the
deals and on the decision. `--wave <wave>` answers 1 until both notices are there. The playbook
`cash-forecast` has this check in its gate, so the wave stays open even if the agent forgets it. `playbook-gate.mjs` runs the gate; it
reports to whoever leads the waves, and blocks nothing by itself. Outside a playbook, you run the check.

## The ledger, the budget and the months

Three scripts read the registers of a project. The first two also need the journal and the chart of accounts of
[`emberdoor-accounting`](/en/plugins/accounting/).

| Script | Question | Register to fill |
|---|---|---|
| `reconcile-ledger-budget.mjs` | does the budget report show what the ledger holds? | `budget-lines` |
| `check-cutoff.mjs` | is each invoice booked in the months the work was done in, and is an accrual missing? | `period-costs` |
| `late-payment-exposure.mjs` | on which open debts may interest be running? | `creditors` |

```bash
node scripts/reconcile-ledger-budget.mjs --root /path/to/project --period 2026-11
```

They exit 0 when nothing has to be corrected, 1 with findings and 2 when something could not be measured. A line whose ledger
total is missing exits 2: it is never taken for zero. Choose the difference you accept in `finance.tolerances.ledgerBudget`.

Spending more than planned is printed and is not a finding. No interest is worked out: the script points to
[Directive 2011/7/EU](https://publications.europa.eu/resource/celex/32011L0007), and each country publishes its own rate.
`variance-report` keeps the comparison of one month as a workpaper: `reconcile-ledger-budget.mjs --period 2026-11 --workpaper`. A
person gives the reasons.
A template for a cash-flow statement is in `skills/business-plan/references/templates/cash-flow-statement.csv`.

## What makes up a cloud bill

```bash
node <plugin>/scripts/bill-breakdown.mjs bill.csv --cost Cost --by Service --owner Team --currency Currency
```

It reads the export you downloaded, with the names of your own columns. For each currency it gives the total, the five largest groups with their share, the
credits apart, and how much has no owner. An empty field and words such as `NULL`, `n/a` or `untagged` are no owner. Two currencies are never added: name
their column, or write `--all-in EUR` when the whole export is in one. It exits `1` when some charges have no owner, and `2` when it does not know the
currency or an amount can be read two ways. What is waste is for you to judge.

## A funded project

Copy the rules of your call into the register `grant-call-rules`, each with its own words, its page and a day to read it again. No
programme ships with the plugin. Then three scripts compare your records with them:

| Script | It names |
|---|---|
| `call-rules-check.mjs` | a rule with no source, or past its day |
| `timesheet-check.mjs` | more hours than one day holds, and hours approved by the person who worked them |
| `cost-statement-check.mjs` | a cost the call does not pay for, one the ledger does not hold, one claimed twice, a category over its budget |

Without the rules all three exit 2. Timesheets name people: keep `.emberdoor/registers/grant-timesheets.*` out of a shared
repository. Whether a cost is accepted is for the funder.

Before you apply, `screen-funding-call` puts each condition of the call beside a fact of the project. What nobody can answer becomes a
question for the funder, and there is no overall answer. When a report is due, `grant-cost-statement` keeps the costs and the hours of
the period in one document, for one call (`--call <name>` when the
period has costs of several). It takes hours from the timesheets and no names, and copies the description of each cost as you wrote it:

```bash
node scripts/screen-call.mjs --root /path/to/project
node scripts/cost-statement-check.mjs --root /path/to/project --workpaper --from 2026-01-01 --to 2026-03-31
```

## Never

It never says that a company is solvent or insolvent, or which creditor comes first. It never decides on funding, never says that a
project is eligible, and never sends anything to a bank or a funder.

## The AI-cost loop

`ai-cost-controller` and `ai-spend-report` read what `emberdoor-core` records in
`.emberdoor/metrics/events.jsonl`. The kernel appends one line per event, with these kinds:
`memory_search`, `memory_write`, `blackboard_write`, `contract_valid`, `contract_violation`,
`gate_blocked`, `gate_escalated`, `gate_override_used`, `subagent_return`, `strike_trace`,
`model_switch`, `usage` and `session_end`. The `token_report` MCP tool and `emberdoor.mjs tokens`
summarise them; `emberdoor usage ingest <file>` adds measured counts (the `usage` kind).

Prices never come from the model's memory. The agent looks for `.emberdoor/economics/pricing.json`,
then `pricing.json` in the project root. When neither exists it reports token counts only and marks
every monetary value `<<UNPRICED>>` until you create the file.

## Limits

- Token figures are estimated at roughly four characters per token. They are consistent enough to
  compare agents against each other; for billed amounts use `/cost` and `/usage`.
- `.emberdoor/metrics/` is gitignored by `emberdoor.mjs init`, so the history is local to a machine unless
  you deliberately collect it.
- Currency defaults to EUR in `estimate.v1` and `risk.v1` (`impactEur`). Other currencies are
  expressible in `estimate.v1` via `currency`, but the risk schema's exposure field is EUR-named.
- Funding rules differ per programme and per call. `funding-analyst` produces evidence structure
  and budget mechanics; it does not certify eligibility.
- COSO internal control and treasury practice are not yet researched, so nothing here follows them.
