---
title: Inventory an existing repository
description: Record every file of a repository you already have, its modules and entry points, and the names of its environment variables, and keep files that may hold values off the reading list.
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
every untracked path git does not ignore, has one entry. So has each ignored file whose name says it is an
environment file, such as `.env`, `.env-prod`, `app.env.old`, `.envrc` or `env.txt`. An entry is `scanned`, or
`skipped` with its reason. Other ignored paths are a separate list, with one line for a whole folder. Links and
submodules are listed and not followed. With git, so are the repositories inside this one.

| Exit | Meaning |
|---|---|
| 0 | Every file was read, or was left closed on purpose, with its reason |
| 2 | The inventory is not complete, and each cause is named; or it could not be made |

The inventory is not complete when a file or a folder could not be opened, a file is larger than 1,000,000
bytes, a file name cannot be used, or one file holds more names than the limit of 5,000. The rest is still
written, and every view starts with "Not complete". To read larger files, raise
[`inventory.maxFileBytes`](/en/reference/configuration/). The build stops after 300 seconds and writes nothing.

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

## What happens to files that may hold values

The command does not look for values to hide. It asks whether a file is known to be safe, and only then stores
its hash and size and lets it on the reading list. A file is safe when all of this is true:

- it is a known kind of code or document. Data files, compose files, CI files and unknown kinds are not;
- nothing in its name or folder recalls an environment, credentials or settings, such as `config`, `secrets`,
  `token` or `production`;
- it is text, it has no second name on the disk, and the reader understood every line that declares a variable;
- it gives no value to a name that reads as a credential, such as `password` or `api_key`, has no default
  beside the read of a variable, and holds nothing with the shape of a known credential.

Any other file is listed by path only, as "not read, may hold values", with the reason. The inventory keeps no
hash, no size and no text of it. An environment file is always listed this way, whatever is in it.

"Not read" means that no model is told to read it. The command itself does open such files on your computer, to
find the names of variables. It stores, prints and logs no more than those names, their lines, and whether a
value is there. Files with the name of a credential store, such as `id_rsa`, `.npmrc` or `.pgpass`, are not opened.

A name is kept only from a line the reader understands. Any other line gives its number and nothing else, and
the file is marked as partly understood.

These rules have limits:

- A piece of a value that is written exactly like a declaration, for example in a key pasted without quotes over
  several lines, can still be taken for a name.
- A value in ordinary code or prose, under a name that does not recall a credential, is not recognised. That file
  gets a hash and can be on the reading list.
- The rule prefers to leave a file out. A page that only explains a token can be left out too.
- File names, package names and script names are printed as they are.

## Make a reading list

A model cannot read a whole repository in one go. Give a budget in estimated tokens:

```bash
emberdoor inventory build --budget 60000
```

The list takes instructions for agents first, then the README, decision records, contribution rules,
manifests, entry points, and the rest. It stops at the budget, and names every file it leaves out with
the reason. Only files known to be safe can be on it.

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
| 2 | There is no usable inventory, or it is not complete |

A safe file is compared by its content. Any other file is compared by two times the file system keeps: when it
was last modified and when its record last changed. Saving it, copying it or changing its permissions counts as
a change, even with the same content. A program that sets the clock back can hide a change. A submodule is
compared by its commit. A change inside another repository in this one is not seen.

## What it does not do

- Existing documents are listed and not converted.
- Public interfaces are not measured for any language. Test, build and run commands are read from
  `package.json` only; for other stacks the inventory says `not measured`.
- Reads of a variable are found by matching text, so a mention in a comment counts, and a name made while
  the program runs is listed as a dynamic read. When there is one, both mismatch lists are marked as
  possibly incomplete.
- A default written in the code, such as `process.env.PORT || 3000`, counts as a value. The file that
  holds it stays off the reading list, even when it is an entry point.
- After a line it does not understand, the reader of `.env` files takes no name until a blank line or a comment;
  after a quote that does not close, it takes nothing more from the file. Both mismatch lists then say so.
- With no git, a project of more than 5,000 files or 10,000 folders gives exit 2 and no inventory. A repository
  inside the project is then read like any other folder.
- A disk mounted inside the project is read like any other folder.
- Environment files inside `node_modules` are not listed when git ignores them. Those inside a submodule are not listed.
- The reading list is a list. No agent reads it for you yet, and a reading pass cannot be continued later.
- The rule about values binds this command. An agent can still open a `.env` file with its own tools.
- It has not been run on Windows.
