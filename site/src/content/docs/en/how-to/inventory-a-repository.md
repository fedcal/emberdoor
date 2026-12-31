---
title: Inventory an existing repository
description: Record the files, modules, entry points and environment variable names of an existing repository, and list what an agent should read first.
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

The inventory is not complete when a file or a folder could not be opened, a file is larger than 4,000,000
bytes, a file name cannot be used, or one file holds more names than the limit of 5,000. The rest is still
written, and every view starts with "Not complete", or with "Partial" and how many files were left out when a limit
is the cause. The figures count the files that were read. To read larger files, raise
[`inventory.maxFileBytes`](/en/reference/configuration/). The build stops after 300 seconds and writes nothing.

On a very large repository, [`inventory.maxFiles`](/en/reference/configuration/) limits how many files are opened. The
inventory is then **partial** too: it ends with exit 2 and lists every file it left out. To see what a build costs on your
computer, run `emberdoor bench inventory --files 1000,10000`. It makes repositories of those sizes in a temporary folder
and prints the time, the peak memory and the size of the inventory. Their files are small, so a real project of the same
size can cost more.

Pictures, sound, video, fonts and archives are out of scope. They are named at any size, and they do not make the
inventory not complete. A file counts as one of them when its name and its first bytes agree. What is inside an
archive is not looked at. Any other file over the limit, a large PDF for example, gives exit 2.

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

## What it keeps of a file

The inventory keeps paths, facts such as entry points, and names of variables with their lines. It keeps no text
of a file, and it makes no hash of its own:

- a file that can be on the reading list, and is the same as in the last commit, has the id git already gave it;
- a file that cannot be on the list has no id, no size and no token estimate, whether git tracks it or not. That
  id is a hash of the contents, and a short password can be found again from it. Environment files, files with a
  name on the fixed list below and files in which the secret scanner finds something are in this group;
- a tracked file that differs from the last commit is marked `changed` or `staged`, with no id. When it can be on
  the reading list it still has a token estimate, which tells its size roughly;
- with no git, no file has an id, a size or a token estimate.

To find the names of variables, the command opens files on your computer, `.env` files included. It stores, prints
and logs the names, their lines and whether a value is there, not the value. Files whose name is on the
fixed list of credential files, such as `id_rsa`, `.npmrc` or `.pgpass`, are not opened.

A name is kept only from a line the reader understands. Any other line gives its number and nothing else, and the
file is marked as partly understood. This has a limit: a piece of a value that is written exactly like a
declaration, for example in a key pasted without quotes over several lines, can still be taken for a name. File
names, package names and script names are printed as they are.

## Make a reading list

A model cannot read a whole repository in one go. Give a budget in estimated tokens:

```bash
emberdoor inventory build --budget 60000
```

The list takes instructions for agents first, then the README, decision records, contribution rules,
manifests, entry points, and the rest. It stops at the budget. `emberdoor inventory show reading`
names every file that is not on it, with the reason, the skipped files included.

Only files that git tracks can be on the list, so with no git there is no list. Three kinds of tracked files are
left out because of what they may hold:

- environment files, such as `.env` or `.env.example`;
- files whose name is on a fixed list of names of credential files;
- files in which the secret scanner of [`emberdoor scan`](/en/how-to/scan-agent-surface/) finds something.

The fixed list of names holds files such as `id_rsa`, `.npmrc`, `.pgpass`, `.docker/config.json` and `auth.json`, and
data files with the word `credentials`, `secret` or `password` in their name, such as `credentials.prod.json` or
`secret.yml`. Any other name is not recognised. Source files, such as `credentials.ts`, stay on the reading list.

Files that are not text, and files larger than the limit, cannot be read and are left out too.

**A password written inside a tracked source file is not recognised when the scanner does not know its form.**
Examples are `DB_PASSWORD ?= …` in a makefile, a default of a command-line option, or a sentence in a README. Such
a file can be on the list, and any agent that opens it reads the password. The list is an order of reading, not a
check for secrets. Keep passwords out of the files git tracks.

There is no default budget. Without one, the command prints an estimate and makes no list. To keep a
budget, set [`inventory.readingBudget`](/en/reference/configuration/) in `.emberdoor/config.json`.

## Check that it is still true

```bash
emberdoor inventory status
```

| Exit | Meaning |
|---|---|
| 0 | No file that git can compare has changed since the build |
| 1 | A file was changed, added or removed, and is named. What could not be read is named too |
| 2 | No change was found, and there is no git repository, or no usable inventory, or it is not complete |

The comparison uses git. A file with no id, because it is not committed as it is or because it cannot be on the
reading list, is not compared in full: a change inside it can go unseen. With exit 0, `status` gives their number
and names the first 20; `emberdoor inventory status --all` names them all. An `.env` is one of them, ignored or not.

With no git, freshness is not measured. `status` names the paths that came and went and exits 1, or exits 2 when there
are none.

A file or a folder that could not be read, at the build or now, is not a change: it is named as not measured, and alone
it gives exit 2. When git was there only at the build or only now, or the inventory was built with other scan rules,
`status` still prints the paths that differ and exits 2, because a difference may not be a change of the file.

A submodule is compared by the commit git has recorded for it, once that is part of the last commit of this
repository. One that moved to another commit, and is not staged, is not seen as changed. A change inside
another repository in this one is not seen. Some changes git knows are not seen either: a file made executable on
disk, and new content staged for a file that is not on disk.

Emberdoor does not start the filters of a project. A file that a filter or a line-end rule converts can be called
changed after it was only touched, and a change in a part that a filter removes can go unseen. A file that is not
read, such as `id_rsa` or one that is too large, can also be called changed after it was only touched.

## Check the facts that came from it

```bash
emberdoor inventory facts
```

When `emberdoor-init` starts the project memory from the code, each fact has `source: code` and names the file it was
read from, such as `src/server.js:12`. This command compares those names with the inventory.

| Exit | Meaning |
|---|---|
| 0 | Every active fact read from the code names a file of the inventory that was read, and a line the file has |
| 1 | A fact does not. Its id is printed with the reason, and never its text |
| 2 | There is no usable inventory, or no such fact, or a named file could not be read |

It proves that the file and the line exist. Whether the line says what the fact says is for a person to read.

## What it does not do

- Existing documents are listed and not converted.
- Public interfaces are not measured for any language. Test, build and run commands are read from
  `package.json` only; for other stacks the inventory says `not measured`.
- Reads of a variable are found by matching text, so a mention in a comment counts, and a name made while
  the program runs is listed as a dynamic read. When there is one, both mismatch lists are marked as
  possibly incomplete.
- After a line it does not understand, the reader of `.env` files takes no name until a blank line or a comment;
  after a quote that does not close, it takes nothing more from the file. Both mismatch lists then say so.
- With no git, a project of more than 5,000 files or 10,000 folders gives exit 2 and no inventory. A repository
  inside the project is then read like any other folder.
- A disk mounted inside the project is read like any other folder.
- Environment files inside `node_modules` are not listed when git ignores them. Those inside a submodule are not listed.
- The reading list is a list. No agent reads it for you yet, and a reading pass cannot be continued later.
- The rule about values binds this command. An agent can still open a `.env` file with its own tools.
- It has not been run on Windows.
