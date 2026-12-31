---
title: Bring existing documents into one format
description: List the documents of a project, see what a conversion would change, apply it, and keep new documents in the same format.
sidebar:
  order: 6
last_reviewed: "2026-12-31"
---

Use this page when a project has documents in several formats, or with names and folders that follow no rule. You need
Node.js 22 or later, the `emberdoor-research` plugin and an [inventory](/en/how-to/inventory-a-repository/). Nothing is
installed, no model is called and nothing of the project is run.

The script is in the `docs-site` skill. Ask Claude Code to use that skill, or run it yourself from its folder.

## Look first

```bash
emberdoor inventory build
node scripts/doc-normalise.mjs detect
node scripts/doc-normalise.mjs plan
```

`detect` lists each document, its format and why. `plan` shows every change line by line and changes no document. A
project keeps its own format unless you set another one.

## Say what you want

In `.emberdoor/config.json`; each key is optional, and without it nothing of that kind changes:

```json
{ "research": { "documents": {
  "format": "markdown",
  "names": "kebab-case",
  "layout": { "docs/adr-*.md": "docs/adr" },
  "frontMatter": ["title", "owner"],
  "never": ["docs/legal/**"]
} } }
```

| Key | What it does |
|---|---|
| `format` | The target: documents in reStructuredText, AsciiDoc, HTML, Org and MediaWiki become Markdown |
| `names` | File names in `kebab-case` or `snake_case`. Folders keep their name |
| `layout` | The folder for the documents of a pattern. The first pattern that fits decides |
| `frontMatter` | Keys every document has. A missing one is added |
| `never` | Documents nobody touches |

An added key has no value, because nobody gave one. The one exception is `title`, when the document has a single
first-level heading in plain words. The plan names each added key.

## Apply it

```bash
node scripts/doc-normalise.mjs apply
```

It writes what the last plan showed, and makes no commit. It refuses when a document is not committed or has changed
since the plan. Links between documents, and paths in files such as `mkdocs.yml`, `sidebars.js` or `package.json`, are
changed in the same run. `.emberdoor/moved-documents.json` keeps the old and the new path of each document: use it for
the redirects of your site.

| Exit | Meaning |
|---|---|
| 0 | Done, or nothing to change |
| 1 | A document could not be converted, or would have lost something. It is named |
| 2 | There is no inventory or no plan, two declarations disagree, or something stands in the way |

## Why a document stays

- **It is found by its name**, such as `README.md`, `index.md` or `CONTRIBUTING.md`.
- **Something still names it** after the run: a sentence, a script, an address of the site. The plan says where. Change
  that place and run it again.
- **It holds a link or an import that works only from its folder**, such as `<img src="img/a.png">`.
- **Two documents would take one name.**
- **Only the case of the name differs** and your disk does not tell the two apart. Use `git mv`.

## New documents

The skills that write a document put it in place with `doc-write.mjs`:

```bash
node scripts/doc-write.mjs draft.md --to docs/adr/0007-outbox
```

The draft is Markdown. In a scope of reStructuredText the result is a `.rst` file. It is read back before it is
written, and every word, link and code block has to be there. What cannot be written without loss is named with its
line, and nothing is written. Bold or slanted text around code is written in parts, because reStructuredText cannot put
one inside the other. There is no writer for AsciiDoc.

## Limits

- Only documents that are Markdown after the run are renamed or moved.
- The check compares words, links, code and table cells. How a page looks is for you to see. The alignment of table
  columns is not kept in reStructuredText.
- The converted reStructuredText was read by the converter of Emberdoor, and not by Sphinx or docutils.
- A skill is an instruction to a model. That a model follows it was not measured.
