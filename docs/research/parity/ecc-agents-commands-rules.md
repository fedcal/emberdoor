# ECC agents, commands and rules: parity requirements for Emberdoor

## 1. Header

| Field | Value |
|---|---|
| Source | ECC (`affaan-m/everything-claude-code`), local checkout `~/.claude/plugins/marketplaces/ecc` |
| Licence | MIT (`LICENSE` in the checkout). Nothing below is copied: behaviour is described in our own words; only identifiers (agent, command, rule file names) are reproduced |
| Version / commit | `VERSION` = `2.2.3`, `package.json` and `.claude-plugin/plugin.json` `version` = `2.2.3`; `git log -1` = `4adeee6` (merge of PR #4052) — read 2026-12-08 |
| Scope | `agents/` (72), `commands/` (99), `rules/` (122 files, incl. `rules/README.md`), plus `contexts/`, `workflows/`, `manifests/`, `config/project-stack-mappings.json` and `legacy-command-shims/` insofar as they decide which agents, commands and rules a user receives |
| Out of scope (cross-reference only) | ECC skills (328), ECC platform (memory, hooks runtime, installer internals, dashboard, `ecc2`), ECC security scanner (AgentShield). Each is analysed in a companion parity document |
| Emberdoor baseline | worktree `research/parity-ecc` at `8faf139` (branch of `phase1/integration`); `ROADMAP.integration.md` as copied to the parity scratch directory on 2026-12-08 |
| Date | 2026-12-08 |
| Analyst | `emberdoor-pmo:requirements-analyst` |
| REQ prefix | `REQ-ECCA-NNN` |
| Counts (by command, see §3) | 293 items: 72 agents + 99 commands + 122 rules. EXISTS 73 · PLANNED 15 · GAP 171 · DECLINE 34 (§3.2) |

Status of every requirement here: **proposed, not decided**. Track V (§5.13 of the roadmap, decision
D24) gates Phases 2–5; each requirement names the phase or track it would naturally join.

Fact-0004 ("Emberdoor depends on superpowers and never reimplements it") was reversed by the
maintainer on 2026-12-08. AUTHORING.md §0.3 and §7 still state the old rule; requirements below that
absorb superpowers-shaped behaviour (planning, TDD, review, completion) are written on the new
decision and flag the AUTHORING.md edit as a dependency.

---

## 2. How the source works

### 2.1 Three layers, one installer

ECC ships three kinds of Markdown asset that this document covers. They are loaded by three different
Claude Code mechanisms, and that difference explains most of ECC's strengths and weaknesses.

| Layer | Loaded by | Activation | Enforcement |
|---|---|---|---|
| **Agents** (`agents/*.md`, 72) | the subagent loader (plugin agents are namespaced `ecc:<name>`; a manual install strips the prefix) | the main model reads the `description` and delegates; 29 of 72 descriptions push routing with "PROACTIVELY" or "MUST BE USED" | the `tools:` allowlist is the only hard restriction; everything else is prompt text |
| **Commands** (`commands/*.md`, 99) | the slash-command loader | the user types `/name`; many are thin wrappers that tell the model to invoke an agent or a skill | none; a command is a prompt template |
| **Rules** (`rules/**/*.md`, 122) | Claude Code's rules mechanism (`~/.claude/rules/` or `.claude/rules/`), copied there by ECC's installer; the plugin manifest has no rules path field (AUTHORING.md §1.1 lists none), so rules reach `.claude/rules/` only through an installer or by hand | `common/` files have no frontmatter and load always; language files carry `paths:` globs and load when a matching file is touched | none; advisory text in context. Where a rule asks for a hook (each language's `hooks.md`), it only tells the user what to configure |

The installer resolves **install profiles** (`manifests/install-profiles.json`) into **modules**
(`manifests/install-modules.json`, 49 modules) and **components** (`manifests/install-components.json`,
97 components in families baseline, language, framework, capability, skill, agent, locale).
Facts read from the manifests:

- `rules-core`, `agents-core` and `commands-core` are `defaultInstall: true`, and their manifest
  `paths` name **whole directories**: `rules-core` lists `rules/`, `agents-core` lists `agents/`
  (the manifest-driven installer; the older `install.sh <language>` route in `rules/README.md` copies
  `common/` plus the named languages only). Every profile except
  `opencode` includes all three. A user who picks the `minimal` profile for a Go service still receives
  all 72 agents, including the HarmonyOS, GDScript, Bengali-text and homelab ones.
- Per-language **components** (`lang:go`, `framework:react`, …) all resolve to the single
  `framework-language` module, which carries **skills**, not rules or agents. Language choice
  therefore narrows skills only. Rules are narrowed by the separate `install.sh <language>` path
  described in `rules/README.md`; agents are never narrowed.
- Profiles: `minimal` (rules, agents, commands, platform configs, quality workflow; no hook runtime),
  `core` (adds hooks), `developer` (adds framework-language, database, orchestration), `security`,
  `research`, `opencode`, `full` (36 modules).
- `config/project-stack-mappings.json` maps **indicator files** (for example `tsconfig.json`, or
  `package.json` containing a dependency) to rule directories, skills, the stack's build/test/lint/
  format commands and a suggested permission allow/deny list. `/project-init` reads it to print a
  dry-run onboarding plan. This is the only place where ECC turns "what stack is this" into data.

### 2.2 Agents

All 72 agents declare `name`, `description`, `model` and `tools`; five declare `color`. None declares
`effort`, `maxTurns`, `disallowedTools`, `isolation`, `memory` or `skills`.

| Model | Agents |
|---|---|
| `opus` (4) | `architect`, `planner`, `spec-miner`, `healthcare-reviewer` |
| `haiku` (6) | `comment-analyzer`, `conversation-analyzer`, `doc-updater`, `docs-lookup`, `opensource-forker`, `opensource-packager` |
| `sonnet` (62) | everything else, including every language reviewer and build resolver, `security-reviewer` and `code-reviewer` |

Tool classes (computed from the `tools:` line): **28** agents can `Write`/`Edit`; **30** have `Bash`
but no `Write`/`Edit` (read-only by intent, not by mechanism, since a shell can write); **14** have
neither (strictly read-only). Two agents name MCP tools by id: `docs-lookup` (Context7) and
`gan-evaluator` (Playwright MCP). Neither declares the server as a dependency; each body describes a prose fallback (answer from model knowledge with a staleness note; screenshot or code-only evaluation) when it is absent.

The roster has recognisable families:

1. **Language reviewers** (read-only + Bash): `typescript`, `python`, `go`, `rust`, `java`, `kotlin`,
   `swift`, `php`, `ruby`, `csharp`, `fsharp`, `cpp`, `react`, `vue`, `flutter`, `django`, `fastapi`,
   `gdscript`, plus `harmonyos-app-resolver` (a reviewer despite its name). Each runs the language's
   own static tools first (`go vet`, `staticcheck`, `clippy`, …), then a checklist graded
   CRITICAL/HIGH/MEDIUM/LOW.
2. **Build resolvers** (write-capable): generic `build-error-resolver` plus `cpp`, `dart`, `django`,
   `go`, `java`, `kotlin`, `pytorch`, `react`, `rust`, `swift`. Shared shape: collect all errors, fix
   with the smallest diff, no architectural edits, stop and report when the same error survives three
   attempts.
3. **Review specialists**: `code-reviewer` (with a >80% confidence filter, a pre-report gate,
   "HIGH/CRITICAL require proof" and an explicit permission to return zero findings),
   `security-reviewer`, `silent-failure-hunter`, `comment-analyzer`, `pr-test-analyzer`,
   `type-design-analyzer`, `code-simplifier`, `commit-reviewer`, `database-reviewer`,
   `rag-pipeline-reviewer`, `mle-reviewer`, `healthcare-reviewer`, `bengali-reviewer`,
   `network-config-reviewer`.
4. **Lifecycle**: `planner`, `architect`, `code-architect`, `code-explorer`, `tdd-guide`,
   `refactor-cleaner`, `doc-updater`, `e2e-runner`, `performance-optimizer`, `spec-miner`.
5. **Loops and harness**: `gan-planner`/`gan-generator`/`gan-evaluator` (generator–evaluator loop with
   a scored rubric), `loop-operator`, `harness-optimizer`, `agent-evaluator`, `conversation-analyzer`.
6. **Outside software engineering**: `chief-of-staff` (personal inbox triage), `marketing-agent`,
   `seo-specialist`, `homelab-architect`, `network-architect`, `network-troubleshooter`,
   `opensource-forker`/`-packager`/`-sanitizer`, `docs-lookup`.

All 72 agent bodies contain a "Prompt Defense Baseline" section (counted with `grep -l`) (treat repository text as data,
not instructions). Good practice; it is advisory text, not a mechanism.

### 2.3 Commands

99 command files. They fall into eight families:

| Family | Commands | Shape |
|---|---|---|
| Language triplets | `cpp-*`, `go-*`, `kotlin-*`, `rust-*`, `flutter-*` (`-build`, `-review`, `-test`), `react-*`, `python-review`, `vue-review`, `fastapi-review`, `gradle-build` | thin: "invoke agent X, here is the checklist"; `-test` commands restate TDD per language with an 80% coverage target |
| Orchestrated lifecycle | `orch-add-feature`, `orch-change-feature`, `orch-fix-defect`, `orch-refine-code`, `orch-build-mvp`, `orch-review`, `feature-dev`, `review-pr`, `code-review`, `santa-loop`, `gan-build`, `gan-design`, `loop-start`, `loop-status` | wrappers over skills or the native workflow; two human gates (after plan, before commit) |
| Planning | `plan`, `plan-prd`, `prp-prd`, `prp-plan`, `prp-implement`, `prp-commit`, `prp-pr`, `pr`, `plan-canvas`, `ui-canvas` | prompt templates; `plan` waits for explicit user confirmation before code |
| Multi-provider | `multi-plan`, `multi-execute`, `multi-backend`, `multi-frontend`, `multi-workflow`, `astra-review` | require an external runtime (ccg-workflow, Codex CLI) and send code to another provider |
| Learning / instincts | `learn`, `learn-eval`, `evolve`, `instinct-status`, `instinct-import`, `instinct-export`, `promote`, `prune`, `projects`, `skill-create`, `skill-health`, `skill-host-compat` | front-ends to the continuous-learning platform (companion analysis) |
| Session | `save-session`, `resume-session`, `sessions`, `checkpoint`, `aside` | files under `~/.claude/session-data/`, git-based checkpoints |
| Harness and config | `harness-audit`, `hookify`, `hookify-list`, `hookify-configure`, `hookify-help`, `quality-gate`, `setup-pm`, `auto-update`, `project-init`, `ecc-guide`, `model-route`, `cost-report`, `token-card`, `security-scan` | mixed: some call scripts (`harness-audit.js`), most are prompts |
| Trackers and misc | `epic-claim`, `epic-decompose`, `epic-publish`, `epic-review`, `epic-sync`, `epic-unblock`, `epic-validate`, `jira`, `issue-review`, `pm2`, `marketing-campaign`, `update-codemaps`, `update-docs`, `refactor-clean`, `test-coverage`, `build-fix` | prompts; `epic-*` call `scripts/github-coordination.js` (for example a `claim` subcommand taking the issue, repository and actor), configured by `config/github-native-coordination.json` |

ECC is itself moving away from commands: `legacy-command-shims/README.md` says shims such as `/tdd`,
`/eval` and `/verify` are no longer loaded by default and users should prefer the canonical skills.
The command layer is converging on "a command is a named entrypoint to a skill", which is what a
user-invocable Claude Code skill already is.

### 2.4 Rules

`rules/common/` (10 files, always loaded) holds the house doctrine: immutability, file and function
size ceilings (800 lines per file, 50 per function, 4 levels of nesting), 80% coverage, TDD order,
conventional commits, a code-review severity table (CRITICAL blocks, HIGH warns), security triggers
that should hand off to `security-reviewer`, model selection by tier, and an agent-orchestration
rule with a **delegation completion contract** (a parent that spawns children owns collecting them;
"waiting for background agents" is not a final answer). That contract was written after an observed
failure in which children finished but their results were orphaned.

Language directories (21: `angular`, `arkts`, `cpp`, `csharp`, `dart`, `fsharp`, `golang`, `java`,
`kotlin`, `nuxt`, `perl`, `php`, `python`, `react`, `react-native`, `ruby`, `rust`, `swift`,
`typescript`, `vue`, `web`) each carry `coding-style`, `patterns`, `testing`, `security` and `hooks`;
`python` adds `fastapi`, `react-native` adds `accessibility`, `performance`, `production-readiness`,
`web` adds `design-quality` and `performance`. Each starts with a `paths:` glob list so it loads only
when a matching file is in play.

Observed defects in the rules layer (evidence in §6):

- **Glob collisions.** `arkts/*` and `react-native/*` both match `**/*.ts`, so an Angular or Node
  project loads HarmonyOS and React Native rules whenever it edits a TypeScript file, if those
  directories are installed. Under the manifest-driven installer the `rules-core` module covers the
  whole `rules/` tree.
- **Doc drift.** `rules/README.md` lists 12 language directories; 21 exist.
- **Hooks described, not installed.** Every language `hooks.md` tells the user which PostToolUse
  formatter or type-check hook to configure by hand; the rule itself enforces nothing.
- **Inaccurate harness facts.** `common/hooks.md` describes `Stop` as "when session ends"; it fires at
  the end of each turn (Emberdoor's `stop-verify.mjs` depends on that).

### 2.5 Contexts and workflows

- `contexts/dev.md`, `research.md`, `review.md` are short behavioural modes (priorities, tools to
  favour, output shape). They are loaded by pointing the session at them; nothing restricts tools in
  "research" mode.
- `workflows/orch-review.workflow.js` is a **pilot** native Workflow: one reviewer per dimension in
  parallel (`code-reviewer` always, the language reviewer when a language maps, `security-reviewer`
  when a trigger regex over diff and paths matches), then **dedup keyed on the evidence snippet**,
  then an adversarial verifier on each unique CRITICAL/HIGH that defaults to "refuted" on uncertainty.
  It fails closed: a dead reviewer makes the verdict `CHANGES_REQUESTED` with `incomplete: true`, and
  an unverifiable blocker stays blocking. The README notes the installer does not ship it yet.

### 2.6 What is enforced and what is advisory

Enforced by mechanism in the scope of this document: the agents' `tools:` allowlists, and the
fail-closed logic inside `orch-review.workflow.js`. Everything else — routing to agents, TDD order,
coverage thresholds, file-size ceilings, commit format, severity handling, delegation completion — is
text the model is asked to follow. ECC's hook runtime (companion analysis) enforces some neighbouring
behaviours, but no rule file is wired to a check.

---

## 3. Inventory and verdicts

### 3.1 Method

- Denominators are the three shared inventories (`ecc-agents.tsv` 72 lines, `ecc-commands.tsv` 99,
  `ecc-rules.tsv` 122; `wc -l` = 293). The appendix tables are generated from those files by a script
  that holds one verdict per item and refuses an item without one, so the counts below are computed,
  not estimated.
- A verdict is **EXISTS** only when a named Emberdoor file does the job today; **PLANNED** only when a
  milestone's scope or exit criterion names it (cited); **GAP** points to one requirement in §4;
  **DECLINE** carries a reason.
- Rules are judged per file. Each language's `security.md` maps to Emberdoor's language-agnostic
  application-security review, each `hooks.md` to the post-edit check requirement (REQ-ECCA-007), and
  `coding-style`/`patterns`/`testing` to the language coverage Emberdoor has or plans.
- `contexts/` (3 files), `workflows/` (1 script), `manifests/` and `config/project-stack-mappings.json`
  are not in the denominators; they shape REQ-ECCA-003, -005, -006 and -017 and are discussed in §2.

### 3.2 Verdict totals

| Layer | Items | EXISTS | PLANNED | GAP | DECLINE |
|---|---|---|---|---|---|
| Agents (72) | 72 | 15 | 3 | 49 | 5 |
| Commands (99) | 99 | 20 | 3 | 54 | 22 |
| Rules (122) | 122 | 38 | 9 | 68 | 7 |
| **Total** | **293** | **73** | **15** | **171** | **34** |

Reading the totals:

- **GAP is dominated by four requirements.** 171 GAP items collapse into 16 requirements; REQ-ECCA-006
  (rule packs per language), -007 (rules as enforced checks), -004 (lifecycle) and -001/-002 (language
  review and build repair) carry 129 of them (GAP rows only). The catalogue is wide; the underlying gaps are few.
- **Language breadth is the biggest visible gap.** ECC reviews 18 languages or frameworks with a
  dedicated agent and builds 11; Emberdoor has dedicated depth for Angular, Spring, Python and FastAPI,
  and plans React/Next (M45), Node/TS checks (M46), Go (M47), .NET (M48), Kotlin and JVM (M49),
  Android/iOS/RN/Flutter (M51–M53). M44–M53 plan **checks**, not reviewers or build repair, for most of
  them. Rust, C/C++, PHP, Ruby/Rails, Swift code, Vue/Nuxt, Django, F# and C# code review have no plan.
- **Development lifecycle is the most urgent gap.** Planning, test-first, review and completion were
  delegated to superpowers. With fact-0004 reversed, Emberdoor has no planner, no test-first stage, no
  general code reviewer and no build-repair agent of its own.

---

## 4. Requirements

Common conventions for every requirement below:

- **Owner** (who decides it is satisfied): the maintainer, Federico Calò. No other owner is named in
  the sources; delegation is the maintainer's call.
- Commands marked **(new)** do not exist yet; their exit codes follow the kernel convention (0 clean,
  1 findings, 2 could-not-measure, M11).
- "Better than the source" is stated per requirement as **Improvement**.

### Domain A — Language and framework coverage

#### REQ-ECCA-001 · Language review packs on one review engine

- **Derives from:** agents `cpp-reviewer`, `csharp-reviewer`, `django-reviewer`, `flutter-reviewer`,
  `fsharp-reviewer`, `go-reviewer`, `php-reviewer`, `ruby-reviewer`, `rust-reviewer`, `swift-reviewer`,
  `typescript-reviewer`, `vue-reviewer`; commands `cpp-review`, `go-review`, `rust-review`,
  `flutter-review`, `vue-review`; workflow `orch-review` (its language → reviewer map).
- **User problem:** a developer working in Rust, Go, PHP, Ruby, Swift, C++, C#, TypeScript or Vue gets
  no language-aware review from Emberdoor, so idiom, concurrency and error-handling defects reach merge.
- **Requirement:** Emberdoor must provide language review as **data packs** (the `pack.v3` `practice`
  kind of REQ-ECCA-007, so review and rules share one loader) consumed by one review
  agent and the review workflow of REQ-ECCA-003, not as one prompt per language. A pack declares: the
  file globs it applies to; the language's own static tools with their exact invocations and how to
  read their exit codes; a severity-graded checklist where every CRITICAL/HIGH item names the failure
  mode and a detection method; and the standard it cites where one exists (for example the language's
  official style guide by URL and retrieval date). First wave, in order of Emberdoor's existing plans:
  TypeScript, Go, C#, Rust, Vue/Nuxt, PHP, Ruby/Rails, Swift, C/C++, Dart/Flutter, Django.
- **Improvement:** one engine means one false-positive policy, one verification gate and one output
  contract (`finding.v1`) for every language; static-tool output is evidence, so a finding that the
  tool contradicts is dropped; a pack whose static tool is absent reports `could-not-measure` instead
  of reviewing from memory (ECC reviewers proceed regardless).
- **Configuration:** packs enabled per project (`config.json` `review.packs`, default: those detected
  by REQ-ECCA-005); per-pack severity floor; per-rule suppression with an expiry date.
- **Acceptance criteria:**
  - Given a fixture Go repository with an unchecked error and a data race, when
    `emberdoor review --pack go fixtures/review/go` **(new)** runs, then it exits 1 and emits two
    `finding.v1` items validated by `emberdoor validate finding.v1`.
  - Given the same fixture with `go` not on `PATH`, when the command runs, then it exits 2 and names
    the missing tool; no finding is emitted.
  - Given a clean fixture for every first-wave pack, when the pack test suite runs
    (`node --test plugins/emberdoor-dev/test/review-packs.test.mjs` **(new)**), then every pack exits 0.
  - Given a pack file missing its citation or its detection method on a HIGH item, when
    `node scripts/validate-assets.mjs` runs, then it exits non-zero naming the pack and the item.
- **Proposed home:** `emberdoor-dev` (pack data under `plugins/emberdoor-dev/review-packs/`), engine in
  REQ-ECCA-003. Phase 5 alongside M44–M53, after Track V; TypeScript and Go could pilot in Phase 1 as
  the review engine's fixtures.
- **Depends on:** REQ-ECCA-003, REQ-ECCA-005; M10 parsers; M44 stack lifecycle data.
- **Priority:** P1 — the widest visible coverage gap, but valuable only once the review engine exists.

#### REQ-ECCA-002 · Bounded, stack-aware build and type-error repair

- **Derives from:** agents `build-error-resolver`, `cpp-`, `dart-`, `django-`, `go-`, `java-`,
  `kotlin-`, `pytorch-`, `react-`, `rust-`, `swift-build-resolver`; commands `build-fix`, `cpp-build`,
  `flutter-build`, `go-build`, `gradle-build`, `kotlin-build`, `react-build`, `rust-build`.
- **User problem:** when the build or type check breaks, the agent either flails across the codebase
  or "fixes" the error by weakening the check, and the user only discovers it in review.
- **Requirement:** one build-repair agent plus per-stack resolver data (diagnostic command, error
  parser, common-fix catalogue). The loop: run the stack's build/type command (from REQ-ECCA-005),
  parse errors, fix the first root error with the smallest diff, re-run, and stop after **3** attempts
  on the same error signature or **N** total iterations (configurable), reporting what remains. The
  agent must not edit lint, formatter, type-checker or coverage configuration, test files' assertions,
  or add suppression comments without escalation.
- **Improvement:** ECC states "minimal diff, no config weakening" as prose. Emberdoor enforces it: the
  config files are already in `protectedPaths` since M08, and suppression markers (`@ts-ignore`,
  `# type: ignore`, `#[allow(...)]`, `//nolint`, `@SuppressWarnings`) become a write gate that
  escalates; the attempt bound is counted by the workflow, not remembered by the model.
- **Configuration:** attempt bound (default 3), iteration bound (default 10), suppression gate
  `on`/`warn`/`off`, stacks enabled.
- **Acceptance criteria:**
  - Given a TypeScript fixture with one type error, when the repair workflow runs, then the build
    command exits 0 afterwards and `git diff --stat` touches only the file holding the error.
  - Given a fixture whose only "fix" is `// @ts-ignore`, when the agent attempts that write, then the
    write gate escalates with gate id `suppression-marker` **(new)**, and `emberdoor gates report`
    counts it.
  - Given an error that persists, when 3 attempts on the same signature have failed, then the
    workflow stops and returns a report listing the signature and the three diffs; it never starts a
    fourth.
  - Given a stack whose build command cannot be resolved, then the workflow exits 2 before editing.
- **Proposed home:** agent and workflow in `emberdoor-dev`; suppression gate in `emberdoor-core`
  (`guard-write.mjs`). Phase 1 extension for the gate (kernel), Phase 5 for resolver data per stack.
- **Depends on:** REQ-ECCA-005; M08; M82 (shell writes judged like Write/Edit, otherwise `sed -i` can
  add the suppression unseen).
- **Priority:** P1 — high user value, and the gate part protects every other agent.

### Domain B — Development lifecycle owned by Emberdoor

#### REQ-ECCA-003 · Multi-dimension diff review with dedup and adversarial verification

- **Derives from:** agents `code-reviewer`, `code-simplifier`, `comment-analyzer`, `pr-test-analyzer`,
  `silent-failure-hunter`, `type-design-analyzer`; commands `code-review`, `review-pr`, `orch-review`,
  `santa-loop`; rule `common/code-review.md`; `workflows/orch-review.workflow.js`.
- **User problem:** after the superpowers reversal, an Emberdoor user has no general code review of a diff
  or PR; security review exists (`appsec-reviewer`) but correctness, error propagation, test adequacy,
  type design and comment accuracy are unreviewed.
- **Requirement:** a review workflow over a diff (local or PR) that fans out one reviewer per
  dimension — correctness, error propagation (silent failures), behavioural test adequacy, type and
  invariant design, comment accuracy, simplification, plus the language pack (REQ-ECCA-001) and
  security (`appsec-reviewer`) when the diff matches the security trigger — then merges findings keyed
  on the normalised evidence snippet, then sends every unique CRITICAL/HIGH to an adversarial verifier
  that defaults to "refuted" when uncertain. Output is `review.v1` with `finding.v1` items; the verdict
  is `changes-requested` if any confirmed blocker exists **or any dimension failed to run**.
- **Improvement:** adopts the strongest ECC asset (the fail-closed pilot workflow) as the default
  rather than a pilot; reuses Emberdoor's verification class (AUTHORING §2: adversarial verification is
  `opus`/`xhigh`, gated by `models audit`); results are contracts on the blackboard, not prose; a
  "second opinion" (ECC `santa-loop`) is an independent verifier with no access to the first
  reviewer's reasoning, within Claude, so no code leaves for another provider.
- **Configuration:** dimensions on/off; severity that blocks (default CRITICAL+HIGH); security trigger
  patterns; verifier model class (cannot be lowered below the adversarial class by a scale profile,
  M68 invariant).
- **Acceptance criteria:**
  - Given a fixture diff in which three reviewers flag the same line, when the workflow runs, then
    `review.v1` holds one finding listing three dimensions, and the verifier ran once.
  - Given a reviewer that returns nothing, when the workflow completes, then the verdict is
    `changes-requested` and `incomplete` is true.
  - Given a verifier that fails on a CRITICAL, then the finding stays blocking, tagged unverified.
  - Given `node --test plugins/emberdoor-core/test/review-workflow.test.mjs` **(new)**, then the three
    cases above pass without a live model (stubbed `agent()`).
- **Proposed home:** `plugins/emberdoor-core/workflows/review-diff.js` **(new)** next to `audit-sweep.js`
  (which already holds the adversarial-verification pattern); dimension agents in `emberdoor-quality`.
  Phase 1 (it replaces a superpowers dependency the kernel currently relies on).
- **Depends on:** REQ-ECCA-001 (language dimension, optional at first); M68; the superpowers parity
  analysis (receiving-review discipline).
- **Priority:** P0 — without it, removing superpowers removes code review.

#### REQ-ECCA-004 · Gated lifecycle playbooks: plan, test-first, change, fix, refine, finish

- **Derives from:** agents `planner`, `code-architect`, `tdd-guide`, `refactor-cleaner`; commands
  `plan`, `prp-plan`, `prp-implement`, `prp-commit`, `pr`, `orch-add-feature`, `orch-change-feature`,
  `orch-fix-defect`, `orch-refine-code`, `orch-build-mvp`, `refactor-clean`, `cpp-test`, `go-test`,
  `kotlin-test`, `rust-test`, `flutter-test`, `react-test`; rule `common/development-workflow.md`.
- **User problem:** a user asking Emberdoor to add, change or fix a feature gets no enforced order —
  plan, failing test, implementation, review, verified commit — so steps are skipped silently.
- **Requirement:** five playbooks over the existing orchestration (`orchestrate` skill,
  `feature-delivery.js`): **add** (plan → failing test → implement → review → finish), **change**
  (update the tests to the new behaviour first, see them fail, then implement), **fix** (reproduce as
  a failing regression test before any source edit), **refine** (tests green before, behaviour-
  preserving edit, tests green after; dead code removed only with tool evidence such as an unused-export
  report), **finish** (verification run, conventional commit, PR from a template). Each stage emits a
  contract artifact (`plan.v1`, a test-run record, `review.v1`) and the next stage refuses to start
  without it. Test-first per language reuses REQ-ECCA-005's test command, not a per-language prompt.
- **Improvement:** ECC's orchestrated commands ask for the order; Emberdoor checks it: the "fix"
  playbook verifies from the test-run record that the regression test **failed before** the source
  edit and **passed after**; the finish stage is the existing `stop-verify` gate plus a commit check
  (REQ-ECCA-007); a human approval point after the plan is kept (ECC's Gate 1).
- **Configuration:** which stages are mandatory per scale profile (`solo` may skip the plan artifact
  below a diff size the maintainer sets — open question 8; `enterprise` cannot skip review); coverage reported, never a
  gate by default (consistent with `test-strategist`).
- **Acceptance criteria:**
  - Given the fix playbook on a fixture bug, when the implementation stage tries to edit a source file
    before a failing test is recorded, then the stage gate escalates and the edit does not land.
  - Given a refine run where any test changes from pass to fail, then the playbook stops and reports
    the test; the refactor is not committed.
  - Given a completed add run, then `.emberdoor/blackboard/<wave>/` holds a valid `plan.v1` and
    `review.v1` (`emberdoor validate` exits 0 on both).
- **Proposed home:** `emberdoor-core` (playbooks and stage gates; the orchestrator already lives there).
  Phase 1, together with the superpowers parity requirements; edit AUTHORING.md §0.3 and §7 first.
- **Depends on:** REQ-ECCA-003, REQ-ECCA-005, REQ-ECCA-007; the superpowers parity analysis (planning
  and test-first discipline); M82.
- **Priority:** P0 — the maintainer's 2026-12-08 decision removes the current provider of this order.

#### REQ-ECCA-015 · Brownfield comprehension: behaviour specs and codemaps

- **Derives from:** agents `spec-miner`, `doc-updater`; command `update-codemaps`.
- **User problem:** on an inherited codebase nobody can say what behaviour must be preserved, so
  refactors and migrations break undocumented rules.
- **Requirement:** (a) extract behavioural statements from code and tests as `requirement.v1`
  candidates with `tracesTo` test anchors and the enforcing code location, flagged `source: code` and
  never `accepted` until a human confirms them (hand-off to `requirements-analyst`); (b) generate a
  token-bounded architecture map (modules, entry points, dependencies) with a drift check that fails
  when the map no longer matches the tree.
- **Improvement:** specs land in Emberdoor's existing contract and traceability chain instead of a
  separate spec format; the codemap has a measured token size and a CI drift check instead of being
  regenerated on request.
- **Configuration:** map token budget; included paths; drift check on/off in CI.
- **Acceptance criteria:**
  - Given a fixture with a validated invariant and its test, when extraction runs, then it emits a
    `requirement.v1` whose `tracesTo` names that test, and `emberdoor validate requirement.v1` exits 0.
  - Given a renamed module, when the codemap drift check runs, then it exits 1 naming the module.
- **Proposed home:** extraction in `emberdoor-pmo` (feeds `requirements-analyst`); codemap in
  `emberdoor-core` (`context-broker` consumes it). Phase 2.
- **Depends on:** M15 `change-impact.v1`.
- **Priority:** P1 — directly reduces the cost of every brownfield task.

### Domain C — Stack awareness and the rules layer

#### REQ-ECCA-005 · Deterministic stack detection that drives selection and verification

- **Derives from:** command `project-init`, `setup-pm`; `config/project-stack-mappings.json`; ECC
  install profiles.
- **User problem:** Emberdoor asks the model to guess the stack during `emberdoor-init`, and its completion
  gate recognises a fixed list of test runners, so projects using `bazel`, `tox`, `rspec` or
  `swift test` are either never verified or blocked for the wrong reason (stated in
  `stop-verify.mjs`).
- **Requirement:** a kernel data file mapping indicator files (and dependency names inside manifests)
  to: stack id, package manager (from the lockfile), build, test, lint, type-check and format commands,
  the review/rule packs and agents relevant to it, and suggested permission allow/deny entries. `emberdoor
  stack` **(new)** prints the detection with the evidence file for each line; `emberdoor init` writes it
  to `config.json`; `stop-verify` accepts the project's declared commands as verification in addition
  to its built-in list.
- **Improvement:** ECC's mapping produces a dry-run plan once; Emberdoor's detection is a recorded,
  inspectable fact that every gate and agent reads, with `could-not-measure` when indicators conflict
  (for example two lockfiles), instead of picking one.
- **Configuration:** user override per command; disable detection; extra indicator rules in the
  project.
- **Acceptance criteria:**
  - Given a fixture with `pnpm-lock.yaml` and `tsconfig.json`, when `emberdoor stack --json` runs, then
    it reports `typescript`, package manager `pnpm`, and names both files as evidence.
  - Given both `package-lock.json` and `yarn.lock`, then the package manager is `could-not-measure`
    and the command exits 2.
  - Given a project whose declared test command is `tox -e py`, when the assistant claims "all tests
    pass" after running it, then `stop-verify` does not block.
- **Proposed home:** `emberdoor-core` (`data/stacks.json`, `lib/stack.mjs`). Phase 1 (it fixes a
  shipped gate's blind spot).
- **Depends on:** M10 parsers (TOML/YAML subsets), M16 profiles.
- **Priority:** P1 — fixes a known false negative in a shipped gate and feeds four other requirements.

#### REQ-ECCA-006 · Installable, path-scoped rule packs with collision and drift checks

- **Derives from:** `rules/README.md` and the language rule files (`coding-style`, `patterns`,
  `testing`) of `cpp`, `csharp`, `dart`, `fsharp`, `golang`, `nuxt`, `php`, `react-native`, `ruby`,
  `rust`, `swift`, `typescript`, `vue`, `web`.
- **User problem:** guidance that should load only for a stack either is absent (Emberdoor ships no
  rules) or, in ECC, loads for the wrong stack because globs overlap and every directory is installed.
- **Requirement:** Emberdoor may ship rule text only as a **pack installed by the CLI** (`emberdoor rules
  install <pack>` **(new)**) into a namespaced directory (`.claude/rules/emberdoor/<pack>/`), recorded in
  the install record (M06) so `uninstall`/`repair` cover it. Every rule file carries `paths:` globs and
  an id per statement. Before install, the CLI computes glob overlap between packs and refuses a pack
  whose globs claim files owned by another stack's indicator (for example `**/*.ts` claimed by a
  non-TypeScript pack) unless narrowed. `emberdoor doctor` lists which rule files would load for a given
  path. Statements are split by REQ-ECCA-007 into enforced ones (moved to checks) and advisory ones
  (kept as text, labelled advisory).
- **Improvement:** installed by stack detection, not wholesale; collision-checked; recorded and
  removable; each statement has an id that M83's corpus can measure; no rule restates a check that a
  gate already enforces.
- **Configuration:** packs on/off; project-local vs user scope; advisory statements hidden or shown.
- **Acceptance criteria:**
  - Given a fixture pack whose glob is `**/*.ts` and whose stack is not TypeScript, when
    `emberdoor rules install` runs, then it exits 1 and prints the overlapping stack.
  - Given an installed pack, when `emberdoor uninstall` runs (dry run), then it lists the pack's files.
  - Given `emberdoor doctor --rules-for src/app/app.component.ts` **(new)**, then it lists exactly the
    rule files whose globs match.
- **Proposed home:** `emberdoor-core` CLI; pack content in the vertical that owns the language
  (`emberdoor-dev`, `emberdoor-mobile`). Phase 1 for the mechanism, Phase 5 for content.
- **Depends on:** REQ-ECCA-005, REQ-ECCA-007, M06, M07 (coexistence already reads rule directories).
- **Priority:** P1 — rules are how users meet Emberdoor daily; the mechanism must exist before content.

#### REQ-ECCA-007 · Every mechanisable rule becomes an enforced, tested check

- **Derives from:** rules `common/coding-style.md`, `common/git-workflow.md`, every language
  `hooks.md`; agents `commit-reviewer`, `conversation-analyzer`; commands `hookify`, `hookify-list`,
  `hookify-configure`, `quality-gate`.
- **User problem:** rules written in prose ("no file over 800 lines", "conventional commits", "run the
  formatter after edits", "no `console.log`") are broken silently, and the user cannot tell which of
  them anything enforces.
- **Requirement:** a rule catalogue expressed as **packs**, not as a parallel contract. `pack.v2`
  already carries per-control `severity`, `normative` (`requirement | control | guidance`), an
  `appliesWhen` predicate and `checks[]` (`script | glob | regex | json-path`) that `emberdoor packs check`
  runs into `check-result.v1`; it lacks a pack `kind` for engineering practice (its enum is
  `jurisdiction | tax | standard`), a file-glob scope, an enforcement mode and a fixture reference.
  Because a published schema is never edited, this needs `pack.v3` (new kind `practice`; per-control
  `paths`, `stratum` `mechanisable | not-mechanisable` per M83, `enforcement` `gate | check |
  advisory`, `fixture`). Mechanisable statements are implemented as M11 checks or gates; post-edit
  checks (formatter, type-check, debug-statement scan) run the stack command from REQ-ECCA-005 on the
  edited file and report back to the model, never silently rewrite. A user can add a project rule from
  a correction candidate (M09) through a guided flow that produces the pack control and its
  fixture; a rule without a passing fixture cannot be enabled.
- **Improvement:** ECC's `hookify` writes hook rules from conversations without a proof that they
  fire; Emberdoor requires the fixture, counts each firing in `emberdoor gates report`, and publishes the
  advisory share instead of implying everything is enforced.
- **Configuration:** each rule `gate`/`warn`/`off`; thresholds (file and function length, nesting)
  per project; post-edit checks per stack.
- **Acceptance criteria:**
  - Given a fixture rule "commit subject follows Conventional Commits", when a commit with subject
    `fixed stuff` is attempted through Bash, then the check reports the rule id and the run is
    counted by `emberdoor gates report`.
  - Given a rule entry with no fixture, when `node scripts/validate-assets.mjs` runs, then it fails.
  - Given `emberdoor rules list --json` **(new)**, then every entry has a stratum and an enforcement
    value, and the advisory share is printed.
  - Given a correction candidate from M09, when the guided flow completes, then a pack control and a
    fixture exist and the fixture test passes.
- **Proposed home:** `emberdoor-core` (`pack.v3` schema beside `pack.v2`, loader in `lib/packs.mjs` and
  `lib/pack-rules.mjs`, catalogue, checks). Phase 1, sequenced with M83.
- **Depends on:** M09, M11, M12 (`pack.v2` loader), M82, M83, REQ-ECCA-005. Post-edit feedback uses
  `PostToolUse`, which cannot undo a call but can feed a reason back (AUTHORING.md §1.5).
- **Priority:** P0 — this is Emberdoor's stated difference from a rules pack ("enforce, not ask"); without
  it, adopting ECC-style rules would make Emberdoor another advisory catalogue.

#### REQ-ECCA-017 · Work modes enforced by tool policy

- **Derives from:** `contexts/dev.md`, `contexts/research.md`, `contexts/review.md`.
- **User problem:** a user who says "only investigate" still gets file edits, because a mode written
  as prose restricts nothing.
- **Requirement:** named modes (`research`, `review`, `build`) that change gate policy for the
  session: `research` and `review` deny `Write`/`Edit`/`NotebookEdit` and shell writes (through M82's
  classifier); `build` is the default. The mode is visible at session start and in `doctor`.
- **Improvement:** a mode is a gate state, not a suggestion; leaving it is an explicit command.
- **Configuration:** modes on/off; per-mode allow-list additions.
- **Acceptance criteria:** Given mode `research`, when a `Write` to an existing file is attempted,
  then `guard-write` denies with gate id `mode-research` **(new)**; given `sed -i` through Bash, the
  M82 path denies it too.
- **Proposed home:** `emberdoor-core`. Phase 2.
- **Depends on:** M82.
- **Priority:** P2 — useful, but plan mode in Claude Code covers part of it.

### Domain D — Agent and command surface

#### REQ-ECCA-008 · Skills are the command layer; a generated, collision-checked command index

- **Derives from:** command `ecc-guide`; ECC's `legacy-command-shims` migration; the 99-command layer.
- **User problem:** a user cannot see, in one place, which Emberdoor entrypoints exist and which name a
  bare `/plan` or `/tdd` resolves to when ECC or another pack is also installed (this maintainer's own
  environment lists ECC-derived `/plan`, `/tdd`, `/verify` next to Emberdoor's skills).
- **Requirement:** Emberdoor keeps **no separate `commands/` directory**: every user entrypoint is a
  user-invocable skill, namespaced `/emberdoor-<vertical>:<name>` (AUTHORING §6). Add `emberdoor commands`
  **(new)** that generates the index from skill frontmatter (name, plugin, argument hint, one-line
  purpose, model-invocable or not) and reports bare-name collisions with other installed plugins and
  user commands, reusing M07's coexistence reader.
- **Improvement:** no second asset type to maintain (ECC is itself retiring command shims); the index
  is generated, so it cannot drift; collisions are measured rather than discovered.
- **Configuration:** none beyond output format (`--json`).
- **Acceptance criteria:** Given a fixture plugin exposing `plan`, when `emberdoor commands --json`
  runs, then the entry for Emberdoor's planning skill lists the collision; given a skill added to any
  plugin, the index lists it without manual edits.
- **Proposed home:** `emberdoor-core` CLI. Phase 1 (small).
- **Depends on:** M07.
- **Priority:** P2 — discoverability, not capability.

#### REQ-ECCA-009 · Agent declaration audit: tools, triggers and harness changes

- **Derives from:** the 72 ECC agent frontmatters (model and tools practice); agent
  `harness-optimizer`.
- **User problem:** an agent described as a read-only reviewer can still write through `Bash`; agents
  whose descriptions say "MUST BE USED" compete for the same work; a configuration change that makes
  agents worse ships unmeasured.
- **Requirement:** extend `emberdoor models audit` into an agent declaration audit that also checks:
  (1) every agent of a read-only class (review, audit, research) declares `disallowedTools: Write,
  Edit, NotebookEdit` and, if it has `Bash`, is covered by M82's shell-write gate; (2) descriptions do
  not use unconditional routing pressure ("MUST BE USED", "PROACTIVELY" without a stated trigger
  condition); (3) no two agents claim the same trigger phrase without a stated boundary; (4) an agent
  naming an MCP tool by id declares the server as a dependency and degrades when it is absent; (5) a
  change to model, effort, tools or description of a gated class requires a recorded eval run, as M68
  already requires for model and effort.
- **Improvement:** ECC applies model tiers sensibly (opus for planning/architecture, haiku for
  extraction) but enforces nothing. Emberdoor already has two halves: `emberdoor models audit` (M68,
  model and effort, exit codes) and the `audit-agent-fleet` skill (falsifiable triggers, discarded
  frontmatter keys, uniform tool grants, measured with sample sizes, but run on request). The
  requirement joins them into one CI-runnable audit with exit codes and adds checks (1), (4) and (5),
  which neither covers today.
- **Configuration:** checks individually `fail`/`warn`; banned-phrase list in data.
- **Acceptance criteria:** Given a fixture reviewer agent with `Bash` and no `disallowedTools`, when
  `emberdoor models audit` runs, then it exits 1 naming the agent; given two fixture agents with an
  identical trigger phrase, it exits 1 naming both; the unmodified tree exits 0.
- **Proposed home:** `emberdoor-core` (`lib/model-routing.mjs`, `data/agent-classes.json`), reusing
  the measurement logic of `plugins/emberdoor-business/skills/audit-agent-fleet/`. Phase 1 extension
  of M68.
- **Depends on:** M68, M82.
- **Priority:** P1 — cheap, mechanical, and it closes the "read-only by intent" gap for 30 ECC-style
  agents and Emberdoor's own reviewers.

#### REQ-ECCA-010 · Delegation completion contract, enforced

- **Derives from:** rule `common/agents.md` (delegation completion contract).
- **User problem:** an orchestrating agent ends its turn with "waiting for subagents", and their
  results are lost, so the user receives a confident summary of work nobody collected.
- **Requirement:** at `SubagentStop`/`Stop`, a check flags a final message from an agent that spawned
  background agents still running, or that ends with a waiting statement while children are
  unfinished; the orchestrator's playbooks collect every child's artifact path before returning (the
  context firewall already requires the path).
- **Improvement:** ECC documents the failure; Emberdoor detects it from the transcript, as `stop-verify`
  already does for completion claims.
- **Configuration:** `gate`/`warn`/`off`.
- **Acceptance criteria:** Given a fixture transcript where an agent spawns two background tasks and
  its last message says it is waiting, when the hook runs, then it blocks once (respecting
  `stop_hook_active`) and records the gate id.
- **Proposed home:** `emberdoor-core` hooks (`subagent-firewall.mjs` neighbour). Phase 1.
- **Depends on:** none beyond the existing hook set.
- **Priority:** P1 — prevents silent data loss in every fan-out Emberdoor runs.

### Domain E — Autonomy, continuity and coordination

#### REQ-ECCA-011 · Bounded autonomous loops with a scored evaluator

- **Derives from:** agents `gan-planner`, `gan-generator`, `gan-evaluator`, `loop-operator`; commands
  `gan-build`, `gan-design`, `loop-start`, `loop-status`.
- **User problem:** a user who lets an agent iterate on its own cannot bound its cost, see whether it
  is improving, or stop it at a known state.
- **Requirement:** a loop playbook with a frozen rubric written before the first iteration, a
  separate evaluator agent that cannot see the generator's reasoning, a per-iteration score, stop
  conditions (score threshold, no improvement in K iterations, token budget from M69, wall-clock
  bound), and a checkpoint per iteration (REQ-ECCA-012) so the user can keep the best one.
- **Improvement:** budgets are measured (M69), not stated; stall detection is a computed condition;
  the rubric is frozen like M13's datasets, so the target cannot drift mid-loop.
- **Configuration:** thresholds, K, budget, evaluator model class.
- **Acceptance criteria:** Given a stub generator whose score stops rising, when the loop runs with
  K=2, then it stops after two flat iterations and reports the best iteration's checkpoint.
- **Proposed home:** `emberdoor-core` workflow. Phase 2.
- **Depends on:** M69, REQ-ECCA-012, `llm-evaluator` rubric practice.
- **Priority:** P2 — powerful but costly; only after budgets are measured.

#### REQ-ECCA-012 · Verified checkpoints

- **Derives from:** command `checkpoint`.
- **User problem:** after a long session the user cannot tell which earlier state last passed the
  tests.
- **Requirement:** `emberdoor checkpoint` **(new)** records the commit or stash ref, the verification
  commands run and their exit codes, and the time; `emberdoor checkpoint diff <name>` shows what changed
  and whether verification still passes.
- **Improvement:** a checkpoint carries evidence, not a label.
- **Configuration:** retention count.
- **Acceptance criteria:** Given a checkpoint taken with tests passing, when a later change breaks a
  test and `emberdoor checkpoint diff` runs with verification, then it exits 1 naming the failing
  command.
- **Proposed home:** `emberdoor-core` CLI. Phase 2.
- **Depends on:** REQ-ECCA-005.
- **Priority:** P2.

#### REQ-ECCA-013 · Epic coordination across agents and people

- **Derives from:** commands `epic-claim`, `epic-decompose`, `epic-publish`, `epic-review`,
  `epic-sync`, `epic-unblock`, `epic-validate`.
- **User problem:** when several agents or people work an epic, nobody knows who owns which child,
  and children whose blockers closed stay blocked.
- **Requirement:** extend `tracker-operator`/`groom-backlog` with claim (owner stamped on the item and
  in `tracker-item.v1`), decomposition with dependencies, an unblock sweep that proposes reopening
  items whose dependencies are all closed, and a readiness validation against the Definition of Ready.
  All mutations shown as exact commands and applied only after approval (existing rule).
- **Improvement:** provider-independent (GitHub, Jira, Linear, GitLab through `tracker-operator`)
  instead of GitHub-only; no auto-mutation.
- **Configuration:** sweep schedule; providers.
- **Acceptance criteria:** Given a fixture backlog where #2 depends only on closed #1, when the
  unblock sweep runs, then it prints one `gh issue edit` command for #2 and changes nothing.
- **Proposed home:** `emberdoor-pmo`. Phase 2 (M31 product management neighbour).
- **Depends on:** `tracker-item.v1`.
- **Priority:** P2.

### Domain F — Verticals Emberdoor does not yet staff

#### REQ-ECCA-014 · Specialist reviewers for regulated, network and text-processing domains

- **Derives from:** agents `healthcare-reviewer`, `network-architect`, `network-config-reviewer`,
  `network-troubleshooter`, `bengali-reviewer`.
- **User problem:** teams building clinical software, running routers and switches, or processing
  non-Latin scripts get generic review that misses domain failure modes.
- **Requirement:** (a) a clinical-safety review pack in `emberdoor-legal` that records obligations and
  hands interpretation to counsel (never rules), covering PHI handling in logs and stores and
  decision-support output provenance; (b) network device configuration review and read-only
  troubleshooting in `emberdoor-infra`, with change-window risk and rollback steps as checks over
  exported configs; (c) a Unicode/script-aware text review pack (normalisation form, grapheme-safe
  truncation, collation, bidi) generalised beyond one language.
- **Improvement:** each becomes a pack with fixtures and citations (for example Unicode UAX/UTS
  numbers), not a prompt; the clinical part respects Emberdoor's "record, do not rule" line.
- **Configuration:** packs enabled per project; jurisdiction for (a).
- **Acceptance criteria:** Given a fixture that truncates a string by code units in a Bengali
  sample, when the text pack runs, then it reports one finding citing the relevant Unicode standard;
  given a router config fixture with an unused ACL reference, the network pack exits 1.
- **Proposed home:** `emberdoor-legal`, `emberdoor-infra`, `emberdoor-dev`. Phase 3–5 per vertical.
- **Depends on:** M12 `pack.v2`; M40–M43 for `emberdoor-infra`.
- **Priority:** P2 — real but narrow demand; no Emberdoor research yet sizes it.

#### REQ-ECCA-016 · Pre-publication sanitisation gate for open-sourcing a private codebase

- **Derives from:** agents `opensource-forker`, `opensource-sanitizer`.
- **User problem:** a team publishing an internal repository leaks internal hostnames, people's data
  or credentials in files and history.
- **Requirement:** an `emberdoor-oss` check that scans the working tree **and** history for secrets
  (reusing `lib/secrets.mjs`), internal hostnames and domains from a user-supplied list, e-mail
  addresses and personal data patterns, and dangerous files, and returns pass / fail / pass-with-
  warnings as `check-result.v1`; it hands rotation to `secret-hygiene` (rotation is mandatory, history
  rewriting is not enough).
- **Improvement:** one secret engine for gates and sanitisation; a check result a release pipeline can
  require, instead of an agent's report.
- **Configuration:** internal-domain list; allow-list with expiry.
- **Acceptance criteria:** Given a fixture repository whose second commit contains an internal
  hostname from the list, when the check runs, then it exits 1 naming the commit and the file.
- **Proposed home:** `emberdoor-oss` (`bootstrap-oss` precondition). Phase 2.
- **Depends on:** `lib/secrets.mjs`, M11.
- **Priority:** P2.

### 4.1 Priority balance

P0: 3 (REQ-ECCA-003, -004, -007). P1: 7 (-001, -002, -005, -006, -009, -010, -015). P2: 7 (-008, -011,
-012, -013, -014, -016, -017). P0 is 3 of 17 by count. Effort is not estimated here (requirements are
inputs to estimation); if the estimate puts the three P0 items above 60% of the release's effort,
the overage must be acknowledged by the maintainer.

---

## 5. Puzzle fit

How the pieces lock into Emberdoor's kernel and into each other:

```
             REQ-005 stack detection (data/stacks.json)
              │ build/test/lint cmds, packs, permissions
   ┌──────────┼───────────────┬──────────────────┬──────────────────┐
   ▼          ▼               ▼                  ▼                  ▼
REQ-002    REQ-007          REQ-006           stop-verify        emberdoor init/profile
build      practice packs     rule packs        (accepts declared   (M16 scales)
repair     (M11 runner,     (M06 record,      test command)
 │         M83 strata,       M07 coexistence)
 │         M09 candidates)        │
 │            │                   │ advisory statements only
 ▼            ▼                   ▼
REQ-004 lifecycle playbooks ◄── REQ-001 language packs ──► REQ-003 review workflow
(plan.v1 → test record →         (static tools as              (dimensions, dedup,
 review.v1 → finish)              evidence)                     adversarial verify,
 │                                                               M68 verifier class)
 ├─ REQ-010 completion contract (SubagentStop) — every fan-out above
 ├─ REQ-012 checkpoints ──► REQ-011 bounded loops (M69 budgets)
 └─ REQ-015 brownfield specs ──► requirements-analyst (requirement.v1, traceability)
REQ-009 agent audit (M68 + M82) governs every agent the requirements add.
REQ-008 command index lists every skill the requirements add.
```

- **Gates.** REQ-002's suppression gate and REQ-017's modes are new gate ids on existing hooks
  (`guard-write`, `guard-bash`), counted by `emberdoor gates report` and covered by M83's corpus.
  REQ-007 is the bridge that turns rule text into gates; without M82, every write gate in this
  document is bypassable through the shell, which is why M82 is a dependency of four requirements.
- **Contracts.** One new major version: `pack.v3` with a `practice` kind (REQ-007, reused by REQ-001 and -006),
  because `pack.v2` is published and its `kind` enum cannot hold engineering practice. Reused: `review.v1`/`finding.v1` (REQ-001, -003), `plan.v1` (REQ-004), `requirement.v1`
  (REQ-015), `check-result.v1` (REQ-001, -007, -016), `tracker-item.v1` (REQ-013).
- **Memory.** REQ-007's guided flow is the missing second half of M09: a correction becomes a
  candidate (exists), then a rule with a fixture (new), never a fact written without the curator.
- **Runbooks.** REQ-004's playbooks reference the `publish-release` style: each stage's commands
  are runbook steps, so a playbook that proves wrong is corrected in one place.
- **Orchestration.** REQ-003 sits next to `audit-sweep.js` and reuses its adversarial pattern;
  REQ-004 extends `feature-delivery.js` rather than adding a parallel orchestrator.
- **Profiles.** REQ-005 selects packs and agents per stack, answering the ECC weakness that a
  `minimal` install still loads 72 agents; M88 then measures the token overhead of what was selected.

---

## 6. Weakness register ("no weak points")

Each line is either answered by a requirement or published as a limit. None is a claim of absence.

### 6.1 Weaknesses of the source (ECC, this layer)

| # | Weakness | Evidence | Emberdoor answer |
|---|---|---|---|
| S1 | Rules enforce nothing; hooks are described for the user to configure | every `rules/*/hooks.md`; no rule is wired to a check | REQ-ECCA-007 |
| S2 | Glob collisions load the wrong stack's rules | `arkts/*` and `react-native/*` match `**/*.ts` | REQ-ECCA-006 collision refusal |
| S3 | All 72 agents install with every profile except `opencode` | `agents-core` installs `agents/` wholesale; `defaultInstall: true` | REQ-ECCA-005 selection + M88 measurement |
| S4 | "Read-only" reviewers can write through `Bash` | 30 agents have `Bash` without `Write`/`Edit` | REQ-ECCA-009 + M82 |
| S5 | Routing pressure: 29 descriptions say PROACTIVELY or MUST BE USED; generic and language reviewers both claim "all code changes" | `grep -l` over `agents/` | REQ-ECCA-009 trigger checks |
| S6 | MCP tools named by id with no declared dependency or fallback | `docs-lookup`, `gan-evaluator` | REQ-ECCA-009 check (4) |
| S7 | No effort, turn bound or isolation declared on any agent | frontmatter tally: 0 of 72 | AUTHORING §2 already requires model+effort; REQ-ECCA-009 |
| S8 | Documentation drift | `rules/README.md` lists 12 language directories, 21 exist; `common/agents.md` says 69 agents, 72 exist | generated indexes (REQ-ECCA-008); `validate-assets` counts |
| S9 | Inaccurate harness facts in rules | `common/hooks.md` calls `Stop` a session-end event | AUTHORING.md §1.5 is verified against the binary |
| S10 | Cross-provider commands send code to third parties through external runtimes | `multi-*`, `astra-review` | DECLINE; published as a non-goal |
| S11 | Coverage percentage as a universal target (80%) | `common/testing.md`, `*-test` commands | `test-strategist` treats coverage as diagnostic; REQ-ECCA-004 reports, does not gate |
| S12 | The best asset (`orch-review` fail-closed workflow) is a pilot the installer does not ship | `workflows/README.md` | REQ-ECCA-003 makes the pattern default |

### 6.2 Weaknesses of Emberdoor in this area

| # | Weakness | Today | Requirement or published limit |
|---|---|---|---|
| F1 | No Emberdoor-owned planning, test-first, general review or build repair after the superpowers reversal | AUTHORING §0.3/§7 still delegate | REQ-ECCA-003, -004, -002; AUTHORING edit is a prerequisite |
| F2 | Completion gate recognises a fixed runner list | `stop-verify.mjs` comment names bazel, tox, rspec, swift test | REQ-ECCA-005 |
| F3 | No code review for Rust, C/C++, PHP, Ruby, Swift, C#, Go, TypeScript, Vue | emberdoor-assets list; M44–M53 plan checks | REQ-ECCA-001; until then publish the supported-language list on the limits page |
| F4 | No rules layer at all; plugins cannot ship rules, so Emberdoor has no path-scoped guidance | AUTHORING §1.1 path fields | REQ-ECCA-006 |
| F5 | Stack detection is model judgement in `emberdoor-init` | `emberdoor-init/SKILL.md` step 1 | REQ-ECCA-005 |
| F6 | Every write gate is bypassable through shell writes until M82 | roadmap R26, M82 | M82 (planned); limit already published |
| F7 | Non-mechanisable rules (style, judgement) cannot be enforced by any hook | M83 strata | **Published limit**, with its share of M83's corpus |
| F8 | Language verdicts depend on milestones gated by Track V | D24 | Stated per requirement; no date promised |
| F9 | No bounded autonomous loop; long runs rely on the user watching | — | REQ-ECCA-011 after M69 |
| F11 | Mobile over-the-air update policy (what may ship without store review) has no owner | M54 covers kill switch and hotfix lane only | open question 10 |
| F10 | Trigger and tool-grant checks exist only as an on-request skill | `audit-agent-fleet` measures them; `models audit` (CI) checks model/effort only | REQ-ECCA-009 |

---

## 7. Open questions for the maintainer

Each question blocks or shapes a requirement; none is answered here on the maintainer's behalf.

1. **REQ-ECCA-001 — first-wave languages.** Is the proposed order (TypeScript, Go, C#, Rust, Vue/Nuxt,
   PHP, Ruby/Rails, Swift, C/C++, Dart/Flutter, Django) right, or should it follow the interview data
   of Track V (M87)? Awaiting: maintainer.
2. **REQ-ECCA-003/-004 — phase.** Do the review workflow and lifecycle playbooks enter Phase 1 (before
   Track V, because they replace a dependency the maintainer just removed), or wait behind D24?
3. **REQ-ECCA-006 — rules at user scope.** May `emberdoor rules install` write to `~/.claude/rules/`
   (affects every project, and the maintainer's own environment already holds ECC-derived rules there),
   or only to project scope?
4. **REQ-ECCA-007 — commit-format rule.** Is Conventional Commits an Emberdoor default for user projects,
   or opt-in? (It is this repository's own convention; that is not a reason to impose it.)
5. **REQ-ECCA-008 — bare-name collisions.** When a user also has ECC installed, should Emberdoor warn
   only, or offer to disable the colliding ECC command for the project?
6. **REQ-ECCA-014 — demand.** Is there any evidence (users, interviews) for clinical, network-device
   or script-aware review, or should these stay DECLINE until Track V data exists?
7. **Declined items.** Confirm the DECLINE of `chief-of-staff`, the `multi-*`/`astra-review`
   cross-provider commands, `gdscript-reviewer`, `harmonyos-app-resolver` and the instinct
   export/import/promote commands, or name the ones to reopen.
8. **REQ-ECCA-004 — scale exemption.** Below what diff size (changed lines, files) may the `solo`
   scale skip the plan artifact, if at all? No number is proposed here.
9. **REQ-ECCA-010 — feasibility.** Whether `SubagentStop`/`Stop` input lets a hook see that
   background children are still running is [UNVERIFIED]: AUTHORING.md §1.5 confirms
   `last_assistant_message` and `agent_transcript_path`, not a list of live tasks. A spike against
   the current binary decides whether the check reads the transcript or needs another signal.
10. **Mobile OTA policy.** Should over-the-air update rules (ECC `react-native/production-readiness.md`)
   join M54 or `emberdoor-mobile` scope?
11. **Threshold values.** REQ-ECCA-002's attempt bound (3) and iteration bound (10) are taken from ECC's
   practice and a placeholder respectively; confirm or replace them before they become defaults.

---

## Appendix A — Per-item verdicts

Generated from the shared TSV inventories; one row per item, one verdict per row.

### A.1 Agents (72)

| # | Item | Verdict | Evidence / reference |
|---|---|---|---|
| 1 | `a11y-architect.md` | **EXISTS** | `plugins/emberdoor-dev/agents/accessibility-engineer.md` (WCAG 2.2 AA, ARIA APG, EN 301 549) + `audit-accessibility` skill |
| 2 | `agent-evaluator.md` | **EXISTS** | `plugins/emberdoor-ai/agents/llm-evaluator.md` — binary rubrics and a judge calibrated against human labels, stronger than an uncalibrated 5-axis score |
| 3 | `architect.md` | **EXISTS** | `plugins/emberdoor-dev/agents/solution-architect.md` (ISO/IEC 25010 drivers, ≥2 options, adr.v1, fitness function) |
| 4 | `bengali-reviewer.md` | **GAP** | REQ-ECCA-014 (generalised to script-aware text and Unicode review, not one language) |
| 5 | `build-error-resolver.md` | **GAP** | REQ-ECCA-002 |
| 6 | `chief-of-staff.md` | **DECLINE** | personal inbox triage across email/LINE/Messenger is outside the delivery mission and reads private correspondence; `slack-operator` covers Slack as a delivery surface |
| 7 | `code-architect.md` | **GAP** | REQ-ECCA-004 (file-level implementation blueprint stage) |
| 8 | `code-explorer.md` | **EXISTS** | `plugins/emberdoor-core/agents/context-broker.md` (compact briefing instead of file dumps) |
| 9 | `code-reviewer.md` | **GAP** | REQ-ECCA-003 |
| 10 | `code-simplifier.md` | **GAP** | REQ-ECCA-003 (simplification dimension, behaviour-preserving, tests green before and after) |
| 11 | `comment-analyzer.md` | **GAP** | REQ-ECCA-003 (comment-accuracy dimension) |
| 12 | `commit-reviewer.md` | **GAP** | REQ-ECCA-007 (commit-message conformance as a check derived from repository history) |
| 13 | `conversation-analyzer.md` | **GAP** | REQ-ECCA-007 (M09 already captures corrections as candidates; the missing step is candidate → mechanisable rule → check) |
| 14 | `cpp-build-resolver.md` | **GAP** | REQ-ECCA-002 |
| 15 | `cpp-reviewer.md` | **GAP** | REQ-ECCA-001 |
| 16 | `csharp-reviewer.md` | **GAP** | REQ-ECCA-001 (M48 covers NuGet audit and nullable build checks only, not code review) |
| 17 | `dart-build-resolver.md` | **GAP** | REQ-ECCA-002 |
| 18 | `database-reviewer.md` | **EXISTS** | `plugins/emberdoor-dev/agents/database-architect.md` + `optimise-query` skill + `persistence-engineer` |
| 19 | `django-build-resolver.md` | **GAP** | REQ-ECCA-002 |
| 20 | `django-reviewer.md` | **GAP** | REQ-ECCA-001 (M50 has no Django scope) |
| 21 | `doc-updater.md` | **GAP** | REQ-ECCA-015 (codemaps); README/guide edits are `technical-writer` |
| 22 | `docs-lookup.md` | **DECLINE** | hard-wires one third-party MCP (Context7) by tool id without declaring the dependency, and falls back to unsourced model knowledge when it is absent; sourced lookups are `tech-scout`/`evidence-verifier`, connectors are M70 |
| 23 | `e2e-runner.md` | **EXISTS** | `plugins/emberdoor-quality/agents/e2e-engineer.md` (journeys, state-based waits, quarantine protocol) |
| 24 | `fastapi-reviewer.md` | **EXISTS** | `plugins/emberdoor-dev/agents/fastapi-engineer.md` + `python-service` skill |
| 25 | `flutter-reviewer.md` | **GAP** | REQ-ECCA-001 (M53 ships pubspec/config checks, not code review) |
| 26 | `fsharp-reviewer.md` | **GAP** | REQ-ECCA-001 |
| 27 | `gan-evaluator.md` | **GAP** | REQ-ECCA-011 |
| 28 | `gan-generator.md` | **GAP** | REQ-ECCA-011 |
| 29 | `gan-planner.md` | **GAP** | REQ-ECCA-011 |
| 30 | `gdscript-reviewer.md` | **DECLINE** | game-engine code is outside the mission today; the pack format of REQ-ECCA-001 lets a third party add it without kernel work |
| 31 | `go-build-resolver.md` | **GAP** | REQ-ECCA-002 |
| 32 | `go-reviewer.md` | **GAP** | REQ-ECCA-001 (M47 covers `go.mod` and govulncheck only) |
| 33 | `harmonyos-app-resolver.md` | **DECLINE** | ArkTS/HarmonyOS: no demand evidence in Emberdoor research; third-party pack possible through REQ-ECCA-001 |
| 34 | `harness-optimizer.md` | **GAP** | REQ-ECCA-009 (eval before a change to agent tools or description, extending M68 eval-before-change) |
| 35 | `healthcare-reviewer.md` | **GAP** | REQ-ECCA-014 (clinical-safety review routed to an `emberdoor-legal` pack, never a ruling) |
| 36 | `homelab-architect.md` | **DECLINE** | home and hobby networks are outside the mission; enterprise network design is REQ-ECCA-014 |
| 37 | `java-build-resolver.md` | **GAP** | REQ-ECCA-002 |
| 38 | `java-reviewer.md` | **EXISTS** | `plugins/emberdoor-dev/agents/spring-engineer.md` for Spring Boot; Quarkus/Micronaut/Jakarta are M49 |
| 39 | `kotlin-build-resolver.md` | **GAP** | REQ-ECCA-002 |
| 40 | `kotlin-reviewer.md` | **PLANNED** | M49 (scope: "Kotlin … get version-aware guidance and build checks"; `spring-engineer.md:270` stops excluding Kotlin) |
| 41 | `loop-operator.md` | **GAP** | REQ-ECCA-011 |
| 42 | `marketing-agent.md` | **EXISTS** | `plugins/emberdoor-growth/agents/positioning-strategist.md`, `launch-strategist.md`, `audience-builder.md` (strategy and channels); writing the copy itself is deliberately excluded there; M25 adds campaign checks |
| 43 | `mle-reviewer.md` | **EXISTS** | `plugins/emberdoor-data/agents/mlops-engineer.md` (versioning, serving, monitoring, rollback) |
| 44 | `network-architect.md` | **GAP** | REQ-ECCA-014 |
| 45 | `network-config-reviewer.md` | **GAP** | REQ-ECCA-014 |
| 46 | `network-troubleshooter.md` | **GAP** | REQ-ECCA-014 |
| 47 | `opensource-forker.md` | **GAP** | REQ-ECCA-016 |
| 48 | `opensource-packager.md` | **EXISTS** | `plugins/emberdoor-oss/skills/bootstrap-oss/SKILL.md` (CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, templates, CODEOWNERS) + `emberdoor-research` `write-readme` skill |
| 49 | `opensource-sanitizer.md` | **GAP** | REQ-ECCA-016 |
| 50 | `performance-optimizer.md` | **EXISTS** | `plugins/emberdoor-quality/agents/performance-engineer.md` + `frontend-performance-engineer` |
| 51 | `php-reviewer.md` | **GAP** | REQ-ECCA-001 |
| 52 | `planner.md` | **GAP** | REQ-ECCA-004 |
| 53 | `pr-test-analyzer.md` | **GAP** | REQ-ECCA-003 (behavioural test-coverage dimension) |
| 54 | `python-reviewer.md` | **EXISTS** | `plugins/emberdoor-dev/agents/python-engineer.md` (typing, packaging, pytest) |
| 55 | `pytorch-build-resolver.md` | **GAP** | REQ-ECCA-002 (as a resolver pack; `ml-engineer` owns modelling, not CUDA/shape errors) |
| 56 | `rag-pipeline-reviewer.md` | **EXISTS** | `plugins/emberdoor-ai/agents/rag-engineer.md` (recall@k, MRR, nDCG on a labelled set) |
| 57 | `react-build-resolver.md` | **GAP** | REQ-ECCA-002 |
| 58 | `react-reviewer.md` | **PLANNED** | M45 (scope: "A React/Next agent (incubating inside `emberdoor-dev`)") |
| 59 | `refactor-cleaner.md` | **GAP** | REQ-ECCA-004 (behaviour-preserving refine stage with dead-code evidence) |
| 60 | `ruby-reviewer.md` | **GAP** | REQ-ECCA-001 |
| 61 | `rust-build-resolver.md` | **GAP** | REQ-ECCA-002 |
| 62 | `rust-reviewer.md` | **GAP** | REQ-ECCA-001 |
| 63 | `security-reviewer.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` (ASVS 5.0/CWE, verify-before-report) + `security-review` skill |
| 64 | `seo-specialist.md` | **PLANNED** | M25 Marketing ("SEO lint on built HTML") |
| 65 | `silent-failure-hunter.md` | **GAP** | REQ-ECCA-003 (error-propagation dimension) |
| 66 | `spec-miner.md` | **GAP** | REQ-ECCA-015 (brownfield behaviour → requirement.v1 with test anchors) |
| 67 | `swift-build-resolver.md` | **GAP** | REQ-ECCA-002 |
| 68 | `swift-reviewer.md` | **GAP** | REQ-ECCA-001 (M52 covers store/plist compliance, not Swift code) |
| 69 | `tdd-guide.md` | **GAP** | REQ-ECCA-004 (test-first stage owned by Emberdoor after the superpowers reversal) |
| 70 | `type-design-analyzer.md` | **GAP** | REQ-ECCA-003 (type/invariant dimension) |
| 71 | `typescript-reviewer.md` | **GAP** | REQ-ECCA-001 (M46 covers lockfile, provenance and `tsconfig` strictness checks, not review) |
| 72 | `vue-reviewer.md` | **GAP** | REQ-ECCA-001 |

### A.2 Commands (99)

| # | Item | Verdict | Evidence / reference |
|---|---|---|---|
| 1 | `aside.md` | **DECLINE** | a prompt convention with no state or check; nothing to enforce or measure |
| 2 | `astra-review.md` | **DECLINE** | sends code to another provider through an external CLI; multi-harness and cross-provider work is deferred (roadmap §9, D24) |
| 3 | `auto-update.md` | **DECLINE** | updates belong to `claude plugin update`; Emberdoor already records and repairs its install (`emberdoor repair`, M06) |
| 4 | `build-fix.md` | **GAP** | REQ-ECCA-002 |
| 5 | `checkpoint.md` | **GAP** | REQ-ECCA-012 |
| 6 | `code-review.md` | **GAP** | REQ-ECCA-003 |
| 7 | `cost-report.md` | **PLANNED** | M69 measured token accounting (`emberdoor usage ingest`, per session/agent/model) |
| 8 | `cpp-build.md` | **GAP** | REQ-ECCA-002 |
| 9 | `cpp-review.md` | **GAP** | REQ-ECCA-001 |
| 10 | `cpp-test.md` | **GAP** | REQ-ECCA-004 |
| 11 | `ecc-guide.md` | **GAP** | REQ-ECCA-008 |
| 12 | `epic-claim.md` | **GAP** | REQ-ECCA-013 |
| 13 | `epic-decompose.md` | **GAP** | REQ-ECCA-013 |
| 14 | `epic-publish.md` | **GAP** | REQ-ECCA-013 |
| 15 | `epic-review.md` | **GAP** | REQ-ECCA-013 |
| 16 | `epic-sync.md` | **GAP** | REQ-ECCA-013 |
| 17 | `epic-unblock.md` | **GAP** | REQ-ECCA-013 |
| 18 | `epic-validate.md` | **GAP** | REQ-ECCA-013 |
| 19 | `evolve.md` | **DECLINE** | auto-generating skills/agents from clustered "instincts" contradicts AUTHORING §0.7 and M09 (nothing reaches memory or assets without a curator); platform analysis covers the learning loop |
| 20 | `fastapi-review.md` | **EXISTS** | `plugins/emberdoor-dev/agents/fastapi-engineer.md` |
| 21 | `feature-dev.md` | **EXISTS** | `plugins/emberdoor-core/workflows/feature-delivery.js` + `emberdoor-feature-delivery` skill |
| 22 | `flutter-build.md` | **GAP** | REQ-ECCA-002 |
| 23 | `flutter-review.md` | **GAP** | REQ-ECCA-001 |
| 24 | `flutter-test.md` | **GAP** | REQ-ECCA-004 |
| 25 | `gan-build.md` | **GAP** | REQ-ECCA-011 |
| 26 | `gan-design.md` | **GAP** | REQ-ECCA-011 |
| 27 | `go-build.md` | **GAP** | REQ-ECCA-002 |
| 28 | `go-review.md` | **GAP** | REQ-ECCA-001 |
| 29 | `go-test.md` | **GAP** | REQ-ECCA-004 |
| 30 | `gradle-build.md` | **GAP** | REQ-ECCA-002 |
| 31 | `harness-audit.md` | **EXISTS** | `plugins/emberdoor-core/skills/audit-agent-surface/SKILL.md` + `emberdoor doctor` (integrity, coexistence, MCP health) |
| 32 | `hookify-configure.md` | **GAP** | REQ-ECCA-007 |
| 33 | `hookify-help.md` | **DECLINE** | help text; the bilingual site documents the rule catalogue |
| 34 | `hookify-list.md` | **GAP** | REQ-ECCA-007 |
| 35 | `hookify.md` | **GAP** | REQ-ECCA-007 |
| 36 | `instinct-export.md` | **DECLINE** | Emberdoor memory is committed project state; sharing is `git`, not an export format |
| 37 | `instinct-import.md` | **DECLINE** | importing confidence-scored behaviours from a URL is an unreviewed instruction channel; memory enters only through `memory-curator` |
| 38 | `instinct-status.md` | **EXISTS** | `emberdoor memory candidates` and the memory index (`plugins/emberdoor-core/skills/memory/SKILL.md`) |
| 39 | `issue-review.md` | **EXISTS** | `plugins/emberdoor-oss/agents/issue-triager.md` (reproducibility, duplicates, finding.v1) |
| 40 | `jira.md` | **EXISTS** | `plugins/emberdoor-pmo/agents/tracker-operator.md` + `jira-setup` skill |
| 41 | `kotlin-build.md` | **GAP** | REQ-ECCA-002 |
| 42 | `kotlin-review.md` | **PLANNED** | M49 (Kotlin guidance and build checks) |
| 43 | `kotlin-test.md` | **GAP** | REQ-ECCA-004 |
| 44 | `learn-eval.md` | **EXISTS** | `plugins/emberdoor-core/lib/corrections.mjs` (M09, exit criteria met) + `memory-curator` review before any fact is written |
| 45 | `learn.md` | **EXISTS** | `plugins/emberdoor-core/lib/corrections.mjs` (M09) + `plugins/emberdoor-core/agents/memory-curator.md` |
| 46 | `loop-start.md` | **GAP** | REQ-ECCA-011 |
| 47 | `loop-status.md` | **GAP** | REQ-ECCA-011 |
| 48 | `marketing-campaign.md` | **EXISTS** | `plugins/emberdoor-growth/skills/plan-launch/SKILL.md` + `position-project` (plan with numeric success thresholds); copy production deliberately excluded |
| 49 | `model-route.md` | **EXISTS** | AUTHORING.md §2 routing table + `emberdoor models audit` (`lib/model-routing.mjs`, `data/agent-classes.json`) |
| 50 | `multi-backend.md` | **DECLINE** | requires the external ccg-workflow runtime and other providers; deferred (§9, D24) |
| 51 | `multi-execute.md` | **DECLINE** | as `multi-backend` |
| 52 | `multi-frontend.md` | **DECLINE** | as `multi-backend` |
| 53 | `multi-plan.md` | **DECLINE** | as `multi-backend` |
| 54 | `multi-workflow.md` | **DECLINE** | as `multi-backend` |
| 55 | `orch-add-feature.md` | **GAP** | REQ-ECCA-004 |
| 56 | `orch-build-mvp.md` | **GAP** | REQ-ECCA-004 |
| 57 | `orch-change-feature.md` | **GAP** | REQ-ECCA-004 |
| 58 | `orch-fix-defect.md` | **GAP** | REQ-ECCA-004 |
| 59 | `orch-refine-code.md` | **GAP** | REQ-ECCA-004 |
| 60 | `orch-review.md` | **GAP** | REQ-ECCA-003 |
| 61 | `plan-canvas.md` | **DECLINE** | a browser annotation canvas adds a local server surface for a review the terminal already supports; M66 is the only planned UI and is a viewer |
| 62 | `plan-prd.md` | **EXISTS** | `plugins/emberdoor-pmo/skills/write-requirements/SKILL.md` (stricter: blocked words, Given/When/Then) |
| 63 | `plan.md` | **GAP** | REQ-ECCA-004 |
| 64 | `pm2.md` | **DECLINE** | one process manager's scaffolding; runtime packaging is `containerise`/`deploy-strategy` |
| 65 | `pr.md` | **GAP** | REQ-ECCA-004 (finish stage: PR from a verified branch) |
| 66 | `project-init.md` | **GAP** | REQ-ECCA-005 |
| 67 | `projects.md` | **DECLINE** | cross-project instinct statistics; Emberdoor state is per project by design |
| 68 | `promote.md` | **DECLINE** | project → global promotion of learned behaviour; Emberdoor keeps memory project-scoped and curated |
| 69 | `prp-commit.md` | **GAP** | REQ-ECCA-004 (finish stage; commit only after verification) |
| 70 | `prp-implement.md` | **GAP** | REQ-ECCA-004 |
| 71 | `prp-plan.md` | **GAP** | REQ-ECCA-004 |
| 72 | `prp-pr.md` | **DECLINE** | declared alias of `/pr`; duplicate |
| 73 | `prp-prd.md` | **EXISTS** | `plugins/emberdoor-pmo/skills/write-requirements/SKILL.md` |
| 74 | `prune.md` | **EXISTS** | `emberdoor memory prune` (expired, superseded, malformed, over-budget facts) |
| 75 | `python-review.md` | **EXISTS** | `plugins/emberdoor-dev/agents/python-engineer.md` |
| 76 | `quality-gate.md` | **GAP** | REQ-ECCA-007 (per-file formatter/lint check through the M11 runner) |
| 77 | `react-build.md` | **GAP** | REQ-ECCA-002 |
| 78 | `react-review.md` | **PLANNED** | M45 (React/Next agent) |
| 79 | `react-test.md` | **GAP** | REQ-ECCA-004 |
| 80 | `refactor-clean.md` | **GAP** | REQ-ECCA-004 |
| 81 | `resume-session.md` | **EXISTS** | `plugins/emberdoor-core/skills/handoff/SKILL.md` + `precompact-persist.mjs` |
| 82 | `review-pr.md` | **GAP** | REQ-ECCA-003 |
| 83 | `rust-build.md` | **GAP** | REQ-ECCA-002 |
| 84 | `rust-review.md` | **GAP** | REQ-ECCA-001 |
| 85 | `rust-test.md` | **GAP** | REQ-ECCA-004 |
| 86 | `santa-loop.md` | **GAP** | REQ-ECCA-003 (independent second reviewer, blind context, convergence bound) |
| 87 | `save-session.md` | **EXISTS** | `plugins/emberdoor-core/skills/handoff/SKILL.md` |
| 88 | `security-scan.md` | **EXISTS** | `plugins/emberdoor-core/skills/audit-agent-surface/SKILL.md` (permissions, hooks, MCP, plugins, credentials) |
| 89 | `sessions.md` | **DECLINE** | session alias management is harness platform territory (companion platform analysis) |
| 90 | `setup-pm.md` | **GAP** | REQ-ECCA-005 (package manager detected from lockfiles, not configured by hand) |
| 91 | `skill-create.md` | **DECLINE** | skills generated from git history fail AUTHORING §5 (concrete, measurable, when-not-to-use); skill authoring discipline is in the superpowers analysis |
| 92 | `skill-health.md` | **EXISTS** | `plugins/emberdoor-business/skills/audit-agent-fleet/SKILL.md` (measured fleet drift with sample sizes); per-agent consumption is M69 |
| 93 | `skill-host-compat.md` | **DECLINE** | multi-harness lint; deferred (§9, D24). Claude Code compatibility is `validate-assets` + `claude plugin validate --strict` |
| 94 | `test-coverage.md` | **EXISTS** | `plugins/emberdoor-quality/agents/test-strategist.md` (coverage as a diagnostic, deliberately not a target) |
| 95 | `token-card.md` | **DECLINE** | a vanity stat card committed to the repository; M69/M88 measure the same data without repository noise |
| 96 | `ui-canvas.md` | **DECLINE** | as `plan-canvas` |
| 97 | `update-codemaps.md` | **GAP** | REQ-ECCA-015 |
| 98 | `update-docs.md` | **EXISTS** | `plugins/emberdoor-research/skills/api-reference/SKILL.md` (reference generated from source of truth, CI-gated) |
| 99 | `vue-review.md` | **GAP** | REQ-ECCA-001 |

### A.3 Rules (122)

| # | Item | Verdict | Evidence / reference |
|---|---|---|---|
| 1 | `angular/coding-style.md` | **EXISTS** | `plugins/emberdoor-dev/agents/angular-engineer.md` + `angular-component` skill |
| 2 | `angular/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 3 | `angular/patterns.md` | **EXISTS** | `plugins/emberdoor-dev/agents/angular-engineer.md` + `angular-component` skill |
| 4 | `angular/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 5 | `angular/testing.md` | **EXISTS** | `plugins/emberdoor-dev/agents/angular-engineer.md` + `angular-component` skill |
| 6 | `arkts/coding-style.md` | **DECLINE** | no demand evidence; also its `**/*.ts` glob collides with every TypeScript project (§6) |
| 7 | `arkts/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 8 | `arkts/patterns.md` | **DECLINE** | no demand evidence; also its `**/*.ts` glob collides with every TypeScript project (§6) |
| 9 | `arkts/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 10 | `arkts/testing.md` | **DECLINE** | no demand evidence; also its `**/*.ts` glob collides with every TypeScript project (§6) |
| 11 | `common/agents.md` | **GAP** | REQ-ECCA-010 (delegation completion contract enforced, not advised) |
| 12 | `common/code-review.md` | **GAP** | REQ-ECCA-003 |
| 13 | `common/coding-style.md` | **GAP** | REQ-ECCA-007 (file/function/nesting ceilings are mechanisable) |
| 14 | `common/development-workflow.md` | **GAP** | REQ-ECCA-004 |
| 15 | `common/git-workflow.md` | **GAP** | REQ-ECCA-007 (commit format is mechanisable) |
| 16 | `common/hooks.md` | **EXISTS** | AUTHORING.md §1.5 (34 events verified against the 2.1.332 binary; ECC's file misdescribes `Stop`) |
| 17 | `common/patterns.md` | **DECLINE** | generic patterns (repository, response envelope) that apply to any project unchanged — AUTHORING §0.7 "no generic filler" |
| 18 | `common/performance.md` | **EXISTS** | AUTHORING.md §2 model routing + `emberdoor models audit` + `token-budget` skill |
| 19 | `common/security.md` | **EXISTS** | `plugins/emberdoor-core/hooks/guard-write.mjs` (secret deny) + `guard-bash.mjs` + `security-review` skill |
| 20 | `common/testing.md` | **EXISTS** | `plugins/emberdoor-core/hooks/stop-verify.mjs` (no completion claim without a run) + `test-strategist` |
| 21 | `cpp/coding-style.md` | **GAP** | REQ-ECCA-006 |
| 22 | `cpp/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 23 | `cpp/patterns.md` | **GAP** | REQ-ECCA-006 |
| 24 | `cpp/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 25 | `cpp/testing.md` | **GAP** | REQ-ECCA-006 |
| 26 | `csharp/coding-style.md` | **GAP** | REQ-ECCA-006 (M48 is build checks only) |
| 27 | `csharp/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 28 | `csharp/patterns.md` | **GAP** | REQ-ECCA-006 (M48 is build checks only) |
| 29 | `csharp/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 30 | `csharp/testing.md` | **GAP** | REQ-ECCA-006 (M48 is build checks only) |
| 31 | `dart/coding-style.md` | **GAP** | REQ-ECCA-006 (M53 is pubspec checks only) |
| 32 | `dart/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 33 | `dart/patterns.md` | **GAP** | REQ-ECCA-006 (M53 is pubspec checks only) |
| 34 | `dart/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 35 | `dart/testing.md` | **GAP** | REQ-ECCA-006 (M53 is pubspec checks only) |
| 36 | `fsharp/coding-style.md` | **GAP** | REQ-ECCA-006 |
| 37 | `fsharp/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 38 | `fsharp/patterns.md` | **GAP** | REQ-ECCA-006 |
| 39 | `fsharp/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 40 | `fsharp/testing.md` | **GAP** | REQ-ECCA-006 |
| 41 | `golang/coding-style.md` | **GAP** | REQ-ECCA-006 (M47 is `go.mod`/govulncheck only) |
| 42 | `golang/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 43 | `golang/patterns.md` | **GAP** | REQ-ECCA-006 (M47 is `go.mod`/govulncheck only) |
| 44 | `golang/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 45 | `golang/testing.md` | **GAP** | REQ-ECCA-006 (M47 is `go.mod`/govulncheck only) |
| 46 | `java/coding-style.md` | **EXISTS** | `plugins/emberdoor-dev/agents/spring-engineer.md` (Spring conventions); M49 extends beyond Spring |
| 47 | `java/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 48 | `java/patterns.md` | **EXISTS** | `plugins/emberdoor-dev/agents/spring-engineer.md` (Spring conventions); M49 extends beyond Spring |
| 49 | `java/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 50 | `java/testing.md` | **EXISTS** | `plugins/emberdoor-dev/agents/spring-engineer.md` (Spring conventions); M49 extends beyond Spring |
| 51 | `kotlin/coding-style.md` | **PLANNED** | M49 (Kotlin guidance) |
| 52 | `kotlin/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 53 | `kotlin/patterns.md` | **PLANNED** | M49 (Kotlin guidance) |
| 54 | `kotlin/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 55 | `kotlin/testing.md` | **PLANNED** | M49 (Kotlin guidance) |
| 56 | `nuxt/coding-style.md` | **GAP** | REQ-ECCA-006 |
| 57 | `nuxt/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 58 | `nuxt/patterns.md` | **GAP** | REQ-ECCA-006 |
| 59 | `nuxt/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 60 | `nuxt/testing.md` | **GAP** | REQ-ECCA-006 |
| 61 | `perl/coding-style.md` | **DECLINE** | no demand evidence in Emberdoor research; pack format allows a third-party pack |
| 62 | `perl/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 63 | `perl/patterns.md` | **DECLINE** | no demand evidence in Emberdoor research; pack format allows a third-party pack |
| 64 | `perl/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 65 | `perl/testing.md` | **DECLINE** | no demand evidence in Emberdoor research; pack format allows a third-party pack |
| 66 | `php/coding-style.md` | **GAP** | REQ-ECCA-006 |
| 67 | `php/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 68 | `php/patterns.md` | **GAP** | REQ-ECCA-006 |
| 69 | `php/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 70 | `php/testing.md` | **GAP** | REQ-ECCA-006 |
| 71 | `python/coding-style.md` | **EXISTS** | `plugins/emberdoor-dev/agents/python-engineer.md` + `python-service` skill |
| 72 | `python/fastapi.md` | **EXISTS** | `plugins/emberdoor-dev/agents/fastapi-engineer.md` |
| 73 | `python/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 74 | `python/patterns.md` | **EXISTS** | `plugins/emberdoor-dev/agents/python-engineer.md` + `python-service` skill |
| 75 | `python/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 76 | `python/testing.md` | **EXISTS** | `plugins/emberdoor-dev/agents/python-engineer.md` + `python-service` skill |
| 77 | `react-native/accessibility.md` | **EXISTS** | `plugins/emberdoor-dev/agents/accessibility-engineer.md` |
| 78 | `react-native/coding-style.md` | **GAP** | REQ-ECCA-006 (M53 covers RN New Architecture opt-out only) |
| 79 | `react-native/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 80 | `react-native/patterns.md` | **GAP** | REQ-ECCA-006 (M53 covers RN New Architecture opt-out only) |
| 81 | `react-native/performance.md` | **GAP** | REQ-ECCA-006 (`frontend-performance-engineer` is web/Angular-scoped) |
| 82 | `react-native/production-readiness.md` | **PLANNED** | M54 Store release (kill switch and hotfix lane instead of rollback); over-the-air update policy is not in M54 and is noted in §6 F11 |
| 83 | `react-native/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 84 | `react-native/testing.md` | **GAP** | REQ-ECCA-006 (M53 covers RN New Architecture opt-out only) |
| 85 | `react/coding-style.md` | **PLANNED** | M45 (React/Next agent and CW checks) |
| 86 | `react/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 87 | `react/patterns.md` | **PLANNED** | M45 (React/Next agent and CW checks) |
| 88 | `react/security.md` | **PLANNED** | M45 (CW1–CW11, CW19–CW22: Next.js authorization and secret-leak checks) |
| 89 | `react/testing.md` | **PLANNED** | M45 (React/Next agent and CW checks) |
| 90 | `README.md` | **GAP** | REQ-ECCA-006 (installable, collision-checked rule packs; the README drifted from 12 to 21 directories) |
| 91 | `ruby/coding-style.md` | **GAP** | REQ-ECCA-006 |
| 92 | `ruby/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 93 | `ruby/patterns.md` | **GAP** | REQ-ECCA-006 |
| 94 | `ruby/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 95 | `ruby/testing.md` | **GAP** | REQ-ECCA-006 |
| 96 | `rust/coding-style.md` | **GAP** | REQ-ECCA-006 |
| 97 | `rust/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 98 | `rust/patterns.md` | **GAP** | REQ-ECCA-006 |
| 99 | `rust/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 100 | `rust/testing.md` | **GAP** | REQ-ECCA-006 |
| 101 | `swift/coding-style.md` | **GAP** | REQ-ECCA-006 |
| 102 | `swift/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 103 | `swift/patterns.md` | **GAP** | REQ-ECCA-006 |
| 104 | `swift/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 105 | `swift/testing.md` | **GAP** | REQ-ECCA-006 |
| 106 | `typescript/coding-style.md` | **PLANNED** | M46 (`tsconfig` `strict` with `extends` resolution, C1–C7) |
| 107 | `typescript/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 108 | `typescript/patterns.md` | **GAP** | REQ-ECCA-006 |
| 109 | `typescript/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 110 | `typescript/testing.md` | **GAP** | REQ-ECCA-006 |
| 111 | `vue/coding-style.md` | **GAP** | REQ-ECCA-006 |
| 112 | `vue/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 113 | `vue/patterns.md` | **GAP** | REQ-ECCA-006 |
| 114 | `vue/security.md` | **EXISTS** | `plugins/emberdoor-dev/agents/appsec-reviewer.md` + `security-review`, `secret-hygiene`, `harden-headers` skills (language-agnostic ASVS review) |
| 115 | `vue/testing.md` | **GAP** | REQ-ECCA-006 |
| 116 | `web/coding-style.md` | **GAP** | REQ-ECCA-006 |
| 117 | `web/design-quality.md` | **EXISTS** | `plugins/emberdoor-dev/agents/ux-architect.md` + `design-tokens` skill |
| 118 | `web/hooks.md` | **GAP** | REQ-ECCA-007 (stack-aware post-edit check; the ECC file only tells the user to configure a hook) |
| 119 | `web/patterns.md` | **GAP** | REQ-ECCA-006 |
| 120 | `web/performance.md` | **EXISTS** | `plugins/emberdoor-dev/agents/frontend-performance-engineer.md` + `perf-budget` skill |
| 121 | `web/security.md` | **EXISTS** | `plugins/emberdoor-dev/skills/harden-headers/SKILL.md` (CSP, HSTS, cookies) |
| 122 | `web/testing.md` | **EXISTS** | `plugins/emberdoor-quality/agents/e2e-engineer.md` + `audit-accessibility` |

