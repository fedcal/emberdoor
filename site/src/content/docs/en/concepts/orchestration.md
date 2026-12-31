---
title: Orchestration
description: Three execution mechanisms and when each is right, waves and gates, the three-level nesting limit, SendMessage, the context firewall and worktree isolation.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Orchestration costs real tokens: a plan, a dispatch prompt per agent, a synthesis pass. Pay it only
when the work genuinely splits. The first decision is always whether to orchestrate at all.

| Signal | What to do |
|---|---|
| One specialist covers the whole task | Delegate once. No orchestration |
| Independent areas that do not need each other's output | Orchestrate, one wave |
| Stages where each needs the previous stage's result | Orchestrate, several waves |
| Discovery of unknown size — audit every route, migrate every module | Scout first, then a dynamic workflow |

If the answer is no, say so in one line and proceed. Ceremony around a one-step task is a defect,
not diligence.

## Three mechanisms

They are not interchangeable. Choosing the wrong one is the most common way an orchestrated run
becomes more expensive than doing the work directly.

| Mechanism | How it runs | Right when | Wrong when |
|---|---|---|---|
| **In-session fan-out** | `Agent` calls from the `emberdoor-orchestrator` agent | 2–6 specialists, and you want to steer between waves | The item list is only known at runtime, or the work exceeds one context |
| **Dynamic workflow** | A script in `workflows/`, run with the `Workflow` tool | The item list is discovered at runtime and the same treatment applies to each item: audit sweep, migration, per-file review | The steps need human judgement between them |
| **Headless fan-out** | `claude -p` processes | CI, or work larger than a single session's context | You want to intervene mid-run; the CLI is not authenticated |

`emberdoor-core` ships three workflows — `feature-delivery.js`, `audit-sweep.js` and
`compliance-sweep.js` — and two playbooks, `feature-delivery.yaml` and `audit.yaml`.

The headless driver ships with the kernel at `${CLAUDE_PLUGIN_ROOT}/scripts/fanout.mjs`. It reads a
JSON array of work items, spawns one `claude -p` process per item at a fixed concurrency, and
collects the results into a JSON file — nothing is streamed back into a parent conversation.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fanout.mjs" \
  --items routes.json \
  --prompt "Audit {{item}} for missing authorisation checks" \
  --concurrency 4 \
  --allowed-tools "Read,Grep,Glob" \
  --out audit-results.json
```

`--items` takes a file or `-` for stdin. `{{item}}` and `{{index}}` are substituted into the
prompt. `--dry-run` prints the commands without running them, `--model` and `--mcp-config` are
passed through, and the process exits 1 if any item failed; `--concurrency` defaults to 4 and the output is `{ items, failures, results }`. Step by step: [Run a headless fan-out](/en/how-to/run-headless-fanout/).

:::caution[It needs an authenticated CLI]
Each item is a real `claude -p` process, so `claude` must be on `PATH` and authenticated — in CI
that means providing credentials to the runner. The tool allowlist defaults to `Read,Grep,Glob`:
widen it deliberately, because every spawned process inherits whatever you grant.
:::

### What a workflow may and may not do

A workflow is plain JavaScript with top-level `await` and a pure-literal `meta` export naming the
phases. It runs as the body of an async function, so a top-level `return` is legal. Inside it you get `agent(prompt, opts)`, `parallel(thunks)`, `pipeline(items, ...stages)`,
`phase(title)`, `log(msg)`, `args`, `budget` and `workflow(nameOrRef, args)`.

`Date.now()`, `new Date()` and `Math.random()` **throw**. Determinism is the point: a workflow that
cannot observe the clock produces the same run twice, which is what makes it rerunnable. Pass a
timestamp through `args` when you need one.

Prefer `pipeline()` to `parallel()`. A barrier that waits for every prior result is right only when
a stage genuinely needs all of them at once; `audit-sweep.js` uses a pipeline over every
(subsystem × lens) pair so a slow lens never blocks a fast one.

## Waves and gates

A **wave** is a set of tasks none of which needs another's output. Two tasks belong in the same wave
only if neither consumes the other's result. Getting this wrong is what produces agents waiting on
files that do not exist yet.

A **gate** is the condition for advancing. It has two parts:

1. Every artifact the wave produced validates against its contract. The `validate-contract` hook
   reports violations automatically; the orchestrator re-dispatches the failing agent **with the
   validation errors**, rather than repairing the artifact itself.
2. The wave's own exit criteria from `plan.v1`, which the schema describes as machine-checkable —
   a count, a threshold, a command that must pass, not "looks good".

The orchestrator's own instructions say that if a gate fails twice, the run stops and escalates (no hook enforces this count) to the user with what failed, what was tried,
and the two or three options available. Silently lowering the bar is the failure mode gates exist
to prevent.

`feature-delivery.js` shows the shape: Analysis produces requirements, an ADR and a threat model in
parallel; Implementation runs only once the contracts are agreed; Convergence reviews the result
against what Analysis decided.

## Nesting, and what subagents cannot do

Subagents nest **up to three levels** below the main conversation. At the depth limit the `Agent`
tool is simply withheld, so a fourth-level spawn does not error dramatically — the tool is not
there. Cap it lower with `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`.

Spend the depth deliberately. A specialist that needs to split its own work may fan out once more;
a third level almost always means the decomposition above it was wrong.

These tools are **always withheld** from subagents at any depth:

`AskUserQuestion`, `CodeHost`, `EndConversation`, `EnterPlanMode`, `ExitPlanMode`, `propose_skills`,
`ScheduleWakeup`, `WaitForMcpServers`, `Workflow` (sub-agents page, read 2026-12-17). A subagent that runs in
the background keeps a shorter list still: `AUTHORING.md` §1.3 names it.

`TaskOutput` was removed from Claude Code altogether (2.1.332); a background task's output file is
read with `Read`.

Two consequences that shape every design here. A subagent cannot ask the user anything, so a
question must travel back up as an open question in its handoff and be asked by the main
conversation. And a subagent cannot start a workflow, so the workflow mechanism belongs to the main
conversation only — you cannot nest a workflow inside a fan-out.

### SendMessage

Agents communicate with `SendMessage`; `emberdoor-orchestrator` declares no `tools` list, so it
inherits it, with `Agent`, from the session. The rule that matters is not about the tool but about what you put in it: pass
artifact **paths**, never artifact contents. Pasting a file into a dispatch prompt charges the
parent for it and then charges the child for it again.

Each dispatch carries three things: the exact paths to read, the output contract id, and the
instruction to write results with `blackboard_write` and return at most 300 tokens.

## The context firewall

A subagent has its own context window, which is the entire reason to use one. If it returns
everything it read, the parent pays for all of it and the isolation bought nothing.

The `SubagentStop` hook measures the returned message and denies anything over three times
`handoffSummaryTokenBudget` — 900 tokens by default — with instructions to write the full output to
the blackboard and reply with the path, a summary within budget, and any blocking question.

It runs at `enforcement: gate` and `warn`, and not at `off`. The orchestrator returns `handoff.v2`. See [Gates](/en/concepts/gates/) for the full matrix.

## Worktree isolation for concurrent writers

Agents that write files **while other agents are also writing files** must declare
`isolation: worktree`. Read-only agents — audit, research, review — must not: the setup cost buys
nothing when there is nothing to conflict over.

Worktrees are created at `.claude/worktrees/<name>/`. Gitignored files that are nevertheless needed
inside them go in `.worktreeinclude` at the repository root.

**Emberdoor registers no `WorktreeCreate` hook, and nothing links Emberdoor state into a worktree.**
The event exists, but a hook on it aborts worktree creation on any non-zero exit — too heavy a
failure mode for a convenience. So know what actually arrives:

- Whatever of `.emberdoor/` is **committed** — memory, runbooks, config — arrives through git, like
  any other tracked file.
- `.emberdoor/blackboard/` is gitignored, so it is **absent from a fresh worktree and per-worktree
  once created**. An artifact an agent writes there is invisible to the main checkout and to its
  sibling agents. An isolated agent must therefore hand its artifact back in its return value, or
  write it under the main checkout, which it resolves from the hook `cwd` — not from
  `${CLAUDE_PROJECT_DIR}`, which does not follow a worktree.
- In a project where `.emberdoor/` is gitignored entirely, a worktree agent starts with **no Emberdoor
  state at all**. List what must travel in `.worktreeinclude`, as real files: the runtime copies
  entries one by one and **skips symlinks**, logging `Skipping symlink in .worktreeinclude`, so a
  directory holding any arrives incomplete while appearing to have been copied.

The practical consequence: use `isolation: worktree` for agents that write **source files** in
parallel, which is what it is for. Do not use it for agents whose whole job is to exchange
artifacts through the blackboard — they would each be writing into a private copy.

## Files that two subagents were given

A dispatch prompt can declare what its subagent may write, on a line of its own: `Writes: src/api/**, docs/api.md`,
or `Writes: none`. A path with a space goes in backticks. Before the subagent is sent out, the `fan-out-overlap` gate
compares that line with those of the subagents still at work in the same session:

| The other subagent | What happens |
|---|---|
| is at work on one of those files | the dispatch is refused and the files are named |
| may still write them, and nobody can tell | you are asked |
| is over | the dispatch goes |

It cannot be told in four cases. The other one closed its turn, but a command or a subagent it left in the background
has not ended, and its end wakes it. It has written nothing for 30 minutes (`orchestration.silentMinutes`).
You were asked about it and it has not started. Its transcript cannot be read. In a run with nobody to
answer, Claude Code takes the question as a no. A subagent may give a part of its own files to one it sends out.

What this does not do:

- **It covers one session.** Two sessions open on the same project do not see each other's subagents.
- **Paths are separated by commas.** After the 200th, the others are named and not compared.
- **It is a declaration, not a fence.** A subagent that writes elsewhere is not stopped, and a dispatch that declares
  nothing is not looked at. A part of the line that is not understood is named and not compared.
- **A dispatch that never became a subagent** holds its files for two minutes, because the gate is not told that you
  refused it.
- `orchestration.overlap` set to `"warn"` only says so, and `"off"` does not look.

A subagent that is over holds nothing, and a message starts it again. So the same gate looks at `SendMessage`: the
subagent takes its files again, or the message is refused, or you are asked, by the table above. A message with a
`Writes:` line is compared also when the subagent is still at work; without one, a message to a subagent at work is let through.

The subagent can be addressed by its id or by the name it was sent out with. In a session where files were declared, you are asked
about a name that two were given. A name that no subagent was given gets a note, because it may be another session, and those are not
looked at.

Claude Code's documentation says that hooks see every built-in tool but one, and `SendMessage` is not that one. The hook was
tested by itself. Neither a message nor a name has been seen going through it in a live session.

## Before the turns or the context run out

A subagent is told at 70% of its turn limit (`orchestration.checkpointAt`) to write down what it has as a `partial` handoff, and
again two turns before the end if it did not. When the context of a run passes 80% of its window
(`orchestration.contextPressure.at`), it is told to write a handoff, and until it did the gate `context-checkpoint` refuses its next
step, whatever that is: a command, an edit, a read, a dispatch. Reads are refused too, because they fill what is left.

- **What is let go**: writing the handoff, ending the run with its report, stopping a task, a question to you, a message.
- **How it is written**: with `blackboard_write`, or as a file on the blackboard by an agent that does not have that tool. A file
  that does not satisfy the `handoff.v2` contract is refused, and the reason says what is wrong. The agent is told a name
  for it that holds a piece of the id of its run, for example `scout-d407ea1a-checkpoint`: two runs of one agent in one wave do
  not replace each other's. A handoff that would replace anything but this run's own checkpoint is refused.
- **Afterwards** every step goes again, until the context has been compacted and is full once more.
- **To change it**: `orchestration.contextPressure.checkpoint` is `required` at first. `advised` keeps the note and refuses nothing,
  `off` says nothing. `enforcement: warn` refuses nothing either.

The gate checks that a handoff was written, not that it is complete. It runs before every tool call and starts a
process each time: about 65 ms on a busy Mac with a transcript of 20 MB (measured on 31 December 2026).

The 80% is a share of the whole window. If you set a smaller limit for automatic compaction, the context may be
compacted before that point, and then nothing is said. When Claude Code does not give the size of the window, nothing
is measured.

`emberdoor orchestration report` prints for each wave how many subagents left work on disk, how many were stopped at
their limit, and how much interrupted work was salvaged. Work counts as salvaged only if the subagent, or a later one, finished
it and all its work is there when you run the report: each artifact on the blackboard, each commit on a branch. If one of two
commits was thrown away, the report says "a part of its work: 1 of 2" and does not count it as salvaged.

A commit is the subagent's only if all of this holds:

- it was not there when the subagent started, and neither was its content on another branch;
- it was made while a command of the subagent ran;
- git named it in the output of that command, or it was made in the worktree created for the subagent. A commit that was only
  pulled in does not count.

After an amend, a squash or a rebase the report looks for the content instead of the id. When nobody can tell, the report says "not
known" and leaves the subagent out of the percentage. That happens:

- with a `git commit --quiet` or a merge in a folder that others use too;
- when a commit is made in the main checkout, or in a worktree not created for a subagent, while a command of the subagent runs. The
  subagent's own commits are then "not known" too, even in its own worktree. With parallel waves this is ordinary, so expect it;
- when two commits changed the same file and were then squashed into one;
- with a commit in a repository inside this one;
- when the worktree was removed before the stop was recorded.

One case is not seen at all: a quiet commit in a repository elsewhere on your disk, or in a worktree the subagent made and then removed
together with its branch. The subagent then seems to have left nothing.

## Loops with an end

`emberdoor orchestration loop` counts the iterations of work repeated until a condition holds, and gives the loop a named end:
the goal was met, somebody gave up, it failed, or it reached its limit. Whoever starts a loop sets the limit. If a line of its journal cannot be
read, no further iteration is granted until you repair it, because that line may be the end of the loop.

## The procedure, end to end

1. **Recall.** `memory_search` for prior decisions in this area. A plan that contradicts a recorded
   decision without acknowledging it is wrong by construction.
2. **Plan.** Load a playbook or derive the waves. Write `plan.v1` to
   `.emberdoor/blackboard/plan/orchestrator.json`.
3. **Dispatch.** One agent per task, the most specific one available, given paths and an output
   contract. Never spawn an agent whose output you cannot describe in advance — if you cannot state
   its contract, the task is not defined yet.
4. **Gate.** Confirm every artifact validates. Re-dispatch failures with the errors.
5. **Synthesise.** Read summaries with `blackboard_read`, not `full`. Write the answer yourself.
   Where two specialists disagree, say so and say which is better supported — do not average them.
6. **Record.** `memory_write` for every decision, constraint and risk the run produced. This is the
   step that makes the next run cheaper, and the step most often skipped.
