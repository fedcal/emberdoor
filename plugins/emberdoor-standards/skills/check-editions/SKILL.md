---
name: check-editions
description: Finds files that cite a withdrawn edition of a standard. Use before a tender, policy or contract that names standards, or when asked if ours are old. Not to assess a project (compliance-scan).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[folder or file]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: standards
  emberdoor.io: "project files + the dated standards list -> files that cite a withdrawn edition, entries to read again"
license: Apache-2.0
---

# Find old editions

## What it covers and when to use it

Find which files still cite an edition of a standard that its publisher has withdrawn, and which entries of the dated standards list must be read again. Use when someone asks "do our documents cite old standards", before a tender, a policy or a contract that names standards goes out, or when an entry of the list is past its day. Not for deciding whether a standard or a law applies, for assessing a project against one (emberdoor-legal compliance-scan), or for the text of a standard, which is a protected work.

## 1. Search the files

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/find-old-editions.mjs --root . docs
```

Give the folders the person asked about, or none for the whole project. A folder you name is read whole. For
the whole project, what git ignores is outside the scope, and the last line of the output says so.

| Result | Do this |
|---|---|
| 0 | Say which folders were searched, that nothing there cites a withdrawn edition the list holds, what was left out, and every line "excused by hand" with its reason. |
| 1 | List each file and line with the newer edition, the two groups apart. Then go to step 2. |
| 2 | Name every file that was not read and why, next to what was found. If entries are past their day, do step 3 first. A 2 is never a pass. |

Every citation of a withdrawn edition is a finding, whatever stands beside it. The lines "cited together with
words of withdrawal, read them" are findings too: read each one and say whether the words mean the edition or
something else, such as a certificate. "Newer edition exists" is not a finding: the publisher has not withdrawn
the older one, and a law or a contract can name it.

A person who wants to keep a citation writes an exception in `.emberdoor/overrides.json`, by hand:

```json
{"overrides":[{"gate":"old-edition:iso-27001-2013","reason":"the contract of 2016 names it","expires":"2027-06-30"}]}
```

The id after `old-edition:` is the one of the entry in the list. It holds for every citation of that edition in
the project until the last day, judged on the real day even when `--on` asks about another one. Show the line to write; do not write it, and do not propose a reason.

Only plain text is read. Word, PDF and image files give a 2: ask for a text copy, or have a person search them.
With `--on` and another day than today, the last line says which day the answer is about: repeat that.
When the person says that the images need no search, add `--allow images`. The answer can then be 0, and the
last line still says how many images were not read: repeat that. Never add it on your own. TIFF images stay a 2.

## 2. Propose, do not swap

A newer edition is another document. Do not only change the year.

- If the text relies on a clause number, the person has to check it in the edition they own.
- If a contract, a certificate or a law names the old edition, the text may be right. Ask who decides.
- Otherwise propose the new wording and change it after a yes.

Never paste the text of a clause or a table of controls. Number, title and your own short words are enough.

## 3. Read an entry again

```bash
emberdoor.mjs register check standards --file ${CLAUDE_PLUGIN_ROOT}/data/standards.json
```

The command comes from `emberdoor-core`. If it does not know `register`, that plugin is too old: say so and stop.

For each entry past its day, open the address in `official` and compare the edition, the title and the status.

- The page opens and says the same: tell the person the entry still holds, with today's date.
- The page says something else: report the old and the new value with the address.
- The page does not open or does not say: report "not read" and change nothing.

The shipped list changes with the plugin. To keep your own, save a copy as
`.emberdoor/registers/standards.json`, edit it there, and pass it with `--catalogue`. Use
`withdrawn` only when the publisher's page says it; a newer edition alone is `newer-exists`.

## What this does not do

- It does not say that a standard applies, that somebody meets one, or that somebody is certified.
- It does not see an edition cited without its year, or a standard the list does not hold.
- It does not open a file above 16 MB, a repository inside the project, or a link that leads out of it. It names them.
