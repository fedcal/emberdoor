---
name: inventory-emissions
description: Computes an emissions inventory from kWh and other activity data, with factors you choose. Use for a carbon footprint or before a climate claim. Not for targets (set-sustainability-targets).
argument-hint: "<activity.csv> [--factors <factors.json>]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: sustainability
  emberdoor.io: "activity CSV + dated factors -> an inventory with its missing rows named"
license: Apache-2.0
---

# Compute what you can, and name what you cannot

## What it covers and when to use it

Compute an emissions inventory from activity data the user has, such as kWh from bills, with emission factors the user chose, each with its source and dates, and name every row that could not be computed. Use when somebody asks for the footprint of a project, a service or a year, or before a climate claim goes into public copy. Ships no factor, converts no unit and fills no gap. Not for cloud cost (emberdoor-economics finops-analyst), for targets (set-sustainability-targets), or for the claim itself (emberdoor-growth).

## 1. What is inside

Ask the user which activities, places and period the inventory covers, and write what is outside it. That sentence goes with the total,
always.

## 2. The activity data

A CSV with `activity`, `quantity`, `unit`, `period`, `source`. It comes from bills, meters and exports the user has. Do not estimate a
missing month: leave the row with an empty quantity, so that the total says it is partial.

## 3. The factors

The user chooses them. Help to find them at a body that publishes them, open the page, and write for each one `activity`, `unit`,
`kgCO2ePerUnit`, `source`, `retrieved` and `expires` in a JSON file under the key `factors`. A factor you remember is not a factor. The
unit must be the one of the activity row: nothing is converted. The path goes in `sustainability.factorsFile`.

## 4. Compute

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/emissions-inventory.mjs activity.csv --json
```

`1` names each row that could not be computed, and the total says "partial: n of m rows". An expired factor counts as missing. `2` means
there is no factors file or no data. Keep the JSON answer as a file of the project, for example `sustainability/inventory-2026.json`: public
copy with a climate claim can point at it, and `emberdoor-growth` asks when it does not, or when the total is partial.

## 5. Say it whole

Give the total with what is inside, the rows that are missing, and the source of the largest factor. A total is not "carbon
neutral", and buying credits does not change it. Whether a claim may be printed is a question for `emberdoor-legal` and a person.
