---
title: emberdoor-data
description: "Data science and classical machine learning: exploratory analysis, baselines before models, evaluation beyond accuracy, and notebooks turned into production."
sidebar:
  order: 2.2
last_reviewed: "2026-12-08"
---

`emberdoor-data` is for data scientists and ML engineers who must say whether a dataset can answer a question before a model is trained, and what must exist before a notebook becomes a service. It detects the stack (pandas, Java data-mining code with Weka or Smile, R, SQL or dbt) before choosing tools or vocabulary. It ships 4 agents and 5 skills.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-data@emberdoor
/plugin enable emberdoor-data@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- A dataset arrives undocumented and someone wants a model this week.
- A notebook reports an accuracy nobody can reproduce, or one so high it is suspect.
- Only accuracy has been reported on an imbalanced problem, with no baseline and no per-subgroup breakdown.
- A model is about to move from a laptop to a scheduled job or an endpoint and nothing versions its training data.

## Choose the agent

| If the question is… | Use | Not |
|---|---|---|
| what does the data show; is it sufficient; leakage; effect size and confidence interval | `data-analyst` | `ml-engineer` |
| a model is about to be trained: baseline, split strategy, leakage-safe pipeline | `ml-engineer` | `data-analyst` |
| is the trained model fit for deployment: metric choice, subgroup error, calibration, drift | `model-evaluator` | `ml-engineer` |
| a notebook or script becomes a service or job; versioning, monitoring, rollback | `mlops-engineer` | `ml-engineer` |

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `data-analyst` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `ml-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `mlops-engineer` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `model-evaluator` | `sonnet` | `medium` | 80 | all tools | memory: project |

| Agent | Use it when | Writes |
|---|---|---|
| `data-analyst` | Use before any feature engineering or model is proposed, when a dataset is new or has changed, when a stakeholder asks "what does the data show", or when a result is about to be reported as significant. | `review.v1` → `.emberdoor/blackboard/<wave>/data-analyst.json` |
| `ml-engineer` | Use when a model is about to be trained, when a notebook trains a model with no baseline or no held-out set, or when a reported accuracy cannot be reproduced. | `review.v1` → `.emberdoor/blackboard/<wave>/ml-engineer.json` |
| `mlops-engineer` | Use when a notebook or a one-off training script is about to become a service, when nobody can say which model version is currently serving, when a production model has no monitoring, or when a bad deployment has no way back. | `review.v1` → `.emberdoor/blackboard/<wave>/mlops-engineer.json` |
| `model-evaluator` | Use before a model is approved for deployment, when only accuracy has been reported, when a model's error rate might differ by subgroup, or when a live model's inputs may have shifted since training. | `review.v1` → `.emberdoor/blackboard/<wave>/model-evaluator.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `evaluate-model` | `/emberdoor-data:evaluate-model [model-card] [--subgroup column]` | `/emberdoor-data:evaluate-model models/churn-v3.md --subgroup region` |
| `explore-dataset` | `/emberdoor-data:explore-dataset [dataset-path] [--question "..."]` | `/emberdoor-data:explore-dataset data/orders.csv --question "does the refund rate differ by channel?"` |
| `productionise-notebook` | `/emberdoor-data:productionise-notebook [notebook-or-script-path] [--target batch\|service\|scheduled\|jar]` | `/emberdoor-data:productionise-notebook notebooks/churn.ipynb --target batch` |
| `run-experiment` | `/emberdoor-data:run-experiment <registration.json> [--size \| --export <file.csv>]` | `/emberdoor-data:run-experiment experiments/signup.json --export exports/signup.csv` |
| `train-model` | `/emberdoor-data:train-model [dataset-profile] [--task classification\|regression\|forecasting\|ranking]` | `/emberdoor-data:train-model data/orders.profile.md --task classification` |

| Skill | Use it when | Input → output |
|---|---|---|
| `evaluate-model` | Use before a model is approved for production, before a stakeholder repeats an accuracy or R² number in a meeting, when a metric was picked before the problem was understood, or when subgroup or fairness performance has never been checked. Produces docs/models/<model>.evaluation.md. | plan.v1 (from train-model) -> review.v1 + docs/models/<model>.evaluation.md |
| `explore-dataset` | Use when starting a new analysis or ML project, when someone hands over a dataset with no documentation, before any modelling pipeline is built on top of it, or when a model's suspiciously high accuracy needs an explanation. Produces docs/data/<dataset>.profile.md and a leakage checklist. | requirement.v1 -> plan.v1 + docs/data/<dataset>.profile.md |
| `productionise-notebook` | Use when a notebook produces a result someone wants to rely on repeatedly, before a model or analysis moves from "someone's laptop" to a shared or scheduled environment, when a notebook cannot be re-run top-to-bottom and reproduce its own output, or when there is no plan for noticing when a shipped model goes stale. Produces src/<module>/, tests, a pinned environment manifest, and a monitoring checklist. | docs/models/<model>.card.md -> src/<module>/ + .emberdoor/runbooks/<model>-monitoring.md |
| `run-experiment` | Use when someone plans an A/B test, asks how many users it needs, wants to stop one early, or shares a winning variant. Never gives a verdict before the registered size, and never a bare p-value. Not for exploring past data (explore-dataset), for training or judging a model (evaluate-model), or for more than two variants. | a hypothesis -> a committed registration, then an effect with its interval |
| `train-model` | Use when a dataset has already been explored and judged sufficient, before writing "the model achieves X%" anywhere, when someone proposes adding model complexity without a baseline comparison, or when a Java data-mining pipeline (regression trees, pattern mining) needs the same rigour as a Python one. Produces docs/models/<model>.card.md and a versioned training run. | plan.v1 (from explore-dataset) -> plan.v1 + docs/models/<model>.card.md |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `evaluate-model` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `mcp:blackboard_read` | `emberdoor-data:model-evaluator` | yes |
| `explore-dataset` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `emberdoor-data:data-analyst` | yes |
| `productionise-notebook` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `emberdoor-data:mlops-engineer` | no |
| `run-experiment` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `train-model` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `emberdoor-data:ml-engineer` | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Worked example 1: is this extract enough to answer a question

```text title="Claude Code prompt"
/emberdoor-data:explore-dataset data/orders.csv --question "does the refund rate differ by channel?"
```

The skill forks into `data-analyst` (`context: fork`, model `sonnet`). Steps:

1. Detect the ecosystem from marker files (Python, JVM build files and ARFF extracts, R, SQL or dbt) before choosing tools.
2. Establish shape and provenance: extract date, hash, row count.
3. Profile every column.
4. Quantify missingness and judge its mechanism.
5. Quantify outliers by a stated method.
6. Check correlations and redundancy.
7. Detect leakage against a catalogue of twelve patterns. Gate: for every feature whose correlation with the target exceeds the threshold stated in the profile, write one sentence saying why that feature is available at prediction time. A feature that cannot pass is dropped, or flagged and excluded from the verdict.
8. Write the verdict, one of `SUFFICIENT`, `INSUFFICIENT` or `SUFFICIENT WITH CAVEATS`, against the stated question. With no `--question`, it writes "cannot be judged without a stated question" and stops.

Output: `docs/data/orders.profile.md` (ecosystem, provenance, per-column table, missingness, outliers, leakage verdicts, final verdict, review date within 90 days) and a `plan.v1` at `.emberdoor/blackboard/<wave>/explore-dataset.json` whose `outOfScope` names every excluded column, segment or time range. If the profile exists and the extract hash and row count are unchanged, only the affected steps re-run.

## Worked example 2: turn a churn notebook into a batch job

```text title="Claude Code prompt"
/emberdoor-data:productionise-notebook notebooks/churn.ipynb --target batch
```

`--target` is one of `batch`, `service`, `scheduled` or `jar`; the skill runs in `mlops-engineer`. Steps:

1. Detect the ecosystem and confirm the deployment target.
2. Run the notebook top to bottom in a clean kernel (or `jupyter nbconvert --to notebook --execute`) and diff against the checked-in output. If it does not reproduce, find out why before extracting anything. If it does not reproduce, apply Emberdoor's debugging discipline: isolate one variable at a time and measure.
3. Extract into modules, not one script.
4. Add tests, fixed seeds and pinned versions.
5. Package for the chosen target; a service validates input at the boundary.
6. Wire minimum monitoring: input drift, prediction drift, performance decay once ground truth arrives, operational health including request volume.
7. Write the runbook and production document.

Output: `.emberdoor/runbooks/churn-monitoring.md` (what is monitored, thresholds and method, who is alerted, which retrain or rollback each alert triggers), `docs/models/churn.production.md` (target, packaging, lockfile location, reproducibility test, runbook link) and a `plan.v1` at `.emberdoor/blackboard/<wave>/productionise-notebook.json`. The input model card is `docs/models/<model>.card.md`.

## Data others build on

`/emberdoor-data:keep-data-products` keeps the register `data-products`: owner, schema, who reads it, how fresh it must be.

```bash
emberdoor.mjs register check data-products
node <plugin>/scripts/check-data-quality.mjs --rules rules.json --data snapshot.csv
node <plugin>/scripts/check-data-loads.mjs --products .emberdoor/registers/data-products.json --loads loads.json
```

The second counts the rows that break a rule you wrote (`notNull`, `unique`, `range`, `enum`) and names the first, never its value. The
third compares the newest load with the owner's target and finds rows that were read and never written. A missing column, an
empty snapshot and a product with no load answer 2. They never say that the data are right.

## Experiments

`run-experiment` writes an A/B test down before it starts, and reads it only when it is over.

```bash
node scripts/readout.mjs experiments/signup.json --size
node scripts/readout.mjs experiments/signup.json --export exports/signup.csv
```

| Exit | Meaning |
|---|---|
| 0 | The effect and its interval |
| 1 | The registration was committed on or after the first day, changed after its commit, or names too few units for its effect |
| 2 | No verdict: fewer units than registered, still running, or an export that is not one row for each unit |

You choose the significance and the power: neither has a default. The script compares two variants, by a share or by a mean. It never
prints an effect before the registered size, and it does not know whether the units were assigned at random.

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Hooks and gates that touch this plugin's work

This plugin registers no hooks. `emberdoor-core` acts on it ([hook reference](/en/reference/hooks/)): `validate-contract` checks each `plan.v1` under `.emberdoor/blackboard/`; `subagent-firewall` denies a reply over 3 times `handoffSummaryTokenBudget` (900 tokens at the default 300); `guard-write` asks before a write to a `protectedPaths` match, and `secretScan` denies a credential pattern written to a tracked file.

## Configuration

No key is specific to this plugin. It follows the core keys `enforcement`, `protectedPaths`, `secretScan` and `handoffSummaryTokenBudget` ([configuration reference](/en/reference/configuration/)).

## What else it ships

Each skill bundles `references/` with concrete recipes: ecosystem marker files and a
pandas/Weka/Smile/R tool-equivalence table, a catalogue of twelve leakage patterns with symptom,
check and fix, missing-value and outlier recipes by column family, validation strategies for the
three split cases, baseline recipes per task type (with the `ZeroR` and `Dummy*` equivalents
named), metric families with a "when it misleads" table, calibration and subgroup procedures, an
error-analysis playbook, a notebook-to-modules checklist, reproducibility and packaging per
ecosystem (pip, Maven, Gradle, renv), and minimum monitoring checks.

## Limits

- It does not build LLM or retrieval systems (`emberdoor-ai`) or the data platform underneath: warehouse modelling, ingestion, query performance (`emberdoor-dev`).
- If a business metric is a SQL query, a model is not the answer; the agents say so.
- Baselines and splits are enforceable; domain knowledge is not. The agents can show a feature leaks the target statistically; only you know a column is unavailable at prediction time.
- Fairness measurement needs subgroup labels. Without a recorded protected attribute, the evaluation states the breakdown is impossible.
- Drift detection compares distributions and does not explain them.
- No library version, dataset or benchmark is asserted anywhere in the plugin; recipes detect versions at run time from lockfiles, `dependency:tree` or marker files.
