---
title: How task coverage is measured
description: Why Emberdoor counts the share of real, recurring tasks a department covers instead of counting assets, what "covered" means, and the current figures.
last_reviewed: "2026-12-24"
---

Emberdoor measures progress as the share of a department's real, recurring tasks that are covered, not as a count of agents and skills (ROADMAP §2.2). A plugin with forty assets and no tested check for the tasks people actually repeat has covered nothing.

## The catalogue

Each plugin keeps a catalogue at `plugins/<plugin>/references/tasks.json`. One entry:

```json
{
  "id": "find-overdue-parked-work",
  "title": "Find parked work whose promised review date has passed",
  "driver": "R",
  "source": "references/evidence.md",
  "covered": true,
  "assets": [{ "type": "check", "path": "scripts/review-due.mjs" }],
  "tests": ["test/review-due.test.mjs"]
}
```

- `driver` is `R` (rule-driven) or `H` (habit-driven). `source` says where the task came from.
- A task is **covered** only when it has an asset of type `check` or `skill`, and a listed test that exists and mentions that asset by file name (a skill by its directory name).
- A `hook` or an `agent` may be listed, but on its own it never covers a task.
- An uncovered task stays in the catalogue with `"covered": false` and a `reason`.
- Every `assets[]` and `tests[]` path must exist, covered or not. A dangling pointer is an error.

## The trade-off accepted

"A test mentions the asset by name" approximates "a test exercises it on a fixture". It can overstate coverage: a test that names the file and checks nothing counts. The rule was chosen because the strict reading (run the asset on a fixture and compare) needs a per-task harness that does not exist yet. Treat the percentage as an upper bound.

## Running it

```bash
node scripts/task-coverage.mjs [<plugin>]
```

Exit `0` when every catalogue is sound, `1` when an entry points at something that does not exist or breaks a rule, `2` when a named plugin or its catalogue is missing or unreadable, or no catalogue exists at all. A plugin without a catalogue prints `no catalogue`, never `0/0`. CI runs it in the `assets` job of `validate.yml`.

<!-- gen:task-coverage:start -->

Output of `node scripts/task-coverage.mjs` (exit 1), generated from the catalogues in `plugins/*/references/tasks.json`:

```text
Real-task coverage (ROADMAP §2.2)

  emberdoor-accounting      10/13 covered (77%)  R 10/13 · H 0/0
  emberdoor-ai              no catalogue
  emberdoor-assurance       no catalogue
  emberdoor-business        14/19 covered (74%)  R 2/4 · H 12/15
  emberdoor-core            no catalogue
  emberdoor-data            no catalogue
  emberdoor-deals           no catalogue
  emberdoor-delivery        no catalogue
  emberdoor-dev             no catalogue
  emberdoor-economics       no catalogue
  emberdoor-games           no catalogue
  emberdoor-graph           no catalogue
  emberdoor-growth          no catalogue
  emberdoor-infra           4/4 covered (100%)  R 0/0 · H 4/4
  emberdoor-legal           no catalogue
  emberdoor-marketing       no catalogue
  emberdoor-mobile          6/7 covered (86%)  R 0/0 · H 6/7
  emberdoor-office          no catalogue
  emberdoor-ops             no catalogue
  emberdoor-oss             no catalogue
  emberdoor-people          6/6 covered (100%)  R 4/4 · H 2/2
    ✗ emberdoor-people: task "close-access-of-leavers": its tests mention none of its assets, so nothing shows they exercise them
  emberdoor-platforms       no catalogue
  emberdoor-pmo             no catalogue
  emberdoor-procurement     5/5 covered (100%)  R 2/2 · H 3/3
    ✗ emberdoor-procurement: task "see-renewals-in-time": its tests mention none of its assets, so nothing shows they exercise them
    ✗ emberdoor-procurement: task "list-ict-contracts-of-a-financial-entity": its tests mention none of its assets, so nothing shows they exercise them
  emberdoor-quality         no catalogue
  emberdoor-research        no catalogue
  emberdoor-risk            no catalogue
  emberdoor-sales           no catalogue
  emberdoor-security        13/13 covered (100%)  R 5/5 · H 8/8
    ✗ emberdoor-security: task "stop-an-active-test-without-permission": its tests mention none of its assets, so nothing shows they exercise them
  emberdoor-service         no catalogue
  emberdoor-standards       no catalogue
  emberdoor-support         no catalogue
  emberdoor-sustainability  2/2 covered (100%)  R 0/0 · H 2/2
    ✗ emberdoor-sustainability: task "choose-topics-and-targets": its tests mention none of its assets, so nothing shows they exercise them
  emberdoor-tax             no catalogue
  emberdoor-workflow        no catalogue

A catalogue entry is broken. Fix the pointer; never delete a task to raise the ratio.
```

<!-- gen:task-coverage:end -->

`emberdoor-business` is the reference catalogue. Its action ledger is a hook with fixture tests, so under the strict reading it stays uncovered; skill-only tasks stay uncovered too until a fixture test exercises them.

See [Checks](/en/reference/checks/) for the runner and the `check-result.v1` contract.
