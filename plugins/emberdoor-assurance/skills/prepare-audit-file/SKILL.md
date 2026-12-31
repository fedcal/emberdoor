---
name: prepare-audit-file
description: Turn the list of documents an auditor, a grant examiner or a customer asked for into a register with a file and a fingerprint, or a reason, for each item, and check what is still missing before they open it. Use when someone sends a request list ("prepared by client", PBC list, documents for the audit, documents for the grant check) or when an examination has a date. It sends nothing and gives no opinion. Not for testing whether a control works (test-controls), for deciding what to examine (plan-internal-audit) or for checking code against a law (emberdoor-legal compliance-scan).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[request list file]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: assurance
  emberdoor.io: "request list + project files -> .emberdoor/registers/audit-requests.json, checked"
license: Apache-2.0
---

# Prepare the file an examiner asked for

The examiner should spend the visit on the substance, not on missing documents. This skill says which
item has its document, which has a reason, and which has neither.

**First: is this work agreed?** Run the check `engagement ready assurance` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## Before writing

1. Ask for the request list as it was received, and who sent it. Without a list there is nothing to
   prepare: stop. Do not write a list from what audits "usually" ask.
2. Run `emberdoor.mjs register show audit-requests` to read the fields and the rules.
3. These files often hold bank details, salaries or customers' names. Run `git remote -v` and
   `git check-ignore <the folder>`. If the folder would be committed to a shared repository, say so
   and let the person choose where the files live before you copy or name any of them.

## Fill the register

`.emberdoor/registers/audit-requests.json` holds `{ "register": "audit-requests", "rows": [ ... ] }`, one row
for each item. `emberdoor.mjs register example audit-requests` prints the shape: replace every example row.

- Copy the item in the examiner's own words. Split an item only when it asks for two documents, and
  keep their number in `id` (`pbc-07a`, `pbc-07b`).
- Look for each document in the project. Open it before you call it `ready`: the name of a file does
  not show its period or its content.
- Write `file` as an object with the path and its fingerprint, so that a later change is seen:

  ```bash
  node -p "require('crypto').createHash('sha256').update(require('fs').readFileSync(process.argv[1])).digest('hex')" audit/bank-statements.pdf
  ```

- A document you did not find stays `waiting`, with the person who will get it as `owner`.
- `not-applicable` is a person's decision. Ask for the reason and the name; never fill them yourself.
- Never create, date or complete a document so that an item looks answered. If a document should have
  existed and does not, that is the answer: write it in `notes`.

## Check

```bash
emberdoor.mjs register check audit-requests
```

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it
does not know `register`, `emberdoor-core` is too old: say so and stop, because nothing was checked.

| Result | Do this |
|---|---|
| 0 | Say how many items are ready and how many do not apply. The file can go to the examiner when the person sends it. |
| 1 | List the items that are missing or late, with their owner. An `evidence-changed` finding means a file was altered after it was recorded: ask what changed before you record a new fingerprint. |
| 2 | Say what could not be read. Never call the file complete. |

Close with the boundary sentence and the notices the command prints. If the person wants a cover note,
write it as a file and run `emberdoor.mjs notice stamp <file> --acts audit-opinion,assurance-report`, then
`emberdoor.mjs notice check` with the same acts.

## Hand the file over

When the work was prepared as `workpaper.v1` records, one command copies them with their inputs into a folder with an index,
and another shows later whether anything in it changed. Both ship with the kernel: `/emberdoor-core:contracts` gives them
(`evidence-pack.mjs`). The person delivers the folder.

## What this does not do

- It does not judge whether a document is right or sufficient. The examiner does.
- It sends nothing. The person delivers the file.
- A plain path without a fingerprint also passes the check, so later changes to that file are not seen.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/audit-requests.*`. Never edit their ignore file unasked.
