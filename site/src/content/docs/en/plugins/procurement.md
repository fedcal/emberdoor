---
title: emberdoor-procurement
description: "Keeps one list of suppliers with owner, data, agreement, renewal and notice, and names the ones that need a decision now. Incubating."
sidebar:
  order: 7.4
last_reviewed: "2026-12-31"
---

`emberdoor-procurement` is **incubating** and off by default. It answers one question before it costs money: which
supplier needs a decision now?

It never cancels, pays or claims anything, and it never says that a supplier is safe or that an agreement is good enough.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-procurement@emberdoor
/plugin enable emberdoor-procurement@emberdoor
```
<!-- gen:enable:end -->

## Keep the list

```text title="Claude Code prompt"
/emberdoor-procurement:keep-vendors
```

The skill starts from what you pay, not from memory. It keeps up to three registers:

| Register | What it holds |
|---|---|
| `vendors` | each supplier: owner here, category, personal data, agreement, renewal, notice period, decision. JSON or `vendors.csv` |
| `service-terms` | the service levels a contract promises, and the credit for missing each one |
| `ict-arrangements` | only for a financial entity under Regulation (EU) 2022/2554 (DORA): its contracts for ICT services |

```bash
emberdoor.mjs register check vendors
```

It reports a renewal that comes within the notice period of that same contract when nobody has decided, a renewal that
passed, and a supplier with personal data and no agreement. The result is **0** when nothing was found, **1** when
something was, **2** when it could not measure, for example because there is no `vendors` list.

## Two more checks

| Script | What it compares |
|---|---|
| `dpa-check.mjs --document <file>` | the sub-processors named in a privacy document, in a table or a list, with the rows that have an agreement. A name in a sentence or in HTML gives **2** |
| `vendor-score.mjs --spend <csv> --availability <csv>` | what you pay with the list, and the measured availability with the recorded terms. It prints the credit. A month that is there twice, or `0.999` where a per cent is expected, is not guessed |

The skill runs both. Two suppliers in one category are listed, not reported: one may be there in case the other fails.

## Compare offers

```text title="Claude Code prompt"
/emberdoor-procurement:run-sourcing-event "customers get every message we send"
```

The criteria and their weights are written before anybody reads an offer. Four registers hold the need, the criteria, the offers and the
scores. `node scripts/sourcing-lint.mjs` prints the weighted score of each offer. It exits **1** for an offer that came before the
criteria, for a single offer with no reason, for a missing score, for a chosen supplier that lacks something it must have, and for one that will process personal data with no agreement. The
highest score is not the choice: a person chooses, orders and pays. The agent `sourcing-analyst` does this work inside a larger one.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `sourcing-analyst` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `sourcing-analyst` | Use when several suppliers' offers must be compared by criteria and weights a person fixed first, or a supplier is to be replaced. Do not use to choose a technology (tech-scout), price one option (cost-engineer), read the contract (contract-reviewer) or keep the supplier list (keep-vendors). | `adr.v1` → `.emberdoor/blackboard/<wave>/sourcing-analyst.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `keep-vendors` | `/emberdoor-procurement:keep-vendors [--check] [--spend file.csv] [--availability file.csv]` | `/emberdoor-procurement:keep-vendors --check --spend exports/spend.csv` |
| `run-sourcing-event` | `/emberdoor-procurement:run-sourcing-event "<what you need>" [--check]` | `/emberdoor-procurement:run-sourcing-event "customers get every message we send"` |

| Skill | Use it when | Input → output |
|---|---|---|
| `keep-vendors` | Use when someone asks "what renews soon", "who has our customers' data", "what do we pay for twice", before publishing a list of sub-processors, or once a month. It cancels, pays and claims nothing. Not for reading a contract against your positions (emberdoor-legal review-contract), or for choosing a technology (emberdoor-research evaluate-technology). | contracts, invoices and exports -> vendors and service-terms registers, checked |
| `run-sourcing-event` | Use before buying a service or changing supplier, when one offer is on the table and nobody asked for another, or when somebody must explain a choice later. Never orders, pays, or writes to a supplier. Not for choosing a technology (emberdoor-research evaluate-technology), for reading the contract (emberdoor-legal review-contract), or for the supplier list (keep-vendors). | a need + offers -> four sourcing registers, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `keep-vendors` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/dpa-check.mjs *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/vendor-score.mjs *)`; Disallowed tools: `mcp__*` |  | no |
| `run-sourcing-event` | `sonnet` | `medium` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- It sees only the suppliers in the list, in the document and in the exports you give it.
- `dpa-check.mjs` matches names. It does not read an agreement, and it does not read prose.
- A credit is arithmetic on your terms. The contract may ask you to claim it in time.
- `ict-arrangements` is a working list. The official register has its own templates, in Implementing Regulation (EU) 2024/2956.
