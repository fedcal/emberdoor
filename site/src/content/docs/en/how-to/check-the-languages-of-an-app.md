---
title: Check the languages of an app
description: Find the keys a translation lacks, the placeholders it changed and the plural forms its language needs, in JSON and ARB files.
sidebar:
  order: 30
last_reviewed: "2026-12-31"
---

Use this page before you release an app or a site in more than one language. The command compares each language with the
one you write in. It changes nothing, uses no network and no model, and prints keys, never the text.

Prerequisites: the `emberdoor-core` plugin and Node.js 22 or later.

## Run it

```bash
emberdoor locales check src/locales --source en
```

| Exit | Meaning |
|---|---|
| `0` | Every language matches the source in what is listed below |
| `1` | They differ. Each line names the file and the key |
| `2` | Something could not be measured: a file that cannot be read or is in a format the command does not read, a language that is not there, or nothing to compare. Differences found elsewhere are still printed |

It finds the languages by name: `en.json` and `it.json`, `app_en.arb` and `app_it.arb`, or a folder for each language, as in
`en/common.json`. `--target it,fr` checks only those, and says so when one is missing. Files that do not look like a
language are listed as left out.

## What it looks for

| Difference | Example |
|---|---|
| A key the language lacks, or a whole file | `it.json: cart.empty is missing` |
| A key that is only in the translation | `it.json: old.title is not in the source` |
| A placeholder lost or renamed: `{name}`, `{{name}}`, `%s`, `%(name)s` | `it.json: files does not have the placeholder {count}` |
| A plural form the language needs, written as `item_few` or inside an ICU message | `pl.json: item_many is missing` |
| Text that is not in the Unicode form you chose | `it.json: city is not in NFC` |

The plural forms are those of the CLDR data inside your Node.js, whose version is printed.

The same letter can be stored in two ways that look alike and do not compare as equal. Emberdoor has no preferred form, so
this is checked only when you choose one: `--form NFC`, `NFD`, `NFKC` or `NFKD`.

A folder of pages, such as Markdown, is compared by file name only.

## What it does not do

- **It does not judge a translation.** A key that is present counts, also when its text is empty, wrong or still the
  source text.
- **It reads JSON and ARB.** PO, YAML, XLIFF and other formats are named and give exit `2`.
- **It does not look in your code** for text that was never made into a key.

`--record` keeps the result as a `check-result.v1` for a report or a gate.
