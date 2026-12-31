---
name: keep-data-products
description: List the data sets others build on, with an owner, a schema, readers and a freshness target, then check a snapshot against written quality rules and the newest load against its target. Use when someone says "who uses this table", "the report is stale", "rows are missing" or "check the data before we publish it". Not for exploring a new data set (explore-dataset).
user-invocable: true
argument-hint: "[products|quality|loads]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: data
  emberdoor.io: "data sets + snapshots -> .emberdoor/registers/data-products.json"
license: Apache-2.0
---

# Keep data products

Somebody reads your table and you do not know who. Write it down before you change its shape.

## 1. The register

`emberdoor.mjs register show data-products` prints the fields. One row for each set that somebody outside its own code
reads. `readers` are rows of the landscape register (`/emberdoor-dev:keep-technology-registers`): add the system there
first. The owner chooses `freshMinutes`; ask, never fill in a usual one. With data about people, a privacy review is linked.

```bash
emberdoor.mjs register check data-products
```

## 2. The rows

Write the rules with the owner, from what a reader would break on, not from what the data happen to be today. Then:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-data-quality.mjs" --rules <rules.json> --data <snapshot.csv>
```

`notNull`, `unique`, `range` and `enum` exist; the header of the script shows the file. It prints how many rows break a rule
and the first one, never a value. Export with a point for decimals and no thousands sign.

## 3. The loads

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-data-loads.mjs" --products .emberdoor/registers/data-products.json --loads <loads.json>
```

The pipeline writes `loads.json`: product, end time with its zone, rows read, written and rejected. A load that lost rows
with no reason recorded is a finding even when it is fresh.

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings; a line "could not measure" beside them says what was not looked at | go through them with the owner; never change a state to silence one; do not call the rest clean |
| 2 | nothing was found and something could not be measured; `register check` gives 2 also when it has findings | supply what it asks for; never report it as clean |

Before a change of a schema, name the readers of that row and ask each owner. Never delete, correct or load data to make
a check pass.

## Done when

- [ ] Each check that applies was run, and its exit code is in the answer.
- [ ] Findings name the owner of the product.
