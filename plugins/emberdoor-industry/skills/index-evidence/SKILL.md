---
name: index-evidence
description: List the records an industry expects of a project and show which exist, which are old and which nobody can see from here, with checks on the ones that are files. Use before a release, a customer audit or a visit by an assessor, or to check one register such as a catalogue, a lot list or an exchange table. Not for controls of a law (compliance-scan).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs industry index *) Bash(emberdoor.mjs industry check *) Bash(emberdoor.mjs industry decisions *) Bash(emberdoor.mjs industry release *) Bash(emberdoor.mjs industry lot *) Bash(emberdoor.mjs industry packs)
disallowed-tools: mcp__*
argument-hint: "[--pack <id>] [--range a..b]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: industry
  emberdoor.io: "project files + chosen packs -> .emberdoor/industry/index.json"
license: Apache-2.0
---

# Index the records an industry expects

1. Run `emberdoor.mjs industry index`. Before a release, add `--range <last tag>..HEAD`.
2. Read the rows in this order: `could-not-measure`, `missing`, `stale`, `undetermined`, then the findings under the
   rows that are `present`.
3. For each one, say what would settle it and who owns it. An `undetermined` row carries a question: ask it.
4. When a record exists outside the project, the person who has it writes a line in
   `industry/decisions/attestations.json` of the state folder: `{ "healthcare.h14": { "where": "...", "attestedBy": "...",
   "attestedOn": "YYYY-MM-DD" } }`. You do not write it for them.

One file alone, without choosing a pack: `emberdoor.mjs industry check <pack> <record> <file>`, for example
`industry check retail-consumer catalogue data/products.csv` or `industry check agriculture-food lots lots.csv`. CSV
files from a spreadsheet and JSON lists are read, with English or Italian headings. To call a lot back:
`emberdoor.mjs industry lot <file> <lot>`.

For a release, `emberdoor.mjs industry release <version> --range a..b` writes the index, the traces and the claims of that
version in one file.

| Result | Do this |
|---|---|
| 0 | Every record that applies is there and nothing in it needs settling. Say it in those words, and no stronger. |
| 1 | Go through the rows with their owners. |
| 2 | Name what could not be read. The index is not complete. |

## What this does not do

It says whether records are there. It never says that a product is safe, valid, compliant or cleared, and a complete
index is not an approval.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `industry`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
