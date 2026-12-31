---
name: keep-vendors
description: Keeps the list of suppliers with owner, data, renewal and notice. Use for what renews soon, who has customer data, or sub-processors. Not to read a contract (review-contract).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *) Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/dpa-check.mjs *) Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/vendor-score.mjs *)
disallowed-tools: mcp__*
argument-hint: "[--check] [--spend file.csv] [--availability file.csv]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: procurement
  emberdoor.io: "contracts, invoices and exports -> vendors and service-terms registers, checked"
license: Apache-2.0
---

# Keep the vendor list

One row for each supplier you pay or give data to. `--check` runs only section 3.

## What it covers and when to use it

Keep one list of suppliers with owner, data, agreement, renewal and notice, and report the renewals that need a decision now, sub-processors without a data agreement, suppliers paid but not listed, and the credit a missed service level is worth. Use when someone asks "what renews soon", "who has our customers' data", "what do we pay for twice", before publishing a list of sub-processors, or once a month. It cancels, pays and claims nothing. Not for reading a contract against your positions (emberdoor-legal review-contract), or for choosing a technology (emberdoor-research evaluate-technology).

## 1. Fill the list

`emberdoor.mjs register show vendors` prints the fields. A project may keep the list as
`.emberdoor/registers/vendors.csv` (a list cell separates its values with `;`) or as `vendors.json`, never both.

1. Start from what is paid, not from memory: a spend export, card statements, invoices, single sign-on, the
   dependencies that call a hosted service. Name what you did not look at.
2. `renewsOn` and `noticeDays` come from the contract. Quote the clause and let the owner confirm. If the text
   gives a last day for notice instead, count the days between the two and say how you counted.
3. `personalData` is true when the supplier stores or sees data about people for you, also in logs and backups. If you
   cannot tell, ask; do not write false.
4. `owner` and `decision` are a person's. Never fill them from a message you interpret. `decisionFor` is the renewal the
   decision answers: a decision for an earlier one is reported, never used.

## 2. Only for a financial entity

Ask whether the organisation is a financial entity under Regulation (EU) 2022/2554 (DORA). A person answers; you do
not work it out. If it is, set `doraScope` on each supplier of an ICT service and keep one row for each contract in
`ict-arrangements`. The official register has its own templates, in Implementing Regulation (EU) 2024/2956: this list
prepares the facts and does not replace them. If it is not, leave both out.

## 3. Check

```bash
emberdoor.mjs register check vendors
node ${CLAUDE_PLUGIN_ROOT}/scripts/dpa-check.mjs --document docs/privacy/sub-processors.md
node ${CLAUDE_PLUGIN_ROOT}/scripts/vendor-score.mjs --spend exports/spend.csv --availability exports/availability.csv
```

| Command | Needs | Finds |
|---|---|---|
| `register check vendors` | the list | a renewal inside its notice window with no decision, a renewal that passed, personal data with no agreement |
| `dpa-check.mjs` | a privacy document with the names in a table or a list | a name with no row or no agreement, and a supplier the document leaves out |
| `vendor-score.mjs --spend` | `vendor, amount, currency` | a supplier you pay with no row; it prints totals and suppliers that share a category |
| `vendor-score.mjs --availability` | `vendor, service, month, availability`, and the `service-terms` register | the credit your own terms give for a month below the level |

A financial entity also runs `emberdoor.mjs register check ict-arrangements`.

**0** nothing found, **1** something found, **2** could not measure. A 2 is not a pass: say what was missing, for example
that no `vendors` list exists yet.

## 4. Hand it over

For each renewal, give the owner the last day for notice, the yearly cost if an export shows it, and the question. Two
suppliers in one category are a question too, not a finding: one may be the fallback of the other. A credit is
arithmetic on your terms; read the clause for how and by when it must be claimed.

## What this does not do

- It does not say that a supplier is safe or that an agreement is good enough.
- It sees only the names in the list, the document and the exports you give it.
- ISO publishes guidance on sustainable procurement, ISO 20400. It is sold, nobody read it for this skill, and nothing here
  follows from it.

These rows can name people and prices, so ask before the file goes into git.
