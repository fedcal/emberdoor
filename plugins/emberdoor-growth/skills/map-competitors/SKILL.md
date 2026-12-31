---
name: map-competitors
description: Compare a product with its competitors under rules fixed before anyone is scored, with a cited source in every cell, the product itself under the same rubric, the white space and the bias controls applied. Use when a team asks how it compares, before a comparison page, a deck or a positioning decision. Not for choosing what to claim (position-project), for researching a domain, or for watching the pages already recorded (competitor-watch in position-project).
user-invocable: true
argument-hint: "[register file]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: growth
  emberdoor.io: "rubric + cited public evidence -> marketing/competitors.json -> landscape report -> positioning-strategist"
license: Apache-2.0
---

# Map competitors

A comparison made with competitors chosen by convenience and scored by taste convinces only its author. The
order below is the control: what is compared and how is written before the first score.

## The five steps

1. **Fix the rules.** Ask the person for the inclusion rule, the dimensions, their weights and the tiers. Write them
   in the register as `rubric.inclusion`, `rubric.tiers` and `rubric.history` (`at`, `weights`) before any score.
   Suggest nothing as decided. A later change of weights is a new entry of `history`, never an edit of the old one.
2. **Score from public evidence.** One entry of `scores` for each product and dimension, with `scoredOn` and the
   addresses read in `evidence`. No address, no support: leave the cell to show as `unsupported`.
3. **Score your own product** under the same dimensions, named in `own`.
4. **Report the white space.** Ask from which score a dimension counts as served and write it as `rubric.covered`.
5. **List the bias controls** and what they do not control.

Then run the reader and give the person its report:

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/map-competitors/scripts/read-register.mjs" --register marketing/competitors.json
```

Exit 0 every cell is supported, 1 there is something to correct, 2 the register could not be read.

## The register

`marketing/competitors.json` is owned by marketing: each claim about a competitor carries its source, the day it was
read, an evidence grade and an expiry, and an expired row backs no published claim. With `emberdoor-marketing`
installed, `competitor-lint.mjs` checks it and its copy gate asks before an expired row is published. Without it,
this skill writes and reads the same file.

## Hand-off

`positioning-strategist` takes the report: the white space is a lead to test, not a position.
