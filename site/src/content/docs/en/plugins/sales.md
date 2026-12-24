---
title: foundry-sales
description: "Checks a price list, its promotions and a shop's product export against the floor you set. Incubating."
sidebar:
  order: 7.7
last_reviewed: "2026-12-24"
---

`foundry-sales` is **incubating** and off by default. Its first slice does one job: before a
discount is published, it says whether any combination of offers takes a product under the lowest
price you accept.

It never sets a price, never says an offer is lawful anywhere, and never contacts a customer.

## What you keep

| Register | One row is | The check reports |
|---|---|---|
| `price-book` | one product in one currency | two prices for one product, a floor above the price, nobody who set it |
| `promotions` | one offer | no terms, no dates, an ended offer still marked live, a live offer nobody approved |

Both are JSON files in `.foundry/registers/`, checked by `foundry.mjs register check`.

## The two other checks

```bash
node plugins/foundry-sales/scripts/check-price-floor.mjs --root .
node plugins/foundry-sales/scripts/check-catalogue.mjs --root . --export products.csv
```

The first adds up the offers that may be combined on the same days, assuming the order worst for
you (percentages first, amounts after), and compares the result with the floor on the price-book
row, or with `sales.promotions.priceFloor.percentOfPrice`. Draft offers count, so the finding
arrives before publication.

The second compares a CSV or JSON export of the shop (`product`, `price`, `currency`,
`availability`, plus the columns in `sales.catalogue.requiredAttributes`) with the price book.
Allowed availability values are `sales.catalogue.availability`.

No setting has a default. Exit 0 is no finding, 1 a finding, 2 could not measure.

## Limits

- The floor is compared before rounding, taxes and shipping.
- An offer missing from the register is not seen, and the live shop is never read.
- The floor check reads the JSON registers, not their spreadsheet form.
- The price book holds today's price. Price-book versions and the change-impact record of a changed
  promotion are not built.
- Not built: the pricing strategy record, the monetisation options record and the pricing analyst.
