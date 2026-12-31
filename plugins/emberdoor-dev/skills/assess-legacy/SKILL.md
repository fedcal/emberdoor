---
name: assess-legacy
description: Decide what to do with an application you inherited (keep, rehost, replatform, refactor, rearchitect, replace or retire), with evidence for the choice, and record how it behaves today before anybody changes it. Use when someone says "should we rewrite this", "nobody knows this code" or "we want to modernise it". Not for splitting a service (decompose-service).
user-invocable: true
argument-hint: "<folder of the application>"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "application -> review.v1 with one disposition + baseline"
license: Apache-2.0
---

# Assess an application you inherited

A rewrite is the most expensive answer, and the one people reach for first.

## 1. Ask

What hurts today, who uses it, what would happen if it stopped for a day, and by when something must change. Without a
problem somebody can name, the answer is `keep`.

## 2. Read, then choose one

Look at the build, the dependencies and their end of support, the tests and whether they pass, the data it owns, who calls
it, and how it is released. Write a `review.v1` with one finding for each fact that weighs on the choice; each points at a file,
or at a command with its output. In `metrics`, put `"disposition"` and `"alternatives"`: the other paths you considered.
`rearchitect` and `replace` need two.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-modernisation.mjs" assessment <review.json> --app <folder>
```

Copy the choice into the row of the `landscape` register only after the owner has taken it.

## 3. Record the behaviour before the first change

In the `plan.v1`, the first wave holds only tasks whose id starts with `baseline`, and its gate names `testCommand`. Those tests
describe what the old code does, wrong results included. Run the command on the commit before the change and write
commit, command and exit code in `runs.json`, as the header of the script shows. Then:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-modernisation.mjs" baseline <plan.json> --runs <runs.json>
```

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings; a line "could not measure" beside them says what was not looked at | go through them with the owner; never change a record to silence one; do not call the rest clean |
| 2 | nothing was found and something could not be measured | supply what it asks for; never report it as clean |

When both sides can run, `/emberdoor-dev:prove-same-behaviour` compares them on the same inputs.

## Done when

- [ ] Both checks were run, and their exit codes are in the answer.
- [ ] The owner has taken the choice, or knows which question is still open.
- [ ] Nobody was told that the change is safe: a baseline covers what its tests reach.
