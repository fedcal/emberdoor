---
name: plan-combination
description: Prepares day one of a merger, take-over or split of projects, with names, access and licences. Use before a maintainer hand-over. Not for company sale records (build-data-room).
argument-hint: "\"<what becomes what>\" [--check]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "a decision to combine or separate -> combination-items register and a plan in waves"
license: Apache-2.0
---

# Ready on day one

`--check` runs step 3 only.

## What it covers and when to use it

Prepare day one when two projects or teams become one, when somebody takes over a project, when a fork is absorbed or when one project becomes two - names, access, licences, contributors, releases, announcements, expected benefits and what can still be undone. Use before a merger of projects, a maintainer hand-over or a split. Never transfers a name, a repository or an access by itself, and never values the deal. Not for the records of a company transaction (emberdoor-deals), for extracting a service from code (emberdoor-dev decompose-service), or for finding the partner (emberdoor-growth find-collaborators).

## 1. One list, eight groups

One row of `combination-items` for each thing that must be true on day one (`emberdoor.mjs register show combination-items`). The
check asks for at least one row in each group:

| Group | Ask |
|---|---|
| `names` | Which repository, package and domain stays, and who owns it today? |
| `access` | Who can do what before and after? One row for each person who loses access, with `losesAccess: true` |
| `licences` | What did `emberdoor-legal:licence-audit` find? The row points at its result |
| `contributors` | What did contributors agree to, and does it allow this? |
| `releases` | What is the next version of each side, and which one stops? |
| `communication` | What is announced, where, when? `check-change-message` keeps the facts the same |
| `benefits` | What is it for? The rows are in `benefits` |
| `rollback` | What can still be undone after day one, and until when? |

Each row has one person who answers for it. "Nothing to do" is an answer: write it as the item, with who checked.

## 2. Before, day one, after

Write a `plan.v1` with three waves and validate it with `contract_validate`. A transfer of a repository, a package name or a domain
cannot be undone by you. A person does it, after they saw the exact command or screen, and it goes in the action ledger.

## 3. Check

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/combination-lint.mjs
```

Before day one it warns about each person who must lose access and still has it. On the day itself that is a finding,
`access-not-revoked-today`. `done` needs something to show.

What the price or the shares should be is not here. For contracts and for who owns the code, ask a lawyer.
