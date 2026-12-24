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

Then restart Claude Code. The plugins you had enabled come back under their new names, for example
`emberdoor-core` in place of `foundry-core`. A plugin that was installed but disabled stays listed
under its old name and old version: install it under the new name if you want it. Measured on
2026-12-24 with Claude Code 2.1.358 and a marketplace added as a repository.

- Do not remove the marketplace to add it again: that deletes the data your plugins saved.

A new computer starts from the new address:

```bash
claude plugin marketplace add fedcal/emberdoor
claude plugin install emberdoor-core@emberdoor
```

## Type `@foundry`, not `@emberdoor`

The marketplace stays registered on your computer as `foundry`, because Claude Code keeps the name it
was added under. Every command that names the marketplace takes that name:

```bash
claude plugin marketplace update foundry
claude plugin update emberdoor-core@foundry
claude plugin install emberdoor-research@foundry
```

Wherever this site writes `@emberdoor` or `marketplace update emberdoor`, type `foundry` instead. With
`emberdoor`, Claude Code answers that the marketplace or the plugin is not found.

## What keeps working

| Yours today | After the update |
|---|---|
| A project with a `.foundry/` folder | Works as before, in that folder. Nothing is moved or copied |
| The `foundry` command at its path in a checkout, and the `FOUNDRY_*` variables | Work until 0.5.0, beside `emberdoor` and `EMBERDOOR_*` |
| `deny` and `ask` rules on the earlier tool names | The plugin goes on applying them to its own tools |
| `allow` rules on the earlier tool names | Claude Code may ask you again, until you carry them over |
| Our tools under their earlier names, in a local install | Treated as tools that act outside your computer, so they ask, until you run `emberdoor migrate --apply` |

When a variable or a profile setting is present under both names, the new name counts. Two variables
have no earlier name any more: `FOUNDRY_WAVE` is now `EMBERDOOR_WAVE`, and `FOUNDRY_BENCH_SCRATCH` is
now `EMBERDOOR_BENCH_SCRATCH`. No gate reads them.

A new project gets an `.emberdoor/` folder, and an earlier release does not see it: everybody who
works on that project needs 0.3.5 or later, or runs without gates and without a message.

Do not rename the folder of an existing project by hand:
a colleague or a CI job still on an earlier release looks for `.foundry/` only, and would lose every
gate without a message. If a project ends up with both, both are read, the stricter value of each
setting applies, and an override counts only when both have it.

## Carry your permission rules over

First look at what would change. This writes nothing:

```bash
emberdoor migrate
```

`emberdoor` stands for
`node ~/.claude/plugins/marketplaces/foundry/plugins/emberdoor-core/bin/emberdoor.mjs`, the copy Claude Code
keeps of the marketplace (in a checkout: `node plugins/emberdoor-core/bin/emberdoor.mjs`). Then:

```bash
emberdoor migrate --apply
```

- Each `deny` and `ask` rule on one of our tools, skills, agents or commands gets one equal rule under
  the new name, in the same settings file. The old rule stays.
- `allow` rules are never written. The command prints yours under the new name, ready to paste:
  nothing is allowed until you add it yourself.
- What you have to change by hand comes first, with its file and line: `deny` and `ask` rules that
  cannot be translated, such as `Edit(.foundry/**)` or `Bash(found*)`; rules in the settings of
  folders inside the project; hooks and agents of yours that name one of our tools. Until you add the
  same under the new name, they do not apply to it.
- Only what our plugins provide counts. A server of your own called `foundry` is left alone, with its
  rules.
- It covers your own settings and the project's. Settings managed by your organisation are only
  listed: send the list to whoever manages them.
- An `allow` rule in your own settings holds in every project. Before you paste one there, run the
  command in the others too, so that their `deny` rules are carried over.
- A list that refuses our server by name, such as `disabledMcpjsonServers`, gets the new name in the
  same file. While such a list is in a file the command does not write, or a settings file cannot be
  read, the server keeps its earlier name and the command says why.
- The memory of our agents is never copied. The command lists each folder with its new name. To keep
  what an agent remembers, first write for the new name every rule, hook or sandbox entry you have on
  the old folder, then copy the folder and leave the original for earlier releases.
- Each file it changes is replaced whole. The command prints where it keeps the former content, a
  place that git does not show. It may hold the same secrets: delete it when you no longer need it.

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
