---
name: check-editions
description: Find which files still cite an edition of a standard that its publisher has withdrawn, and which entries of the dated standards list must be read again. Use when someone asks "do our documents cite old standards", before a tender, a policy or a contract that names standards goes out, or when an entry of the list is past its day. Not for deciding whether a standard or a law applies, for assessing a project against one (foundry-legal compliance-scan), or for the text of a standard, which is a protected work.
allowed-tools: Read Grep Glob WebFetch Bash(node *find-old-editions.mjs *) Bash(foundry.mjs register check standards *) Bash(foundry.mjs register show standards*)
disallowed-tools: mcp__*
argument-hint: "[folder or file]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  foundry.vertical: standards
  foundry.io: "project files + the dated standards list -> files that cite a withdrawn edition, entries to read again"
license: Apache-2.0
---

# Find old editions

## 1. Search the files

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/find-old-editions.mjs --root . docs
```

Give the folders the person asked about, or none for the whole project. Only files git knows are read.

| Result | Do this |
|---|---|
| 0 | Say which folders were searched, and that nothing there cites a withdrawn edition the list holds. |
| 1 | List each file and line with the newer edition. Then go to step 2. |
| 2 | Say what is missing. If entries are past their day, do step 3 first. A 2 is never a pass. |

The output has two more groups, and neither is a finding. "Newer edition exists" means that the publisher has
not withdrawn the older one, so it may still be the right one: a law or a contract can name it. "Named as
old" means that the line itself says so.

## 2. Propose, do not swap

A newer edition is another document. Do not only change the year.

- If the text relies on a clause number, the person has to check it in the edition they own.
- If a contract, a certificate or a law names the old edition, the text may be right. Ask who decides.
- Otherwise propose the new wording and change it after a yes.

Never paste the text of a clause or a table of controls. Number, title and your own short words are enough.

## 3. Read an entry again

```bash
foundry.mjs register check standards --file ${CLAUDE_PLUGIN_ROOT}/data/standards.json
```

The command comes from `foundry-core`. If it does not know `register`, that plugin is too old: say so and stop.

For each entry past its day, open the address in `official` and compare the edition, the title and the status.

- The page opens and says the same: tell the person the entry still holds, with today's date.
- The page says something else: report the old and the new value with the address.
- The page does not open or does not say: report "not read" and change nothing.

The shipped list changes with the plugin. To keep your own, save a copy as
`.foundry/registers/standards.json`, edit it there, and pass it with `--catalogue`. Use
`withdrawn` only when the publisher's page says it; a newer edition alone is `superseded`.

## What this does not do

- It does not say that a standard applies, that somebody meets one, or that somebody is certified.
- It does not see an edition cited without its year, or a standard the list does not hold.
