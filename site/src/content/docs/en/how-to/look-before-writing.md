---
title: Look before writing new code
description: Find what already does the job in your repository, find copies whose names were changed, and refactor instead of copying.
sidebar:
  order: 4
last_reviewed: "2026-12-31"
---

Use this page before writing a helper, a component or a design token, and when the same logic seems to
exist twice.

Prerequisites: the `emberdoor-dev` plugin, and Node.js 22 or later. Nothing is installed and nothing is
sent over the network.

## Ask what exists

```text title="Claude Code prompt"
/emberdoor-dev:find-existing-code format a date for display
```

The skill runs a search over the repository and opens the best candidates. The search prints this:

```text
2 possible matches for: format, date
  src/ui/labels.js:2  prettyDay(value)
      its name appears 3 more times, in 1 files; "pretty" in its name (for "format"); "day" in its name (for "date")
  src/orders.js:2  row(o)
      its name appears 0 more times, in 0 files; "pretty" in its body (for "format"); "day" in its body (for "date")
Reuse before writing: call it, extend it, or extract the part that both need, in the same task when it is in its scope.
Read 3 files (3 .js).
Looked at 3 functions, types, named values and design tokens.
```

A candidate is a place to read, not a proof. Two or three words work better than a sentence.

The search reads JavaScript, TypeScript, Python, Go, Java, Kotlin, C#, Rust, PHP, CSS and SCSS. When it
could not read everything it exits with 2 and says where to look by hand:

- `NOT SEARCHED` names files nobody read: another language, a file over 1 MB, one that may not be opened,
  or another repository inside this one. `--exclude` leaves them out on purpose.
- `NOT READ` names lines where your words stand in code whose form the search does not recognise.

`Left out` counts what was passed over on purpose. JSON files and MDX pages without code are among it: if your
project keeps its design tokens in JSON, open those files yourself.

## Find copies

```text title="Claude Code prompt"
/emberdoor-dev:find-existing-code --copies
```

It reports stretches of 80 tokens or more, about eight lines, that are the same, also when names or values
were changed. Style sheets match only when the rules are the very same. Generated, vendored and fixture
files are left out and counted.

## Refactor, or say why not

From the second copy on, the skill proposes a refactor. It names the place, and one of three ways:

- **Call** what exists.
- **Extend** it, when all its callers would accept the change.
- **Extract** the part that is the same, and call it from both places. Give it a name in the words of your domain.

What it does depends on where the copy is:

| The copy | What happens |
|---|---|
| in the code you are writing, or in code your task touches | refactored in that task |
| elsewhere, or too big for the task | listed as a follow-up, with its places. It is not rewritten unasked |

Nothing is blocked.

There is one exception. Two pieces that look alike but change for different reasons are not a duplicate. An example is an
address check that a carrier decides and one that the tax office decides. They stay apart, and the reason is written down.

## Leave a note, and check it

Put the answers in your pull request:

```text title="note.md"
Looked for: format date; round a total
Found: src/ui/labels.js:2 prettyDay, not used: always Italian, this page follows the reader's language
Found: src/orders.js:9 roundTotal, refactored: both now call roundMoney in src/money.js
Found: src/old/table.js:4 sortRows, not used: outside this task; follow-up: issue #412
```

Ask Claude Code to check it with `check-reuse-note.mjs`. The check compares the note with your change. It reports a candidate
that the note leaves out, an answer with no reason, and a refactor that was put off with no follow-up.

It stops nothing by itself. To make it stop a merge, run it in your own CI: it exits with 1 when it finds something.

## What it does not do

- It compares words and shapes. Two functions that do the same thing in different ways are found only if
  their names or comments say so.
- How often it finds what you need on real projects has not been measured.
