---
title: Check a document before sending it
description: Find the comments, tracked changes, hidden sheets, speaker notes, names and other content a Word, Excel or PowerPoint file would show its recipient.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Use this page before a Word, Excel or PowerPoint file leaves your computer. The command reads the file
and lists what the recipient would find that you may not have meant to send. It does not change the file,
starts no other program and opens no connection.

It is tested on generated files only. It has not yet been tested on files saved by Microsoft Word, Excel
or PowerPoint.

Prerequisites: the `foundry-core` plugin and Node.js 22 or later.

## Run it

```bash
foundry document check offer.docx
```

| Exit | Meaning |
|---|---|
| `0` | Nothing was found in the classes looked at. The result is **review**: you still have to read the file |
| `1` | Something was found. Each line names the class, the part of the file and the position |
| `2` | The file could not be checked. It does not mean that the file is clean |

Exit `2` covers, among others: a PDF, the old `.doc`, `.xls` and `.ppt` formats, a file locked with a
password, a truncated or damaged archive, a part larger than the limit (16 MiB for a part that is read
as XML) and a compression method the reader does not know.

## What it looks for

| Class | Name for `--allow` | Formats |
|---|---|---|
| Author, last editor, company, manager, names on comments | `author` | all |
| Custom properties | `custom-properties` | all |
| Comments | `comments` | all |
| Links to a file, or to a computer or private network | `local-links` | all |
| Macros | `macros` | all |
| Leftover placeholders from a list | `placeholders` | all |
| Tracked changes | `tracked-changes` | Word |
| Text formatted as hidden | `hidden-text` | Word |
| Hidden and very hidden sheets | `hidden-sheets` | Excel |
| Hidden rows and columns | `hidden-rows-columns` | Excel |
| Speaker notes | `speaker-notes` | PowerPoint |
| Hidden slides | `hidden-slides` | PowerPoint |

## What it does not look at

White text on white, text inside pictures, data inside embedded objects (such as the workbook behind a
chart), picture metadata and anything covered by another shape. In Word, text hidden by a table style is
not detected either.

## Adjust a run

- `--allow tracked-changes` keeps a class in the output without failing the run, for a contract revision
  for example. Give several classes separated by commas.
- `--allow-name "Your Company"` accepts a name as author or company. Repeat it for more names.
- `--placeholder "[client]"` adds a placeholder. `--placeholders list.txt` replaces the whole list, one
  per line. The list is `TODO`, `TBD`, `FIXME`, `XXXX`, `Lorem ipsum`, `[insert`, `<insert` and `{{`.
- `--show` prints names, addresses and text. Without it they are replaced by their length, so that the
  output can be pasted in a log.
- `--record` keeps the outcome as a `check-result.v1` file under `.foundry/blackboard/checks/`. It records
  the arguments of the run, including allowed classes and names, and never the text found.
