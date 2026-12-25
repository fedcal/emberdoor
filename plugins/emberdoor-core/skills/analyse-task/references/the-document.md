# The document of an analysis

One file for each task, `docs/tasks/<key>/analysis.md` or `analisi.md`. The desktop app reads the same form, and refuses the approval
of one that lacks something.

| Part | Holds |
|---|---|
| Goal | why, in one or two sentences, in the words of whoever asked |
| What a person will be able to do | what they can do afterwards and cannot do now |
| What changes | screens, data and messages; the table of what the task touches |
| Files that change | paths that exist, with the line, and new ones marked as new |
| Alternatives set aside | at least one, with the reason |
| Risks | what can go wrong, where it shows in the code, and what prevents it |
| Outside this task | what somebody could expect and will not get |
| Planned proofs | the conditions, in the table of the form |
| Documents to update | paths, or "None: no document describes this" |
| Estimate | a least and a most, what it rests on, and the word "estimate" |
| Questions | at most five; see the skill |
| What is not known | what could not be read or found, and which parts it weakens |

A part that is empty on purpose says so: "No risk was found, after reading …". A comment, "to do" or an empty table is an empty part.

## The table of what the task touches

It is in the form, with a mark above it: sixteen rows, one table, never a second one. The names, `yes`, `no` and `not-known` stay in
English in every language.

- *Where* holds what was looked at: `C1`, the name of a part, or a path. For `code` and `customer-data` a `no` without it counts as not
  known, because it would let the tests or the security check go.
- *Made with* is only for `code`: one name for each piece, in small letters, separated by commas. The names that a shipped agent writes
  are in `${CLAUDE_PLUGIN_ROOT}/data/task-team.json` (`kinds`). Another name is right too, when it is what the code is made with.
- `customer-data: no` beside `new-personal-data: yes` cannot both be true, and counts as not known.

## What `check.mjs` says

| Code | Means |
|---|---|
| `section:<part>` | the part is not there, or is empty |
| `section-twice:<part>` | it is there twice |
| `no-conditions:` | the table of the conditions has no row |
| `no-number:<row>` | a condition without its number, `**C1.** …` |
| `number-twice:<C1>` | two conditions with one number |
| `code-proof:<C1>`, `product-proof:<C1>` | a proof is missing, or says "none" without the reason |
| `open-question:<how many>` | questions without an answer; the document can be handed over, and not approved |
| `too-many-questions:<how many>` | more than five |
| `table:<why>` | `no-table`, `two-tables` or `other-columns` |
| `yes-without-a-place:<area>` | a `yes` that names no condition, part or path |
| `no-without-a-place:<area>` | the same for a `no` that would let somebody go |
| `<doubt>:<area>` | a row that counts as not known: said twice, another word than the three, too many cells, or two that disagree |
