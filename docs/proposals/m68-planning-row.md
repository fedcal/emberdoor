# PROPOSAL: a planning row for AUTHORING.md section 2

**Status: decided, not applied.** On 2026-12-08 the maintainer decided that the row joins the table
(decision D48 in `ROADMAP.md`, milestone M68, which also removes this file). Nothing in `AUTHORING.md`,
`agent-classes.json` or any agent's `model:` / `effort:` has changed yet. (The request
named "section 7.2"; `AUTHORING.md` has no 7.2, and the work-class table is in section 2, so the
proposal targets that table.)

## Evidence

A blind second labelling of all 81 agents (2026-11-30, one LLM labeller, model and effort lines
removed, labels written before the declarations were opened) agreed with the declared model and
effort for 62 of 81 agents, Cohen's kappa 0.57 (95% CI 0.40 to 0.74). It is a second opinion, not
ground truth: one labeller, no human labels, and the same model family wrote the agents. The
labels are stored as `independentClass` in `plugins/emberdoor-core/data/agent-classes.json`.

Of the 19 disagreements, most are planning, strategy or design agents for which the table has no row,
so the labeller had to choose between "implementation" and "architecture". Its own notes name this a
rubric gap for: `risk-manager`, `roadmap-planner`, `sre-planner`, `test-strategist`, `ux-architect`
(design), `docs-architect` (the table puts docs in the sonnet row and architecture in the opus row),
and, less clearly, `fundraising-strategist`. Seeded-borderline agents where the blind label also
disagrees: `requirements-analyst`, `iac-engineer`, `kubernetes-engineer`, `performance-engineer`,
`service-versioning-engineer`. Not rubric gaps, and out of scope here: `appsec-reviewer` (blind label
is adversarial verification, a gated class), `protocol-engineer`, `ai-cost-controller`,
`decision-steward`, and the three `extraction` disagreements (`issue-triager`, `delivery-reporter`,
`tracker-operator`).

## Proposed row (not adopted)

| Work | model | effort |
|---|---|---|
| Planning and strategy: sequencing, policy, targets, test or SLO design, where the output is a plan a human reviews before anything depends on it | `sonnet` | `high` |

Candidate wording for the table cell: "Planning, roadmapping, risk registers, SLO and test
strategy, information architecture".

## Open questions the maintainer must settle

1. **Which model.** `sonnet`/`high` (cheaper; a human reviews the plan) or keep `opus`/`high` (a wrong plan
   propagates). This file does not decide; no eval has been run. Changing any current agent to the new
   row would be a change on a gated class and needs a recorded `llm-evaluator` eval first
   (`model-change-evals.json`, `emberdoor models audit --diff <base>`).
2. **Which agents move.** The list above is the labeller's, not a decision. A row with no agent mapped
   to it changes no cost.
3. **Whether to add the row at all**, or to resolve the gap by re-mapping the seven agents above to
   existing rows and leaving the table as is.
4. **Effort values** must be ones the resolved model accepts in `models.json`.

If adopted: add the row to `AUTHORING.md` section 2 and a `planning` class to `agent-classes.json`,
re-map the agreed agents, record their evals, and ship an `agent-classes` version bump.
