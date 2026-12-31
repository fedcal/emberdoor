---
name: check-promotions
description: Checks that no mix of offers goes under the price floor and that no ended offer is live. Use before publishing a discount or coupon. It sets no price.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[shop export file]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: sales
  emberdoor.io: "price list and offers -> registers, checked"
license: Apache-2.0
---

# Check offers before they are published

Two registers hold the facts, `price-book` and `promotions`, in `.emberdoor/registers/` as JSON.

## What it covers and when to use it

Record a price list and its promotions, then check that no combination of offers goes under your price floor, that no ended offer is still live, and that a shop's product export shows the same prices. Use before publishing a discount or a coupon, when two offers can be combined, or after exporting a product catalogue. It sets no price, publishes nothing and contacts no customer. Not for what to charge (emberdoor-economics business-plan) or the wording of the announcement.

## When not to use

Deciding what to charge, writing the announcement, or saying whether an offer is lawful. Rules on
price reductions and contests differ by market: send that question to a person, through
`emberdoor-legal`.

## Fill the registers

1. `emberdoor.mjs register show price-book` and `emberdoor.mjs register show promotions` give the fields.
2. With no file yet, start from `emberdoor.mjs register example <id>` and replace every example row.
3. Take prices and offers only from files the user points at, or from what the user tells you.
   Never complete a price, a date or an approver yourself. Keep customer names and addresses out of
   both files.
4. Ask who set each price and who approved each offer. A missing answer stays missing.

## Check

```bash
emberdoor.mjs register check price-book
emberdoor.mjs register check promotions
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-price-floor.mjs --root .
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-catalogue.mjs --root . --export <file>
```

Settings in `.emberdoor/config.json`, none with a default. Ask for them; never pick a number.

```json
{ "sales": { "promotions": { "priceFloor": { "percentOfPrice": 70 },
                           "percentCombination": "added" },
             "catalogue": { "requiredAttributes": ["title"], "availability": ["in-stock", "out-of-stock"] } } }
```

The 70 above only shows the shape. `percentCombination` is what the shop does with two percentages that
stack, `added` or `one-after-another`: ask, never guess.

## Read the result

| Exit | Say |
|---|---|
| 0 | no finding, with the number checked and the boundary line |
| 1 | each finding as printed; the user changes the offer or the price. Never edit a row to silence it |
| 2 | what could not be measured, and ask for it. It is not a pass |

The floor is compared before rounding, taxes and shipping. An offer that only your shop knows about
is not checked. A person publishes.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/price-book.*` and `.emberdoor/registers/promotions.*`. Never edit their ignore file unasked.
