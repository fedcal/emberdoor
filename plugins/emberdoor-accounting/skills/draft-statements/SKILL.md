---
name: draft-statements
description: Prepare a draft balance sheet and profit and loss for the accountant from a closed period, where every line names its accounts and adds up to the trial balance. Use when someone asks "what do we send to the accountant", "how did the year go on one page", or needs a draft before the accountant's own work. Stops when the period has no close file. Every sum is checked by a tested script, never by the model.
user-invocable: true
argument-hint: "<period, for example 2026-01>"
model: opus
effort: high
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
metadata:
  emberdoor.vertical: accounting
  emberdoor.io: "close file + trial-balance + statement-lines registers -> workpaper.v1"
license: Apache-2.0
---

# Draft the statements

**A draft for your accountant, not financial statements.** You choose no layout, apply no accounting framework and give no opinion on
the figures. Never add, subtract or round an amount yourself.

**First: is this work agreed?** Run the check `engagement ready accounting` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## 1. Is the period closed?

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/close-file-check.mjs" 2026-01
```

Anything but 0: stop. 2: there is no close file; `/emberdoor-accounting:close-period` comes first. 1: something changed after the close, so
the period has to be checked and its close file made again. Never draft from the journal in the meantime.

The registers hold balances and names. Before the first row is written, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/ignore-lines.mjs"`, then
the `git check-ignore` line it prints. If a path does not come back, say so and offer the lines.

## 2. The layout

Ask for last year's statements, or the layout the accountant uses. With neither, ask the accountant: a layout from memory may be the one
of another country or of a larger company. Write one row of `statement-lines` for each line
(`emberdoor.mjs register show statement-lines`), with the codes of its accounts. An account that fits no line is a question.

## 3. Check, then keep

Ask which difference between a line and its accounts the person accepts, and keep it as `accounting.tolerances.statements`.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/statements-tie-check.mjs" 2026-01
node "${CLAUDE_PLUGIN_ROOT}/scripts/statements-tie-check.mjs" 2026-01 --workpaper --by "<who prepares it>"
```

1: an account is on no line or on two, or a line does not add up. Correct the row, never the trial balance. The second command writes the
draft with its notice, and only after both the sums and the close file answer 0.

## 4. Hand over

Give the path of the draft, the choices in `accounting-policies` that move its figures, and the questions for the accountant. Say
what a draft leaves out: closing adjustments, the tax charge, the notes. The person sends it.

## Done when

- [ ] `close-file-check.mjs` and `statements-tie-check.mjs` answered 0 in this session, or what stopped them is stated.
- [ ] The layout has a source: last year's statements or the accountant.
- [ ] Nothing calls the draft final, correct or audited.
