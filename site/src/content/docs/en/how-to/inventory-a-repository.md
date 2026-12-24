---
title: Inventory an existing repository
description: Record every file of a repository you already have, its modules and entry points, and the names of its environment variables, without copying a value.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Use this page when you bring Emberdoor into a repository that already exists. You need Node.js 22 or later
and a project where `emberdoor init` has run. The command makes no network request, calls no model and runs
nothing it reads.

The examples write `emberdoor`; see the [CLI reference](/en/reference/cli/) for the full command.

## Build the inventory

```bash
emberdoor inventory build
```

It writes `.emberdoor/inventory/inventory.json`, in a folder that git ignores. Every path git tracks, and
every untracked path git does not ignore, has one entry. So has each ignored environment file, such as
`.env`. An entry is `scanned`, or `skipped` with its reason. Other ignored paths are a separate list, with
one line for a whole folder. Links, submodules and repositories inside this one are listed and not followed.

| Exit | Meaning |
|---|---|
| 0 | Every file is accounted for |
| 2 | A file could not be read, and is named; or the inventory could not be made |

With no git the command walks the folders, and says that it does not know what git ignores.

## See what it found

```bash
emberdoor inventory show modules
emberdoor inventory show env
emberdoor inventory show files
```

- `modules` lists each folder with a manifest of a known stack, its entry points, its test, build and run
  scripts and its test files. Each fact has a file and a line, and says whether a file declares it or a
  name matched.
- `env` lists the names of environment variables: which files declare each one, whether a value is present,
  and each line that reads it. Then it lists names read and not declared, and names declared and not read.
- `files` and `ignored` list the entries and the ignored paths. Add `--json` to any view.

A value never appears: not in the output, not in the inventory, not in an error. For a file that holds
one, the inventory also stores no size and no hash.

## Make a reading list

A model cannot read a whole repository in one go. Give a budget in estimated tokens:

```bash
emberdoor inventory build --budget 60000
```

The list takes instructions for agents first, then the README, decision records, contribution rules,
manifests, entry points, and the rest. It stops at the budget, and names every file it leaves out with
the reason. A file that holds a value or looks like it holds a credential is never on the list.

There is no default budget. Without one, the command prints an estimate and makes no list. To keep a
budget, set [`inventory.readingBudget`](/en/reference/configuration/) in `.emberdoor/config.json`.

## Check that it is still true

```bash
emberdoor inventory status
```

| Exit | Meaning |
|---|---|
| 0 | No file changed since the build |
| 1 | A file was changed, added or removed, and is named |
| 2 | There is no usable inventory, or it is incomplete |

A file that holds a value is compared by its modification time only, so saving it unchanged counts as a
change.

## What it does not do

- Existing documents are listed and not converted.
- Public interfaces are not measured for any language. Test, build and run commands are read from
  `package.json` only; for other stacks the inventory says `not measured`.
- Reads of a variable are found by matching text, so a mention in a comment counts, and a name made while
  the program runs is listed as a dynamic read. When there is one, both mismatch lists are marked as
  possibly incomplete.
- A default written in the code, such as `process.env.PORT || 3000`, counts as a value. The file that
  holds it stays off the reading list, even when it is an entry point.
- With no git, a project of more than 5,000 files gives exit 2 and no inventory.
- Environment files inside `node_modules` or inside another repository are not listed.
- The reading list is a list. No agent reads it for you yet, and a reading pass cannot be continued later.
- The rule about values binds this command. An agent can still open a `.env` file with its own tools.
- It has not been run on Windows.
