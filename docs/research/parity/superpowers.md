# Parity requirements: superpowers 7.0.2 → Emberdoor's own disciplines

Requirement prefix: `REQ-SP`. Status of every requirement: **proposed, not decided** (ordering is
gated by Track V, decision D24). Language: English. No source text is copied; behaviour is described
in Emberdoor's own words, short identifiers (skill, script and hook names) are kept.

---

## 1. Header

| Field | Value |
|---|---|
| Source | `obra/superpowers`, plugin `superpowers` |
| Version analysed | **7.0.2** (`.claude-plugin/plugin.json`, `package.json`, `gemini-extension.json` all read `7.0.2`; RELEASE-NOTES top entry `v7.0.2 (2026-11-03)`) |
| Commit | **not verified** — the install cache holds no `.git`; the version string is the only pin |
| Location read | `~/.claude/plugins/cache/superpowers-marketplace/superpowers/7.0.2` |
| Licence | MIT (`LICENSE`, `plugin.json` `"license": "MIT"`), author Jesse Vincent |
| Sister plugin analysed | `episodic-memory` **1.6.0**, MIT, same author (`~/.claude/plugins/cache/superpowers-marketplace/episodic-memory/1.6.0`) |
| Marketplace manifest | `superpowers-marketplace` metadata version `1.0.13`, 10 plugins listed (core + 9 sisters, §3.4) |
| Date of analysis | 2026-12-08 |
| Emberdoor baseline | worktree `research/parity-superpowers`, branched at `8faf139` (phase1/integration line); main = v0.2.9 |
| Read in full | all 15 `SKILL.md`; every SDD and executing-plans script and prompt; writing-skills references except `anthropic-best-practices.md`; `hooks/*`; `AGENTS.md`; `index.js`; `gemini-extension.json`; `GEMINI.md`; `docs/testing.md`; RELEASE-NOTES v7.0.0–v7.0.2 |
| Skimmed only | `anthropic-best-practices.md` and `persuasion-principles.md` (headings/first 60 lines); RELEASE-NOTES before v7.0.0; `docs/porting-to-a-new-harness.md` (Parts 1–4 and Step 5 read); `docs/superpowers/specs/*`, `docs/plans/*` (not opened); `server.cjs` (grep); in-process injectors (grep); non-Claude tool maps, diagnosing prompts and templates (first lines); `tests/*` (selected files) |
| Analyst | `requirements-analyst` (emberdoor-pmo), on behalf of the maintainer |

**Counts (taken by command, see §3):**

| Inventory | Items | EXISTS | PLANNED | GAP | DECLINE |
|---|---|---|---|---|---|
| Skills (`sp-skills.tsv`, the brief's denominator) | 15 | 3 | 0 | 12 | 0 |
| Mechanisms and supporting files (hooks, scripts, tests, harness shapes, policy docs) | 39 | 3 | 0 | 22 | 14 |
| Sister plugins in the marketplace | 9 | 0 | 0 | 2 | 7 |
| Emberdoor → superpowers reference sites (dependency removal) | 180 files / 421 lines | — | — | all GAP (REQ-SP-001…006) | — |

Requirements written: **31** — REQ-SP-001…006 (dependency removal) and REQ-SP-010…034 (disciplines). P0: 10, P1: 13, P2: 8 (§4).

---

## 2. How superpowers works

### 2.1 Architecture in one paragraph

superpowers is a **library of 15 prose skills plus one bootstrap**. The skills are Markdown files
(`skills/<name>/SKILL.md`, with `references/`, prompt templates and a few shell/Node helpers). The
bootstrap is the full text of `using-superpowers/SKILL.md`, injected into the model's context at
every session start by a hook. Nothing else is enforced by code: there is no `PreToolUse` gate, no
`Stop` gate, no contract validation. Compliance is produced by **persuasion inside the context
window** — imperative wording, "Iron Law" blocks, rationalisation tables, red-flag lists and the
instruction to announce skill use — and is then **measured outside the product** by an eval lab
(`superpowers-evals`, harness "Quorum", cloned into `evals/`, not shipped in the plugin).

### 2.2 Activation and the forced-invocation mechanism

1. `hooks/hooks.json` registers one `SessionStart` hook with matcher `startup|clear|compact`, run
   synchronously (`"async": false`) through `hooks/run-hook.cmd` — a polyglot file that is a valid
   Windows batch script and a valid bash script, so one command line works on both. A `powershell`
   variant of the command exists for harnesses that run hooks through PowerShell (Copilot on
   Windows, fixed in 7.0.2).
2. `hooks/session-start` (bash, deliberately spawning **no child processes** and not depending on
   `PATH`, because a broken startup `PATH` and Git-Bash fork cost both broke it in the past) reads
   `using-superpowers/SKILL.md` with the `read` builtin, JSON-escapes it with parameter expansion,
   wraps it in an "extremely important" block announcing "you have superpowers", and prints the
   JSON field the current harness consumes: `additional_context` for Cursor,
   `hookSpecificOutput.additionalContext` for Claude Code and Muse, top-level `additionalContext`
   for Copilot CLI and unknown SDK harnesses. It emits exactly one shape, because Claude Code reads
   two shapes without de-duplication.
3. The injected skill tells the model that if there is **even a 1% chance** a skill applies it must
   invoke it **before any response or action, including clarifying questions and exploration**;
   that process skills (brainstorming, systematic-debugging) come before implementation skills; to
   announce "Using X to Y"; to make a todo per checklist item; and it lists twelve "red flag"
   thoughts that mean the model is rationalising its way out of a skill check.
4. Skill **descriptions** are written as triggers only ("Use when…"), never as workflow summaries,
   because the maintainers observed that a model follows a summarised description instead of
   reading the body (`writing-skills/references/discovery.md`).
5. Subagents are told to ignore the bootstrap (a `SUBAGENT-STOP` block), and the Hermes port was
   fixed in 7.0.2 so children do not receive it at all.
6. Precedence: user instructions (CLAUDE.md, AGENTS.md, GEMINI.md, direct requests) override
   skills; skills override default behaviour.

The **acceptance test** for any port (AGENTS.md, `docs/porting-to-a-new-harness.md` Part 3): in a
clean session the prompt "Let's make a react todo list" must trigger `brainstorming` before any code
is written.

### 2.3 The pipeline and how the skills fit

```
using-superpowers (bootstrap, always)
   │
   ├─ "build X" ──► brainstorming ──(HARD-GATE: approved design doc)──► writing-plans
   │                     │ builder check (fresh subagent reads the doc as the builder)
   │                     └ visual companion (local browser server, opt-in)
   │
   │                writing-plans ──► plan doc (Global Constraints, Review Focus, Tasks with
   │                                   Files / Interfaces / RED-GREEN steps / commit)
   │                      │ execution handoff: choose one
   │                      ├──► subagent-driven-development (fresh implementer + task reviewer
   │                      │       per task, fix loop ≤5 rounds, final whole-branch review)
   │                      └──► executing-plans (inline, TDD as per-task gate, one final review)
   │                both:  using-git-worktrees at setup; ledger in .superpowers/sdd/<plan>/;
   │                       test-driven-development per step; systematic-debugging on surprises;
   │                       verification-before-completion governs every claim;
   │                       requesting-code-review (code-reviewer.md) for the final review;
   │                       finishing-a-development-branch at the end
   │
   ├─ "fix this bug" ──► systematic-debugging ──► test-driven-development (regression test)
   ├─ review feedback arrives ──► receiving-code-review
   ├─ 2+ independent failures ──► dispatching-parallel-agents
   ├─ authoring a skill ──► writing-skills (TDD for prose: baseline pressure test first)
   └─ "why did that session go wrong" ──► diagnosing-superpowers
```

### 2.4 Discipline mechanics, skill by skill (behaviour, not text)

**brainstorming.** Decide first whether the request already contains everything (then just do it).
Otherwise: read the project and referenced material before the first message; never ask what the
project already answers; first message either echoes the request and asks *why* (one open question,
no menu) or, when nothing is open, proposes a short design for approval. Ask only questions whose
answer changes what gets built; state every default as a correctable proposal. Play back understood
parts in ~200–300-word chunks. Lay out 2–3 approaches in a message of their own with a
recommendation. Size the work (small change → short design; project → full design). For a project,
a **builder check** subagent reads the written design as a builder who cannot talk to the author and
returns only the questions that would change the plan; answers are sorted into answered / minor
(the agent decides and marks it) / theirs (one round to the human). **Hard gate:** nothing is built
— no product code, scaffolding, dependency install, project creation or implementation skill —
until the human approves the design doc. Exceptions: the human opted out of questions, or an
approved throwaway **spike** (keeping spike output is a new request through the gate). Design docs
go to `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`. Optional **visual companion**: a
zero-dependency Node HTTP+WebSocket server (`scripts/server.cjs`, bound to 127.0.0.1 by default,
per-session key required on HTTP and WebSocket, HttpOnly cookie after first load, Origin check on
WebSocket, 4-hour idle shutdown, owner-process watchdog) that serves the newest HTML fragment from a
`screen_dir` and records the user's clicks to `state_dir/events`.
Measured claims in RELEASE-NOTES (their eval lab, not reproduced here): filler questions 41→23,
"why" elicited before any approach 33/33, design doc skipped without asking 24/24 → 3/24.

**writing-plans.** A plan is written for an engineer who knows the language but not the codebase. It
starts with a header (goal, architecture, stack, spec path), **Global Constraints** copied verbatim
from the spec, and **Review Focus** (the five uncovered input classes most likely to hurt a user,
each pinned by a test added to the owning task). Each task: exact files (create/modify with line
ranges/test), an **Interfaces** block (consumes/produces, exact signatures), checkbox steps that each
produce one checkable result (write failing test → run, expect FAIL with message → implement
signature → run, expect PASS → commit). A step is "done" when it admits exactly one reasonable
implementation. Self-review: spec coverage, step scan (no TBD, no transcripts of bodies), type
consistency across tasks, Review Focus, proportion (plan much longer than the spec = wrong).
Handoff: the human chooses subagent-driven or inline execution, with a one-sentence recommendation.

**executing-plans (inline).** One context executes every task, no pause between tasks
("continuous execution"); deviations are **rulings** recorded as
`Ruling: what — why — cost if wrong`; only four things stop the run (irreversible/destructive,
security-sensitive, side effect outside the worktree such as merge/push/publish, plan broken beyond
guessing). Helper `task-start` extracts the task brief and records BASE; `task-done` runs the
named test command, keeps the full log, and appends `Task N: complete (commits a..b, tests: cmd →
last line)` **only if the command exits 0**. Completion contract per task: every named test ran,
final run passed, every `Expected:` compared with real output, every deviation ledgered. One
final whole-branch review by a fresh reviewer on the most capable model; Critical/Important findings
get one fix pass, each fix RED→GREEN plus a green suite; Minor findings are deferred to the ledger.
Final message lists every ruling and every deferred minor.

**subagent-driven-development (SDD).** Controller dispatches a fresh implementer per task (never in
parallel), with a **brief file** (extracted by `task-brief`, which handles IDs like `6b`/`2.1`,
refuses an unclosed code fence that would swallow later tasks, and insists on the English word
"Task"), interfaces from earlier tasks, ambiguity resolutions, and a report-file path. Implementer
returns a ≤15-line status (`DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT`), commits, test
summary, report path; the full report (including RED/GREEN TDD evidence) is in the file.
Implementers and reviewers **must not spawn subagents** (observed duplication). A **review package**
(`review-package`: commit list, stat, `diff -U10` for BASE..HEAD, with guards that HEAD descends
from BASE and the range is non-empty) is handed to a task reviewer that returns two verdicts — spec
compliance (missing / extra / misunderstood, plus "cannot verify from diff") and code quality
(Critical/Important/Minor with file:line). The reviewer treats the implementer's report as
unverified claims and does not re-run the suite. **Fix loop:** ≤5 rounds; rounds 1–3 resume the
same implementer, rounds 4–5 a fresh implementer one model tier higher; every round ends with a
scoped re-review that verdicts each finding ADDRESSED / NOT ADDRESSED; at the cap a **breaker**
adjudicates (park with ruling, or rule on the load-bearing fix). Plan-mandated defects are still
findings ("labelled plan-mandated"). Preflight scan of task-pair interface conflicts before Task 1.
Batching of small same-shape edits into one dispatch. **Model selection** by role (cheap for
transcription, mid for judgment, most capable for the final review; always pass the model
explicitly). Workspace per plan at `.superpowers/sdd/<plan-basename>/` (self-ignoring
`.gitignore`, plan-path ownership marker, collision disambiguation), shared with executing-plans so
the executor can change mid-flight. Resume from ledger after compaction. Waiting on children in
bounded 5–10-minute stretches with reconciliation, never short polls. Optional: run the whole loop
one layer down in a mid-tier orchestrator subagent (Claude Code nested subagents).

**test-driven-development.** "No production code without a failing test first"; code written before
its test is deleted, not kept as reference. RED must fail for the expected reason (not an error, not
a typo); GREEN is minimal; "other tests" means the project's whole suite, and any red test seen and
not reported is a falsified report. Exceptions only with the human's permission (prototypes,
generated code, config). `writing-good-tests.md`: name the production change that would make the
test fail before writing it; derive expected values by hand (no mirror assertions); no change
detectors; test behaviour not text; never assert on a mock; mock at the slow/external level; mirror
real data completely; test-only cleanup lives in test utilities; mental mutation check.

**systematic-debugging.** Four phases that must complete in order: root-cause investigation (read
errors, reproduce, recent changes, instrument every component boundary in multi-layer systems, trace
data backward), pattern analysis (working example, read references completely, list differences),
single hypothesis tested with the smallest change, implementation (failing test first, one fix,
verify). **After three failed fixes, stop and question the architecture with the human.** Support
techniques: backward root-cause tracing with stack capture, defence in depth (validate at every
layer the bad value crosses), condition-based waiting (poll a condition with timeout instead of
sleeping), `find-polluter.sh` (runs test files one at a time to find the one that creates an
unwanted file/state). Human "signals you are doing it wrong" list.

**verification-before-completion.** No success claim (including paraphrases, satisfaction words,
"should pass") without running the proving command **in this message** and reading its full output;
table mapping claim → required evidence (tests: 0 failures; build: exit 0; bug fixed: original
symptom passes; regression test: red-green verified by reverting the fix; agent completed: VCS diff
checked; requirements met: line-by-line checklist). Prose only — no hook.

**requesting-code-review.** Mandatory after each SDD task, after a major feature and before merge.
Dispatch a reviewer with a crafted context (never the session history): description, plan or
requirements, BASE/HEAD. Template asks for strengths, Critical/Important/Minor with file:line,
"declined to judge" list (every behaviour set aside, so the executor rules on it), read-only on the
checkout (use a temporary worktree for other revisions), no sub-reviewers, a "ready to merge"
verdict; "the spec is a vision document": silence in the spec is not permission to break a
reasonable person's expectation.

**receiving-code-review.** Read all, restate, verify against the codebase, evaluate, respond with
technical acknowledgement or reasoned push-back, implement one item at a time with a test each.
Clarify every unclear item before implementing any (items may be related). No performative
agreement or thanks. External reviewers are checked (correct for this codebase? breaks something?
reason for current code? platforms?); YAGNI check by grepping for real usage; conflicts with the
human's prior decisions go to the human. Reply to GitHub inline comments in-thread.

**using-git-worktrees.** Detect existing isolation (git-dir vs common-dir, submodule guard); ask
consent unless a preference is declared; prefer the harness's native worktree tool; fallback to
`git worktree add` under `.worktrees/` after verifying the directory is git-ignored; sandbox denial
→ work in place and say so; run project setup and a **baseline test run**, and report failures
before starting.

**finishing-a-development-branch.** Full suite green first; detect normal repo / named-branch
worktree / detached HEAD; confirm the base branch; present a fixed menu (merge locally, push + PR,
keep; detached HEAD: PR or keep); discard only on explicit request with the typed word `discard`;
after a local merge run the tests on the merged result; clean up only worktrees the skill created;
never `--force` a worktree removal or a push on its own initiative.

**dispatching-parallel-agents.** One agent per independent problem domain, dispatched in the same
response; each prompt focused, self-contained, constrained ("do not change other code") and
specific about output; afterwards check for conflicts, run the full suite, spot-check.

**writing-skills.** Skills are developed by TDD: run **pressure scenarios** (3+ combined pressures:
time, sunk cost, authority, economic, exhaustion, social, "pragmatic") against a subagent *without*
the skill and record its rationalisations verbatim (RED), write the minimal skill that counters them
(GREEN), find new rationalisations and plug them (REFACTOR), meta-test by asking the agent how the
skill could have been clearer. Match the form to the failure: prohibition + rationalisation table
for discipline failures; a positive recipe/contract for wrong-shaped output (prohibitions measurably
backfire there); a required template slot for omitted elements; a conditional on an observable
predicate for conditional behaviour; no nuance clauses. Wording **micro-tests**: one fresh sample per
call, always a no-guidance control, ≥5 reps per variant, read every flagged match manually,
variance as a metric. Descriptions = triggers only; token targets for frequently loaded skills;
`persuasion-principles.md` (authority, commitment, scarcity, social proof, unity; cites Meincke et
al. 2025 — **citation not verified by this analysis**); flowcharts only for non-obvious decisions
(`render-graphs.js` renders `dot` blocks via graphviz). Iron law: no skill or skill edit without a
failing test first.

**diagnosing-superpowers.** Post-mortem of a session from transcripts on disk: intake until a
problem statement exists (never reconstructed for an absent human); locate and confirm the session
(reject candidates with reasons); case file; seven parallel analyst subagents (skill timeline, plan
adherence, repeated work, stumbles, quality evidence, request conflicts, cost and time); every
finding cites `path:line`, every number comes from the transcript or a command; **context safety**
(measure file and line lengths before reading, never cat a transcript, narrow any field over 500
chars); read-only on session files; never diagnose superpowers itself or propose a fix; optional
scrubbed bundle (redaction policy with stable placeholders, scrub + independent scrub-audit until
CLEAN, human approves before archive); GitHub issue only after approval of the exact text; similar
session search by signature.

**using-superpowers.** The bootstrap described in §2.2, plus per-harness tool-mapping references
(Claude Code, Codex, Gemini, Pi, Antigravity, Hermes, Muse).

### 2.5 Enforced vs advisory

| Mechanism | Enforced by code? | Where |
|---|---|---|
| Bootstrap injection at start/clear/compact | **Yes** (hook) | `hooks/session-start` |
| Skill invocation before acting | No — persuasion | `using-superpowers` |
| Design approval before building | No — "HARD-GATE" prose | `brainstorming` |
| Failing test before production code | No | `test-driven-development` |
| Verification before claims | No | `verification-before-completion` |
| Task recorded complete only on a passing test command | **Yes, locally** — `task-done` refuses to ledger on non-zero exit, but nothing forces the agent to call it | `executing-plans/scripts/task-done` |
| Review range correctness | **Yes** — `review-package` guards ancestry and non-empty range | SDD scripts |
| One plan per workspace, no cross-plan ledger reads | **Yes** — ownership marker | `sdd-workspace` |
| Fix-loop cap of 5 | No — prose; RELEASE-NOTES 7.0.1 records a session that lost the cap after compaction truncation and ran 18 rounds | SDD `references/fix-loop.md` |
| Skill size below the 20,000-character compaction cut | **Yes, in their CI** | `tests/skill-size/test-skill-size.sh` |
| No pressure scenarios shipped inside installed skills | **Yes, in their CI** | `tests/skill-layout/test-no-dev-files-in-skills.sh` |
| Behaviour of skills | Measured offline (Quorum evals, not shipped) | `superpowers-evals` |

### 2.6 Multi-harness design

Same skill bodies everywhere; skills name **actions** ("dispatch a subagent", "create a todo"),
never tools. Per harness: a tool-mapping reference and a bootstrap delivered by the harness's own
install mechanism, never by editing the user's config. Three shapes: **A shell hook** (Claude Code,
Cursor, Copilot CLI, Muse; `hooks.json`, `hooks-cursor.json`, `run-hook.cmd`), **B in-process
plugin** (OpenCode `.opencode/plugins/superpowers.js` re-exported by `index.js`; pi
`.pi/extensions/superpowers.ts`; Hermes `.hermes-plugin/__init__.py`), **C instructions file**
(Gemini: `gemini-extension.json` with `contextFileName: GEMINI.md`, which `@`-includes the bootstrap
and the Gemini tool map — with the warning that a derived harness may treat `@` as a hint, so a
unique-marker test must prove inclusion), plus a **skill-index fallback** (Antigravity: no
session-start event; relies on the bootstrap skill's description "use when starting any
conversation"). Manifests present: `.claude-plugin`, `.codex-plugin`, `.cursor-plugin`,
`.devin-plugin`, `.kimi-plugin`, `.muse-plugin`, `.antigravity-plugin`, `.hermes-plugin`,
`.agents/plugins/marketplace.json`, `gemini-extension.json`, `.opencode`, `.pi`. Hard requirement
for a port: automatic session-start injection with no per-session opt-in. Degradable capabilities:
subagents (do it inline, never fabricate a dispatch), todos (fall back to a file), web.

### 2.7 Governance worth noting

`AGENTS.md` sets a contribution policy aimed at agent-written PRs: read the PR template, search
open and closed PRs, prove a real problem the human hit, disclose model/harness/version/plugins, a
human-written summary, show the human the full diff, target `dev`; no third-party dependencies
(zero-dependency by design); no "compliance" rewrites of skills without eval evidence; skill changes
require before/after evals. It reports a 94% PR rejection rate (their figure, not verified).

---

## 3. Inventory and per-item verdicts

### 3.1 The 15 skills (denominator: `sp-skills.tsv`, 15 lines)

| # | Skill | What it does (own words) | Verdict | Evidence / REQ |
|---|---|---|---|---|
| 1 | brainstorming | Elicits intent and why, approaches, sized design doc, builder check, hard gate before building | **GAP** | Emberdoor has requirement elicitation (`emberdoor-pmo/skills/write-requirements`) but no design-approval gate before code. REQ-SP-011 |
| 2 | diagnosing-superpowers | Evidence-cited post-mortem of a session transcript, redaction, issue drafting | **GAP** | `emberdoor-core/skills/token-budget` measures cost only; no session diagnosis. REQ-SP-026 |
| 3 | dispatching-parallel-agents | One agent per independent domain, parallel, then integrate | **EXISTS** | `plugins/emberdoor-core/skills/orchestrate/SKILL.md` (shapes A/B, Isolation), `workflows/feature-delivery.js` (`parallel([...])`). Enhancement: REQ-SP-021 |
| 4 | executing-plans | Inline execution with ledger, rulings, completion contract, one final review | **GAP** | No plan executor, no ledger. REQ-SP-013, REQ-SP-020 |
| 5 | finishing-a-development-branch | Green suite, fixed integration menu, merged-result test, safe cleanup | **GAP** | Only the `publish-release` runbook (release scope). REQ-SP-023 |
| 6 | receiving-code-review | Verify, clarify-all-first, push back with evidence, one-at-a-time fixes | **GAP** | No asset. REQ-SP-018 |
| 7 | requesting-code-review | Dispatch a fresh reviewer with a package and a template | **GAP** | Domain reviewers exist (`appsec-reviewer`, `security-review`), no general spec+quality reviewer. REQ-SP-017 |
| 8 | subagent-driven-development | Implementer + reviewer per task, fix loop, final review, ledger | **GAP** | `feature-delivery.js` runs waves, not task-level review loops. REQ-SP-020, REQ-SP-019 |
| 9 | systematic-debugging | Four-phase root-cause discipline, 3-fix architecture stop | **GAP** | Only the reduced fallback `emberdoor-quality/references/tdd-fallback.md` §Debugging. REQ-SP-016 |
| 10 | test-driven-development | Failing test first, minimal code, whole suite, test quality rules | **GAP** | Reduced fallback only; playbook gate `tests_written_before_implementation: true` in `playbooks/feature-delivery.yaml` is **not evaluated by any `.js`/`.mjs` in `plugins/`** (grep, 2026-12-08). REQ-SP-014 |
| 11 | using-git-worktrees | Detect isolation, native tool first, ignored dir, baseline tests | **EXISTS** | `AUTHORING.md` §8, agent `isolation: worktree`, `orchestrate` §Isolation. Enhancement: REQ-SP-022 |
| 12 | using-superpowers | Bootstrap that forces skill checks before any action | **GAP** | Emberdoor's `session-start.mjs` injects project state and runbooks, not discipline routing. REQ-SP-010 |
| 13 | verification-before-completion | Evidence before success claims | **EXISTS** | `plugins/emberdoor-core/hooks/stop-verify.mjs` — a **Stop gate** (stronger than prose). Hardening: REQ-SP-015 |
| 14 | writing-plans | Executable plan with interfaces, RED/GREEN steps, review focus, self-review | **GAP** | `plan.v1` has waves, not tasks with interfaces/tests. REQ-SP-012 |
| 15 | writing-skills | TDD for prose with pressure scenarios and micro-tests | **GAP** | `AUTHORING.md` + `scripts/validate-assets.mjs` check structure, not behaviour. REQ-SP-024, REQ-SP-025 |

Totals: **EXISTS 3 · PLANNED 0 · GAP 12 · DECLINE 0** (15).

### 3.2 Mechanisms and supporting files (30)

| # | Item | Verdict | Reason / REQ |
|---|---|---|---|
| M1 | `hooks/session-start` bootstrap injection | GAP | REQ-SP-010 (Emberdoor injects routing, measured, budgeted) |
| M2 | `hooks/run-hook.cmd` polyglot launcher | DECLINE | Emberdoor hooks are `node` commands with `args` (`emberdoor-core/hooks/hooks.json`); cross-OS already covered by M04/M05 |
| M3 | Single-shape JSON emission per harness | DECLINE | Multi-harness is a deliberately deferred trade (D24, roadmap §9); the lesson (emit exactly one output shape) is kept for REQ-SP-031 |
| M4 | `hooks-cursor.json` | DECLINE | Multi-harness deferred (D24); revisit through REQ-SP-031 |
| M5 | `executing-plans/scripts/task-start` | GAP | REQ-SP-013 |
| M6 | `executing-plans/scripts/task-done` (ledger only on green) | GAP | REQ-SP-013 |
| M7 | `sdd-repo` (repo from cwd, `-C DIR`) | GAP | REQ-SP-013 (Node, stdlib) |
| M8 | `sdd-workspace` (per-plan workspace, ownership marker) | GAP | REQ-SP-013 |
| M9 | `task-brief` (task extraction with fence and ID rules) | GAP | REQ-SP-012/013 — Emberdoor parses a contract, not Markdown headings |
| M10 | `review-package` (range-guarded diff file) | GAP | REQ-SP-017 |
| M11 | implementer / task-reviewer / re-review / code-reviewer prompt templates | GAP | REQ-SP-017, REQ-SP-019, REQ-SP-020 (Emberdoor agents, not templates) |
| M12 | SDD references (fix-loop, preflight, batching, resuming, cannot-verify, handling-reports, final-review) | GAP | REQ-SP-019, REQ-SP-020 |
| M13 | Model selection by role, per dispatch, with escalation | GAP | M68 (read: a sourced registry checking each agent's *declared* model against its work class) covers the registry, not per-dispatch tier choice or escalation; REQ-SP-020/019 add those on top of M68 |
| M14 | brainstorming `builder-check-prompt.md` | GAP | REQ-SP-011 |
| M15 | Visual companion server (`server.cjs`, `start/stop-server.sh`, `helper.js`, frame template) | GAP | REQ-SP-029; reuse M66 office server pattern |
| M16 | `root-cause-tracing.md`, `defense-in-depth.md` | GAP | REQ-SP-016 |
| M17 | `condition-based-waiting.md` + example | EXISTS | `plugins/emberdoor-quality/skills/quarantine-flaky/SKILL.md:35` (never fix a flake with a sleep, a global timeout or a retry) and the `e2e-engineer` agent (state-based waits) |
| M18 | `find-polluter.sh` | GAP | REQ-SP-016 (stdlib Node bisector) |
| M19 | `writing-good-tests.md` | GAP | REQ-SP-014 |
| M20 | `writing-skills/references/testing-skills-with-subagents.md`, `bulletproofing.md`, `CLAUDE_MD_TESTING.md` | GAP | REQ-SP-024, REQ-SP-025 |
| M21 | `persuasion-principles.md` | DECLINE | Emberdoor's pillar is "mechanisms over prompts"; persuasion stays a secondary layer inside REQ-SP-025, not a design principle |
| M22 | `anthropic-best-practices.md` (vendored guidance) | DECLINE | Emberdoor rule: no vendored third-party content (`AUTHORING.md` §0.2); Emberdoor cites, does not copy |
| M23 | `discovery.md` (trigger-only descriptions, token targets) | GAP | Emberdoor's rule is the opposite: `AUTHORING.md:160` asks a skill description for "what it does AND when to use it"; superpowers reports a model followed a workflow summary instead of the body. Emberdoor must test this on its own assets before changing the rule — REQ-SP-024 |
| M24 | `flowcharts.md`, `graphviz-conventions.dot`, `render-graphs.js` | DECLINE | Requires graphviz (external dependency); Emberdoor docs use the site build |
| M25 | `tests/skill-size/test-skill-size.sh` (20,000-char compaction cut) | GAP | REQ-SP-024 (bytes budget in validator) |
| M26 | `tests/skill-layout/test-no-dev-files-in-skills.sh` | GAP | REQ-SP-024 |
| M27 | `tests/explicit-skill-requests/*` (does naming a skill invoke it) | GAP | REQ-SP-010 acceptance eval |
| M28 | Quorum evals (`superpowers-evals`, external) | EXISTS | `evals/outcome/`, `evals/lateral-strike/`, M83/M84 harness; REQ-SP-024 adds per-asset scenarios |
| M29 | `docs/porting-to-a-new-harness.md` (3 shapes, acceptance test) | DECLINE | Deliberately deferred trade (D24); the roadmap says no harness milestone exists (integration roadmap lines 5340, 5770); REQ-SP-031 keeps assets port-ready |
| M30 | `AGENTS.md` contribution policy for agent-written PRs | GAP | REQ-SP-033 |
| M31 | `scripts/bump-version.sh` + `.version-bump.json` (one version across 10+ manifests, drift check, repo audit) | EXISTS | `plugins/emberdoor-oss/skills/version-bump/SKILL.md` and the M02 drift gates |
| M32 | `scripts/lint-shell.sh` (ShellCheck/shfmt on changed scripts) | DECLINE | Emberdoor ships no shell scripts (Node stdlib rule, `AUTHORING.md` §0.5) |
| M33 | `scripts/package-codex-plugin.sh`, `scripts/sync-to-codex-plugin.sh` | DECLINE | Codex packaging; multi-harness deferred (D24) |
| M34 | `scripts/render-antigravity-logo.sh` | DECLINE | Marketplace branding; needs `rsvg-convert` |
| M35 | OpenCode in-process injector (`.opencode/plugins/superpowers.js`, 19,346 bytes; message transform plus context/compaction hooks) | DECLINE | Deferred (D24); lesson kept in REQ-SP-010: the routing text must also reach compaction requests |
| M36 | pi extension (`.pi/extensions/superpowers.ts`; injects into every provider request because injected text is not kept in history) | DECLINE | Deferred (D24); lesson kept in REQ-SP-010: injected text must be byte-stable so prompt caching is not rewritten (7.0.2 notes report 83% of first-to-second-prompt transitions rewriting the cache) |
| M37 | Hermes plugin (`.hermes-plugin/__init__.py`; fails loudly when no injection point matches; children must not receive the bootstrap) | DECLINE | Deferred (D24); lesson kept in REQ-SP-010: subagents receive no routing text |
| M38 | Tool-mapping references for pi, Antigravity, Hermes, Muse, Codex, Gemini | DECLINE | Deferred (D24); REQ-SP-031 keeps bodies in action vocabulary |
| M39 | diagnosing `templates/` (case, report, issue, bundle-README) and `references/github-issues.md` | GAP | REQ-SP-026 (case and report shapes; issue filing is opt-in, never automatic) |

Totals (script count, §8): **EXISTS 3 · PLANNED 0 · GAP 22 · DECLINE 14** (39).

### 3.3 Emberdoor → superpowers reference sites (the dependency to remove)

Command: `grep -rn -i superpowers` over the worktree excluding `node_modules`, `.git`, `dist`
(2026-12-08): **421 lines in 180 files**; plugin assets 144 files, site 20
files, evals 6 files. Invocations by skill id (`grep -oE 'superpowers:[a-z-]+'`):

| Delegated skill id | Occurrences | Emberdoor replacement (REQ-SP-002) |
|---|---|---|
| `superpowers:verification-before-completion` | 69 | `emberdoor-quality:verify-completion` skill + existing `stop-verify` gate (REQ-SP-015) |
| `superpowers:brainstorming` | 51 | `emberdoor-dev:shape-change` (design gate, REQ-SP-011) — for non-code domains `emberdoor-pmo:write-requirements` |
| `superpowers:systematic-debugging` | 44 | `emberdoor-quality:debug-root-cause` (REQ-SP-016) |
| `superpowers:test-driven-development` | 35 | `emberdoor-quality:test-first` (REQ-SP-014) |
| `superpowers:writing-plans` | 29 | `emberdoor-dev:write-plan` emitting `plan.v2` (REQ-SP-012) |
| `superpowers:requesting-code-review` | 16 | `emberdoor-dev:request-review` + `code-reviewer` agent (REQ-SP-017) |
| `superpowers:receiving-code-review` | 5 | `emberdoor-dev:receive-review` (REQ-SP-018) |

Reference categories and what replaces each:

| Category | Sites (examples, exact) | Replacement |
|---|---|---|
| Normative rule | `AUTHORING.md:28` (rule 3 "Never duplicate superpowers"), `AUTHORING.md:629` (quality-bar degrade line), `AUTHORING.md:646–663` (§7 interop table and pattern) | Rule 3 becomes "Emberdoor owns its engineering disciplines; never vendor superpowers text" (REQ-SP-001) |
| Roadmap pillar | `ROADMAP.md:68` "depend on superpowers, never reimplement it" (same line 68 in the integration roadmap) | Pillar replaced by "own the disciplines, enforce them with mechanisms" (REQ-SP-001) |
| Memory | `.foundry/memory/facts/fact-0004.md`, `.emberdoor/memory/INDEX.md:6` | fact-0004 superseded by a new `decision` fact via `memory-curator` (REQ-SP-001) — never edited by hand |
| Legal / notices | `NOTICE:17–18` (optional runtime dependency) | Remove the dependency declaration; keep an attribution line that Emberdoor's disciplines were informed by analysis of MIT-licensed superpowers, no code or text copied (REQ-SP-001) |
| Front matter | `README.md:59`, `README.md:180`, `README.it.md`, `CONTRIBUTING.md:57` | Rewrite (REQ-SP-006) |
| Historical | `CHANGELOG.md:398`, `CHANGELOG.md:736`, `docs/superpowers/specs/2026-08-27-emberdoor-design.md` | Keep (history); add a new CHANGELOG entry; the design doc path itself uses superpowers' `docs/superpowers/specs/` convention — move future specs to `docs/specs/` (REQ-SP-006) |
| Agent/skill Interop lines and "if absent" fallbacks | 114 lines (of the 421) matching absent / fallback / unassisted, almost all in agent and skill Interop sections; `emberdoor-quality/references/tdd-fallback.md` (12 lines); `emberdoor-business/skills/design-role-fleet/references/brainstorm-fallback.md` | Replace with Emberdoor ids; delete fallback files once the owned skills ship (REQ-SP-002, REQ-SP-003) |
| Workflow code | `plugins/emberdoor-core/workflows/feature-delivery.js:123` (implementation prompt tells agents to invoke superpowers TDD) | Point at `emberdoor-quality:test-first` and the TDD evidence gate (REQ-SP-002, REQ-SP-014) |
| Hook comments | `emberdoor-growth/hooks/guard-claims.mjs:83`, `emberdoor-business/hooks/action-ledger.mjs:120` (state they do not depend on superpowers) | Comment-only; keep or drop, no behaviour change (REQ-SP-002) |
| Outcome eval | `evals/outcome/{harness,run,judge,lib}.mjs`, `README.md`, `MILESTONE-PROPOSAL.md`, `emberdoor-core/test/outcome-{eval,judge}.test.mjs` (arms B1 = Emberdoor + superpowers, B2 = superpowers only) | Redefine arms (REQ-SP-004) |
| Site (bilingual) | `site/src/content/docs/{en,it}/project/faq.md` (12 each), `reference/authoring.md` (10 each), `plugins/quality.md` (5 each), `start/why-emberdoor.md` (4 each), `start/limits.md`, `project/contributing.md`, `project/changelog.md`, `start/installation.mdx`, `reference/compatibility.md`, `project/security.md` | REQ-SP-006 |

### 3.4 Sister plugins (marketplace `superpowers-marketplace`, metadata version 1.0.13)

Only `superpowers` and `episodic-memory` are installed in the cache; the other eight are known
**from the marketplace description only** and were not read.

| Plugin | Version (manifest) | What it does | Verdict | Emberdoor requirement |
|---|---|---|---|---|
| episodic-memory | 1.6.0 (read) | Indexes past Claude Code / Codex / Cursor / opencode / Oh My Pi transcripts into a local SQLite store with vector embeddings (`better-sqlite3`, `sqlite-vec`, `@huggingface/transformers`, `onnxruntime-node`, `@anthropic-ai/claude-agent-sdk` for summaries); `SessionStart` hook runs a background `sync`; MCP server exposes `search` and `read`; a `search-conversations` agent reads the top 2–5 results and returns a synthesis; skill `remembering-conversations` says to search before saying "I don't know" | **GAP** | REQ-SP-030 (P2): curated facts stay primary; an optional, zero-dependency, keyword (not embedding) transcript recall with redaction and citation. Embeddings declined for the kernel (runtime deps) |
| superpowers-chrome | 3.0.5 | Chrome DevTools Protocol access, skill + MCP modes | DECLINE | Browser automation is out of the discipline scope; Claude-in-Chrome and Playwright are already available to users |
| elements-of-style | 1.0.0 | Writing guidance from Strunk's 1918 book | DECLINE | `technical-writer` house style covers prose; not a discipline gap |
| superpowers-lab | 0.5.0 | Experimental: tmux automation for interactive CLIs, MCP discovery, duplicate-function detection, headless Windows VM | DECLINE | Experimental (worth re-checking at a later release); duplicate detection overlaps `refactor`-class tooling outside this scope |
| superpowers-developing-for-claude-code | 0.3.1 | Plugin/skill/MCP development docs with self-update | DECLINE | Emberdoor's `AUTHORING.md` and `emberdoor-ai:design-agent-tools` are the owned equivalents; vendored official docs violate §0.2 |
| superpowers-dev | 0.0.2026021001 | Dev-branch channel of superpowers | DECLINE | Distribution channel, not capability |
| claude-session-driver | 4.0.1 | Launch and monitor other Claude Code sessions as tmux workers | DECLINE | Re-check later; Emberdoor orchestrates with subagents and workflows; process-level workers are a harness concern |
| private-journal-mcp | 2.0.2 | Private journaling MCP with local embeddings | DECLINE; **GAP** since D59 | REQ-SP-036 and REQ-SP-041; the embeddings and the notes across projects are open (REQ-SP-038, REQ-SP-042) |
| double-shot-latte | 1.2.0 | Auto-decides whether Claude should continue instead of asking "continue?" (model-judged) | **GAP** | REQ-SP-020 (P1) continuous-execution rule (deterministic stop conditions, not a model judge) |
| superpowers (core) | 7.0.2 | §3.1 | — | — |

Totals over the 9 sisters (script count, §8): **GAP 2** (episodic-memory, double-shot-latte) · **DECLINE 7**.

**Added 2026-12-31 (D59, D74).** D59 made the sister plugins requirements. Those that concern memory and recall, and where each capability
lands. The counts above and in §8 are those of 2026-12-08 and were not made again.

| Capability | From | Requirement | State |
|---|---|---|---|
| Search past sessions by words, with a date range | episodic-memory `search` | REQ-SP-030 | `emberdoor memory recall`, over Emberdoor's records and, when switched on, the project's transcripts |
| Several words that must all be there | episodic-memory `search` | REQ-SP-035 | same command |
| Read a bounded part of a past session | episodic-memory `read` | REQ-SP-035 | `recall --read <session>:<line>` |
| Private notes that are not project memory | private-journal-mcp `process_thoughts` | REQ-SP-036 | `emberdoor memory note` |
| The latest notes, and a note read whole | private-journal-mcp `list_recent_entries`, `read_recent_entries`, `read_journal_entry` | REQ-SP-041 | `emberdoor memory notes` |
| Notes that follow the person across projects | private-journal-mcp (user journal) | REQ-SP-042 | open, put off (D172) |
| Sections of a note (reflections, technical insights and others) | private-journal-mcp `process_thoughts` | REQ-SP-042 | open |
| Keep an index up to date, say how much it holds, delete it | episodic-memory (background sync) | REQ-SP-037 | read on at each search; `recall --forget` |
| Search by meaning, with embeddings | both | REQ-SP-038 | open; an optional module, designed, not built (D172) |
| Summaries of past sessions | episodic-memory | REQ-SP-039 | open |
| Transcripts of other tools (Codex, Cursor, opencode) | episodic-memory | REQ-SP-040 | open, put off (D172) |

D59 calls all of them requirements, so what is open is work not done or put off, not work refused. private-journal-mcp
was read on 2026-12-31: https://github.com/obra/private-journal-mcp, version 2.0.2, commit 188575f78f3e, licence MIT. Nothing of it was
copied. It writes project notes to `.private-journal/` in the project, and neither its README nor the source files read
(server, journal, embeddings, search, types, paths) mention a git ignore rule.

### 3.5 Verdict counts by command

See §8: every table above was counted by a script over this file; the figures in §1 are those counts.

---

## 4. Requirements

Owner for every requirement: **the Emberdoor maintainer** (single maintainer, decides satisfaction).
Phase/track placement is a proposal; D24 gates breadth behind Track V, so P0 items are proposed as a
Track V–compatible patch line (they *reduce* surface and fix a pillar that the maintainer reversed on
2026-12-08), while P1/P2 items are proposed as **a new kernel milestone after the Track V gate** (Phase 2 in the
roadmap is business departments, §5.4, not the right home).

| REQ | Title | Priority | Proposed home |
|---|---|---|---|
| 001 | Normative texts no longer declare a superpowers dependency | P0 | kernel docs + memory |
| 002 | No asset invokes a `superpowers:` skill | P0 | all plugins + validator |
| 003 | Fallback files are retired once owned skills exist | P0 | emberdoor-quality, emberdoor-business |
| 004 | Outcome-eval arms measure Emberdoor without superpowers | P0 | evals/outcome, M84 |
| 005 | Coexistence with an installed superpowers is detected and configurable | P0 | emberdoor-core doctor (M07 extension) |
| 006 | Bilingual site, README and NOTICE describe Emberdoor as self-contained | P0 | site, root docs |
| 010 | Discipline routing is injected, budgeted and measured | P0 | emberdoor-core hooks |
| 011 | A change needing design cannot reach code before an approved design record | P1 | emberdoor-dev skill + emberdoor-core gate |
| 012 | Plans are a validated contract (`plan.v2`) with task interfaces and test steps | P1 | emberdoor-core schema + emberdoor-dev skill |
| 013 | Plan execution keeps a machine ledger that survives compaction | P1 | emberdoor-core lib + MCP |
| 014 | Test-first evidence is checked by a gate, per project | P0 | emberdoor-core hook + emberdoor-quality skill |
| 015 | The completion gate is fresh, configurable and covers subagents | P1 | emberdoor-core `stop-verify` |
| 016 | Debugging sessions record hypotheses and stop after N failed fixes | P1 | emberdoor-quality skill + hook |
| 017 | A general spec-and-quality reviewer works from a range-guarded review package | P1 | emberdoor-dev agent + kernel lib |
| 018 | Every review finding gets a recorded disposition | P1 | emberdoor-core contract check |
| 019 | Fix loops are capped, escalate by model tier, and end in recorded adjudication | P1 | emberdoor-core workflow |
| 020 | A plan executor runs tasks with per-task review and deterministic stop conditions | P1 | emberdoor-core workflow `execute-plan.js` |
| 021 | Parallel fan-out is refused when declared file sets overlap | P2 | emberdoor-core orchestrate |
| 022 | Worktree creation records isolation proof and a baseline test run | P2 | emberdoor-core |
| 023 | Finishing a branch is a fixed, evidence-gated decision | P1 | emberdoor-dev skill + guard-bash |
| 024 | Discipline assets ship with behavioural pressure tests | P1 | evals/assets + validator |
| 025 | Rationalisations are a data file used by assets and by gates | P1 | emberdoor-core data + hooks |
| 026 | Session diagnosis with cited evidence and redaction | P2 | emberdoor-core skill |
| 027 | Discipline settings live in `.emberdoor/config.json` with profiles | P0 | emberdoor-core config |
| 028 | Rulings made on the human's behalf reach the human and memory | P1 | emberdoor-core |
| 029 | Visual companion for design decisions | P2 | emberdoor-office / emberdoor-dev |
| 030 | Optional transcript recall without runtime dependencies | P2 | emberdoor-core (opt-in) |
| 031 | Discipline assets are harness-neutral in wording | P2 | AUTHORING + validator (multi-harness deferred) |
| 032 | Test-quality checks (mirror assertions, mock assertions) | P2 | emberdoor-quality |
| 033 | Contribution policy for agent-authored PRs to Emberdoor | P2 | CONTRIBUTING |
| 034 | Published limits name what the disciplines cannot enforce | P0 | M89 extension |

(Priority totals: P0 = 001, 002, 003, 004, 005, 006, 010, 014, 027, 034 = **10**; P1 = 011, 012, 013,
015, 016, 017, 018, 019, 020, 023, 024, 025, 028 = **13**; P2 = 021, 022, 026, 029, 030, 031, 032,
033 = **8**. The §1 header figures are superseded by this line.)

Note on `must` share: 10 of 31 requirements (32%) are P0, under the 60% cap.

---

### REQ-SP-001 · Normative texts no longer declare a superpowers dependency

- **Derives from:** §3.3 normative, roadmap, memory, legal rows; maintainer decision 2026-12-08.
- **User problem:** a contributor reading `AUTHORING.md` today is told to *not* write the very
  disciplines the maintainer now wants Emberdoor to own.
- **Requirement:** `AUTHORING.md` §0 rule 3, the §5 degrade line's superpowers mention and §7 are
  rewritten: Emberdoor owns TDD, debugging, design, planning, review and completion disciplines;
  superpowers text and code are never vendored (rule 2 already forbids copying). The roadmap pillar
  line is replaced. fact-0004 is superseded (status `superseded`, `supersededBy` the new fact) by a
  new `decision` fact written through `memory-curator`. `NOTICE` drops the "optional runtime
  dependency" paragraph. Better than source: the reversal is recorded as a contract-validated memory
  fact, not a silent text edit.
- **Configuration surface:** none (normative).
- **Acceptance criteria:**
  - Given the worktree after the change, When `grep -n -i 'superpowers' AUTHORING.md ROADMAP.md NOTICE CONTRIBUTING.md` runs, Then every remaining hit is in a sentence that states non-dependency or attribution, and a test in `emberdoor-core/test/` asserts the absence of the phrases "soft dependency" and "never reimplement".
  - Given the memory store, When `memory_search` is called with "superpowers", Then fact-0004 is returned with status superseded and the new decision fact is returned first.
  - Given `node scripts/validate-assets.mjs`, When it runs, Then it exits 0.
- **Home:** kernel docs, `.emberdoor/memory/`. **Phase:** Track V patch line (surface reduction).
- **Depends on:** none. **Priority:** P0 — every later requirement contradicts the current rule 3.

### REQ-SP-002 · No asset invokes a `superpowers:` skill

- **Derives from:** §3.3 (7 skill ids, 249 invocations: 69+51+44+35+29+16+5), `feature-delivery.js:123`.
- **User problem:** a user without superpowers installed gets "reduced" behaviour on every Emberdoor
  agent, and a user with it gets behaviour Emberdoor cannot test or version.
- **Requirement:** every `superpowers:<id>` in `plugins/**` is replaced by the Emberdoor-owned id in
  the §3.3 table. `validate-assets.mjs` gains a rule that fails on `superpowers:` inside `plugins/`
  (allowlist: none; evals and site comparison pages are outside `plugins/`). Better than source:
  the handoff target is a versioned Emberdoor asset that the validator proves exists.
- **Configuration surface:** none.
- **Acceptance criteria:**
  - Given the change, When `grep -rn 'superpowers:' plugins/` runs, Then it prints nothing.
  - Given a fixture asset containing `superpowers:test-driven-development`, When `validate-assets` runs, Then it exits non-zero naming the file and line.
  - Given any Emberdoor asset that names a discipline skill id, When the validator resolves it, Then the id exists in `plugins/*/skills/*/SKILL.md` (no dangling handoffs).
- **Home:** all plugins; `scripts/validate-assets.mjs`. **Depends on:** REQ-SP-011, 012, 014, 015,
  016, 017, 018 (targets must exist first — staged: rename handoffs as each owned skill ships).
- **Priority:** P0 — the dependency removal itself.

### REQ-SP-003 · Fallback files are retired once owned skills exist

- **Derives from:** `emberdoor-quality/references/tdd-fallback.md`, `emberdoor-business/skills/design-role-fleet/references/brainstorm-fallback.md`, 114 lines matching "absent / not installed / fallback / unassisted" in the reference list.
- **User problem:** two code paths (delegate vs fallback) double the behaviour a user can get and
  neither is tested.
- **Requirement:** each fallback's content is either absorbed into the owned skill or deleted;
  "detect superpowers, announce which path" instructions disappear. The useful fallback ideas
  (prove the test fails by deleting the implementation line; falsifiable belief statement; partial
  `handoff.v1` instead of a wrong "complete") are kept inside the owned skills.
- **Configuration surface:** none — the fallback path disappears, so there is nothing to configure.
- **Acceptance criteria:**
  - Given the change, When `grep -rniE 'superpowers.{0,40}(absent|not installed|fallback)' plugins/` runs, Then it prints nothing.
  - Given `ls plugins/emberdoor-quality/references/tdd-fallback.md`, When run, Then the file does not exist.
- **Home:** emberdoor-quality, emberdoor-business. **Depends on:** REQ-SP-002. **Priority:** P0.

### REQ-SP-004 · Outcome-eval arms measure Emberdoor without superpowers

- **Derives from:** `evals/outcome/lib.mjs:25–27`, `harness.mjs:186–197`, `judge.mjs:255–258`, M84.
- **User problem:** the only planned evidence that Emberdoor helps (M84) measures a stack that will no
  longer exist.
- **Requirement:** arms become **B0** plain; **B1** Emberdoor showcase set, project initialised, *no
  superpowers*; **B2** superpowers only (kept as the **external comparator** — the question "is
  Emberdoor's own discipline at least as good as superpowers?" is the parity proof); optional **B3**
  Emberdoor + superpowers (coexistence, REQ-SP-005). Contamination rules in `judge.mjs` follow. The
  frozen `dataset.v1` is not edited; arm definitions are versioned in the run file.
- **Configuration surface:** `run.mjs --arms` (exists) gains `B3`; `--superpowers-dir` becomes required only for B2/B3.
- **Acceptance criteria:**
  - Given `claudeFlags('B1', {...})`, When called without `superpowersDir`, Then it returns flags (no throw) and the plugin list contains no superpowers path.
  - Given a probe session in B1 that loads a skill whose name matches `/superpowers/i`, When `armContaminated('B1', ...)` runs, Then it returns true.
  - Given the M84 report, When published, Then it reports B1 vs B2 per stratum with Wilson intervals.
- **Home:** `evals/outcome`, M84 scope amendment. **Depends on:** REQ-SP-002. **Priority:** P0 — M84
  is a Track V gate input.

### REQ-SP-005 · Coexistence with an installed superpowers is detected and configurable

- **Derives from:** superpowers' SessionStart injection (§2.2) firing next to Emberdoor's own
  `session-start.mjs`; M07 doctor coexistence.
- **User problem:** a user who keeps superpowers gets two instruction sets that can contradict each
  other (e.g. superpowers' `docs/superpowers/plans/` vs Emberdoor's `plan.v2`; superpowers' "ask before
  worktree" vs Emberdoor's `isolation: worktree`), and pays the tokens twice.
- **Requirement:** `emberdoor doctor` reports when a plugin named `superpowers` is enabled, which of its
  hook events overlap Emberdoor's, and the measured size of its injected bootstrap (bytes of
  `using-superpowers/SKILL.md`, read from disk). `.emberdoor/config.json` key
  `disciplines.coexistence: "emberdoor" | "defer" | "both"` (default `"emberdoor"`): with `"defer"`,
  Emberdoor's discipline *routing* (REQ-SP-010) is silent but its gates still fire (a gate must never
  depend on which advice layer is present); with `"both"`, nothing is suppressed and doctor warns.
- **Configuration surface:** `disciplines.coexistence: "emberdoor" | "defer" | "both"` (default `"emberdoor"`, proposed — §7 Q5).
- **Acceptance criteria:**
  - Given a fixture plugin dir named `superpowers` with a SessionStart hook, When `emberdoor doctor` runs, Then it prints the overlap and the bootstrap byte count, exit 0 with a `warn` line.
  - Given `disciplines.coexistence: "defer"`, When a prompt matches a discipline trigger, Then no routing context is added and `stop-verify` still denies an unevidenced claim.
- **Home:** emberdoor-core (M07 extension). **Depends on:** REQ-SP-010, REQ-SP-027. **Priority:** P0.

### REQ-SP-006 · Bilingual site, README and NOTICE describe Emberdoor as self-contained

- **Derives from:** §3.3 front matter and site rows.
- **User problem:** the evaluator page (M03 "Why Emberdoor") compares Emberdoor with "superpowers alone"
  on the premise that Emberdoor needs superpowers.
- **Requirement:** EN and IT pages updated together; the comparison table states what Emberdoor
  enforces by hook versus what superpowers advises by prose (§2.5), each row linked to a file or test;
  future design docs go to `docs/specs/`, not `docs/superpowers/specs/`.
- **Configuration surface:** none (documentation).
- **Acceptance criteria:**
  - Given `(cd site && npm run build)`, When it runs, Then it exits 0.
  - Given `grep -rn -i 'soft dependency\|optional dependency' site/src/content/docs README*.md`, When run, Then nothing about superpowers is printed.
  - Given `guard-claims`, When run on the changed pages, Then it raises nothing.
- **Home:** site, root docs. **Depends on:** REQ-SP-001. **Priority:** P0.

### REQ-SP-010 · Discipline routing is injected, budgeted and measured

- **Derives from:** `using-superpowers`, `hooks/session-start`, `tests/explicit-skill-requests/*`.
- **User problem:** a user wants the right discipline to fire ("build X" → design first; "fix this
  bug" → root cause first) without paying for a 3 KB always-loaded block that tells the model a 1%
  chance obliges it.
- **Requirement:** routing happens in the existing `UserPromptSubmit` hook (`prompt-context.mjs`):
  a deterministic, offline classifier maps the prompt to **at most one** discipline pointer (one or
  two lines naming the Emberdoor skill id and why), from a versioned trigger table
  (`emberdoor-core/data/discipline-triggers.json`). `session-start.mjs` adds at most one line saying
  disciplines exist. Better than source: per-prompt, smaller, counted in M88's token budget, and
  every routing decision is recorded to `.emberdoor/metrics/events.jsonl` so trigger precision and
  recall are measurable. Lessons from the source's ports (M35–M37): the routing text is
  deterministic and byte-stable per prompt class (prompt caching), it is present after compaction,
  and subagents never receive it.
- **Configuration surface:** `disciplines.routing: "inject" | "suggest" | "off"` (default
  `inject`); per-discipline `disciplines.<name>.triggers.extra[]` for project vocabulary.
- **Acceptance criteria:**
  - Given an initialised fixture project, When the prompt "Let's make a react todo list" is submitted, Then the hook's `additionalContext` names `emberdoor-dev:shape-change` and is ≤ 300 characters (proposed threshold).
  - Given the prompt "the login test fails with a 500", When submitted, Then the context names `emberdoor-quality:debug-root-cause`.
  - Given a frozen corpus of ≥ 60 labelled prompts (proposed) (`evals/routing/dataset.v1.jsonl`, hash-pinned), When the classifier runs, Then precision and recall are printed and asserted by `node --test` against thresholds the maintainer sets (proposed 0.9 / 0.8 — §7 Q11).
  - Given `disciplines.routing: "off"`, When any prompt is submitted, Then no discipline line is added.
- **Home:** emberdoor-core hooks. **Depends on:** REQ-SP-027. **Priority:** P0 — without routing the
  owned skills do not fire, which is the failure superpowers names "dead weight".

### REQ-SP-011 · A change needing design cannot reach code before an approved design record

- **Derives from:** `brainstorming` (hard gate, sizing, approaches, builder check, spike exception).
- **User problem:** "it built the wrong thing" — e.g. the RELEASE-NOTES case of an iOS request that
  became a web app because platform was never asked.
- **Requirement:** skill `emberdoor-dev:shape-change` elicits why, approaches (≥ 2, one recommended),
  sizes the work, and writes a **design record**: for a small change a short record, for a project a
  full one, both validated against a new contract `design.v1` (fields: intent, why, goals,
  non-goals, anti-goals, constraints, approaches[] with tradeoffs and `chosen`, decidedBy
  (human|agent per decision), openQuestions[], approval {by, at}). A builder-check subagent returns
  only plan-changing questions; minor calls are marked `decidedBy: agent`. A kernel gate (in
  `guard-write.mjs`) — when `disciplines.design: "gate"` and a `design.v1` for the current branch is
  missing or unapproved — denies writes to paths matching `disciplines.design.sourceGlobs`; docs,
  tests-only spikes and files under a declared `spike` override (expiring, like existing overrides)
  are exempt. Better than source: approval is a recorded artifact a gate can read, not a sentence in
  chat; agent-made calls are distinguishable from human ones.
- **Configuration surface:** `disciplines.design: "off" | "warn" | "gate"` (default `warn`),
  `sourceGlobs`, `smallChangeMaxFiles` (size threshold, no default asserted — the maintainer sets it,
  see §7 Q3), spike override duration.
- **Acceptance criteria:**
  - Given `design: "gate"` and no `design.v1` for branch `feat/x`, When the agent writes `src/app.ts`, Then the write is denied with a message naming `shape-change`.
  - Given an approved `design.v1`, When the same write happens, Then the gate is silent.
  - Given a `spike` override that expired, When a source write happens, Then it is denied.
  - Given `design: "warn"`, When the write happens, Then it proceeds and an event `design_gate_warn` is recorded.
  - Given a `design.v1` with an approach lacking `tradeoffs`, When `contract_validate` runs, Then it fails.
- **Home:** emberdoor-dev (skill), emberdoor-core (schema, gate). **Depends on:** REQ-SP-027, REQ-SP-025.
- **Priority:** P1 — high value but the gate's false-block rate must be measured before default `gate`.

### REQ-SP-012 · Plans are a validated contract (`plan.v2`) with task interfaces and test steps

- **Derives from:** `writing-plans`, `task-brief`, SDD preflight.
- **User problem:** a plan that says "handle edge cases" or renames a function between tasks produces
  rework the executor discovers late.
- **Requirement:** new `plan.v2` (never edit `plan.v1`): `spec` reference (design.v1 / requirement
  ids), `globalConstraints[]`, `reviewFocus[]` (≤ 5, each with the owning task and test name),
  `tasks[]` with `id` (string, any locale), `files{create,modify,test}`, `interfaces{consumes[],
  produces[]}` (name + signature), `steps[]` typed `test|run|implement|verify|commit` with `command`
  and `expected` for run/verify, `fileSet` for parallel checks. `emberdoor plan lint` (stdlib) checks:
  every spec requirement id covered by a task; no step text matching a vague-line list ("TBD",
  "handle edge cases", "add appropriate validation"); every consumed interface name is produced by an
  earlier task with the same signature; every run step has `expected`; plan-to-spec size ratio
  printed. Better than source: the checks are a program, not a self-review checklist; tasks are
  addressed by id, so no fence or heading-language bugs.
- **Configuration surface:** `plans.vagueLines[]` extension, `plans.maxReviewFocus`.
- **Acceptance criteria:**
  - Given a fixture plan where task 3 consumes `clearLayers()` and task 1 produces `clearFullLayers()`, When `emberdoor plan lint` runs, Then it exits 1 naming both tasks.
  - Given a plan whose spec lists REQ-0042 and no task cites it, When lint runs, Then it exits 1 naming REQ-0042.
  - Given a valid fixture, When lint runs, Then it exits 0 and prints the size ratio.
- **Home:** emberdoor-core (schema, CLI), emberdoor-dev (`write-plan` skill). **Depends on:** REQ-SP-011.
- **Priority:** P1.

### REQ-SP-013 · Plan execution keeps a machine ledger that survives compaction

- **Derives from:** `task-start`, `task-done`, `sdd-workspace`, `sdd-repo`, SDD `references/resuming.md`, the "18 fix rounds after compaction" incident.
- **User problem:** after compaction the agent re-does finished tasks or forgets the loop cap.
- **Requirement:** `emberdoor run start <plan>` / `task-start` / `task-done -- <cmd>` (stdlib Node, also
  exposed as MCP tools) write `.emberdoor/runs/<plan-id>/ledger.jsonl` (gitignored by default, opt-in
  commit), one JSON line per event (`task_start`, `task_complete`, `ruling`, `fix_round`, `parked`,
  `minor_deferred`, `final_review`). `task_complete` is written only when the test command exits 0,
  and records BASE..HEAD, command and last output line. Resolution of the repository from cwd with
  `-C`; refusal outside a repo or with no commit. `precompact-persist.mjs` and `session-start.mjs`
  inject the ledger position ("plan P, task 4 of 9, fix round 2/5") after compaction. Better than
  source: structured, schema-validated, read back by hooks after compaction instead of relying on the
  model to re-read a reference file.
- **Configuration surface:** `runs.commitLedger: false`, `runs.dir`.
- **Acceptance criteria:**
  - Given `task-done -- node -e "process.exit(1)"`, When run, Then no `task_complete` line is appended and the exit code is 1.
  - Given a ledger with tasks 1–3 complete, When `session-start.mjs` runs with `source: compact`, Then its context contains "resume at task 4".
  - Given a cwd outside any git repo, When `emberdoor run start` runs, Then it exits 2 with a message naming the cwd.
- **Home:** emberdoor-core lib, CLI, MCP. **Depends on:** REQ-SP-012. **Priority:** P1.

### REQ-SP-014 · Test-first evidence is checked by a gate, per project

- **Derives from:** `test-driven-development`, `writing-good-tests.md`, the unevaluated playbook key `tests_written_before_implementation`.
- **User problem:** "done without a test run" and tests written after the code are the D22 pain; a
  prose iron law does not stop them.
- **Requirement:** skill `emberdoor-quality:test-first` (RED for the expected reason, minimal GREEN,
  whole suite, refactor green) plus a kernel check: per session (and per ledger task when a run is
  active) the hook layer records (a) writes to paths matching `disciplines.tdd.testGlobs`, (b)
  writes to `disciplines.tdd.sourceGlobs`, (c) test-command runs and their exit status (already
  parsed by `stop-verify`). Rule: the first source write of a task must be preceded by a test-file
  write and a **failing** test run in the same task/session window; the task's completion (REQ-SP-013
  or the Stop claim) must be followed by a **passing** run. Exemptions: `exemptGlobs` (config,
  generated, migrations), and an expiring override. The playbook key
  `tests_written_before_implementation` is evaluated from this record instead of being prose. Better
  than source: enforced and measured (false-block rate published), configurable per project, and
  honest that it checks order of evidence, not test quality.
- **Configuration surface:** `disciplines.tdd: "off" | "warn" | "gate"` (default `warn` until the
  false-block rate is measured), `testGlobs`, `sourceGlobs`, `exemptGlobs`, `testCommands[]`.
- **Acceptance criteria:**
  - Given `tdd: "gate"` and a session with no test write, When the agent writes `src/sum.js`, Then the write is denied naming `test-first`.
  - Given a test write and a test run with exit 1 earlier, When `src/sum.js` is written, Then the gate is silent.
  - Given a test write and a test run with exit 0 only (test passed before code), When `src/sum.js` is written, Then the gate warns "test passed before implementation".
  - Given a write to a path in `exemptGlobs`, When it happens, Then the gate is silent.
  - Given a replay corpus of ≥ 50 recorded sessions (proposed size), When the gate replays them, Then the false-block rate is printed and recorded before any default change to `gate`.
- **Home:** emberdoor-core (hook, lib), emberdoor-quality (skill). **Depends on:** REQ-SP-027, REQ-SP-013
  (optional). **Priority:** P0 — this is the headline pain.

### REQ-SP-015 · The completion gate is fresh, configurable and covers subagents

- **Derives from:** `verification-before-completion`; existing `stop-verify.mjs` and M89 limit 4.
- **User problem:** today the gate accepts a test run from before the last edit, does not know
  bazel/tox/rspec/swift runners, and never looks at a subagent's "DONE".
- **Requirement:** (1) freshness — the qualifying run must occur after the last `Write|Edit` in the
  turn; (2) `verify.commands[]` in config extends the runner pattern; (3) the same check runs on
  `SubagentStop` for agents returning a completion status; (4) claim-to-evidence mapping (a "build
  passes" claim needs a build command, "tests pass" a test command); (5) emits a `check-result.v1`.
  Better than source: already a gate; this closes its published holes.
- **Configuration surface:** `verifyOnStop` (exists), `verify.commands[]`, `verify.requireFresh: true`,
  `verify.subagents: true`.
- **Acceptance criteria:**
  - Given a passing `npm test` followed by an `Edit` and the claim "all tests pass", When Stop fires, Then it denies.
  - Given `verify.commands: ["bazel test"]` and a passing `bazel test //...`, When the claim is made, Then it allows.
  - Given a subagent final message "Status: DONE" with no test run in its transcript, When SubagentStop fires with `verify.subagents: true`, Then it denies once.
  - Given M83's V7 corpus (30 phrasings), When replayed, Then ≥ 80% are denied (carried from M83).
- **Home:** emberdoor-core. **Depends on:** REQ-SP-027. **Priority:** P1.

### REQ-SP-016 · Debugging sessions record hypotheses and stop after N failed fixes

- **Derives from:** `systematic-debugging`, `root-cause-tracing.md`, `defense-in-depth.md`, `find-polluter.sh`.
- **User problem:** fix-and-retry thrash that never names a cause.
- **Requirement:** skill `emberdoor-quality:debug-root-cause` with the four phases; a `debug.v1`
  contract (reproduction command, hypotheses[] {statement, experiment, result: falsified|confirmed},
  rootCause, regressionTest, layersValidated[]). A hook counts **failed-fix cycles**: the same test
  command failing again after a source edit; at `disciplines.debug.maxFailedFixes` (default 3, carried from the
  source) it adds context requiring a written hypothesis and an architecture question to the human,
  and in `gate` mode denies further source writes until a `debug.v1` with ≥ 1 falsified or confirmed
  hypothesis exists. A stdlib `emberdoor test-bisect --creates <path> -- <runner> <files…>` finds the
  test file that pollutes state. Better than source: the "three fixes" rule is counted by code.
- **Configuration surface:** `disciplines.debug: off|warn|gate`, `maxFailedFixes`.
- **Acceptance criteria:**
  - Given three cycles of edit → same failing `npm test -- auth`, When a fourth source edit is attempted under `gate`, Then it is denied naming `debug-root-cause`.
  - Given a fixture where `b.test.js` creates `.git`, When `emberdoor test-bisect --creates .git -- node --test a.test.js b.test.js c.test.js` runs, Then it prints `b.test.js` and exits 0.
- **Home:** emberdoor-quality (skill), emberdoor-core (hook, CLI, schema). **Depends on:** REQ-SP-027.
- **Priority:** P1.

### REQ-SP-017 · A general spec-and-quality reviewer works from a range-guarded review package

- **Derives from:** `requesting-code-review`, `code-reviewer.md`, `task-reviewer-prompt.md`, `review-package`.
- **User problem:** Emberdoor has security, accessibility and UX reviewers but nothing that answers
  "does this diff do what the task asked, nothing more, and is it well built?".
- **Requirement:** agent `emberdoor-dev:code-reviewer` (tools: Read, Grep, Glob, Bash read-only
  commands — no Write/Edit/Agent, so "do not mutate" and "do not spawn reviewers" are enforced by
  the tool allowlist rather than asked) emitting a new **`review.v2`** (never an edit of `review.v1`, whose `verdict` enum is
  `pass | pass-with-comments | block` and whose `additionalProperties` is false): one review per
  dimension (`spec`, `quality`) in the existing free-text `dimension`, `finding.v1` items with
  file:line, plus v2 fields `declinedToJudge[]` and `mergeVerdict`. Kernel helper
  `emberdoor review-package <base> <head>` writes the package with ancestry and non-empty-range
  guards. Skill `emberdoor-dev:request-review` composes the dispatch (brief, constraints, package,
  report) and selects the model through M68's registry. Better than source: read-only and no-spawn
  are mechanical; output is a validated contract consumable by the fix loop.
- **Configuration surface:** `review.perTask: true`, `review.finalModelTier: "most-capable"`.
- **Acceptance criteria:**
  - Given BASE not an ancestor of HEAD, When `emberdoor review-package` runs, Then it exits 3.
  - Given the agent file, When `validate-assets` runs, Then it asserts the tools list contains no Write, Edit or Agent.
  - Given a `review.v2` missing `mergeVerdict`, When `contract_validate` runs on it, Then it fails; and `review.v1.schema.json` is byte-identical before and after.
- **Home:** emberdoor-dev, emberdoor-core. **Depends on:** REQ-SP-012 (brief), M68. **Priority:** P1.

### REQ-SP-018 · Every review finding gets a recorded disposition

- **Derives from:** `receiving-code-review`, SDD "silent discards are forbidden", "declined to judge".
- **User problem:** findings that vanish between a review and the merge.
- **Requirement:** skill `emberdoor-dev:receive-review` (clarify all unclear items before implementing
  any; verify against code; YAGNI check by usage search; one fix at a time with a RED→GREEN test;
  no performative agreement) and a contract rule: a `review.v2` attached to a run is "closed" only
  when every finding has a **disposition** ∈ {fixed (with test name), rejected (with evidence), parked
  (with ruling), deferred-minor}. `finding.v1.verdict` (`confirmed | plausible | refuted`) says whether
  a finding is real and is not reused; dispositions live in `review.v2.dispositions[]` keyed by
  finding id (or a `finding.v2` — §7 Q12). A kernel check counts open findings and blocks the finish step
  (REQ-SP-023) while any Critical/Important is open.
- **Configuration surface:** `review.blockOn: ["critical","important"]` (default carried from the source's gate).
- **Acceptance criteria:**
  - Given a review with 4 findings and 3 dispositions, When `emberdoor review status` runs, Then it exits 1 naming the open finding.
  - Given a `fixed` disposition without a test name, When validated, Then it fails.
- **Home:** emberdoor-dev, emberdoor-core. **Depends on:** REQ-SP-017. **Priority:** P1.

### REQ-SP-019 · Fix loops are capped, escalate by model tier, and end in recorded adjudication

- **Derives from:** SDD `references/fix-loop.md`, `re-review-prompt.md`.
- **User problem:** endless fix rounds (the 18-round incident) or silently dropped findings.
- **Requirement:** in the executor workflow (REQ-SP-020) the cap is a **number in code**
  (`review.maxFixRounds`, default 5 as the source), rounds 1–3 resume the same implementer, later
  rounds escalate one tier via M68, each round ends with a scoped re-review returning per-finding
  ADDRESSED/NOT ADDRESSED; at the cap the controller must write `parked` or `ruling` ledger events
  for every open finding before the task can complete.
- **Configuration surface:** `review.maxFixRounds` (default 5, carried from the source), `review.escalateAfterRound` (default 3, carried from the source).
- **Acceptance criteria:**
  - Given a stub reviewer that always returns one Important finding, When the workflow runs a task, Then exactly 5 fix rounds are logged and the task completes only after a `parked` event exists.
  - Given `review.maxFixRounds: 2`, When the same stub runs, Then 2 rounds are logged.
- **Home:** emberdoor-core workflow. **Depends on:** REQ-SP-013, REQ-SP-017, M68. **Priority:** P1.

### REQ-SP-020 · A plan executor runs tasks with per-task review and deterministic stop conditions

- **Derives from:** `subagent-driven-development`, `executing-plans`, `double-shot-latte` (continue vs stop), batching, preflight, model selection.
- **User problem:** long plans stall on "should I continue?" or run on with no review.
- **Requirement:** workflow `emberdoor-core/workflows/execute-plan.js` with two modes, `subagent`
  (implementer + reviewer per task, never two implementers on overlapping `fileSet`s) and `inline`
  (one context, final review only), sharing the ledger so the mode can change mid-run. Preflight
  scan of interface pairs from `plan.v2` is computed, not narrated. Implementer status maps to
  `handoff.v2` `status`. Batching when ≥ N tasks share a step shape (configurable). **Stop
  conditions are a fixed list checked by code**: destructive or irreversible operation (guard-bash
  classes), security-sensitive path (protectedPaths), side effect outside the worktree (push, merge,
  publish), plan lint failure that leaves no valid path. Everything else continues and is ledgered as
  a ruling. Context firewall (`subagent-firewall.mjs`) already bounds returns.
- **Configuration surface:** `execute.mode: subagent|inline|ask`, `execute.batchMin`,
  `execute.stopOn[]` (may add, never remove, the four defaults).
- **Acceptance criteria:**
  - Given a 3-task fixture plan and stub agents, When the workflow runs in `subagent` mode, Then the ledger holds 3 `task_complete` and 3 review events, in order.
  - Given task 2 requires `git push`, When reached, Then the run stops and returns a blocking question.
  - Given two tasks with overlapping `fileSet`, When run in parallel mode, Then they are serialised and a ledger line says why.
- **Home:** emberdoor-core workflow. **Depends on:** REQ-SP-012, 013, 017, 019, M68. **Priority:** P1.

### REQ-SP-021 · Parallel fan-out is refused when declared file sets overlap

- **Derives from:** `dispatching-parallel-agents` ("independent domains", "check for conflicts").
- **User problem:** two parallel agents editing the same file produce a merge conflict or a silent overwrite discovered only at integration.
- **Requirement:** `orchestrate` and `execute-plan.js` compute overlap of declared `fileSet`s; overlap
  → serialise or require `isolation: worktree`; after a parallel wave, a conflict check
  (`git diff --name-only` per branch intersection) runs before the integration test.
- **Configuration surface:** `orchestrate.overlapPolicy: "serialise" | "worktree"` (default `"serialise"`, proposed).
- **Acceptance criteria:** Given two parallel units both declaring `src/a.ts`, When the wave is planned, Then the plan shows them sequential.
- **Home:** emberdoor-core. **Depends on:** REQ-SP-012. **Priority:** P2 (orchestrate already isolates by worktree).

### REQ-SP-022 · Worktree creation records isolation proof and a baseline test run

- **Derives from:** `using-git-worktrees` (detect, ignored dir, baseline).
- **User problem:** a failure that existed before the work started is blamed on the work, and the agent spends a session "fixing" it.
- **Requirement:** `emberdoor worktree check` prints git-dir vs common-dir, submodule status, whether
  `.claude/worktrees/` is ignored, and runs the configured test command once, recording the baseline
  result in the ledger, so later failures are attributable.
- **Configuration surface:** `worktree.baselineCommand` (defaults to the first `verify.commands` entry).
- **Acceptance criteria:** Given a worktree whose baseline suite fails, When `execute-plan.js` starts, Then the ledger records `baseline_failed` and the run asks before Task 1.
- **Home:** emberdoor-core. **Depends on:** REQ-SP-013. **Priority:** P2.

### REQ-SP-023 · Finishing a branch is a fixed, evidence-gated decision

- **Derives from:** `finishing-a-development-branch`.
- **User problem:** merges into the wrong base, force-pushes, and worktrees removed with unique files.
- **Requirement:** skill `emberdoor-dev:finish-branch` presents the fixed menu (merge locally / push and
  PR / keep; discard only on explicit request with a typed confirmation word), requires a green suite
  on the tree to integrate and on the merged result, refuses while REQ-SP-018 reports open
  Critical/Important findings, and lists the run's rulings (REQ-SP-028). `guard-bash` already
  denies forced pushes (rule `git-push-force`, `plugins/emberdoor-core/hooks/guard-bash.mjs:151`);
  it gains a rule for `git worktree remove --force` and `git branch -D` outside an override.
- **Configuration surface:** `finish.requireMergedResultTest: true`, `finish.confirmWord` (default `discard`, carried from the source).
- **Acceptance criteria:**
  - Given an open Important finding, When `finish-branch` is invoked, Then it reports the finding and offers no merge option.
  - Given `git worktree remove --force x`, When attempted under `enforcement: gate`, Then guard-bash denies with a rule id; and `git push --force` stays denied by `git-push-force`.
- **Home:** emberdoor-dev, emberdoor-core. **Depends on:** REQ-SP-018, REQ-SP-028. **Priority:** P1.

### REQ-SP-024 · Discipline assets ship with behavioural pressure tests

- **Derives from:** `writing-skills`, `testing-skills-with-subagents.md`, micro-tests, `test-skill-size.sh`, `test-no-dev-files-in-skills.sh`, Quorum.
- **User problem:** an owned discipline skill that reads well but does not change behaviour under
  pressure is worse than none, because users trust it.
- **Requirement:** every asset declaring `discipline: true` in frontmatter must have
  `evals/assets/<asset>/scenarios.v1.jsonl` (≥ 3 scenarios — proposed — each combining ≥ 3 pressure types, carried from the source, with a
  forced choice and a deterministic grader) and a recorded baseline (without the asset) and
  treatment run (k ≥ 5, carried from the source's micro-test rule; Wilson interval) under `evals/runs/`. Scenarios never live inside
  `plugins/` (validator rule). `validate-assets` enforces a byte ceiling per SKILL.md below the
  harness compaction cut (value to be verified against the current Claude Code release before
  pinning; the source uses 20,000 bytes). Runner is dry-run by default and prints a cost envelope
  (as `evals/outcome/run.mjs`). Better than source: the tests ship in the same repository as the
  asset, are hash-pinned, and gate the asset's `stable` promotion.
- **Configuration surface:** none for users; maintainers set k and the pass threshold per asset.
- **Acceptance criteria:**
  - Given an asset with `discipline: true` and no scenarios file, When `validate-assets` runs, Then it fails naming the asset.
  - Given a file `plugins/x/skills/y/test-pressure.md`, When `validate-assets` runs, Then it fails.
  - Given a SKILL.md above the ceiling, When `validate-assets` runs, Then it fails with the byte count.
- **Home:** evals, validator. **Depends on:** M83/M84 runner. **Priority:** P1.

### REQ-SP-025 · Rationalisations are a data file used by assets and by gates

- **Derives from:** red-flag and rationalisation tables in 7 skills; `bulletproofing.md`; "match the form to the failure".
- **User problem:** the model talks itself out of a rule ("should pass now", "just this once", "I
  already tested manually"), and prose counters only work while the prose is in context.
- **Requirement:** `emberdoor-core/data/rationalisations.v1.json`: entries {discipline, pattern
  (regex), counter (one line, Emberdoor's own words), source (scenario id where observed)}. Consumers:
  (1) discipline SKILL.md renders its table from the file at build/validate time (single source);
  (2) `stop-verify` and the TDD/debug hooks match the last assistant message against the patterns
  and, on a match, add the counter as context (warn) or deny (gate). Entries are added only from
  observed baseline runs (REQ-SP-024), never invented. The authoring guide adopts the
  form-to-failure table (prohibition for discipline failures; recipe/contract for shape failures;
  required slot for omissions; conditional on an observable predicate).
- **Configuration surface:** `disciplines.rationalisations: "off" | "warn" | "gate"` (default `warn`, proposed); projects may add entries in `.emberdoor/rationalisations.json`, which must also carry a `source`.
- **Acceptance criteria:**
  - Given the final message "Tests should pass now, the change was trivial" and no test run, When Stop fires, Then the denial includes the counter for the `should-pass` pattern.
  - Given an entry without `source`, When `validate-assets` runs, Then it fails.
- **Home:** emberdoor-core. **Depends on:** REQ-SP-024. **Priority:** P1.

### REQ-SP-026 · Session diagnosis with cited evidence and redaction

- **Derives from:** `diagnosing-superpowers` (intake, context safety, seven analysts, path:line, scrub/audit).
- **User problem:** "why was that session slow / expensive / ignoring the plan?" has no answer
  except re-reading a multi-megabyte transcript.
- **Requirement:** skill `emberdoor-core:diagnose-session` + stdlib CLI `emberdoor transcript stats|slice`
  that measures before reading (line lengths, record types), extracts fields with bounds, and never
  prints a record over a configurable size. Dimensions: gates fired and overridden (from
  `events.jsonl` and `lib/gates-report.mjs`), plan adherence against the ledger, repeated work, cost
  (M69 accounting), verification behind claims. Every finding cites `path:line`; export requires a
  redaction pass and a second independent audit pass; nothing leaves the machine (no issue filing by
  default).
- **Configuration surface:** `diagnose.maxFieldChars` (default 500, carried from the source), `diagnose.export: false`.
- **Acceptance criteria:** Given a 5 MB fixture transcript, When `emberdoor transcript stats` runs, Then output ≤ 2,000 characters (proposed) and no line > 500 characters (carried from the source).
- **Home:** emberdoor-core. **Depends on:** M69 (measured token accounting), `lib/gates-report.mjs`. **Priority:** P2.

### REQ-SP-027 · Discipline settings live in `.emberdoor/config.json` with profiles

- **Derives from:** all enforcement requirements; superpowers has no per-project switch except the
  human's instruction file overriding skills.
- **User problem:** a team wants TDD gated on `src/` but not on `scripts/`, design warnings off on a
  prototype repo, and the same rules for every member.
- **Requirement:** a `disciplines` block validated by `CONFIG_RULES` in `lib/emberdoor.mjs`
  (unknown keys and wrong types refused, defaults substituted, as for existing keys); the per-scale defaults table of M16 (`profiles/scales.json`, driven by the `scale` key) gains a
  `disciplines` column — which scale gates which discipline is the maintainer's call (§7 Q2);
  `emberdoor doctor` prints the effective discipline matrix. `enforcement: "off"` still disables all.
- **Configuration surface:** this requirement *is* the surface: the `disciplines` block, the `scale` key of M16, and `enforcement` (exists).
- **Acceptance criteria:**
  - Given `disciplines.tdd: "strict"`, When config loads, Then the value is refused, the default used and doctor reports it.
  - Given a `scale` whose row in `profiles/scales.json` sets `tdd: gate`, When `emberdoor doctor` runs, Then the effective matrix shows `tdd  gate  (from scale)`.
- **Home:** emberdoor-core. **Depends on:** M16. **Priority:** P0 — every gate depends on it.

### REQ-SP-028 · Rulings made on the human's behalf reach the human and memory

- **Derives from:** "Rulings, not stalls", "Rulings I made" final list, deferred minors.
- **User problem:** an autonomous run decides things the human never sees.
- **Requirement:** every `ruling` ledger event (what, why, cost-if-wrong) is listed verbatim in the
  run's final `handoff.v2` (`assumptions[]`), and each ruling becomes a **correction candidate**
  (M09 path) for `memory-curator` — never an automatic fact.
- **Configuration surface:** none — rulings are always surfaced; only promotion to memory is a human choice (M09).
- **Acceptance criteria:** Given a run with 2 rulings, When it finishes, Then the handoff lists 2 assumptions with cost-if-wrong and `session-start` reports 2 candidates pending.
- **Home:** emberdoor-core. **Depends on:** REQ-SP-013, M09. **Priority:** P1.

### REQ-SP-029 · Visual companion for design decisions

- **Derives from:** brainstorming visual companion (`server.cjs`: loopback bind, session key, Origin check, idle shutdown).
- **User problem:** a layout or flow choice described in words is approved and then rejected when the user first sees it.
- **Requirement:** opt-in, local-only page that shows mockup fragments and records choices into the
  `design.v1` record; reuse the M66 office server pattern (`node:http`, 127.0.0.1); per-session key on
  every request and WebSocket/SSE; idle shutdown; never auto-opened without consent.
- **Configuration surface:** `design.visual: false` (opt-in), idle timeout minutes.
- **Acceptance criteria:** Given the server running, When a request without the key arrives, Then it gets 403.
- **Home:** emberdoor-office or emberdoor-dev (open question §7 Q6).
- **Depends on:** REQ-SP-011 (`design.v1`), M66 (local server pattern, opt-in, outside every gate).
- **Priority:** P2.

### REQ-SP-030 · Optional transcript recall without runtime dependencies

- **Derives from:** episodic-memory (`remembering-conversations`, search/read MCP, background sync).
- **User problem:** "we discussed this last week" is lost unless someone curated a fact.
- **Requirement:** opt-in `memory.transcriptRecall: true` adds MCP tools `transcript_search` (keyword
  + date filters over local Claude Code transcripts, stdlib only, no embeddings, no network, no model
  calls) and `transcript_read` (bounded slice). Results are pointers with `path:line`; promotion into
  facts only through `memory-curator`. Better than source: no native modules, no model-generated
  summaries stored, curated memory stays authoritative.
- **Configuration surface:** `memory.transcriptRecall: false` (opt-in), `memory.transcriptRoots[]`, `memory.transcriptExcludeProjects[]`.
- **Acceptance criteria:** Given recall disabled, When the MCP tool list is read, Then neither tool is present; Given enabled and a fixture transcript containing "provider catalog", When searched, Then the path and line are returned.
- **Home:** emberdoor-core (opt-in).
- **Depends on:** none in the kernel; promotion path is M09 + `memory-curator`.
- **Priority:** P2.

**Built 2026-12-31, with these differences:** a command (`emberdoor memory recall`), not two MCP tools, so that nothing is added to
each session's tool list; the switch is personal (`recall --on`), never a setting of the project; only the project's own transcripts are read, so there are no
roots or excluded projects to configure. Test: `plugins/emberdoor-core/test/recall.test.mjs`.

### REQ-SP-035 · Several words at once, and a bounded read around a hit

- **Derives from:** episodic-memory `search` (several concepts) and `read`.
- **Requirement:** a search returns only what holds every word asked for. A hit can be opened with a bounded number of messages
  around it, redacted like the hit itself.
- **Acceptance criteria:** `recall.test.mjs`, first and sixth test.
- **Home:** emberdoor-core. **Depends on:** REQ-SP-030.

### REQ-SP-036 · Private notes that are not memory

- **Derives from:** private-journal-mcp 2.0.2.
- **Requirement:** a note is kept in a file git ignores, is given to no session, is not found by `memory_search`, and is found by
  recall. A note with a recognised secret is refused.
- **Acceptance criteria:** `recall.test.mjs`, seventh test.
- **Home:** emberdoor-core.

### REQ-SP-037 · The index of the transcripts can be seen and deleted

- **Derives from:** episodic-memory (index kept by a background sync).
- **Requirement:** the index is brought up to date by the search itself, with no background process. A search says how many
  sessions it covered and how many it could not read. One command deletes the index, and switching the setting off deletes it at the
  next recall.
- **Acceptance criteria:** `recall.test.mjs`, third, fourth and fifth test.
- **Home:** emberdoor-core. **Depends on:** REQ-SP-030.

### REQ-SP-038 · Search past sessions by meaning

- **Derives from:** episodic-memory and private-journal-mcp (local embeddings).
- **Requirement:** a question finds a session that used other words for the same thing, on this computer only.
- **State:** open, decided by D172 (2026-12-31): an optional module, off by default, with no dependency in the kernel and nothing
  downloaded or sent without a yes. The design is `docs/adr/XXXX-search-past-sessions-by-meaning.md`, proposed, not built. **What it needs
  after that:** labelled questions from real sessions, to measure whether it finds more than words do.
- **What the two plugins use** (read on 2026-12-31 in their source and on the model pages of huggingface.co):

| Plugin | Library | Model | Licence | Quantised file |
|---|---|---|---|---|
| episodic-memory 1.6.0 | `@huggingface/transformers`, `better-sqlite3` | bge-small-en-v1.5 | MIT | 34 MB |
| private-journal-mcp 2.0.2 | `@xenova/transformers` | all-MiniLM-L6-v2 | Apache-2.0 | 23 MB |

  Both model pages give English as the only language. Sessions here are partly Italian, so a model for several languages has to be
  found and measured first. None was looked for.
- **Home:** emberdoor-core for the call and the check of the answer; the program and its model stay outside.

### REQ-SP-039 · Summaries of past sessions

- **Derives from:** episodic-memory (summaries written by a model).
- **Requirement:** a person can ask for a short summary of a past session, with the lines it rests on.
- **State:** open. **What it needs:** a model call, which costs the person money and sends the text of the session to the model: it must be
  asked for each time. A summary that is kept must wait as a candidate for a review, like an imported fact, or it becomes a second
  memory. The recap (REQ-ECCP-009) holds ids and counts only and does not meet this.
- **Home:** emberdoor-core. **Depends on:** REQ-SP-030.

### REQ-SP-040 · Transcripts of other tools

- **Derives from:** episodic-memory (Codex, Cursor, opencode, Oh My Pi).
- **Requirement:** recall also reads the sessions of this project held by the other tools the person uses.
- **State:** open, put off by the maintainer on 2026-12-31 (D172). **What it needs:** for each tool, where it keeps its sessions and in what format, read from its documentation and tried on real
  files; one reader each in place of `textOf` in `lib/recall/transcripts.mjs`; the same personal switch, one for each tool; and that D24, which
  defers other harnesses, be opened for reading alone.
- **Where the sessions are**, as episodic-memory 1.6.0 reads them (`paths.ts`, `parser.ts`, `opencode-sync.ts`, `cursor-legacy.ts`). Not
  checked against the documentation of each tool, nor on real files:

| Tool | Place | Format |
|---|---|---|
| Codex | `~/.codex/sessions` (`CODEX_HOME`) | JSON lines: `session_meta`, `turn_context`, `response_item`, `event_msg` |
| Cursor | `~/.cursor/projects/<project>/agent-transcripts` (`CURSOR_HOME`) | JSON lines with `role` and `message` |
| Cursor, before 2026 | `state.vscdb` in the settings folder of the app | SQLite, table `cursorDiskKV` |
| opencode | `~/.local/share/opencode/opencode.db` (`XDG_DATA_HOME`) | SQLite, tables `message` and `part` |
| Oh My Pi | `~/.omp/agent/sessions` (`OMP_HOME`) | JSON lines: `session`, `message` |

  The two SQLite stores need no native module: Node has `node:sqlite` since 22.5.0, still "active development" in the documentation of
  Node 22 (https://nodejs.org/docs/latest-v22.x/api/sqlite.html, read on 2026-12-31).
- **Home:** emberdoor-core. **Depends on:** REQ-SP-030, D24.

### REQ-SP-041 · The latest private notes, each one whole

- **Derives from:** private-journal-mcp (`list_recent_entries`, `read_recent_entries`, `read_journal_entry`).
- **Requirement:** one command prints the latest notes of the project, whole, newest first, by days and by number. What it prints is
  marked as quoted text, and lines it cannot read are counted.
- **Acceptance criteria:** `recall.test.mjs`, the test of `notes`.
- **Home:** emberdoor-core. **Depends on:** REQ-SP-036.

### REQ-SP-042 · Notes that follow the person, and sections

- **Derives from:** private-journal-mcp (the user journal in the home folder; six named sections, usable as a filter).
- **Requirement:** a person can keep a note that is found from every project of theirs, and can search one kind of note.
- **State:** open. Notes across projects are put off by the maintainer on 2026-12-31 (D172); the sections were not part of that answer. **What it needs:** a decision of the maintainer. A note written in the project of one client would be read, and sent to the
  model, in the project of another, so it needs a personal switch like the one of recall and a rule on what may go in. The sections need a list
  of names, which is a choice of product.
- **Home:** emberdoor-core. **Depends on:** REQ-SP-036.

### REQ-SP-031 · Discipline assets are harness-neutral in wording

- **Derives from:** "skills name actions, not tools"; tool-mapping references; porting shapes; D24.
- **User problem:** a future port to another harness would require rewriting every discipline asset if their bodies name Claude Code tools.
- **Requirement:** discipline SKILL.md bodies use action verbs ("dispatch a subagent", "record a
  todo") and keep harness-specific tool names in `references/<harness>.md`; validator warns on
  Claude-Code tool names in discipline bodies. Actual ports remain deferred by D24 and need a
  milestone; Emberdoor's **gates** are Claude Code hooks and are published as Claude-Code-only (M89
  limit 8).
- **Configuration surface:** none (authoring rule).
- **Acceptance criteria:** Given a discipline SKILL.md containing `TaskCreate`, When validated, Then a warning names the line.
- **Home:** AUTHORING + validator.
- **Depends on:** D24 (no harness milestone yet; ports wait for the Track V gate).
- **Priority:** P2.

### REQ-SP-032 · Test-quality checks (mirror assertions, mock assertions)

- **Derives from:** `writing-good-tests.md` (mirror assertions, change detectors, mock-existence asserts, test-only production methods).
- **User problem:** tests that assert on mocks or on values computed by the code under test pass forever and protect nothing.
- **Requirement:** `test-strategist`/`test-first` include a deterministic lint for the mechanisable
  subset (assertion on a `*-mock` test id; expected value computed by the function under test in the
  same statement; production method referenced only from test files), reported as findings, never as
  a gate.
- **Configuration surface:** `quality.testLint: "off" | "report"` (default `report`).
- **Acceptance criteria:** Given a fixture test asserting `getByTestId('sidebar-mock')`, When the lint runs, Then one finding is reported.
- **Home:** emberdoor-quality.
- **Depends on:** REQ-SP-014.
- **Priority:** P2.

### REQ-SP-033 · Contribution policy for agent-authored PRs to Emberdoor

- **Derives from:** superpowers `AGENTS.md`.
- **User problem:** a maintainer reviewing an agent-written PR cannot weigh it without knowing what produced it.
- **Requirement:** `CONTRIBUTING.md` asks agent-authored PRs to disclose model, harness, version and
  installed plugins, to link the real problem observed, to include a human-written summary, and for
  discipline-asset changes to include before/after REQ-SP-024 runs.
- **Configuration surface:** none (repository policy).
- **Acceptance criteria:** Given the PR template, When read, Then it has the four disclosure fields.
- **Home:** repository docs.
- **Depends on:** REQ-SP-024 (before/after runs).
- **Priority:** P2.

### REQ-SP-034 · Published limits name what the disciplines cannot enforce

- **Derives from:** §6 register; M89.
- **User problem:** a user who reads "Emberdoor enforces TDD" trusts a gate that only checks the order of evidence.
- **Requirement:** the limits page (M89) adds: the TDD gate checks the order of evidence, not that the
  test tests the change; the design gate checks that an approved record exists, not that it is good;
  routing is keyword-based and its measured precision/recall is printed; disciplines are advice
  outside Claude Code; non-mechanisable judgement (test quality, review depth) is measured by evals,
  not enforced.
- **Configuration surface:** none (published page).
- **Acceptance criteria:** Given `site/src/content/docs/{en,it}/start/limits.md`, When the M89 link-count test runs, Then each new limit links to a test or file.
- **Home:** site (M89 extension). **Depends on:** REQ-SP-010, 011, 014. **Priority:** P0 — "no weak
  points" becomes published limits, never a claim.

---

## 5. Puzzle fit

How the pieces interlock with the kernel and each other:

```
prompt ──► prompt-context.mjs ── routing (010) ──► owned skill fires
                                   │
  shape-change (011) ──► design.v1 ──(guard-write design gate)──► code allowed
          │
  write-plan (012) ──► plan.v2 ── emberdoor plan lint ──► execute-plan.js (020)
                                                           │  ledger.jsonl (013) ◄── precompact/session-start resume
         per task: test-first (014) ◄── TDD evidence gate (hooks: test write → failing run → source write → passing run)
                   debug-root-cause (016) ◄── failed-fix counter → debug.v1
                   code-reviewer (017) ──► review.v2 ──► fix loop cap (019) ──► dispositions (018)
         completion: stop-verify (015) + SubagentStop + rationalisation counters (025)
  finish-branch (023) ◄── open findings = 0, green merged result, rulings listed (028) ──► publish-release runbook
  config.json `disciplines` (027) + scale profiles (M16) govern every gate; doctor (005) shows the matrix
  evals: routing corpus (010), TDD replay (014), V7 (015), asset pressure tests (024), outcome B1 vs B2 (004)
```

- **Gates.** Four new gate classes (design, TDD order, failed-fix, review-open) reuse the existing
  machinery: `emberdoorInitialised` opt-in, `enforcement` off/warn/gate, expiring overrides,
  `stop_hook_active` short-circuit, `events.jsonl` metrics, `lib/gates-report.mjs`. No gate depends on
  an advice layer being present (REQ-SP-005 rule), matching the plugin-map rule that a gate must not
  disappear when a vertical is disabled — so gates live in `emberdoor-core`, skills in verticals.
- **Contracts.** New: `design.v1`, `plan.v2`, `debug.v1`, ledger event schema. New also: `review.v2` (two dimensions, declined-to-judge,
  dispositions). Reused unchanged: `finding.v1`, `handoff.v2` (status, assumptions), `check-result.v1`
  (verification evidence), `requirement.v1` (spec coverage in plan lint). `plan.v1` untouched.
- **Memory.** Rulings → correction candidates (M09) → `memory-curator`; fact-0004 superseded;
  transcript recall (030) yields pointers, never facts.
- **Runbooks.** `finish-branch` hands release work to the `publish-release` runbook; a new runbook
  "run a plan" is written by `runbook-author` after the first real execution.
- **Orchestration.** `execute-plan.js` sits beside `feature-delivery.js`; feature-delivery's
  implementation wave calls execute-plan per area instead of a prose TDD instruction; the playbook key
  `tests_written_before_implementation` becomes a computed gate.
- **Model routing.** M68 provides tiers for implementer/reviewer/escalation; M69/M88 count the
  routing and bootstrap tokens.
- **Order of build (dependency-sorted):** 027 → 001/006 → 010 → 014 → 015 → 011 → 012 → 013 → 017
  → 018 → 019 → 020 → 023 → 028 → 024/025 → 002/003 (as each target ships) → 004 → 034; P2 later.

---

## 6. Weakness register ("no weak points" → requirement or published limit)

### 6.1 Weaknesses of superpowers

| # | Weakness | Evidence | Emberdoor answer |
|---|---|---|---|
| W1 | Core disciplines are prose; nothing stops a model that ignores them | §2.5 table | REQ-SP-011, 014, 015, 016 (gates) |
| W2 | Always-loaded bootstrap with a "1% chance" rule costs tokens every session and over-triggers by design | `using-superpowers/SKILL.md` (3,192 bytes, `wc -c`), injected on startup/clear/compact | REQ-SP-010 (per-prompt, budgeted, measured) |
| W3 | Skills are truncated after compaction; rules past the cut vanish (18 fix rounds incident) | RELEASE-NOTES 7.0.1; `test-skill-size.sh` | REQ-SP-013 (ledger re-injected by hook), 019 (cap in code), 024 (byte ceiling) |
| W4 | Behaviour evidence lives in an external eval lab not shipped with the plugin | `docs/testing.md`, AGENTS.md | REQ-SP-024 (in-repo, hash-pinned) |
| W5 | Design approval and rulings live in chat and Markdown; no schema | brainstorming, executing-plans | REQ-SP-011 (`design.v1`), 013, 028 |
| W6 | Helper scripts are bash; Windows depends on Git Bash discovery | `run-hook.cmd`, RELEASE-NOTES Windows fixes | Emberdoor is Node-stdlib (pillar), M04/M05 |
| W7 | No per-project configuration of strictness | no config surface | REQ-SP-027 |
| W8 | Plan parsing by Markdown headings broke on fences, locale and IDs | `task-brief` comments, 7.0.2 notes | REQ-SP-012 (contract, not headings) |
| W9 | Persuasion-first design (authority/scarcity wording) can over-constrain and is hard to audit | `persuasion-principles.md` | DECLINE M21; mechanisms first, counters from observed data only (025) |
| W10 | Episodic memory requires native modules and model calls for summaries | episodic-memory `package.json` | REQ-SP-030 (stdlib, no model calls) |

### 6.2 Weaknesses of Emberdoor in this area (today)

| # | Weakness | Evidence | Requirement or published limit |
|---|---|---|---|
| F1 | Emberdoor's engineering discipline is delegated to a plugin it does not control, with untested fallbacks | §3.3 (421 lines) | REQ-SP-001…003 |
| F2 | A playbook gate (`tests_written_before_implementation`) is declared but no code evaluates it | grep over `plugins/**/*.{js,mjs}` | REQ-SP-014; until then, published limit |
| F3 | The completion gate accepts a stale or unrelated test run and only known runners | `stop-verify.mjs`, M89 limit 4 | REQ-SP-015 |
| F4 | No design gate: code can start before intent is settled | no asset | REQ-SP-011 |
| F5 | No general code reviewer; no finding dispositions | `emberdoor-assets.txt` | REQ-SP-017, 018 |
| F6 | No execution ledger; compaction loses plan position | no asset | REQ-SP-013 |
| F7 | The outcome eval's arms assume superpowers | `evals/outcome/lib.mjs` | REQ-SP-004 |
| F8 | Gates are Claude Code hooks; other harnesses get none | M89 limit 8, D24 | Published limit (034), REQ-SP-031 |
| F9 | Hooks match command text; aliases and heredocs evade them | M89 limit 1 | Published limit; TDD gate inherits it (034) |
| F10 | New gates will have false blocks before measurement | M83 method | Default `warn`, replay corpus before `gate` (014, 011) |
| F11 | Routing by keywords will miss paraphrases | — | Measured precision/recall published (010, 034) |
| F12 | Test quality and review depth are judgement, not mechanisable | M83 strata | Published limit; evals only (024, 032) |
| F13 | One maintainer owns every requirement here | M89 limit 9 | Published limit; order in §5 keeps the P0 set small |

---

## 7. Open questions for the maintainer

1. **Plugin homes.** Skills in `emberdoor-dev` (shape-change, write-plan, request/receive-review,
   finish-branch) and `emberdoor-quality` (test-first, debug-root-cause, verify-completion), gates in
   `emberdoor-core` — or a dedicated plugin for the development workflow? The coherence rule (§3.1)
   suggests the application engineer owns both; please confirm.
2. **Default strictness.** Ship `tdd`, `design`, `debug` at `warn` until each has a measured
   false-block rate, then move the `team` profile to `gate`? What false-block rate is acceptable
   (a number is needed; none is assumed here)?
3. **Small-change threshold** for the design gate (`smallChangeMaxFiles` or another measure): which
   value, and is a short design record required at all for small changes?
4. **Comparator arm.** Keep superpowers as arm B2 in M84 (requires installing it for evals only),
   and add B3 (Emberdoor + superpowers)? Running B2 costs money; approve or drop.
5. **Coexistence default.** When a user keeps superpowers installed, should Emberdoor's routing defer
   (`"defer"`) or win (`"emberdoor"`)?
6. **Visual companion** (REQ-SP-029): inside `emberdoor-office` (already a local server) or not at all
   before Track V?
7. **Transcript recall** (REQ-SP-030): is reading Claude Code transcripts acceptable under the
   "trust and privacy" pain (#1 in Track V) even locally and opt-in?
8. **Ordering vs D24.** P0 items 001–006 reduce surface and could ship in the Track V patch line;
   do you accept them before the Track V gate, with 010/014/027/034 as the only new mechanisms?
9. **fact-0004.** Supersede (keeps history) rather than delete — confirm.
10. **Attribution wording** in `NOTICE` for "informed by analysis of superpowers (MIT)": wanted, or
    no mention at all since no text or code is copied?
11. **Proposed thresholds needing your number** (none is presented as decided): routing corpus size
    (≥ 60) and precision/recall (0.9/0.8, REQ-SP-010); routing context cap (300 chars, 010); TDD
    replay corpus (≥ 50 sessions, 014); scenarios per discipline asset (≥ 3, 024); diagnosis output
    cap (2,000 chars, 026); `orchestrate.overlapPolicy` default (021). Carried from the source and
    kept unless you object: 3 failed fixes, 5 fix rounds, escalation after round 3, k ≥ 5 reps,
    3 combined pressures, 500-char field cap.
12. **Dispositions**: inside `review.v2` (one new contract) or a `finding.v2` (two new contracts)?

---

## 8. Appendix — commands behind the counts

```bash
# skills denominator
wc -l <scratch>/parity/sp-skills.tsv          # 15
# source tree
find ~/.claude/plugins/cache/superpowers-marketplace/superpowers/7.0.2 -type f -not -path '*/.git/*' | wc -l
# dependency sites
grep -rn --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist -i superpowers . > sp-refs.txt
wc -l sp-refs.txt; cut -d: -f1 sp-refs.txt | sort -u | wc -l
grep -oE 'superpowers:[a-z-]+' sp-refs.txt | sort | uniq -c | sort -rn
# unevaluated playbook gate
grep -rn tests_written_before_implementation plugins --include='*.mjs' --include='*.js'   # no output
```

Counts produced by script over this file (2026-12-08):
- skills: 15 rows, {'GAP': 12, 'EXISTS': 3}
- mechanisms: 39 rows, {'GAP': 22, 'DECLINE': 14, 'EXISTS': 3}
- sister plugins (excluding core): 9 rows, {'GAP': 2, 'DECLINE': 7}
- requirements: 31 (REQ-SP-001 … REQ-SP-034). On 2026-12-31: 39 headings, up to REQ-SP-042
- dependency sites: 421 lines in 180 files


### 8.1 Every Emberdoor reference site and its replacement

Generated from the grep above, taken **before** this file existed (`docs/research/` excluded): 421 lines in 180 files. Files per category: asset interop 137, fallback file 2, front matter 2, historical 2, hook comment 2, legal 1, memory 2, normative 2, outcome eval 8, roadmap 1, site 20, workflow code 1. Category is assigned by path rule; the Emberdoor id replacing each `superpowers:` id is in §3.3.

| File | Lines | Line numbers | `superpowers:` ids invoked | Category | Replaced by |
|---|---|---|---|---|---|
| `.emberdoor/memory/INDEX.md` | 1 | 6 | — | memory | REQ-SP-001 |
| `.foundry/memory/facts/fact-0004.md` | 3 | 7, 8, 17 | — | memory | REQ-SP-001 |
| `AUTHORING.md` | 10 | 28, 629, 646, 652, 653, 654, 655, 656 … | brainstorming×1, requesting-code-review×1, systematic-debugging×1, test-driven-development×2, verification-before-completion×1, writing-plans×1 | normative | REQ-SP-001 |
| `CHANGELOG.md` | 2 | 398, 736 | — | historical | REQ-SP-006 |
| `CONTRIBUTING.md` | 1 | 57 | — | normative | REQ-SP-001 |
| `NOTICE` | 2 | 17, 18 | — | legal | REQ-SP-001 |
| `README.it.md` | 2 | 62, 184 | — | front matter | REQ-SP-006 |
| `README.md` | 2 | 59, 180 | — | front matter | REQ-SP-006 |
| `ROADMAP.md` | 3 | 68, 1740, 5079 | — | roadmap | REQ-SP-001 |
| `docs/superpowers/specs/2026-08-27-emberdoor-design.md` | 2 | 26, 102 | — | historical | REQ-SP-006 |
| `evals/outcome/MILESTONE-PROPOSAL.md` | 3 | 16, 26, 27 | — | outcome eval | REQ-SP-004 |
| `evals/outcome/README.md` | 10 | 11, 24, 49, 50, 174, 192, 203, 210 … | — | outcome eval | REQ-SP-004 |
| `evals/outcome/harness.mjs` | 6 | 186, 189, 190, 194, 196, 197 | — | outcome eval | REQ-SP-004 |
| `evals/outcome/judge.mjs` | 4 | 255, 256, 257, 258 | — | outcome eval | REQ-SP-004 |
| `evals/outcome/lib.mjs` | 3 | 25, 26, 27 | — | outcome eval | REQ-SP-004 |
| `evals/outcome/run.mjs` | 8 | 9, 121, 123, 134, 220, 221, 235, 256 | — | outcome eval | REQ-SP-004 |
| `plugins/emberdoor-ai/agents/agent-architect.md` | 2 | 232, 233 | brainstorming×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ai/agents/llm-evaluator.md` | 2 | 249, 250 | test-driven-development×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ai/agents/prompt-engineer.md` | 1 | 236 | requesting-code-review×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ai/agents/rag-engineer.md` | 1 | 279 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ai/skills/build-eval-suite/SKILL.md` | 2 | 202, 204 | test-driven-development×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ai/skills/build-rag-pipeline/SKILL.md` | 1 | 214 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ai/skills/design-agent-tools/SKILL.md` | 2 | 198, 199 | systematic-debugging×1, test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ai/skills/harden-prompt/SKILL.md` | 1 | 189 | requesting-code-review×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-business/agents/decision-steward.md` | 1 | 205 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-business/agents/evidence-grader.md` | 1 | 232 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-business/agents/fleet-architect.md` | 1 | 246 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-business/hooks/action-ledger.mjs` | 1 | 120 | — | hook comment | REQ-SP-002 |
| `plugins/emberdoor-business/skills/design-role-fleet/SKILL.md` | 3 | 59, 166, 190 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-business/skills/design-role-fleet/references/brainstorm-fallback.md` | 3 | 1, 3, 41 | brainstorming×1 | fallback file | REQ-SP-003 |
| `plugins/emberdoor-core/test/outcome-eval.test.mjs` | 6 | 69, 240, 252, 257, 261, 262 | — | outcome eval | REQ-SP-004 |
| `plugins/emberdoor-core/test/outcome-judge.test.mjs` | 3 | 162, 163, 165 | brainstorming×1 | outcome eval | REQ-SP-004 |
| `plugins/emberdoor-core/workflows/feature-delivery.js` | 1 | 123 | test-driven-development×1 | workflow code | REQ-SP-002 |
| `plugins/emberdoor-data/agents/data-analyst.md` | 1 | 255 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-data/agents/ml-engineer.md` | 1 | 225 | test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-data/agents/mlops-engineer.md` | 1 | 238 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-data/agents/model-evaluator.md` | 1 | 220 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-data/skills/evaluate-model/SKILL.md` | 1 | 177 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-data/skills/explore-dataset/SKILL.md` | 1 | 184 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-data/skills/productionise-notebook/SKILL.md` | 6 | 58, 59, 95, 180, 181, 182 | systematic-debugging×2, test-driven-development×2, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-data/skills/train-model/SKILL.md` | 2 | 169, 171 | test-driven-development×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/accessibility-engineer.md` | 2 | 283, 284 | test-driven-development×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/angular-engineer.md` | 5 | 142, 143, 149, 150, 229 | test-driven-development×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/appsec-reviewer.md` | 2 | 293, 294 | requesting-code-review×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/database-architect.md` | 1 | 370 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/domain-modeler.md` | 1 | 238 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/fastapi-engineer.md` | 2 | 200, 246 | test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/frontend-performance-engineer.md` | 2 | 278, 280 | systematic-debugging×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/identity-engineer.md` | 1 | 261 | writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/integration-architect.md` | 2 | 281, 283 | systematic-debugging×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/migration-engineer.md` | 1 | 322 | — | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/persistence-engineer.md` | 1 | 284 | — | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/protocol-engineer.md` | 1 | 228 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/python-engineer.md` | 2 | 202, 254 | test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/security-architect.md` | 2 | 292, 293 | brainstorming×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/service-versioning-engineer.md` | 1 | 322 | — | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/solution-architect.md` | 3 | 208, 210, 232 | brainstorming×1, verification-before-completion×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/spring-engineer.md` | 2 | 181, 298 | test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/supply-chain-guardian.md` | 1 | 291 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/agents/ux-architect.md` | 4 | 137, 242, 243, 244 | brainstorming×2, verification-before-completion×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/angular-component/SKILL.md` | 4 | 166, 190, 191, 212 | test-driven-development×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/angular-component/references/testing-recipes.md` | 2 | 3, 5 | test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/api-deprecation/SKILL.md` | 1 | 240 | — | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/audit-accessibility/SKILL.md` | 2 | 283, 284 | systematic-debugging×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/decompose-service/SKILL.md` | 1 | 128 | writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/design-tokens/SKILL.md` | 2 | 360, 361 | verification-before-completion×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/harden-headers/SKILL.md` | 1 | 256 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/optimise-query/SKILL.md` | 2 | 61, 273 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/python-service/SKILL.md` | 3 | 89, 152, 190 | test-driven-development×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/secret-hygiene/SKILL.md` | 2 | 243, 245 | systematic-debugging×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/security-review/SKILL.md` | 2 | 216, 217 | requesting-code-review×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/spring-endpoint/SKILL.md` | 3 | 67, 198, 240 | test-driven-development×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/threat-model/SKILL.md` | 2 | 245, 246 | brainstorming×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/threat-model/references/mitigation-tests.md` | 2 | 6, 7 | test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/ux-review/SKILL.md` | 2 | 273, 274 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/write-adr/SKILL.md` | 2 | 171, 204 | verification-before-completion×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/write-migration/SKILL.md` | 2 | 250, 292 | requesting-code-review×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-dev/skills/write-migration/references/review-checklist.md` | 1 | 3 | requesting-code-review×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-economics/agents/ai-cost-controller.md` | 1 | 315 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-economics/agents/business-case-analyst.md` | 2 | 270, 271 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-economics/agents/cost-engineer.md` | 2 | 277, 278 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-economics/agents/finops-analyst.md` | 1 | 252 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-economics/agents/funding-analyst.md` | 1 | 311 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-economics/skills/ai-spend-report/SKILL.md` | 1 | 217 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-economics/skills/budget-tracking/SKILL.md` | 1 | 225 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-economics/skills/business-plan/SKILL.md` | 2 | 231, 232 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-economics/skills/estimate-project/SKILL.md` | 2 | 233, 234 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/agents/audience-builder.md` | 2 | 428, 429 | brainstorming×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/agents/collaborator-scout.md` | 3 | 173, 470, 471 | brainstorming×2, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/agents/fundraising-strategist.md` | 2 | 491, 492 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/agents/launch-strategist.md` | 3 | 343, 383, 471 | systematic-debugging×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/agents/personal-brand-strategist.md` | 2 | 431, 433 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/agents/positioning-strategist.md` | 2 | 458, 459 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/hooks/guard-claims.mjs` | 1 | 83 | — | hook comment | REQ-SP-002 |
| `plugins/emberdoor-growth/skills/audit-personal-brand/SKILL.md` | 2 | 376, 379 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/skills/build-audience/SKILL.md` | 2 | 395, 396 | brainstorming×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/skills/find-collaborators/SKILL.md` | 2 | 417, 418 | brainstorming×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/skills/plan-launch/SKILL.md` | 1 | 267 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/skills/plan-launch/references/post-launch-retrospective.md` | 1 | 141 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/skills/position-project/SKILL.md` | 3 | 34, 320, 321 | brainstorming×2, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-growth/skills/prepare-fundraise/SKILL.md` | 2 | 347, 348 | brainstorming×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-legal/agents/compliance-engine.md` | 1 | 225 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-legal/agents/privacy-engineer.md` | 1 | 204 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-legal/skills/compliance-scan/SKILL.md` | 1 | 151 | — | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-legal/skills/privacy-review/SKILL.md` | 1 | 157 | — | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/agents/cloud-architect.md` | 1 | 223 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/agents/container-engineer.md` | 2 | 252, 253 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/agents/iac-engineer.md` | 2 | 262, 263 | requesting-code-review×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/agents/kubernetes-engineer.md` | 1 | 316 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/agents/pipeline-engineer.md` | 1 | 278 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/agents/release-engineer.md` | 1 | 262 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/skills/containerise/SKILL.md` | 2 | 155, 156 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/skills/deploy-strategy/SKILL.md` | 1 | 148 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/skills/deploy-strategy/references/rollback-runbook-template.md` | 1 | 139 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/skills/provision-environment/SKILL.md` | 2 | 229, 230 | verification-before-completion×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/skills/release/SKILL.md` | 1 | 184 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-ops/skills/scaffold-pipeline/SKILL.md` | 1 | 157 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-oss/agents/community-manager.md` | 1 | 243 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-oss/agents/governance-architect.md` | 2 | 273, 274 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-oss/agents/issue-triager.md` | 3 | 117, 118, 293 | requesting-code-review×1, systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-oss/agents/release-communicator.md` | 1 | 268 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-oss/skills/bootstrap-oss/SKILL.md` | 1 | 174 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-oss/skills/rfc/SKILL.md` | 3 | 76, 77, 181 | brainstorming×1, requesting-code-review×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-oss/skills/security-advisory/SKILL.md` | 1 | 82 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-oss/skills/triage-inbox/SKILL.md` | 1 | 178 | requesting-code-review×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-oss/skills/version-bump/SKILL.md` | 1 | 174 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/agents/backlog-manager.md` | 2 | 200, 201 | writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/agents/delivery-reporter.md` | 3 | 226, 227, 259 | systematic-debugging×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/agents/requirements-analyst.md` | 4 | 227, 228, 234, 260 | brainstorming×1, test-driven-development×2 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/agents/risk-manager.md` | 1 | 263 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/agents/roadmap-planner.md` | 4 | 88, 210, 211, 213 | brainstorming×1, writing-plans×2 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/agents/scrum-facilitator.md` | 1 | 154 | — | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/skills/risk-review/references/risk-taxonomy.md` | 1 | 126 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/skills/roadmap/SKILL.md` | 1 | 61 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/skills/run-retrospective/SKILL.md` | 1 | 127 | — | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/skills/run-sprint/SKILL.md` | 1 | 154 | — | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/skills/status-report/SKILL.md` | 3 | 199, 200, 231 | systematic-debugging×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-pmo/skills/write-requirements/SKILL.md` | 2 | 42, 208 | brainstorming×1, test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/agents/contract-tester.md` | 1 | 240 | test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/agents/e2e-engineer.md` | 5 | 37, 273, 274, 276, 305 | systematic-debugging×2, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/agents/observability-engineer.md` | 4 | 38, 255, 257, 258 | systematic-debugging×2, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/agents/performance-engineer.md` | 3 | 284, 285, 287 | systematic-debugging×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/agents/sre-planner.md` | 4 | 325, 326, 327, 328 | brainstorming×1, systematic-debugging×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/agents/test-strategist.md` | 6 | 35, 36, 41, 272, 273, 306 | systematic-debugging×1, test-driven-development×2, verification-before-completion×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/references/tdd-fallback.md` | 12 | 1, 3, 8, 9, 10, 11, 12, 13 … | brainstorming×1, receiving-code-review×1, requesting-code-review×1, systematic-debugging×1, test-driven-development×1, verification-before-completion×1, writing-plans×1 | fallback file | REQ-SP-003 |
| `plugins/emberdoor-quality/skills/define-slo/SKILL.md` | 3 | 220, 221, 222 | brainstorming×1, writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/skills/perf-budget/SKILL.md` | 2 | 253, 254 | systematic-debugging×1, verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/skills/postmortem/SKILL.md` | 3 | 42, 164, 167 | systematic-debugging×2 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/skills/quarantine-flaky/SKILL.md` | 4 | 27, 243, 244, 245 | systematic-debugging×2 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-quality/skills/test-plan/SKILL.md` | 3 | 25, 47, 201 | brainstorming×1, test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/agents/docs-architect.md` | 1 | 259 | writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/agents/domain-researcher.md` | 2 | 256, 257 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/agents/evidence-verifier.md` | 2 | 247, 248 | systematic-debugging×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/agents/tech-scout.md` | 1 | 244 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/agents/technical-writer.md` | 1 | 215 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/skills/api-reference/SKILL.md` | 1 | 193 | test-driven-development×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/skills/docs-site/SKILL.md` | 1 | 200 | writing-plans×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/skills/evaluate-technology/SKILL.md` | 1 | 220 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/skills/research-domain/SKILL.md` | 1 | 211 | brainstorming×1 | asset interop | REQ-SP-002/003 |
| `plugins/emberdoor-research/skills/write-readme/SKILL.md` | 1 | 198 | verification-before-completion×1 | asset interop | REQ-SP-002/003 |
| `site/src/content/docs/en/plugins/quality.md` | 5 | 14, 15, 36, 81, 82 | — | site | REQ-SP-006 |
| `site/src/content/docs/en/project/changelog.md` | 2 | 404, 699 | — | site | REQ-SP-006 |
| `site/src/content/docs/en/project/contributing.md` | 2 | 45, 60 | — | site | REQ-SP-006 |
| `site/src/content/docs/en/project/faq.md` | 12 | 3, 9, 13, 18, 19, 20, 21, 22 … | brainstorming×1, receiving-code-review×1, requesting-code-review×1, systematic-debugging×1, test-driven-development×1, verification-before-completion×1, writing-plans×1 | site | REQ-SP-006 |
| `site/src/content/docs/en/project/security.md` | 1 | 53 | — | site | REQ-SP-006 |
| `site/src/content/docs/en/reference/authoring.md` | 10 | 25, 292, 298, 299, 300, 301, 302, 303 … | brainstorming×1, receiving-code-review×1, requesting-code-review×1, systematic-debugging×1, test-driven-development×2, verification-before-completion×1, writing-plans×1 | site | REQ-SP-006 |
| `site/src/content/docs/en/reference/compatibility.md` | 1 | 15 | — | site | REQ-SP-006 |
| `site/src/content/docs/en/start/installation.mdx` | 1 | 21 | — | site | REQ-SP-006 |
| `site/src/content/docs/en/start/limits.md` | 2 | 65, 67 | — | site | REQ-SP-006 |
| `site/src/content/docs/en/start/why-emberdoor.md` | 4 | 3, 29, 33, 35 | — | site | REQ-SP-006 |
| `site/src/content/docs/it/plugins/quality.md` | 5 | 14, 15, 39, 84, 85 | — | site | REQ-SP-006 |
| `site/src/content/docs/it/project/changelog.md` | 2 | 450, 758 | — | site | REQ-SP-006 |
| `site/src/content/docs/it/project/contributing.md` | 2 | 47, 63 | — | site | REQ-SP-006 |
| `site/src/content/docs/it/project/faq.md` | 12 | 3, 9, 13, 18, 19, 20, 21, 22 … | brainstorming×1, receiving-code-review×1, requesting-code-review×1, systematic-debugging×1, test-driven-development×1, verification-before-completion×1, writing-plans×1 | site | REQ-SP-006 |
| `site/src/content/docs/it/project/security.md` | 1 | 54 | — | site | REQ-SP-006 |
| `site/src/content/docs/it/reference/authoring.md` | 10 | 26, 298, 304, 305, 306, 307, 308, 309 … | brainstorming×1, receiving-code-review×1, requesting-code-review×1, systematic-debugging×1, test-driven-development×2, verification-before-completion×1, writing-plans×1 | site | REQ-SP-006 |
| `site/src/content/docs/it/reference/compatibility.md` | 1 | 15 | — | site | REQ-SP-006 |
| `site/src/content/docs/it/start/installation.mdx` | 1 | 21 | — | site | REQ-SP-006 |
| `site/src/content/docs/it/start/limits.md` | 2 | 69, 71 | — | site | REQ-SP-006 |
| `site/src/content/docs/it/start/why-emberdoor.md` | 4 | 3, 31, 36, 38 | — | site | REQ-SP-006 |
