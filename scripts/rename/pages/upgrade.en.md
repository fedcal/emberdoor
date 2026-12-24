---
title: If you used the earlier name
description: Foundry is now Emberdoor. What to run once, what keeps working as it is, and how to carry your permission rules over.
sidebar:
  order: 7
last_reviewed: "2026-12-24"
---

Emberdoor is the new name of Foundry, from release 0.3.5. It is the same project, with the same
maintainer, licence and history. If you never used it under the earlier name, you do not need this
page.

## Run this once

In your shell:

```bash
claude plugin marketplace update foundry
```

Then restart Claude Code. Your installed plugins come back under their new names, for example
`emberdoor-core` in place of `foundry-core`, and keep their saved data. Measured on Claude Code
2.1.358 with a marketplace added from a folder.

- The marketplace stays registered on your computer as `foundry`. That is expected: Claude Code
  keeps the name it was added under.
- Do not remove the marketplace to add it again: that deletes the data your plugins saved.
- `claude plugin install emberdoor-dev@emberdoor` fails with a clear message if you skip the update
  above.

A new computer starts from the new address:

```bash
claude plugin marketplace add fedcal/emberdoor
claude plugin install emberdoor-core@emberdoor
```

## What keeps working

| Yours today | After the update |
|---|---|
| A project with a `.foundry/` folder | Works as before, in that folder. Nothing is moved or copied |
| The `foundry` command at its path in a checkout, and the `FOUNDRY_*` variables | Work until 0.5.0, beside `emberdoor` and `EMBERDOOR_*` |
| `deny` and `ask` rules on the earlier tool names | The plugin goes on applying them to its own tools |
| `allow` rules on the earlier tool names | Claude Code may ask you again, until you carry them over |

A new project gets an `.emberdoor/` folder. Do not rename the folder of an existing one by hand:
a colleague or a CI job still on an earlier release looks for `.foundry/` only, and would lose every
gate without a message. If a project ends up with both, both are read, the stricter value of each
setting applies, and an override counts only when both have it.

## Carry your permission rules over

First look at what would change. This writes nothing:

```bash
emberdoor migrate
```

`emberdoor` stands for `node /path/to/plugins/emberdoor-core/bin/emberdoor.mjs`. Then, in your own
terminal and not inside a Claude Code session:

```bash
emberdoor migrate --apply
```

- Each `deny`, `ask` and `allow` rule on one of our tools, skills, agents or commands gets one equal
  rule under the new name, in the same settings file. It is never wider, and the old rule stays.
- It covers your own settings and the project's. Settings managed by your organisation are only
  listed: send the list to whoever manages them.
- Rules that hold a path, such as `Edit(.foundry/**)`, are listed and left as they are.
- Inside a Claude Code session the command never adds an `allow` rule: only you do.

Rules delivered by a management server, a device profile or the command line cannot be read by a
plugin, so nothing lists them. If you use them, add the new names yourself.

## If you installed from a checkout

An install made with `scripts/install.mjs --mode local` points at files in your checkout. Update the
checkout, then run `emberdoor migrate --apply` in each project, or run the installer again. Entries
that are not ours are left alone.

## Links

The repository is [fedcal/emberdoor](https://github.com/fedcal/emberdoor); GitHub sends the earlier
address there. This site is at `emberdoor.federicocalo.dev`; links to the earlier site do not
redirect.
