---
name: technology-roadmap
description: Sequence what a project adopts, holds and retires, by month, each entry pointing at the decision behind it and at a dated source for any end of support. Use when a project has accepted decisions and no single plan of them, or a dependency is reaching end of life. Not for comparing candidates (use evaluate-technology) or for a delivery plan.
allowed-tools: Read Grep Glob Bash(foundry.mjs register show *) Bash(foundry.mjs register check *) Bash(foundry.mjs register example *)
user-invocable: true
model: sonnet
effort: medium
metadata:
  foundry.vertical: research
  foundry.io: "accepted ADRs -> technology-roadmap register"
license: Apache-2.0
---

# Keep a technology roadmap

1. Read the accepted decisions (`docs/adr/`, or where this project keeps them). With none, stop: there is nothing to
   sequence, and an invented decision is worse than no roadmap. Offer `evaluate-technology`.
2. `foundry.mjs register show technology-roadmap`, then one row per technology in
   `.foundry/registers/technology-roadmap.json`: `stance` is `adopt`, `hold` or `retire`; `decision` is the ADR;
   `month` and `reviewBy` come from the user.
3. An end of support date goes in only with its source and the day you read it. Use `foundry.mjs eol` when
   `foundry.mjs help` lists it, otherwise the vendor's own page.
4. `foundry.mjs register check technology-roadmap`

## Read the result

| Exit | Meaning | What to do |
|---|---|---|
| 0 | the rows keep every rule | say so, with the number of rows and the boundary sentence |
| 1 | findings, one per line | fix the row with the user, or report it. Never move a date to silence a rule |
| 2 | could not measure | say what is missing and ask. Never call it clean |
