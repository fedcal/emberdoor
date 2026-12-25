---
title: emberdoor-sales
description: "Checks a price list, its promotions and a shop's product export against the floor you set. Incubating."
sidebar:
  order: 7.7
last_reviewed: "2026-12-24"
---

`emberdoor-sales` is **incubating** and off by default. Its first slice does one job: before a
discount is published, it says whether any combination of offers takes a product under the lowest
price you accept.

It never sets a price, never says an offer is lawful anywhere, and never contacts a customer.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-sales@emberdoor
/plugin enable emberdoor-sales@emberdoor
```
<!-- gen:enable:end -->

## What you keep

| Register | One row is | The check reports |
|---|---|---|
| `price-book` | one product in one currency | two prices for one product, a floor above the price, nobody who set it |
| `promotions` | one offer | no terms, no dates, an ended offer still marked live, a live offer nobody approved |

Both are JSON files in `.emberdoor/registers/`, checked by `emberdoor.mjs register check`.

## The two other checks

```bash
node plugins/emberdoor-sales/scripts/check-price-floor.mjs --root .
node plugins/emberdoor-sales/scripts/check-catalogue.mjs --root . --export products.csv
```

The first adds up the offers that may be combined on the same days, percentages first and amounts after. Whether your shop adds two
percentages or applies one after the other is asked (`sales.promotions.percentCombination`: `added` or
`one-after-another`); unsaid, the answer is 2. It and compares the result with the floor on the price-book
row, or with `sales.promotions.priceFloor.percentOfPrice`. Draft offers count, so the finding
arrives before publication.

The second compares a CSV or JSON export of the shop (`product`, `price`, `currency`,
`availability`, plus the columns in `sales.catalogue.requiredAttributes`) with the price book. A product
of the price book that the export does not have is a finding.
Allowed availability values are `sales.catalogue.availability`.

No setting has a default. Exit 0 is no finding, 1 a finding, 2 could not measure.

When a run has both findings and something it could not measure, it exits 2 and the findings are still printed.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `revenue-analyst` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `revenue-analyst` | Use when a price list, promotion or product export must be read before a discount or price change, saying which findings matter and what else the change touches. Do not use to choose a price (business-case-analyst) or write the announcement. | `handoff.v2` → `.emberdoor/blackboard/<wave>/revenue-analyst.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `check-promotions` | `/emberdoor-sales:check-promotions [shop export file]` | `/emberdoor-sales:check-promotions exports/products.csv` |

| Skill | Use it when | Input → output |
|---|---|---|
| `check-promotions` | Use before publishing a discount or a coupon, when two offers can be combined, or after exporting a product catalogue. It sets no price, publishes nothing and contacts no customer. Not for what to charge (emberdoor-economics business-plan) or the wording of the announcement. | price list and offers -> registers, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `check-promotions` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- The floor is compared before rounding, taxes and shipping.
- An offer missing from the register is not seen, and the live shop is never read.
- The floor check reads the JSON registers, not their spreadsheet form.
- The price book holds today's price. Price-book versions and the change-impact record of a changed
  promotion are not built.
- Not built: the pricing strategy record, the monetisation options record and the pricing analyst.
