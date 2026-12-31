---
title: emberdoor-industry
description: "What fourteen industries expect of a project: the questions to answer, the records to keep and checks on them. It judges no product."
sidebar:
  order: 32
last_reviewed: "2026-12-31"
---

`emberdoor-industry` is **incubating** and off by default. Use it when you build something for health care,
robots, food, shops, finance or another field that has rules of its own, or when you keep a register such as a
catalogue and want its mistakes found.

:::caution[It judges no product]
It never says that a product is safe, valid, compliant or cleared, never decides what the law calls it, and never
answers a question that belongs to a person. No practitioner of these industries has read its lists yet.
:::

## Start with one file

You can check one register without setting anything up:

```bash
emberdoor.mjs industry check retail-consumer catalogue data/products.csv
```

```text
data/products.csv:4  sku: is the same as on line 3
data/products.csv:3  gtin: the check digit is 2 and should be 1: one digit was mistyped
data/products.csv:4  price: is not an amount
Catalogue with product identifiers: 3 to settle. For the catalogue owner.
```

It reads a CSV saved by a spreadsheet, with commas, semicolons or tabs, or a JSON list, and knows English and
Italian headings. It names the line and the column and does not print what the cell holds.

| Pack | Records with a check |
|---|---|
| `agriculture-food` | lots, one step back and one forward; sensors |
| `retail-consumer` | product catalogue with barcodes; price history |
| `transport-logistics` | shipping units and containers, by check digit |
| `real-estate-construction` | listings, data sources, building models |
| `healthcare` | test data, exchange versions, code systems, model records, hazards |
| `robotics` | hazards, simulation, workspace, firmware builds |

`emberdoor.mjs industry packs` lists them. To find every lot that one went into:
`emberdoor.mjs industry lot lots.csv L-104`.

## Choose a pack

`emberdoor init` names the packs your files suggest and switches none on. Add the one you want to
`.emberdoor/config.json`:

```json
{ "industry": { "packs": ["healthcare"] } }
```

Then `emberdoor.mjs industry profile` prints the questions. A person answers them, with their name, the day and,
for a "no", the reason. An unknown answer stays a question: it is never read as a no. A "no" without the three does not
count.

## See what exists and what is missing

```bash
emberdoor.mjs industry index
```

Each record the industry expects gets one of seven states: present, missing, stale, attested by a person,
undetermined, not applicable, not measured. A record nobody can see from the project is undetermined, with the
question to ask. **0** means that every record is there and nothing in it needs settling, **1** that something does,
**2** that something could not be read. A 0 is not an approval.

## Follow a hazard to its test

`emberdoor.mjs industry hazards` checks that each hazard has a control, each control a test that exists, and each risk
that is left a person who accepted it. With a pack for machines it also reports a safety level or a stop time that nobody
decided, in the hazard files, the requirements, the README and `docs/`. `emberdoor.mjs industry lifecycle` does the same
from requirement to test and release.

## Three rules it brings

- [physical-actuation](/en/reference/gates/physical-actuation/): it asks for the listed programs that can reach a machine,
  every time. A program that is not on the list, or one that a script starts, passes unasked: add yours in
  `industry.actuationCommands`.
- [protected-data-path](/en/reference/gates/protected-data-path/): folders you declare as real personal data are not read
  into the conversation by a read, a search or a shell command it knows. A program that opens the file by itself is not seen.
- [open-decision](/en/reference/gates/open-decision/): it asks before the listed release commands while a question that
  holds the release is open. A release made on a web page or by a pipeline is not seen.

They live in `emberdoor-core`, so switching this plugin off removes none of them.

## What it does not do

It prepares no submission, gives no clinical or legal advice and writes none of the documents a route leaves to a
person. [Which industries have no pack](/en/start/limits/#industries-with-no-pack) is on the limits page.
