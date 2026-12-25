---
title: Emberdoor and superpowers
description: "A requirement-by-requirement comparison of Emberdoor with superpowers 7.0.2: what Emberdoor does today, what is planned with its milestone, what is not carried."
sidebar:
  order: 6
last_reviewed: "2026-12-08"
---

## What this page is

This page compares Emberdoor with [superpowers](https://github.com/obra/superpowers), an MIT-licensed plugin by Jesse Vincent that gives a coding agent a set of engineering disciplines. It answers one question: has Emberdoor taken over what superpowers does, and where does each part stand today?

The superpowers facts come from two sources. The first is the plugin itself, version 7.0.2, read on 2026-12-08 from the local plugin cache: all fifteen `SKILL.md` files, their companion files, `hooks/`, `scripts/`, `AGENTS.md`, `README.md` and `RELEASE-NOTES.md`. The second is the parity analysis in `docs/research/parity/superpowers.md`, whose requirement ids and verdicts this page reuses. The Emberdoor facts come from the files named in each row, which were listed and read on the same date. <!-- count-exempt -->

:::note[Changed since this count]
Milestone M92 shipped in release 0.3.1. No asset under `plugins/` names a `superpowers:` skill any more (`grep -rn 'superpowers:' plugins | wc -l` printed 0 on 2026-12-24), and Emberdoor no longer delegates to it. Release 0.3.5 ships the first slice of M93, the incubating plugin `emberdoor-workflow` with seven skills; M93 is not complete. The rest of this page is the comparison as counted on 2026-12-08 and was not recounted.
:::

## The answer

Emberdoor has adopted every functional requirement of superpowers as its own requirement. The analysis recorded fifteen skills, 39 mechanisms and supporting files, and 31 requirements with ids of the form `REQ-SP-nnn`. Each requirement has one home in `ROADMAP.md`: a milestone, or a stated decline. <!-- count-exempt -->

Most of that work is not built yet. As of 2026-12-08 three of the fifteen skills have a base capability in Emberdoor and none of the 31 requirements is fully met. Emberdoor still delegates six disciplines to superpowers when it is installed, and 211 lines under `plugins/` name a `superpowers:` skill. Milestone M92 removes that delegation and milestone M93 ships the owned replacements. Neither milestone has started. <!-- count-exempt -->

## Status totals

Counted on 2026-12-08. Re-run the commands to check the figures.

| What is counted | In Emberdoor today | Planned | Not carried over | Total |
|---|---|---|---|---|
| Skills (base capability) | 3 | 12 | 0 | 15 |
| Mechanisms and supporting files | 3 | 22 | 14 | 39 |
| Requirements `REQ-SP-*` (fully met) | 0 | 29 | 2 | 31 |
| Sister plugins in the marketplace | 0 | 1 | 8 | 9 |

```bash
grep -c '^| REQ-SP-' docs/requirements/parity-register.md                                              # 31
grep '^| REQ-SP-' docs/requirements/parity-register.md | awk -F'|' '{print $7}' | grep -c '^ M[0-9]'  # 29 planned
grep '^| REQ-SP-' docs/requirements/parity-register.md | awk -F'|' '{print $7}' | grep -c '§9'        # 2 not carried over
grep -rn 'superpowers:' plugins | wc -l                                                              # 211
```

"In Emberdoor today" means a file in this repository does the capability. "Planned" means a milestone id in `ROADMAP.md` carries it and no code ships yet. The skill and mechanism figures come from `docs/research/parity/superpowers.md`, which counts its own tables with a script. The sister-plugin row follows the register: `episodic-memory` is declined (REQ-SP-030) and `double-shot-latte` is planned (REQ-SP-020).

## The fifteen skills in detail <!-- count-exempt -->

Each subsection says what the skill makes the agent do, when it triggers, what is enforced by a mechanism and what is only asked of the model. It then gives the Emberdoor requirement ids, what exists in Emberdoor today, what is planned, and what you keep or lose today if superpowers is absent. Milestone exit criteria are summarised from `ROADMAP.md` section 5.14.

### brainstorming

**What it does.** The agent first decides whether the request already says everything that matters. If not, it reads the project before asking anything, then opens with a message of about 200 words that restates the request, reports what it found, and asks one question about the reason behind the request. It alternates short play-backs of what it understood with further questions. Before writing anything it lays out two or three real approaches in a message of their own and recommends one. It sizes the work, writes a short or full design document with an Approaches part, and for a full project sends a fresh subagent to read the document as a builder would. It may offer a browser-based visual companion for mockups, and a throwaway spike.

**When it triggers.** Its description says to use it before any creative work. `using-superpowers` also requires it before plan mode.

**Enforced or asked.** Asked. A block in the skill declares a hard gate ("nothing gets built until the design is approved"), but it is text the model follows. No hook checks it.

**Requirements.** REQ-SP-011 (design before code), REQ-SP-029 (visual companion).

**In Emberdoor today.** `plugins/emberdoor-pmo/skills/write-requirements/SKILL.md` elicits and records requirements as `requirement.v1` artifacts with an ambiguity checklist. It runs the requirements-analyst agent. There is no design-approval step before code.

**Planned.** M93: a `shape-change` skill, a `design.v1` record and a design gate in `guard-write`. The exit criteria require that, with the design discipline at `gate`, a fixture session that edits source before an approved `design.v1` exists is denied, and that the same session below the small-change threshold is not. The visual companion is REQ-SP-029 in M66.

**Difference in mechanism.** Today there is none. When M93 ships, approval is an artifact a hook reads, not a line in the chat.

**Without superpowers today.** You keep requirement elicitation (`write-requirements`) and, for role fleets, the four-step `plugins/emberdoor-business/skills/design-role-fleet/references/brainstorm-fallback.md`. That file asks for a three-sentence intent, three to five non-goals, at most five design-changing questions and recorded assumptions. You lose the approach comparison, the builder check, the written design document and the stop before building.

### writing-plans

**What it does.** The agent turns an approved spec into a plan for an engineer who has not seen the codebase. The plan starts with a header (goal, architecture, spec path), a Global Constraints section copied from the spec, and a Review Focus section naming input classes the tests do not cover. Each task lists its files, an Interfaces block (what it consumes and produces), and steps of one action each: write the failing test, run it, implement, run it, commit. Afterwards the agent runs a five-part self-review: spec coverage, step scan, type consistency, review focus and proportion. It saves the plan under `docs/superpowers/plans/` and asks the human to pick subagent-driven or inline execution.

**When it triggers.** When there is a spec for a multi-step task, before touching code. `brainstorming` hands off to it.

**Enforced or asked.** Asked. The plan is Markdown.

**Requirements.** REQ-SP-012 (plans as a validated contract).

**In Emberdoor today.** `plan.v1` (`plugins/emberdoor-core/schemas/plan.v1.schema.json`) describes waves, not tasks with interfaces and test steps.

**Planned.** M93: a `write-plan` skill, a `plan.v2` contract and `emberdoor plan lint`. The exit criteria require that `plan lint` exits 1 on a task with no test step and on a task that contradicts an accepted decision fact, and exits 0 on a reference plan. `plan.v1` stays byte-identical.

**Difference in mechanism.** Planned: a plan is parsed against a schema, where superpowers relies on Markdown headings and the model's self-review.

**Without superpowers today.** The "planning and elicitation" section of `plugins/emberdoor-quality/references/tdd-fallback.md` says to shape work into waves, each with a gate a reviewer can run as a command and a numeric threshold, and to put the step most likely to invalidate the plan first. You lose task interfaces, the review-focus list and the structured self-review.

### executing-plans

**What it does.** The agent executes a plan itself, in the current session, without a subagent per task. It creates a per-plan workspace and a ledger file `progress.md`, scans the plan for conflicts between tasks that share interfaces, and loads the test-first skill. For each task it runs `task-start` to get the brief, works the steps in order, compares each command's output with the plan's `Expected:` line, and runs `task-done`, which runs the tests and appends the completion line to the ledger only if they pass. It does not pause between tasks. It records every conflict decision as a `Ruling:` line. Four situations stop it: an irreversible operation, a security-sensitive action, a side effect outside the worktree, and a plan too broken to follow. At the end one fresh reviewer examines the whole branch, the agent fixes Critical and Important findings in one pass with a failing test per fix, and it lists every ruling and deferred minor for the human.

**When it triggers.** When the human chose inline execution, or the harness has no subagent tool.

**Enforced or asked.** Mostly asked. One part is a mechanism: the `task-done` script writes the ledger line only on a passing run. The model still has to call it.

**Requirements.** REQ-SP-013 (machine ledger), REQ-SP-020 (executor with stop conditions), REQ-SP-028 (rulings reach the human and memory).

**In Emberdoor today.** Nothing. `plugins/emberdoor-core/workflows/feature-delivery.js` runs waves, not a task ledger.

**Planned.** M93: an `execute-plan.js` workflow and a ledger re-injected after compaction. The exit criteria require that a fixture run interrupted after two tasks resumes at the third from the ledger alone, and that the ledger holds no entry for a task whose check failed.

**Difference in mechanism.** Planned: the ledger is written by code and read back by a hook after compaction. In superpowers the script exists, but the model decides to invoke it.

**Without superpowers today.** You lose the ledger, the pre-flight conflict scan, per-task briefs and the ruling log. The `plugins/emberdoor-quality/references/tdd-fallback.md` file has no equivalent.

### test-driven-development

**What it does.** The agent writes one failing test, runs it and reads the failure to confirm it fails for the expected reason, writes the smallest code that passes, runs it again, then refactors with the suite green. Code written before its test is deleted and rewritten. The skill requires running the project's whole suite, not only the new test, and reporting any failure that run shows. A companion file, `writing-good-tests.md`, lists rules for honest tests: name the production change that would fail the test, assert on behaviour and not on mocks, keep test-only code out of production classes.

**When it triggers.** Any feature, bug fix, refactor or behaviour change. Throwaway prototypes, generated code and configuration are exceptions the agent raises with the human.

**Enforced or asked.** Asked.

**Requirements.** REQ-SP-014 (gate on test-first evidence), REQ-SP-032 (test-quality checks).

**In Emberdoor today.** The "Test-first, reduced" section of `plugins/emberdoor-quality/references/tdd-fallback.md`: six steps from acceptance criterion to refactor, plus a checklist. The playbook `plugins/emberdoor-core/playbooks/feature-delivery.yaml` names a flag `tests_written_before_implementation`; no `.js` or `.mjs` file under `plugins/` reads it.

**Planned.** M93 ships a `test-first` skill and M94 ships the gate. The M94 exit criteria require that, with the test-first discipline at `gate`, a replayed session that writes source before a failing test run is denied, that the replay prints its false-block count, and that a bug-fix fixture whose test never failed is reported as "no fail-first proof".

**Difference in mechanism.** Planned: the order (test written, failing run, source written, passing run) is read from the transcript by a hook.

**Without superpowers today.** You keep the six-step checklist. You lose the delete-and-restart rule, the rationalisation tables, the test-quality rules and any enforcement.

### systematic-debugging

**What it does.** The agent investigates before it fixes. Phase 1 reads errors completely, reproduces the failure, checks recent changes and, in multi-component systems, adds diagnostic output at each boundary to find where the data goes wrong. Phase 2 finds a working example and lists every difference. Phase 3 states one hypothesis, tests it with the smallest change and, if it fails, forms a new hypothesis instead of stacking fixes. Phase 4 writes a failing test, makes one fix and verifies it. After three failed fixes the agent stops and questions the architecture. Companion files cover backward root-cause tracing, defence in depth, condition-based waiting and a script that finds the test that pollutes state.

**When it triggers.** Any bug, test failure or unexpected behaviour, before proposing a fix, and especially under time pressure.

**Enforced or asked.** Asked. The three-fix limit is counted by the model.

**Requirements.** REQ-SP-016.

**In Emberdoor today.** The "Debugging without superpowers" section of `plugins/emberdoor-quality/references/tdd-fallback.md`: seven steps (reproduce, falsifiable belief, cheapest experiment, one change recorded in a file, bisect, prove the cause twice, regression test before the fix). Condition-based waiting is covered by `plugins/emberdoor-quality/skills/quarantine-flaky/SKILL.md` and `plugins/emberdoor-quality/agents/e2e-engineer.md`.

**Planned.** M93: a `debug-root-cause` skill, a `debug.v1` record and a failed-fix counter. The exit criteria require that, with the debug discipline at `gate`, the fourth fix attempt after three failed ones is stopped by the hook and a `debug.v1` record with at least one hypothesis exists.

**Difference in mechanism.** Planned: the counter lives in a hook, not in the model's memory.

**Without superpowers today.** You keep the seven-step loop. You lose the multi-component instrumentation guidance, the pattern-analysis phase, the architecture stop and the tracing and polluter-finding companions.

### verification-before-completion

**What it does.** Before the agent says that work is complete, fixed or passing, it identifies the command that proves the claim, runs it in full, reads the output and exit code, and only then states the claim with the evidence. A table maps claims to what proves them (for example "build succeeds" needs the build command, not a linter). The skill also tells the agent to check a subagent's reported success against the version-control diff.

**When it triggers.** Before any success claim, commit, pull request or hand-off.

**Enforced or asked.** Asked.

**Requirements.** REQ-SP-015.

**In Emberdoor today.** `plugins/emberdoor-core/hooks/stop-verify.mjs` is a Stop hook. In the main session it refuses one of a short list of English phrases when no check it knows passed in the turn. For every other claim, on `Stop` and `SubagentStop`, it rebuilds a `receipt.v1` from the transcript and git, which says `verified` only when a command of the claimed kind ran and passed after the last edit. The receipt is not shown unless `verify.warnings` is on, and `verify.refuse: "claims"` refuses more. A command that only prints or searches (`echo`, `grep`, `git commit`) does not count, and a run whose result is flagged as an error does not count. It stands down when the project is not initialised or the setting is off. The gate page is [verify-before-claiming](/en/reference/gates/verify-before-claiming/). The "Verification before claiming completion, reduced" checklist is in `plugins/emberdoor-quality/references/tdd-fallback.md`.

**Planned.** A `verify-completion` skill. The receipt gate of M94 is in the code; with `verify.refuse: "claims"` it also blocks a lint-only run beside "all tests pass" and an unproved claim of a subagent at `SubagentStop`, which by default are only written in the receipt.

**Difference in mechanism.** This is the one difference that exists in code today: a hook checks the claim, where superpowers asks the model to follow a skill. The hook asks for a verification receipt: a command of the claimed kind, read in full, run in the project after the last edit, finished, with output that does not contradict a pass, on the main session and on subagents. It does not judge whether the tests cover the change.

**Without superpowers today.** You keep the hook and the six-point checklist. You lose the claim-to-evidence table and the rationalisation list.

### requesting-code-review

**What it does.** After a task or before merge, the agent gets the base and head commit hashes, then dispatches a fresh reviewer subagent with a prompt file filled in with a description, the requirements and the two hashes. The reviewer returns strengths, issues graded Critical, Important and Minor, and an assessment. The agent fixes Critical issues at once, fixes Important issues before going on, notes Minor ones, and may push back with evidence.

**When it triggers.** After each task in subagent-driven development, after a major feature, before merge to the main branch.

**Enforced or asked.** Asked.

**Requirements.** REQ-SP-017 (general reviewer from a range-guarded package), REQ-SP-018 (dispositions).

**In Emberdoor today.** Domain reviewers only: the `appsec-reviewer` agent (`plugins/emberdoor-dev/agents/appsec-reviewer.md`) and the `security-review` skill (`plugins/emberdoor-dev/skills/security-review/SKILL.md`). There is no general reviewer for spec compliance and code quality.

**Planned.** M93: a `request-review` skill and a general `code-reviewer` agent working from a range-guarded review package. The exit criteria require a `review.v2` contract and that a `review.v2` with a finding that has no disposition fails `finish-branch`.

**Difference in mechanism.** Planned: the review package is built by code with a fixed commit range, and findings are structured records.

**Without superpowers today.** The table in `tdd-fallback.md` names the reviewing skills as the delegated ones, and the file contains no reduced review procedure. You keep the security reviewers. You lose a general review step.

### receiving-code-review

**What it does.** The agent reads the whole feedback, restates each item, checks it against the codebase and then decides: implement, ask, or push back with technical reasons. It asks about every unclear item before implementing any, because items may be related. It does not open with praise or thanks. When a reviewer asks for a "proper" feature it greps for real use and may propose removing it instead. It implements one item at a time in a set order (blocking, simple, complex) and tests each.

**When it triggers.** When review feedback arrives, before acting on it.

**Enforced or asked.** Asked.

**Requirements.** REQ-SP-018.

**In Emberdoor today.** Nothing.

**Planned.** M93: a `receive-review` skill and a recorded disposition per finding: accepted, rejected with evidence, or deferred. A finding cannot be dropped silently.

**Difference in mechanism.** Planned: the disposition is a field the finish step checks.

**Without superpowers today.** You lose the whole procedure.

### using-git-worktrees

**What it does.** The agent first checks whether it is already inside a linked worktree and, if so, does not create another. Otherwise it asks consent, then uses the harness's native worktree tool if one exists. Only without one does it run `git worktree add`, choosing `.worktrees/` or `worktrees/`, verifying the directory is ignored, and committing a `.gitignore` entry if not. It then runs project setup and a baseline test run, and reports the result.

**When it triggers.** Before feature work that needs isolation and before executing a plan.

**Enforced or asked.** Asked.

**Requirements.** REQ-SP-022; REQ-ORCH-002 for the recorded-isolation check.

**In Emberdoor today.** Agents that write files declare `isolation: worktree`, and the runtime creates the worktree ([`AUTHORING.md`](https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md) section 8). The isolation section of `plugins/emberdoor-core/skills/orchestrate/SKILL.md` covers when to use it. Emberdoor does not run a baseline test pass on creation.

**Planned.** M101: recorded isolation proof and a baseline test run. The exit criteria require that an agent dispatched with `isolation: worktree` that writes outside its worktree is reported with both paths. This happened on 2026-12-08.

**Difference in mechanism.** Planned: a hook detects a write outside the worktree. Superpowers relies on the agent's own check.

**Without superpowers today.** You keep agent worktree isolation. You lose the consent step, the ignored-directory check and the baseline run.

### subagent-driven-development

**What it does.** The agent dispatches a fresh implementer subagent per task and a task reviewer after each, then a whole-branch review at the end. It keeps a per-plan workspace with a ledger, runs a pre-flight conflict scan, never pauses between tasks, and records rulings. Each task has a fix loop of at most five rounds: the first three resume the original implementer, rounds four and five use a fresh implementer on a more capable model. Model choice follows the task: a cheap model for mechanical tasks, a capable one for review. Minor findings go to the ledger and never enter the loop.

**When it triggers.** Executing a plan with independent tasks in the current session.

**Enforced or asked.** Mostly asked. The helper scripts (`sdd-workspace`, `task-brief`, `review-package`) are mechanisms the model chooses to call. The five-round cap is prose, and the release notes record a session that lost it after compaction and ran 18 rounds.

**Requirements.** REQ-SP-019 (capped loops), REQ-SP-020 (executor).

**In Emberdoor today.** `plugins/emberdoor-core/workflows/feature-delivery.js` runs waves of agents with a review wave. It has no per-task review loop.

**Planned.** M93: `execute-plan.js` with implementer and reviewer per task, a capped fix loop with model-tier escalation and recorded adjudication. The exit criteria require that a fix loop stops at the configured round cap and writes an adjudication record.

**Difference in mechanism.** Planned: the cap is code. In superpowers 7.0.2 it is a prose rule inside a skill that the harness truncates after compaction.

**Without superpowers today.** You keep wave-based delivery and the worktree isolation for writers. You lose task-level review loops.

### dispatching-parallel-agents

**What it does.** For two or more independent problems, such as test files failing for unrelated reasons, the agent writes one focused prompt per problem (scope, goal, constraints, expected output), issues all dispatches in one response so they run in parallel, then reads each summary, checks for conflicts and runs the full suite. It does not use the pattern when failures are related or share state.

**When it triggers.** Two or more independent tasks with no shared state.

**Enforced or asked.** Asked.

**Requirements.** REQ-SP-021.

**In Emberdoor today.** `plugins/emberdoor-core/skills/orchestrate/SKILL.md` and `plugins/emberdoor-core/workflows/feature-delivery.js` (which uses `parallel`). Orchestration is a first-class Emberdoor feature.

**Planned.** M101: a fan-out whose declared file sets overlap is refused or warned, naming the files.

**Difference in mechanism.** Planned: overlap is computed from declared file sets, not judged by the model.

**Without superpowers today.** Nothing is lost for the core pattern. Emberdoor owns it.

### finishing-a-development-branch

**What it does.** With work complete, the agent runs the full suite and stops if it fails. It detects whether it is in a normal checkout, a named-branch worktree or a detached HEAD, confirms the base branch, and offers exactly three options: merge locally, push and open a pull request, or keep the branch. For a local merge it re-runs the tests on the merged result before cleaning up. Discarding work happens only when the human asks, after a typed confirmation.

**When it triggers.** Implementation is complete and the tests pass.

**Enforced or asked.** Asked.

**Requirements.** REQ-SP-023.

**In Emberdoor today.** The `publish-release` runbook (`.foundry/runbooks/publish-release.md`) covers releases, not branch completion. `plugins/emberdoor-core/hooks/guard-bash.mjs` blocks force-push (`git-push-force`) and remote hard reset (`git-reset-hard-remote`).

**Planned.** M93: a `finish-branch` skill and a `guard-bash` rule. The decision is fixed with evidence: open findings 0, merged result green, rulings listed. A `review.v2` with an undisposed finding fails `finish-branch`.

**Difference in mechanism.** Planned: the finish step reads review records and test results. Today only the destructive-command gates exist.

**Without superpowers today.** You keep the destructive-command gates. You lose the menu, the merged-result test and the cleanup procedure.

### writing-skills

**What it does.** The agent treats a skill as code to be tested. It first runs a pressure scenario with a subagent without the skill, to record the failure and the excuses the agent gives. It writes the minimal skill that answers those excuses, re-runs the scenario, and closes new loopholes. Before full scenarios it micro-tests the wording: one fresh-context sample per call, a control without the guidance, five or more repetitions per variant, and every flagged match read by hand. It classifies the baseline failure before choosing a form: a skipped rule gets a prohibition plus a rationalisation table, a wrongly shaped output gets a positive recipe, an omitted element gets a required field. A description says only when to use the skill, never what its workflow is, because a model that reads a workflow summary follows the summary. Different skill types (discipline, technique, pattern, reference) are tested differently. Companion files cover persuasion principles, bulletproofing, flowchart conventions and Anthropic's published best practices.

**When it triggers.** Creating or editing a skill.

**Enforced or asked.** Asked, with automated size and layout tests in the superpowers repository.

**Requirements.** REQ-SP-024 (pressure tests), REQ-SP-025 (rationalisations as data).

**In Emberdoor today.** `AUTHORING.md` and `scripts/validate-assets.mjs` check structure, not behaviour. Emberdoor's description rule is the opposite of superpowers': `AUTHORING.md` asks for what the asset does and when to use it.

**Planned.** M93: at least three pressure scenarios per discipline asset under `evals/assets/`, hash-pinned, and a byte ceiling the validator prints. M103 tests whether trigger-only descriptions help on Emberdoor's own assets before any rule changes.

**Difference in mechanism.** Planned: behaviour evidence lives in the repository and is checked in CI. The rationalisation list is a data file used by assets and by gates.

**Without superpowers today.** You lose nothing at runtime. This skill matters to authors of skills.

### using-superpowers

**What it does.** It sets the rule that if there is even a one percent chance a skill applies, the agent must invoke it before any response, including clarifying questions, and it lists twelve excuses that mean the agent is rationalising. Process skills (brainstorming, debugging) come before implementation skills. Subagents are told to ignore it. User instructions override it.

**When it triggers.** Every session start. The plugin's `hooks/hooks.json` registers a `SessionStart` hook for `startup`, `clear` and `compact`, and `hooks/session-start` embeds this skill's text in the injected context.

**Enforced or asked.** The injection is a mechanism. What it injects is a rule the model is asked to follow.

**Requirements.** REQ-SP-010 (routing injected, budgeted and measured), REQ-SP-027 (settings in the Emberdoor configuration file).

**In Emberdoor today.** `plugins/emberdoor-core/hooks/session-start.mjs` injects a compact project state and the list of runbooks. It does not inject discipline routing. `plugins/emberdoor-core/hooks/prompt-context.mjs` exists and is where M93 adds routing.

**Planned.** M93. The exit criteria require that on a committed routing corpus the check prints precision and recall with denominators, that the injected text is byte-identical across two runs, and that `emberdoor doctor` prints a discipline matrix.

**Difference in mechanism.** Planned: routing is injected per prompt, with a token budget, a byte-stable text for prompt caching, and a measured hit rate, and it is not sent to subagents.

**Without superpowers today.** You lose the per-session reminder to look for a skill. Emberdoor's own skills are found through their descriptions.

### diagnosing-superpowers

**What it does.** When a session went badly, the agent interviews the human until the problem is a statement (which session, what was expected, what happened, what is observable), locates the transcripts on disk, and dispatches one analyst per dimension (skill timeline, plan adherence, repeated work, stumbles, quality evidence, request conflicts, cost and time). Every finding must cite `path:line`. It writes a report, can search GitHub issues for matches, and builds a scrubbed bundle only on request.

**When it triggers.** A superpowers session went wrong and the human wants to know why.

**Enforced or asked.** Asked. The citation rule and the redaction steps are prompts to the model and its subagents.

**Requirements.** REQ-SP-026.

**In Emberdoor today.** Nothing equivalent. The `token-budget` skill (`plugins/emberdoor-core/skills/token-budget/SKILL.md`) measures cost only.

**Planned.** M100: a `diagnose-session` skill. The exit criterion requires that on a fixture transcript it cites the line of every claim and its output contains no secret from the fixture.

**Difference in mechanism.** Planned: redaction by allowlist and tested on a fixture. Issue filing is never automatic.

**Without superpowers today.** You lose session diagnosis. Cost measurement remains.

## The 39 mechanisms

The analysis inventoried the hooks, scripts, tests, harness shapes and policy files. Each row gives the verdict and the reason as the register states it. Every row was checked on 2026-12-08 against the superpowers 7.0.2 files: the named file was opened in `hooks/`, `scripts/`, `tests/`, `docs/`, `skills/`, `.opencode/`, `.pi/` or `.hermes-plugin/`, or in `AGENTS.md`, `README.md` and `RELEASE-NOTES.md`, and what it does was confirmed. Where the source differed from the register's wording, the row above states what the source does. "Row" ids M1 to M39 are the analysis's own, written with a letter prefix here only inside this table.

| Row | Mechanism | Verdict | Reason or home |
|---|---|---|---|
| M1 | `hooks/session-start` injects the bootstrap skill | Planned | REQ-SP-010, M93. Emberdoor injects routing, budgeted and measured. |
| M2 | `hooks/run-hook.cmd` polyglot launcher | Not carried over | Emberdoor hooks are Node commands with arguments (`plugins/emberdoor-core/hooks/hooks.json`), so one command runs on three operating systems. |
| M3 | One JSON output shape per harness (`hooks/session-start` branches on environment variables for Cursor, Claude Code, Muse, Copilot CLI and others) | Not carried over | Emberdoor targets Claude Code (deferred decision D24). The lesson, emit exactly one shape, is kept in REQ-SP-031 (M105). |
| M4 | `hooks-cursor.json` | Not carried over | Cursor is a different harness; same deferral. |
| M5 | `executing-plans/scripts/task-start` | Planned | REQ-SP-013, M93. |
| M6 | `executing-plans/scripts/task-done` | Planned | REQ-SP-013, M93: the ledger is written only on a green check. |
| M7 | `sdd-repo` | Planned | REQ-SP-013, M93, in Node standard library. |
| M8 | `sdd-workspace` | Planned | REQ-SP-013, M93: per-plan workspace with an ownership marker. |
| M9 | `task-brief` | Planned | REQ-SP-012 and REQ-SP-013, M93: Emberdoor parses a contract, not Markdown headings. |
| M10 | `review-package` | Planned | REQ-SP-017, M93: range-guarded diff file. |
| M11 | Implementer, task-reviewer, re-review and code-reviewer prompt files | Planned | REQ-SP-017, 019, 020, M93, as Emberdoor agents. |
| M12 | SDD references (fix loop, preflight, batching, resuming, cannot-verify, handling reports, final review) | Planned | REQ-SP-019 and REQ-SP-020, M93. |
| M13 | Model choice by role, per dispatch, with escalation | Planned | REQ-SP-019 and REQ-SP-020, M93, on top of the model registry of milestone M68, which checks each agent's declared model but does not choose per dispatch. |
| M14 | `brainstorming/builder-check-prompt.md` | Planned | REQ-SP-011, M93. |
| M15 | Visual companion server and helper | Planned | REQ-SP-029, M66, after the Track V gate. |
| M16 | `root-cause-tracing.md`, `defense-in-depth.md` | Planned | REQ-SP-016, M93. |
| M17 | `condition-based-waiting.md` and example | In Emberdoor today | `plugins/emberdoor-quality/skills/quarantine-flaky/SKILL.md` and `plugins/emberdoor-quality/agents/e2e-engineer.md` (state-based waits, no sleeps). |
| M18 | `find-polluter.sh` | Planned | REQ-SP-016, M93, as a Node bisector. |
| M19 | `writing-good-tests.md` | Planned | REQ-SP-014 and REQ-SP-032, M93 and M94. |
| M20 | Skill-testing references (subagent testing, bulletproofing, CLAUDE.md testing) | Planned | REQ-SP-024 and REQ-SP-025, M93. |
| M21 | `persuasion-principles.md` | Not carried over | Emberdoor's design pillar is mechanisms over prompts. Counters to rationalisations come from observed data (REQ-SP-025). |
| M22 | `anthropic-best-practices.md` (vendored vendor guidance) | Not carried over | `AUTHORING.md` forbids vendored third-party content. Emberdoor cites, it does not copy. |
| M23 | `discovery.md` (trigger-only descriptions) | Planned | M103: tested on Emberdoor's own assets first, because Emberdoor's rule is the opposite. |
| M24 | `flowcharts.md`, Graphviz conventions, `render-graphs.js` | Not carried over | Needs Graphviz, an external dependency. The kernel has none. |
| M25 | `tests/skill-size` (20,000-character cut) | Planned | REQ-SP-024, M93: a byte ceiling in the validator. |
| M26 | `tests/skill-layout` | Planned | REQ-SP-024, M93. |
| M27 | `tests/explicit-skill-requests` | Planned | REQ-SP-010, M93: routing acceptance eval. |
| M28 | External evaluation harness (`superpowers-evals`, cloned into `evals/`; `docs/testing.md` describes tmux-driven real sessions) | In Emberdoor today | `evals/outcome/` and `evals/lateral-strike/`. REQ-SP-024 adds per-asset scenarios. |
| M29 | `docs/porting-to-a-new-harness.md` | Not carried over | Multi-harness is deferred (D24). REQ-SP-031 keeps assets port-ready. |
| M30 | `AGENTS.md` contribution policy for agent-written pull requests | Planned | REQ-SP-033, M92. |
| M31 | `bump-version.sh` and `.version-bump.json` (one version across twelve manifest fields, with a drift audit) | In Emberdoor today | `plugins/emberdoor-oss/skills/version-bump/SKILL.md` and the version drift checks. |
| M32 | `lint-shell.sh` | Not carried over | Emberdoor ships no shell scripts (`AUTHORING.md` section 0, rule 5: Node standard library). |
| M33 | Codex packaging scripts | Not carried over | Codex is a different harness; deferred (D24). |
| M34 | `render-antigravity-logo.sh` | Not carried over | Marketplace branding, and it needs `rsvg-convert`. |
| M35 | OpenCode in-process injector | Not carried over | Deferred (D24). Lesson kept in REQ-SP-010: the routing text must also reach compaction requests. |
| M36 | pi extension | Not carried over | Deferred (D24). Lesson kept in REQ-SP-010: injected text must be byte-stable so prompt caching is not rewritten. |
| M37 | Hermes plugin | Not carried over | Deferred (D24). Lesson kept in REQ-SP-010: subagents receive no routing text. |
| M38 | Tool-mapping references for six other harnesses | Not carried over | Deferred (D24). REQ-SP-031 keeps skill text in action vocabulary. |
| M39 | `diagnosing-superpowers` case, report, issue and bundle files, and `references/github-issues.md` | Planned | REQ-SP-026, M100. Issue filing is opt-in. |

Counts of this table by command: 3 in Emberdoor today (M17, M28, M31), 22 planned, 14 not carried over.

```bash
grep -c '^| M\([1-9]\|[12][0-9]\|3[0-9]\) ' site/src/content/docs/en/project/emberdoor-and-superpowers.md
```

## Session-start injection, the anti-skip technique and harness packaging

**Session-start injection.** The plugin registers one `SessionStart` hook that runs on `startup`, `clear` and `compact`. The script reads `skills/using-superpowers/SKILL.md` and returns it as extra context, so the rule "check for a skill first" is in context from the first turn. Emberdoor's `session-start.mjs` injects project state and runbooks. Routing is planned in M93 (REQ-SP-010).

**Anti-skip technique.** Skills carry tables of excuses and their rebuttals ("I'll test after", "just this once") and an instruction that the letter of a rule and its spirit are the same. Emberdoor plans to keep the rebuttals as one data file used by both assets and gates (REQ-SP-025, M93), so that a gate and a skill cite the same list.

**Multi-harness packaging.** The 7.0.2 README lists installation for Claude Code, Antigravity, the Codex app and CLI, Cursor, Devin CLI, Factory Droid, Gemini CLI, GitHub Copilot CLI, Grok Build CLI, Kimi Code, OpenCode, Pi, Qwen Code, Hermes Agent and Muse. Emberdoor targets Claude Code only. Milestone M105 decides on evidence whether to change that and keeps the lessons meanwhile (REQ-SP-031).

## Sister plugins

Two plugins of the `superpowers-marketplace` cache are present locally: `superpowers` and `episodic-memory`. The other eight were read on 2026-12-08 from their public repositories, taking each repository URL from the marketplace manifest in `~/.claude/plugins/marketplaces/superpowers-marketplace/.claude-plugin/marketplace.json`. For each one the README, the plugin manifest and the list of files were fetched with a generic client name, and no personal details were sent. Every retrieval succeeded. The verdicts are the register's, restated with what the sources say. <!-- count-exempt -->

**`episodic-memory` 1.6.0 (read locally in full, MIT, same author).** It indexes past conversations from Claude Code, Codex, Cursor, opencode and Oh My Pi into a local searchable store, runs a background sync from a `SessionStart` hook on `startup`, `resume` and `clear`, exposes search and read tools over MCP, and ships a `remembering-conversations` skill and a `search-conversations` agent. Verdict: not carried over as written (REQ-SP-030). It depends on native modules and embedding models, which the Emberdoor kernel does not allow, and reading raw transcripts adds a privacy surface that roadmap section 9 records as a deliberately deferred trade. Recall over Emberdoor's own curated records is planned separately in M102.

**`superpowers-chrome` (https://github.com/obra/superpowers-chrome, retrieved 2026-12-08).** The repository manifest says version 3.3.0 while the marketplace lists 3.0.5. The manifest description calls it beta and very lightly tested. It gives direct browser control through the Chrome DevTools Protocol in two modes: a `browsing` skill with a command-line tool of 17 commands, and an MCP server with a single `use_browser` tool. The README states zero dependencies. It also ships a `browser-user` agent. Verdict: not carried over. Browser automation is outside the discipline scope, and Claude-in-Chrome and Playwright are already available.

**`elements-of-style` (https://github.com/obra/the-elements-of-style, retrieved 2026-12-08).** Version 1.0.0, licence Public Domain in its manifest. It packages William Strunk's 1918 text: a `writing-clearly-and-concisely` skill that lists the rules at a glance, and the full reference, which the README sizes at about 12,000 tokens and opens only while writing or editing. Verdict: not carried over. The `technical-writer` agent carries Emberdoor's own house style, and prose style is not a discipline gap.

**`superpowers-lab` (https://github.com/obra/superpowers-lab, retrieved 2026-12-08).** Version 0.5.0, MIT. Its README calls the skills experimental and still being refined. They are `finding-duplicate-functions` (a two-phase check: function extraction, then model-based clustering of functions with the same intent), `mcp-cli` (use MCP servers on demand through a command-line tool), `using-tmux-for-interactive-commands` and `windows-vm`. Verdict: not carried over. The skills are experimental, none is a discipline, and the analysis marks the plugin for a re-check at a later release.

**`superpowers-developing-for-claude-code` (https://github.com/obra/superpowers-developing-for-claude-code, retrieved 2026-12-08).** Version 0.3.1. Its README describes a `working-with-claude-code` skill holding 42 documentation files copied from the official documentation with a self-update script, and a `developing-claude-code-plugins` skill with workflows for building plugins, plus example plugins. Verdict: not carried over. `AUTHORING.md` and the `design-agent-tools` skill are the owned equivalents, and `AUTHORING.md` forbids vendored third-party content.

**`superpowers-dev` (the `dev` branch of https://github.com/obra/superpowers, retrieved 2026-12-08).** The marketplace entry points at the same repository with `ref` set to `dev`. On the retrieval date the `dev` and `main` manifests both read version 7.0.2, and the `dev` branch head was commit `d3fd711`. Verdict: not carried over. It is a distribution channel, not a capability.

**`claude-session-driver` (https://github.com/obra/claude-session-driver, retrieved 2026-12-08).** Version 4.0.1, MIT. A controller session launches worker sessions in tmux through a command-line tool called `csd`, sends each a task, and reads their lifecycle events from a JSONL file. The README names Claude Code, Codex and Pi as supported workers and says workers run with permissions bypassed and that the events are observation only, so the plugin does not gate tool calls. Verdict: not carried over. Emberdoor orchestrates with subagents and workflows, and process-level workers are a harness concern. The analysis marks it for a re-check.

**`private-journal-mcp` (https://github.com/obra/private-journal-mcp, retrieved 2026-12-08).** Version 2.0.2, MIT. An MCP server for journaling in several sections, with project notes kept in the project and personal notes in the home directory, plus semantic search over local embeddings computed with a transformers library and no external calls. Verdict: not carried over. It overlaps governed memory, and local embeddings need runtime dependencies the kernel does not allow.

**`double-shot-latte` (https://github.com/obra/double-shot-latte, retrieved 2026-12-08).** Version 1.2.0, MIT. A Stop hook intercepts the agent's attempt to stop, and a separate Claude instance judges from recent context whether work should continue. It needs Claude Code and `jq`. Verdict: planned. REQ-SP-020 in M93 provides continuous execution with deterministic stop conditions instead of a decision judged by a model.

## Where Emberdoor delegates today

Counted on 2026-12-08 over `plugins/`. M92 has to replace every one of these lines, and its exit criterion is that the count reaches 0.

```bash
grep -rn 'superpowers:' plugins | wc -l                       # 211 lines
grep -rl 'superpowers:' plugins | wc -l                       # 132 files
grep -rl 'superpowers' plugins | wc -l                        # 144 files name superpowers in any form
grep -rno 'superpowers:[a-z-]*' plugins | wc -l               # 213 occurrences (some lines name two skills) <!-- count-exempt -->
```

By Emberdoor plugin:

| Plugin | Lines | Files | Representative paths |
|---|---|---|---|
| `emberdoor-dev` | 54 | 33 | `plugins/emberdoor-dev/agents/fastapi-engineer.md`, `plugins/emberdoor-dev/agents/domain-modeler.md` |
| `emberdoor-quality` | 33 | 12 | `plugins/emberdoor-quality/agents/test-strategist.md`, `plugins/emberdoor-quality/references/tdd-fallback.md` |
| `emberdoor-growth` | 26 | 13 | `plugins/emberdoor-growth/agents/audience-builder.md`, `plugins/emberdoor-growth/agents/launch-strategist.md` |
| `emberdoor-pmo` | 16 | 9 | `plugins/emberdoor-pmo/agents/risk-manager.md`, `plugins/emberdoor-pmo/skills/roadmap/SKILL.md` |
| `emberdoor-ops` | 14 | 12 | `plugins/emberdoor-ops/agents/cloud-architect.md`, `plugins/emberdoor-ops/skills/containerise/SKILL.md` |
| `emberdoor-economics` | 13 | 9 | `plugins/emberdoor-economics/agents/business-case-analyst.md`, `plugins/emberdoor-economics/skills/ai-spend-report/SKILL.md` |
| `emberdoor-data` | 13 | 8 | `plugins/emberdoor-data/agents/mlops-engineer.md`, `plugins/emberdoor-data/agents/model-evaluator.md` |
| `emberdoor-ai` | 12 | 8 | `plugins/emberdoor-ai/agents/llm-evaluator.md`, `plugins/emberdoor-ai/skills/build-rag-pipeline/SKILL.md` |
| `emberdoor-oss` | 11 | 9 | `plugins/emberdoor-oss/agents/community-manager.md`, `plugins/emberdoor-oss/agents/governance-architect.md` |
| `emberdoor-research` | 10 | 10 | `plugins/emberdoor-research/agents/technical-writer.md`, `plugins/emberdoor-research/agents/domain-researcher.md` |
| `emberdoor-business` | 5 | 5 | `plugins/emberdoor-business/agents/evidence-grader.md`, `plugins/emberdoor-business/skills/design-role-fleet/SKILL.md` |
| `emberdoor-legal` | 2 | 2 | `plugins/emberdoor-legal/agents/privacy-engineer.md`, `plugins/emberdoor-legal/agents/compliance-engine.md` |
| `emberdoor-core` | 2 | 2 | `plugins/emberdoor-core/workflows/feature-delivery.js`, `plugins/emberdoor-core/test/outcome-judge.test.mjs` |
| Total | 211 | 132 | |

By superpowers skill:

| Skill named | Occurrences | Files | Representative paths | Emberdoor replacement |
|---|---|---|---|---|
| `superpowers:verification-before-completion` | 64 | 64 | `plugins/emberdoor-economics/agents/business-case-analyst.md`, `plugins/emberdoor-economics/skills/ai-spend-report/SKILL.md` | `verify-completion`, M94 |
| `superpowers:brainstorming` | 46 | 43 | `plugins/emberdoor-economics/skills/business-plan/SKILL.md`, `plugins/emberdoor-economics/agents/cost-engineer.md` | `shape-change`, M93 |
| `superpowers:systematic-debugging` | 39 | 34 | `plugins/emberdoor-ops/agents/container-engineer.md`, `plugins/emberdoor-ops/agents/kubernetes-engineer.md` | `debug-root-cause`, M93 |
| `superpowers:test-driven-development` | 27 | 24 | `plugins/emberdoor-core/workflows/feature-delivery.js`, `plugins/emberdoor-dev/agents/angular-engineer.md` | `test-first`, M93 and M94 |
| `superpowers:writing-plans` | 24 | 23 | `plugins/emberdoor-ops/skills/provision-environment/SKILL.md`, `plugins/emberdoor-dev/agents/identity-engineer.md` | `write-plan`, M93 |
| `superpowers:requesting-code-review` | 11 | 11 | `plugins/emberdoor-dev/agents/appsec-reviewer.md`, `plugins/emberdoor-ops/agents/iac-engineer.md` | `request-review`, M93 |
| `superpowers:receiving-code-review` | 1 | 1 | `plugins/emberdoor-quality/references/tdd-fallback.md` | `receive-review`, M93 |
| `superpowers:` with no skill name | 1 | 1 | `plugins/emberdoor-quality/references/tdd-fallback.md` (the detection command prints "superpowers: not installed") | none needed |

By file kind, the 132 files are 66 agent files, 63 skill files, 1 reference file (`tdd-fallback.md`), 1 workflow (`feature-delivery.js`) and 1 test. Seventy more lines name superpowers without the colon form, for example in prose. The validator rule that M92 adds fails on `superpowers:` under `plugins/` and keeps a shrinking list of allowed sites. <!-- count-exempt -->

## How Emberdoor improves each requirement

Each row ties a requirement to the text of `docs/research/parity/superpowers.md` section 4 and says whether the improvement exists in code today. "Planned" always carries the milestone id.

| Id | Improvement over what superpowers does | In code today? |
|---|---|---|
| REQ-SP-001 | The texts that govern contributors say Emberdoor owns its disciplines, instead of declaring a dependency. | Planned, M92 |
| REQ-SP-002 | No asset names a `superpowers:` skill, and the validator fails if one does. | Planned, M92 |
| REQ-SP-003 | The two fallback files are deleted once the owned skills exist, so no reduced path remains. | Planned, M92 |
| REQ-SP-004 | The outcome eval compares Emberdoor with and without itself, not Emberdoor plus superpowers. | Planned, M84 |
| REQ-SP-005 | Declined: no coexistence detection (D28). | Not carried over |
| REQ-SP-006 | Site, README and NOTICE describe Emberdoor as self-contained. | Planned, M92 |
| REQ-SP-010 | Routing text is injected per prompt, budgeted in tokens, byte-stable, measured for precision and recall, and withheld from subagents. | Planned, M93 |
| REQ-SP-011 | Design approval is a validated record that a hook reads, not a chat line. | Planned, M93 |
| REQ-SP-012 | A plan is parsed and linted against `plan.v2`, so a malformed plan fails before execution. | Planned, M93 |
| REQ-SP-013 | The execution ledger is machine-written and re-injected after compaction. | Planned, M93 |
| REQ-SP-014 | Test-first order is read from the transcript by a gate, and its false-block count is printed. | Planned, M94 |
| REQ-SP-015 | A completion claim needs a receipt: the right kind of command, success, started after the last edit, subagents covered. The base Stop gate is in code today. | Base gate in code today (`plugins/emberdoor-core/hooks/stop-verify.mjs`); receipts too; every unproved claim is refused only with `verify.refuse: "claims"`; M94 is not finished |
| REQ-SP-016 | Hypotheses are recorded and the stop after N failed fixes is counted by a hook. | Planned, M93 |
| REQ-SP-017 | One reviewer covers spec and quality from a review package with a fixed commit range. | Planned, M93 |
| REQ-SP-018 | Each finding ends as accepted, rejected with evidence, or deferred. | Planned, M93 |
| REQ-SP-019 | Fix loops have a cap in code, escalate model tier, and end in a recorded adjudication. | Planned, M93 |
| REQ-SP-020 | The plan executor has per-task review and deterministic stop conditions. | Planned, M93 |
| REQ-SP-021 | Overlapping file sets in a parallel fan-out are refused or warned, naming the files. Fan-out itself is in code today. | Fan-out in code today (`plugins/emberdoor-core/skills/orchestrate/SKILL.md`); overlap check planned, M101 |
| REQ-SP-022 | Worktree creation records isolation proof and a baseline test run. Isolation itself is in code today. | Isolation in code today (`AUTHORING.md` section 8); proof planned, M101 |
| REQ-SP-023 | Finishing is a fixed decision with evidence: open findings 0, merged result green, rulings listed. | Planned, M93 |
| REQ-SP-024 | Each discipline asset ships hash-pinned pressure scenarios, run in CI. | Planned, M93 |
| REQ-SP-025 | Rationalisation rebuttals are one data file shared by assets and gates. | Planned, M93 |
| REQ-SP-026 | Session diagnosis cites evidence, redacts by allowlist and never files an issue automatically. | Planned, M100 |
| REQ-SP-027 | All discipline settings sit under one key in the Emberdoor configuration file, with profiles. | Planned, M93 |
| REQ-SP-028 | Decisions made on the human's behalf are listed to the human and written to memory. | Planned, M93 |
| REQ-SP-029 | A visual companion reusing the office server pattern. | Planned, M66 |
| REQ-SP-030 | Declined on privacy grounds. | Not carried over |
| REQ-SP-031 | Discipline assets use harness-neutral wording so a later port is cheap. | Planned, M105 |
| REQ-SP-032 | Test-quality checks (mirror assertions, mock assertions) feed the test-first gate. | Planned, M94 |
| REQ-SP-033 | `CONTRIBUTING.md` gains a policy for agent-authored pull requests. | Planned, M92 |
| REQ-SP-034 | Published limits name what the disciplines cannot enforce. | Planned, M89 |

The ids 007 to 009 were never issued by the analysis.

## What Emberdoor has that superpowers does not

These exist in the repository today. They are a different scope, not a claim that one plugin is better.

- **Gates as hooks.** Emberdoor's guard hooks (`plugins/emberdoor-core/hooks/guard-bash.mjs`, `plugins/emberdoor-core/hooks/guard-write.mjs`, `plugins/emberdoor-core/hooks/stop-verify.mjs`) deny an action in code instead of asking the model to refrain. Each gate has a reference page. Start from the [gate reference](/en/reference/gates/) and the [gates concept page](/en/concepts/gates/).
- **Governed memory.** Facts are stored with a type and a status, indexed first and retrieved on demand. See [memory](/en/concepts/memory/).
- **Contracts between agents.** Handoffs are validated artifacts, not free text. See [contracts](/en/concepts/contracts/).
- **Vertical plugins.** Emberdoor ships plugins for quality, operations, legal, economics and other areas that superpowers does not cover.

## What is not carried over, and why

- **REQ-SP-005, coexistence.** The maintainer decided Emberdoor does not detect, test or configure itself around an installed superpowers (roadmap D28).
- **REQ-SP-030, transcript recall.** Reading raw transcripts adds a privacy surface. Roadmap section 9 records it as a deliberately deferred trade, to be revisited after a threat model.
- **Multi-harness packaging, nine mechanisms (M2, M3, M4, M29, M33, M35, M36, M37, M38).** Emberdoor targets Claude Code (D24). REQ-SP-031 keeps the wording portable.
- **M21, persuasion principles.** Emberdoor's rule is mechanisms over prompts, so counters come from observed data.
- **M22, vendored vendor guidance.** `AUTHORING.md` forbids vendored third-party content.
- **M24, Graphviz flowcharts.** They need an external dependency, and the kernel has none.
- **M32, shell lint.** Emberdoor ships no shell scripts.
- **M34, logo rendering.** It is marketplace branding, not a capability.
- **Eight sister plugins.** Each reason is in the section on sister plugins above.

## Evidence and measurements

Neither project has published an outcome measurement that this page can cite to say one is better.

- **superpowers.** The 7.0.2 `README.md` names an external evaluation harness, `superpowers-evals`, for skill-behaviour tests and contains no comparison of task outcomes with and without the plugin. `RELEASE-NOTES.md` records observed incidents that drove changes, such as a session where subagent-driven development lost its five-round limit after compaction and ran 18 fix rounds. The `episodic-memory` README carries a testimonial written by a model, which is not a measurement.
- **Emberdoor.** `evals/outcome/README.md` states the status plainly: designed, not run. No arm has been executed, no result exists, and no claim about Emberdoor's effect on task outcomes may be made from that directory. Milestone M84 plans the run and says the answer may be "within noise" or "worse". The Emberdoor gates in this page are mechanisms that exist; whether they improve outcomes is unmeasured.

This page therefore compares mechanisms and requirements, not results.

## Using Emberdoor without superpowers today

Emberdoor detects superpowers at run time. When it is installed, the quality assets delegate to it. When it is absent, they follow reduced checklists and say which path they took. Two fallback files ship:

- `plugins/emberdoor-quality/references/tdd-fallback.md`. It holds a delegation table and four reduced procedures: test-first (six steps and a checklist), debugging (seven steps), verification before claiming completion (six checks, with a `partial` hand-off when one fails), and planning and elicitation (concrete-example questions, given/when/then criteria, waves with runnable gates). It is thinner than the superpowers skills and says so.
- `plugins/emberdoor-business/skills/design-role-fleet/references/brainstorm-fallback.md`. It holds a four-step procedure for settling intent before drawing a role fleet: three intent sentences, three to five non-goals, at most five design-changing questions, and recorded assumptions. It does not replace a full brainstorming session, and the skill's report says so.

You keep memory, contracts, every gate, orchestration, worktree isolation for agents, and every vertical. You lose the depth of the full test-first and debugging methods, the design-approval stop, task plans with interfaces, the execution ledger, the review loops and session diagnosis, until the milestones named above ship. The [FAQ](/en/project/faq/) answers the same question briefly.

## Milestones named on this page

Each milestone id below was checked in `ROADMAP.md` on 2026-12-08: the id exists, and the description matches its title. The last column counts ticked boxes against all boxes in its section.

| Id | Title in `ROADMAP.md` | Boxes ticked |
|---|---|---|
| M66 | Agent office | 0 of 13 |
| M68 | Model registry and routing policy | 6 of 8 |
| M84 | Outcome eval at about 50 items, run | 0 of 16 |
| M89 | Published limits | 0 of 6 |
| M92 | Independence from superpowers | 0 of 7 |
| M93 | Emberdoor-owned discipline pipeline | 0 of 11 |
| M94 | Verification receipts and the stack-aware completion gate | 3 of 8 (2026-12-24) |
| M100 | Gate telemetry and runtime cost, measured | 0 of 10 |
| M101 | Orchestration that stops safely: budgets, checkpoints, stop reasons, salvage | 0 of 8 |
| M102 | Learning within the one memory model, and memory that stays fast | 0 of 6 |
| M103 | Catalogue quality gates: activation testing, collisions, freshness | 0 of 8 |
| M105 | Pilot harness, and the portability decision | 0 of 4 |

```bash
for m in 66 68 84 89 92 93 94 100 101 102 103 105; do
  awk -v m="#### M$m " 'index($0,m)==1{f=1;print;next} f&&/^#### /{exit} f{ if($0 ~ /^- \[x\]/)t++; if($0 ~ /^- \[[ x]\]/)a++ } END{print "   ticked/total:", t+0 "/" a+0}' ROADMAP.md
done
```

Only M68 has started, which is why this page cites it as an existing registry that checks each agent's declared model. Every other milestone here is unstarted.

## Versions compared

| Item | Value |
|---|---|
| superpowers | 7.0.2, read on 2026-12-08 from the local plugin cache. `package.json`, `.claude-plugin/plugin.json` and `gemini-extension.json` each read `7.0.2`, and the top heading of `RELEASE-NOTES.md` is `v7.0.2 (2026-11-03)`. No commit hash can be verified: the cache holds no git history, so the version string and that heading are the only pins. |
| superpowers licence | MIT, author Jesse Vincent. No superpowers code is copied into Emberdoor, and `NOTICE` carries the attribution. |
| Marketplace | `superpowers-marketplace`, metadata version 1.0.13 |
| `episodic-memory` | 1.6.0, read on 2026-12-08 from the local cache |
| Other eight sister plugins | Read from their public repositories on 2026-12-08, as listed in the section on sister plugins. The `superpowers-chrome` repository reads 3.3.0 where the marketplace lists 3.0.5; the other manifests match the listing. |
| Emberdoor | `main` at version 0.2.10 on 2026-12-08 |
| Source of the requirements | `docs/research/parity/superpowers.md` and `docs/requirements/parity-register.md` |
| Source of the mapping | `ROADMAP.md` section 5.14 |

A later superpowers release can add capabilities this comparison does not cover.
