---
name: find-existing-code
description: Looks for code that already does the job, renamed copies included. Use before writing a component, helper or token, and before removing duplication.
user-invocable: true
argument-hint: "[what the code should do | --copies]"
model: sonnet
effort: medium
allowed-tools: Read Grep Glob
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "what is about to be written -> candidates with path:line -> reuse, extend or write new, with the reason"
license: Apache-2.0
---

# Look first, then write

A second version of something that exists costs twice: two places to fix, and two answers to "which one
is right?". The opposite mistake costs as much: one shared function that serves callers who want
different things. This skill looks first, then decides with written rules.

## What it covers and when to use it

Look for code that already does the job before writing a component, function, hook or design token, find copies even when their names were changed, and decide whether to share them or leave them apart. Lists each candidate with its place, its uses and the reason it matches, says what could not be searched, and leaves a note of what was not reused and why. Use before writing a new component, helper or token, when the same logic seems to exist twice, before removing duplication or extracting a shared library, or when a shared function has grown flags for single callers.

## When NOT to use this

- The code to write is three lines that only this function needs. Write them.
- The question is which library to install: `emberdoor-research:evaluate-technology`.
- The question is which values a design system should have: `design-tokens`.

## Deliberately not covered

Whether the code found is correct, or safe to use: read it. Copies between repositories. Meaning: the
search compares words and the copy detector compares shape, so two functions that do the same thing in
different ways are found only when their names or comments say so.

Asked with `--copies`, start at Step 3: there is nothing new to write yet.

## Step 1 — Search

Run it twice: once with two or three words for what the code does, once with the signature you have in mind.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/find-existing.mjs" "format date"
node "${CLAUDE_SKILL_DIR}/scripts/find-existing.mjs" "formatDate(value: Date): string" --shared src/shared
```

Use the language the code is written in. It reads JavaScript, TypeScript, Python, Go, Java, Kotlin, C#,
Rust, PHP, CSS and SCSS. Options: `--shared <folder>` puts shared code first,
`--exclude <folder or pattern>` leaves something out, `--top <n>`, `--json`.

| Exit | Meaning | What to do |
|---|---|---|
| 0 | everything was searched | go on, with or without candidates |
| 1 | the request has no usable words | say what the code does |
| 2 | some code was not read, or there was no code | open the places it names, and say so |

Two lines explain an exit 2, and either may stand next to good candidates:

- `NOT SEARCHED`: files nobody read, because of their language, their size (over 1 MB), a permission, or
  because they are another repository inside this one.
- `NOT READ`: lines where the words of the request stand in code whose form the search does not recognise.
  It is not a parser. Open those lines before you say that nothing exists.

When the project has an inventory (`.emberdoor/inventory/inventory.json`, made by `emberdoor inventory build`), its list of
files is used and the tree is not walked again. `OUT OF DATE` names the files that changed since: a changed one is read as
it is now, a new one is not searched and the exit code is 2.

`Left out` counts what was passed over on purpose, JSON files and MDX pages without code among it. Looking for a
design token, open those JSON files too: a project may keep its tokens there.

## Step 2 — Open the candidates

Read the two or three best ones, and their callers. For each, one of four answers:

1. **Use it** as it is.
2. **Extend it**, if every present caller would accept the change.
3. **Write new code**, because it differs in something that matters: name what.
4. **Replace it**, if it is wrong for its present callers too. That is a change of its own.

**The default is to refactor, not to copy, from the second copy on.** When what you are about to write repeats something, name the place and
propose the change in a sentence that somebody can carry out: "call `prettyDay` (src/ui/labels.js:2) from the new page",
"give `prettyDay` a locale, its three callers accept it", "extract the rounding of both into `roundMoney`".

- It is in the scope of the task: refactor it in the same task, with the tests of every place that changes.
- It is not: write your code, and record a follow-up (an issue, a task) with both places. Do not widen the task on your own.
- The one exception: two pieces that look alike and change for different reasons are not a duplicate. Leave them apart, and
  write the reason down (Step 4).

This stops nobody. It blocks only where a project asks for it (Step 5).

## Step 3 — Copies that already exist

```bash
node "${CLAUDE_SKILL_DIR}/scripts/find-duplicates.mjs" --root .
```

It finds stretches of 80 tokens or more (about eight lines; change it with `--min-tokens`) that are the
same, or the same with other names or values. Generated, vendored and fixture files are left out and
counted. Exit 0 none, 1 found, 2 none found but some code was not read, or no file was long enough to
compare. Style sheets match only when the rules are the very same.

In code that exists already, refactor the copies that the task touches. List the others as a follow-up, with their places,
and do not rewrite them unasked. Step 4 says which stretches are no duplicate.

## Step 4 — Share, or leave apart

**Share it from the second copy on**, new or existing, when both hold:

1. The copies change for the same reason. Check it: `git log --oneline -- <file>` for each place, and look
   for changes that were made twice.
2. The shared thing has a name in the words of the domain. `netPrice` is a name. `handleData`, `utils` and
   `processItems` say that no shared idea was found.

   No such name yet: look for one before you extract. It is not a reason to keep the copies.

**Leave them apart** in one case only: they look alike and change for different reasons, such as an address check that a
carrier decides and one that the tax office decides. Write the reason down, and what would change the answer: "the first
time the same fix has to be made in both".

**Put it back into its callers** when a shared piece has flags that choose behaviour for one caller each,
or when each change for one caller puts another at risk. Copy it into each caller, remove what that caller
does not use, and only then look for what is really common.

Write the case down and let the script give the answer with its reason:

```json
{
  "name": "netPrice",
  "copies": ["src/cart.js:12", "src/invoice.js:40"],
  "sameReason": true,
  "because": "both follow the tax rule, changed in both in March",
  "oneDecision": true,
  "deployables": 2
}
```

```bash
node "${CLAUDE_SKILL_DIR}/scripts/judge-sharing.mjs" case.json
```

It prints EXTRACT with the next step, LEAVE APART with the reason and what would change it, or PUT BACK INTO THE CALLERS when
`flags` holds a switch with one caller. Exit 1 asks for what is missing, a name
included. With `--root .` it adds how many commits changed the
copies together. `sameReason` stays your reading: the script cannot know it.

Read `references/sharing.md` before extracting a component (its interface) or before moving code to a
package that other repositories install (the steps and what each costs).

## Step 5 — Say what you did not reuse

Put this in the hand-over or the pull request when a component, a helper or a token was added:

```text
Looked for: format date; formatDate(value: Date): string
Found: src/ui/labels.js:2 prettyDay — not used: always Italian, this page follows the reader's language
Found: src/orders.js:9 roundTotal — refactored: both now call roundMoney in src/money.js
Found: src/old/table.js:4 sortRows — not used: outside this task; follow-up: issue #412
Not searched: 3 Ruby files
```

With no candidates, write `Found: nothing`, and keep the other two lines. Then check the note against the change:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-reuse-note.mjs" --note handover.md --base main
```

It searches for each new component, function and token of the change. Exit 1 names a candidate that the note leaves out,
with the refactor to do, or an answer with no reason, or a refactor put off with no follow-up. It stops nothing by itself:
a project that wants it to stop a merge puts it in its own CI.

## Exit criteria

1. The search ran with words and with a signature, and its exit code was read.
2. Every candidate that was opened was reused or refactored, or has a reason and, when the work was put off, a follow-up.
3. Languages that were not searched are named.
4. A decision to share names the reason to change, the places and the domain name; copies outside the task are a follow-up.
5. A decision to leave two pieces apart names the different reasons, and what would change it.
6. After an extraction the tests of every former copy pass, and the detector no longer lists it.
