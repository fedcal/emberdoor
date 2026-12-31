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

Prerequisites: the `emberdoor-core` plugin and Node.js 22 or later.

## Run it

```bash
emberdoor document check offer.docx
```

| Exit | Meaning |
|---|---|
| `0` | Nothing was found in the classes looked at, in the parts listed below as read. The result is **review**: you still have to read the file |
| `1` | Something was found. Each line names the class, the part of the file and the position. It stays `1` when an embedded file was also left unchecked, and the result line says both |
| `2` | The file, or a file embedded in it, could not be checked. It does not mean that the file is clean |

Exit `2` covers: a PDF, the old `.doc`, `.xls` and `.ppt` formats, `.xlsb`, a file locked with a password;
a truncated or damaged archive; bytes in the archive that its list of contents does not account for,
including an archive comment; a part of a kind the command does not know; a document that imports another
file into its text; a part that is referred to and missing; a part that is not well-formed XML or declares
an encoding it is not in; a compression method the reader does not know; a file above the limits (16 MiB
for one XML part, one million XML elements in all); a placeholder list that is empty or cannot be read; and
a run stopped after 60 seconds.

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

`--allow` takes one more name, `embedded-files`: see the next section.

## What it does not look at

- White text on white, text inside pictures and anything covered by another shape.
- Data inside embedded objects, such as the workbook behind a chart. The output names
  each embedded file as not checked. With nothing found in the rest the check exits `2`; with something
  found it exits `1` and says both.
  Check each embedded file alone, then accept them with `--allow embedded-files`.
- Picture metadata, including images written as SVG.
- VML drawings, the older kind of shape, and the data other programs keep as custom XML.
- Values that charts and pivot tables keep a copy of.
- In Word, text hidden by a table style, or hidden text where a character style turns hiding off again.
- XML comments inside the parts, and the comments and extra fields that the ZIP archive keeps for each entry.

A 3D model inserted in a document is a part the command does not know, so the check exits `2`.

Files exported from Google Sheets and Slides hold a binary part, `xl/metadata` or `ppt/metadata`. It is
not opened: the output names it as not looked at, and the exit code follows the rest of the file.

A link to the file is followed: the file that it points to is checked.

## Adjust a run

- `--allow tracked-changes` keeps a class in the output without failing the run, for a contract revision
  for example. Give several classes separated by commas.
- `--allow-name "Your Company"` accepts a name as author or company. Repeat it for more names.
- `--placeholder "[client]"` adds a placeholder. `--placeholders list.txt` replaces the whole list, one
  per line, in UTF-8 or UTF-16. The list is `TODO`, `TBD`, `FIXME`, `XXX` (or more), `Lorem ipsum`, `[insert`, `<insert` and `{{`.
- `--show` prints names, addresses and text. Without it they are replaced by their length, so that the
  output can be pasted in a log.
- `--record` keeps the outcome as a `check-result.v1` file under `.emberdoor/blackboard/checks/`. It records
  the arguments of the run, including allowed classes and names, and never the text found.
