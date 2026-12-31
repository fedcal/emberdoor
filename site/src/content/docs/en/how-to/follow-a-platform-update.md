---
title: Follow an update of a platform
description: See what changed in a framework or tool since the version you checked, and prove that every change was looked at.
sidebar:
  order: 21
last_reviewed: "2026-12-31"
---

Use this page when your project is built on something that publishes a changelog, such as a framework, a runtime or
a tool, and a new version is out. `emberdoor platform` compares the versions, records each change word for word, and
checks that somebody gave each one a class. You need Node.js 22 or later and a project where `emberdoor init` has run.

The command fetches nothing and runs no file of your project. You save the changelog yourself. The examples write
`emberdoor`; see the [CLI reference](/en/reference/cli/) for the full command. "Acme UI" is invented.

## 1. Say which platform, and where its versions are

Save the changelog of the platform as a file of the project. Then write `.emberdoor/platforms.json`:

```json
{
  "platforms": [
    {
      "id": "acme-ui",
      "names": ["Acme UI"],
      "pinned": { "file": "package.json", "after": "\"acme-ui\":" },
      "installed": { "file": "node_modules/acme-ui/package.json", "after": "\"version\":" },
      "checked": { "file": "docs/platform.md", "after": "Last checked on Acme UI" },
      "changelog": { "file": "vendor/acme-ui-changelog.md" }
    }
  ]
}
```

| Field | What it says |
|---|---|
| `id` | a short name, in lower case, for the commands |
| `names` | the words that stand before a version in your files; `places` looks for them |
| `pinned`, `installed`, `checked` | the file to read, and the text just before the version. The first line that has the text counts |
| `changelog` | the saved changelog, in Markdown, with a heading for each version |

Instead of a file, `installed` can name a program that is asked for its version: `{ "program": "node" }`. Only these are
asked: `claude`, `node`, `npm`, `python3`, `go`, `java`, `rustc`, `ruby`, `php`, `dotnet`, `swift`, `docker`.

If the platform never published a version number, add it to `"skipped"` inside `changelog`, for example `["3.0.2"]`.

## 2. Compare the versions

```bash
emberdoor platform status
```

```text
acme-ui:
  pinned        3.0.1  (package.json:1)
  installed     3.0.1  (node_modules/acme-ui/package.json:1)
  last checked  3.0.0  (docs/platform.md:1)
  newest        3.0.1  (vendor/acme-ui-changelog.md, its newest heading)
  they differ
```

"Newest" is the newest heading of the file you saved. If that file is old, so is the answer.

## 3. Record every change

```bash
emberdoor platform delta acme-ui
```

```text
acme-ui: 2 entries after 3.0.0 up to 3.0.1, word for word, in .emberdoor/platform/acme-ui-3.0.0-3.0.1.json
```

Each entry has an id, such as `3.0.1#1`, its version, its line and its text. When a version between the two is missing from
the changelog, the command names it, writes no record and exits 2.

## 4. Give each change a class

Write a file with one row for each entry. You can ask an agent to do it, and then read its answers.

```json
{
  "3.0.1#1": {
    "class": "native",
    "quote": "- `formatDate` is now built in.",
    "files": ["src/dates.js"],
    "action": "kept",
    "tests": { "command": "npm test", "exit": 1, "output": "1 failed", "failed": "dates in another time zone" }
  },
  "3.0.1#2": { "class": "not-relevant", "quote": "- Fixed a colour in the calendar." }
}
```

| Class | Use it when | What the row needs |
|---|---|---|
| `breaks` | something of yours stops working | `files` |
| `native` | the platform now does what your own code did | `files`, `action` (`removed` or `kept`) and `tests` |
| `opportunity` | you could use something new | `files` |
| `documentation` | only a text of yours has to change | `files` |
| `not-relevant` | it touches nothing of yours | nothing more |

`quote` is the text of the entry, exactly as recorded. `files` are files of your project that the change touches. For `native`, run your
own tests against the feature of the platform: your code can be `removed` only when they pass, and when you keep it
the row names the test that failed. When a later entry takes back an earlier one, add `"reverses"` with the id of
the earlier entry: both then need the same class.

```bash
emberdoor platform check .emberdoor/platform/acme-ui-3.0.0-3.0.1.json classes.json
```

```text
2 entries, 0 finding(s). A class is the judgement of whoever wrote it.
```

**A class is a judgement, often a model's.** The check confirms that each entry has one, quotes the entry exactly and names
files that exist. It cannot tell that the class is right.

## 5. Correct what your project says

```bash
emberdoor platform places
```

```text
acme-ui  README.md:1  3.0  current
acme-ui  docs/platform.md:1  3.0.0  STALE
2 place(s), 1 stale.
```

A line with a date is listed as `dated, left as written`: it says what was true that day. Only lines that name the platform are
read, so a version alone on its line is not found.

If you write down what the new version does, keep the statements in a file and check them:

```json
{
  "statements": [
    {
      "text": "formatDate writes the local time",
      "version": "3.0.1",
      "date": "2026-12-31",
      "basis": "run",
      "command": "node try.mjs",
      "output": "2026-12-31 10:00"
    }
  ]
}
```

`basis` is `run`, with `command` and `output`; `read`, with the `address` of the page; or `not verified`, with `settle`, what
would settle it. The command is `emberdoor platform statements statements.json`.

## Exit codes

| Command | 0 | 1 | 2 |
|---|---|---|---|
| `status` | the four versions agree | they differ | one could not be read, or no platform is configured |
| `delta` | the record was written, or there is nothing new | never | the changelog is not whole, or a version is not known |
| `check` | each entry has a class with what it needs | an entry has none, or its text or files are wrong | a file could not be read |
| `statements` | each statement has a version, a date and a basis | one does not | the file could not be read, or holds none |
| `places` | no place is stale | at least one is | no version was found, or none is known |

## Limits

- Versions are read when they are written as numbers, under a Markdown heading of the changelog.
- `delta` refuses a changelog in which an entry looks like it holds a credential.
- Nothing is updated for you: not the platform, not your code, not your pages.

The rest is on [the limits page](/en/start/limits/#what-emberdoor-platform-does-not-do).
