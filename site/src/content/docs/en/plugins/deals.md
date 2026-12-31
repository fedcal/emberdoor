---
title: emberdoor-deals
description: "Prepares a sale, a purchase or a funding round: the index of the data room, with every document answered for. Incubating."
sidebar:
  order: 7.2
last_reviewed: "2026-12-31"
---

`emberdoor-deals` is **incubating** and off by default. Before a buyer or an investor looks at your documents, it finds
what is missing, what changed and what should not be there. When you are the one buying, it keeps your questions and
their answers.

It never gives a valuation, a fairness opinion or investment advice, and it never negotiates. It sends
nothing: a person opens the room.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-deals@emberdoor
/plugin enable emberdoor-deals@emberdoor
```
<!-- gen:enable:end -->

With `emberdoor-business` enabled, the skills of this plugin start only on work that a person accepted: `/emberdoor-business:open-engagement`
writes down who asked, what for and until when. Without it they go on, and say in one line that the work is not tied to an engagement.

## Build the index

```text title="Claude Code prompt"
/emberdoor-deals:build-data-room sale
```

The skill starts from a request list of 36 items in six sections: financial, tax, company and contracts,
technology and licences, people, data protection. If the other side sent its own list, it uses that one. Every
item ends in one of three states:

| State | What it needs |
|---|---|
| `open` | nobody has answered yet |
| `in-room` | the file, who may open it, and whether it shows personal data |
| `none-exists` | the name of the person who looked |

## Check it

First choose the folder others will open, in `.emberdoor/config.json`:

```json
{ "deals": { "dataRoomFiles": ["data-room/**"] } }
```

Then:

```bash
node <plugin>/scripts/index-data-room.mjs
emberdoor.mjs register check data-room
```

The first command records the fingerprint of each document. From then on a change is reported, and the
fingerprint is replaced only when a person accepts it with `--accept <row id>`. The second checks the whole
index. This is its real output with one item open and one file too many:

```text
.emberdoor/registers/data-room.json:18  financial-trial-balance  state  item-open: state "open". Better that you find this gap than the other side.
.emberdoor/registers/data-room.json  (whole register)  document  file-not-indexed: data-room/salaries.csv has no row. This file is where others can open it, and nobody indexed it.
data-room: 36 rows, 2 findings -> there is something to look at
```

The result is **0** when every item is answered, **1** when there is something to look at, **2** when it could not
measure, for example with an empty list or no folder chosen.

When a run has both findings and something it could not measure, it exits 2 and the findings are still printed.

## Examine a target

`/emberdoor-deals:run-diligence` writes the questions before anybody reads, in the same six parts, and holds one document
against another: the ledger and the bank, the contract list and the invoices. An answer needs a document and a place in it.
A red flag also needs a person and a next step. Something nobody gave you is `not-provided`, never clear.

```bash
emberdoor.mjs register check diligence-items
```

## Check a completion statement

`/emberdoor-deals:check-completion-statement` ties each line of the statement to a definition in the contract. The check finds
a line that no definition lets in, a line with no record, and two currencies in one statement. It does not add the statement
up: the skill does that with a command and shows both totals.

```bash
emberdoor.mjs register check completion-definitions
emberdoor.mjs register check completion-lines
```

## A value for yourself

`/emberdoor-deals:indicative-valuation` gives a low and a high end, never one figure. Each assumption has a source with the day
it was read, or the name of the person who chose it. If a buyer, a court, a lender or a tax office will read the number,
the skill stops: a professional does that work.

```bash
emberdoor.mjs register check valuation-ranges
emberdoor.mjs register check valuation-assumptions
```

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `transaction-coordinator` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `transaction-coordinator` | Use to keep a data room index consistent before a sale, purchase or funding round: each requested item with its document and fingerprint or the person who says none exists. Do not use for valuation, negotiation, or to share files. | `handoff.v2` → `.emberdoor/blackboard/<wave>/transaction-coordinator.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `build-data-room` | `/emberdoor-deals:build-data-room [sale\|purchase\|funding]` | `/emberdoor-deals:build-data-room sale` |

| Skill | Use it when | Input → output |
|---|---|---|
| `build-data-room` | Use when someone says "we are selling", "a buyer wants to look at our documents", "prepare the data room" or "are we ready for due diligence". | project documents -> .emberdoor/registers/data-room.json |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `build-data-room` | `sonnet` | `medium` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- A clean check does not say that the documents are right, or that nothing else will be asked.
- It keeps the index. It does not host the room, and `mayOpen` is a note, not a lock.
- Whether a document shows personal data is what you wrote, not something it detects.
- `diligence-analyst` and `valuation-modeler` work from instructions. No measurement yet shows how often they miss something.
- Nothing stops a valuation figure in a document that skips these steps. `claims-lint.mjs` of `emberdoor-core` finds the English
  phrases of an opinion when you run it.
