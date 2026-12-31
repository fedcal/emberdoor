---
name: trace-lifecycle
description: Check that every requirement has a test that carries its identifier, that no test names a requirement that is gone, and that what changed since the last release has a design decision and a place in the release record. Use before a release of software that must show its trace. Not for writing requirements (write-requirements) or choosing tests (test-plan).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs industry lifecycle *) Bash(emberdoor.mjs industry index *) Write Edit
disallowed-tools: mcp__*
argument-hint: "[--range a..b]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: industry
  emberdoor.io: "requirements + tests + design decisions + release record -> gaps and orphans"
license: Apache-2.0
---

# Trace requirements to tests and release

1. Requirements live in `docs/requirements/`, or in `requirements.md`, `.csv` or `.json`. Each has an identifier such as
   `REQ-014` at the start of its heading, list item or row. A test carries the same identifier in its name, its tag or
   a comment; `test_REQ_014` counts.
2. Run `emberdoor.mjs industry lifecycle`, or with `--range <last tag>..HEAD` before a release.
3. For each gap, look for a test that already checks it under another name before you ask for a new one.
4. For each orphan, find out whether the requirement was removed or renamed.
5. A changed requirement needs a design decision that names it, or the words "no design change" beside it. Ask the
   engineer which of the two is true.

| Result | Do this |
|---|---|
| 0 | Give the counts. |
| 1 | List gaps, orphans and changed requirements, each with the file to edit. |
| 2 | Name the missing input: no requirement file, no identifier, no test, or an empty range. |

## What this does not do

It follows identifiers. It cannot tell whether a test really checks what its requirement says: open the ones that
matter and read them.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `industry`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
