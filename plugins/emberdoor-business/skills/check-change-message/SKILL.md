---
name: check-change-message
description: Checks that every text about one change gives the same figures and dates. Use before a reorganisation, price change or launch is told to several audiences. Not to prove a claim.
argument-hint: "<fact-sheet> [<variants glob>]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "one fact sheet + texts for each audience -> figures and dates that do not agree"
license: Apache-2.0
---

# One change, the same facts for everybody

## What it covers and when to use it

Check that every text about one change - for staff, customers, partners, the press - gives the same figures and dates as one fact sheet, in English and Italian, and name each line that says something else. Use before a reorganisation, a price change, a move, an incident note or a launch is announced to more than one audience. Sends nothing. Not for proving a marketing claim (emberdoor-growth check-claim-sources), or for finding which departments a change touches (emberdoor-core impact).

## 1. The fact sheet

One text file: the figures, the dates, what was decided and who answers for it. The user confirms it line by line before any
other text is written. Write dates in full, for example 1 March 2027. If a figure is not decided yet, the sheet says so.

## 2. The texts

One file for each audience. What changes is what matters to them, never the facts. Write no figure that is not on the sheet.

## 3. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/comms-check.mjs --facts comms/facts.md --variants "comms/audience-*.md"
```

`business.commsVariants` can hold the globs. `0`: every figure and date is on the sheet. `1`: each one that is not, with file
and line. `2`: no sheet, a sheet with no figure, or no text to check.

For each finding, ask which one is right, and correct the text or the sheet. After a change to the sheet, check all the texts
again. The check does not read figures written in words, and it does not see a true figure in a false sentence: read the texts
too. It reads 03/04/2027 as 3 April.

## 4. Sending

A person sends. If they ask you to, each message is an outward action, and it goes only after they have seen the final text and
the list of who receives it.
