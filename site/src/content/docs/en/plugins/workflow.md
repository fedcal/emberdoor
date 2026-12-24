---
title: emberdoor-workflow
description: Engineering habits for any stack, from agreeing a design to finishing a branch, as seven skills and one reviewer agent.
sidebar:
  order: 3.5
last_reviewed: "2026-12-24"
---

`emberdoor-workflow` takes a change from an idea to a merged branch: agree what to build, plan it, write the test first, find the cause of a failure, get a review and close the branch. It works on any language and suits a developer working alone. It ships 1 agent and 7 skills and is `incubating`.

These skills are advice. The plugin registers no hook, so none of them blocks a tool call.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-workflow@emberdoor
/plugin enable emberdoor-workflow@emberdoor
```
<!-- gen:enable:end -->

## The path of a change

| Step | Skill | Leaves behind |
|---|---|---|
| Agree what to build | `shape-change` | `design.v1` |
| Plan it | `write-plan` | `plan.v2` |
| Implement | `test-first` | a test seen failing, then passing |
| When something breaks | `debug-root-cause` | `debug.v1` and a regression test |
| Ask for review | `request-review`, `code-reviewer` | `review.v2` |
| Answer it | `receive-review` | one disposition per finding |
| Close the branch | `finish-branch` | `READY` or `NOT READY`, then your choice |

At `solo` scale, the default, a small change may skip the written plan and the human approval steps. Small is a judgement: the whole change fits in one message, adds no interface other code calls, changes no stored data and touches no authentication, money or secrets.

A design records at least two approaches, whatever its size. When only one way is possible, the second is doing nothing or the simplest thing, with the reason it lost; the `design.v1` schema rejects a record with one.

## Four scripts

`request-review` runs `review-package.mjs`. It writes one file holding a commit range, refuses a range whose base is not an ancestor of its head, and names the directory for this review round, so that no round overwrites an earlier one. The file also says how many uncommitted paths were left out. If the project's own Git settings name a filter program, it says that they were not counted, because counting would start it.

`finish-branch` runs `review-status.mjs` over the files of every round. It exits 0 when nothing is left, and 1 while any of these holds:

- A finding is open. A disposition closes it only with its evidence, and only when it comes from the finding's own round or a later one on a commit that contains it. A critical or high finding can be parked only by a human and cannot be deferred.
- The current commit, or a commit of the branch, is in no reviewed range. Merge commits count. A merge of the base branch passes without a review only when its content equals Git's automatic merge; a resolved conflict, a hand edit or a merge of another branch needs one.
- A review lists something it did not judge. Each item has an id. An agent can close it only by judging it: `held` with evidence that it holds, or `fixed` with a test. Rejecting it or parking it takes a person, and it is never deferred. It lasts until such a disposition names it or a later review covering the same commits lists nothing. Dispositions of findings do not touch it.
- A review says `not-ready` with no finding and nothing listed. Only a later review covering the same commits clears it.

Each review names its author: a `reviewer`, a `person` or `self`, with the name of an agent or a role and never a private address. The script reads that field, not file names. Only a reviewer reviews commits. A self review counts only when a person who did not ask for changes has a record on the same commit. A person's record alone adds findings and reviews nothing.

It exits 2 when it cannot tell: a file it cannot read, a round that was not passed to it but carries the same branch name or reviewed a commit of this branch, two commits or two kinds of author in one round directory, no commit between base and head, a Git older than 2.38 where a merge has to be recomputed, or a merge to recompute in a project whose own Git settings name a merge program. It reads what is in the repository and the review files. It runs none of your tests. To recompute a merge, Git writes tree objects. It starts no merge program that the project names.

### Checks the schema cannot express

`record-check.mjs` reads one `design.v1`, `plan.v2` or `debug.v1` and exits 0 when it holds, 1 when it does not and 2 when it cannot tell. The schemas accept more than it does, and say so in their descriptions.

- A design that is not marked `draft` has exactly one chosen approach and marks each observed behaviour `keep`, `change` or `drop`.
- A `run` or `verify` step of a plan has a command and the expected output. A task may carry a `status` (`todo`, `doing`, `done`, `blocked`) and a `modelTier` (`light`, `standard`, `deep`), which is a role and never a model name.
- A debugging record is `fixed` only with a root cause and a check that failed before the fix. Otherwise it is `mitigated` or `not-reproduced`.

### Task size

`write-plan` also runs `size-check.mjs` over the `plan.v2`. It is advice: nothing blocks on it. It exits 0 when the rules hold, 1 with one line per finding and 2 when it cannot tell, which is never a pass. Two tasks are concurrent when no `dependsOn` chain links them.

- Each task has exactly one test file, and a `run` or `verify` step names it in its command.
- Every path is a literal relative file path: no `*`, `?` or braces, no directory, no absolute path, no `..`. Square brackets are literal.
- A task creates and modifies at most 5 files in at most 10 steps. Both limits are proposed, not measured.
- Every dependency exists with no cycle, and each consumed interface is produced, with the same signature, by a task in the dependency chain.
- Two concurrent tasks share no file. Paths are compared without case.
- Only a join task, one that depends on all the others, runs a closing check.

It reads the plan and nothing else, so it cannot see files a task touches without declaring them, shared things that are not files (a port, a database, the machine) or whether one outcome is really one.

### What an approval covers

An approval records who, when, the branch or commit when known, and `contentHash`. The hash is the SHA-256, written `sha256:<hex>`, of the design without its top-level `approval` and `producedBy`, serialised as UTF-8 JSON with no white space, object keys sorted by UTF-16 code unit at every level, arrays in their order, and strings and numbers written as ECMAScript `JSON.stringify` writes them. Before that, in every string, CRLF and CR become LF and the text is put in Unicode NFC, so the same words typed on another system keep the hash. `record-check.mjs --hash` prints it. `record-check.mjs --approved` passes only while the content still has that hash, the design is not a draft and, with `--branch`, the branch matches. A design edited after approval is not approved. Nothing runs this check for you: no hook reads the record.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `code-reviewer` | `sonnet` | `medium` | 40 | only `Read`, `Grep`, `Glob`, `Bash`, `WebSearch`, `WebFetch`, `mcp:blackboard_write`; disallowed tools: `Write`, `Edit`, `NotebookEdit`, `Agent` |  |

| Agent | Use it when | Writes |
|---|---|---|
| `code-reviewer` | Use when the request-review skill dispatches it with a package. Not for security audits. | `review.v2` → `.emberdoor/blackboard/<wave>/code-reviewer.json` |
<!-- gen:agents:end -->

## Skills and subcommands

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `debug-root-cause` | `/emberdoor-workflow:debug-root-cause [failing command or symptom]` | `/emberdoor-workflow:debug-root-cause "npm test -- auth fails with a 500"` |
| `finish-branch` | `/emberdoor-workflow:finish-branch [base-branch]` | `/emberdoor-workflow:finish-branch main` |
| `receive-review` | `/emberdoor-workflow:receive-review [review.v2 file or pull request]` | `/emberdoor-workflow:receive-review .emberdoor/blackboard/feat-csv-1a2b3c4/code-reviewer.json` |
| `request-review` | `/emberdoor-workflow:request-review [base-ref]` | `/emberdoor-workflow:request-review main` |
| `shape-change` | `/emberdoor-workflow:shape-change [what you want to change]` | `/emberdoor-workflow:shape-change "export a report as CSV"` |
| `test-first` | `/emberdoor-workflow:test-first [behaviour to implement]` | `/emberdoor-workflow:test-first "quote a field that holds a comma"` |
| `write-plan` | `/emberdoor-workflow:write-plan [design record or requirement]` | `/emberdoor-workflow:write-plan .emberdoor/blackboard/feat-csv/shape-change.json` |

| Skill | Use it when | Input → output |
|---|---|---|
| `debug-root-cause` | Use when a test, build or running program misbehaves, or when a fix has already failed once. | symptom -> debug.v1 + regression test |
| `finish-branch` | Use when the work on a branch looks complete. | branch + reviews -> verdict |
| `receive-review` | Use when review comments arrive, from an agent or a person, before changing code. | review.v2 -> dispositions |
| `request-review` | Use after finishing a task or feature and before merging it. | commit range -> review.v2 |
| `shape-change` | Use when starting a feature or behaviour change whose design is not yet agreed. | request -> design.v1 |
| `test-first` | Use before writing code that changes behaviour, in any language. | behaviour -> test + code |
| `write-plan` | Use when a change takes more than one task or will be handed to another agent. | design.v1 -> plan.v2 |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `debug-root-cause` | inherited | inherited | you or Claude | all tools |  | no |
| `finish-branch` | inherited | inherited | you or Claude | all tools |  | no |
| `receive-review` | inherited | inherited | you or Claude | all tools |  | no |
| `request-review` | inherited | inherited | you or Claude | all tools |  | no |
| `shape-change` | inherited | inherited | you or Claude | all tools |  | no |
| `test-first` | inherited | inherited | you or Claude | all tools |  | no |
| `write-plan` | inherited | inherited | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- No skill here has been behaviour-tested with a model. Scenarios are in `evals/assets/` and have never been run.
- No prompt is routed to a skill, no write is checked against a design record and nothing counts failed fixes.
- There is no per-discipline level setting. To stop using the skills, disable the plugin.
- A disposition is what the file says. `review-status.mjs` does not run the test a `fixed` entry names.
- `author.kind`, `decidedBy`, the `by` of an approval and `failedBeforeFix` are what the writer put. An agent can write any of them, `human` included, and nothing checks who wrote a record. They state, they do not prove.
- `review-status.mjs` trusts `base` and `head` as each review file states them.
- A round deleted from disk is not detected.
- A round is not detected as left out after its branch was both renamed and rewritten.
- A merge driver in the Git settings of your own account counts as part of Git's automatic merge: what it writes passes without review.
