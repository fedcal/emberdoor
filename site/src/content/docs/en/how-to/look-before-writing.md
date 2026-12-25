---
title: Look before writing new code
description: Find what already does the job in your repository, find copies whose names were changed, and decide whether to share them.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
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

## Decide

Share the copies only when all of this is true:

1. They change for the same reason.
2. They are used in three places, or they are one decision that must never differ, such as a tax rule.
3. The shared thing has a name in the words of your domain.

Otherwise leave them apart, and write down what would change your mind. The skill advises and does not block.

## What it does not do

- It compares words and shapes. Two functions that do the same thing in different ways are found only if
  their names or comments say so.
- How often it finds what you need on real projects has not been measured.
