---
name: prepare-tax-workpapers
description: Prepare the figures a tax adviser asks for, each taken from the closed books or from a named document, with the rate and the page it was read on where one is needed. Use when an adviser sends a list of figures to fill, when someone asks "what do you need from our books for the return", or to check a tax workpaper somebody else wrote. Works out no tax, and never fills or files a return. Every sum is made by a tested script.
user-invocable: true
argument-hint: "<tax period, for example 2026>"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: tax
  emberdoor.io: "close file + tax-figures register -> workpaper.v1"
license: Apache-2.0
---

# Prepare the figures for the tax adviser

**Not tax advice, and nothing is filed.** You show where each figure comes from. You never say how much tax there is, what may be
deducted or in which box a figure goes. Never add, multiply or round an amount yourself.

**First: is this work agreed?** Run the check `engagement ready tax` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## 1. The books are closed

The figures come from the trial balance of a closed period: `emberdoor-accounting`, `check-close.mjs <period> --workpaper`. With no close
file the check answers 2. Do not take figures from an open period in the meantime.

These files hold amounts and names. Before anything is written, run
`git check-ignore .emberdoor/registers/tax-figures.json .emberdoor/tax/papers`. If a path is not printed, say so and ask whether to add it to
`.gitignore`.

## 2. The list

Ask the adviser which figures they need: their list, or last year's workpaper. With neither, write that as the question. A list from
memory may be the one of another country. One row of `tax-figures` for each (`emberdoor.mjs register show tax-figures`):

- `line` in the adviser's words, `country`, `period`;
- `accounts` with `closedPeriod`, or `amount` with its `currency` and the `document` that shows it. Never write an amount under another
  currency than the one in the document, and never convert it: the adviser says which rate and which day;
- `needsRate`: true when the adviser wants a rate beside the figure. Copy `rate` from the official page, read today, with `rateSource`. A rate
  from memory is not written: leave it empty, and the check asks;
- `question`: what the adviser has to decide.

## 3. Check, then keep

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/tax-figures.mjs" 2026
node "${CLAUDE_PLUGIN_ROOT}/scripts/tax-figures.mjs" 2026 --workpaper --by "<who prepares it>"
```

| Result | Meaning | Do |
|---|---|---|
| 0 | each figure has its origin | run the second line; it prints the path of the workpaper |
| 1 | an account is not there or is named twice, a file changed after the close, or a rate is missing that the table has | correct the row, or close the period again |
| 2 | no close file, no figures, an empty rate with no table, an amount in another currency, or an account that the closing entries of the year emptied | ask the question it prints. For an emptied account, ask for the balance before those entries, with its document |

Where no tax pack covers a country in your registers, the workpaper says of each source of a rate that no professional has read it, and in a wave
`uncovered-papers-check.mjs --wave <wave>` answers 1 until the person has said, with `emberdoor decide`, that a professional will read the paper.

The workpaper asks for the review of a professional and names nobody: the person who reviews it writes their own name.

## 4. A workpaper that is there already

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/tax-workpaper-check.mjs" .emberdoor/workpapers/tax-figures-2026.json
```

It says whether the figures rest on the balance that was closed, whether a rate is empty, and whether a sentence says what only a
professional may say. Run it again before the person sends the workpaper: the books may have moved.

## Done when

- [ ] Both scripts answered 0 in this session, or what stopped them is stated.
- [ ] The list of figures came from the adviser or from last year.
- [ ] No sentence says how much tax there is, or that a cost may be deducted.
