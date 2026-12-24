# ECC platform machinery — parity requirements for Emberdoor

> Status: research deliverable. Every requirement is **proposed, not decided**: Track V gates the
> ordering (decision D24). Author: `requirements-analyst` (emberdoor-pmo). Date: 2026-12-08.
> Requirement prefix: `REQ-ECCP`.

## 1. Header

| Field | Value |
|---|---|
| Source | Everything Claude Code ("ECC"), npm package `ecc-universal` |
| Version | 2.2.3 (`package.json`), read 2026-12-08 |
| Commit | `4adeee6` (merge of PR #4052), from `git log --oneline -1` in the local clone |
| Licence | MIT (`LICENSE` in the clone, checked 2026-12-08). No source text is reproduced here |
| Local path read | `~/.claude/plugins/marketplaces/ecc` |
| Scope of this file | platform machinery: hooks, memory and continuous learning, installer and profiles, dashboard and control pane, multi-harness adapters, `ecc2/` (Rust), `src/llm/`, token and context controls, evals, tests and CI |
| Out of scope (other agents) | the ECC agent, command, rule and skill catalogues (`ecc-*.tsv`); the security guide and the AgentShield scanner. The security guide was read only for cross-reference |
| Rule on copying | behaviour is described in Emberdoor's own words; only identifiers (hook ids, file names, env var names) are quoted |
| Method | four read-only fact-finding passes over ECC (memory and learning; dashboards and `ecc2`; installer, harnesses and `src/llm`; hooks, GateGuard, context, evals, coordination, tests), each citing file paths, plus a direct read of the hook graph and a scripted classification of every file under `scripts/`. Emberdoor was read from this worktree (branch `research/parity-ecc-platform`, based on `phase1/integration`) |

### 1.1 Counts (taken by command)

| Inventory | Items | How counted |
|---|---|---|
| Hook graph entries in `hooks/hooks.json` | 28 entries on 8 events | `node` over `hooks.json` and `hooks.metadata.json` |
| Hook units including dispatcher sub-hooks | 50 (28 entries + 6 pre-Bash + 4 post-Bash + 8 sync PostToolUse + 4 async PostToolUse sub-hooks, of which `post:skill:track` appears twice on two events) | `grep "id: '"` over `bash-hook-dispatcher.js` and `posttooluse-dispatcher.js` |
| Unregistered hook scripts and per-harness hook files | 3 + 4 | `find scripts/hooks`, `find hooks` |
| Files under `scripts/` | **416**, every one assigned to exactly one group | `find scripts -type f \| wc -l`; classifier `classify.mjs` (scratch) reports 416 assigned, 0 unassigned |
| Script inventory rows (groups and sub-groups) | 31 | `rows.mjs` (scratch), totals 416 |
| Other components (`ecc2`, `src/llm`, schemas, manifests, MCP configs, integrations, tests, root files, memory-persistence) | 22 rows | `find` per directory |
| **Inventory rows with a verdict** | **57 hook rows + 31 script rows + 22 component rows = 110** | Appendix A |
| Requirements written | 36 (`REQ-ECCP-001` … `036`) | §4 |

Verdict totals over the 110 rows: **EXISTS 25 · PLANNED 1 · GAP 52 · DECLINE 32** (tallied by
`grep` over Appendix A; per section, EXISTS/PLANNED/GAP/DECLINE: hooks 12/0/28/17, scripts 8/0/16/7, components 5/1/8/8).

## 2. How the source works

### 2.1 Architecture in one paragraph

ECC is a content catalogue (agents, commands, rules, skills — not covered here) sitting on a large
Node.js platform layer: a hook runtime registered through a Claude Code plugin `hooks.json`; an
installer that writes ECC content into 19 harness targets and records every operation in an
install-state file; a set of local diagnostics (`doctor`, `repair`, `harness-audit`,
`config-health`, `skills-health`); four separate memory mechanisms; three local web surfaces
(capabilities dashboard, control pane, plan/UI canvas) plus a Tk desktop window and a terminal
statusline; an experimental context-profile system that chooses which skills are exposed; an eval
capsule library; and worktree/tmux/GitHub coordination scripts. Beside it sit a Rust alpha control
plane (`ecc2/`) and a standalone Python provider library (`src/llm/`) that nothing else imports.
All of it is driven from one CLI, `scripts/ecc.js`, with 25 subcommands, one of them an alias (`setup`, `install`,
`plan`, `catalog`, `consult`, `profile`, `control-pane`, `memory`, `doctor`, `repair`,
`auto-update`, `status`, `sessions`, `work-items`, `session-inspect`, `loop-status`, `uninstall`
and others).

### 2.2 The hook runtime

**Events used** (28 entries): `PreToolUse` 10, `Stop` 8, `UserPromptSubmit` 2, `SessionStart` 2,
`PostToolUse` 2 (two dispatchers), `PostToolUseFailure` 2, `PreCompact` 1, `SessionEnd` 1.
ECC does **not** use `SubagentStart`, `SubagentStop`, `PreSkillShellCommand` or `PostModelSwitch`,
all four of which Emberdoor uses.

**Activation and switches.** Every entry is a one-line Node bootstrap that resolves the plugin
root and calls either a dispatcher or `run-with-flags.js <id> <script> <profiles>`. A hook runs only
if (1) hooks are enabled (`ECC_HOOKS_ENABLED`, falling back to the plugin option and then a
`setup.json`), (2) its id is not in `ECC_DISABLED_HOOKS`, and (3) the current profile
(`ECC_HOOK_PROFILE` = `minimal` | `standard` | `strict`, default `standard`) is in the hook's
allowed list (default `standard,strict`). Eight entries run in every profile, sixteen in
`standard`/`strict`; inside the Bash dispatcher three reminders run only in `strict`.

**Stable ids without breaking the loader.** Claude Code rejects unknown keys in `hooks.json`, so
ids and descriptions live in a sidecar (`hooks.metadata.json`) aligned by event and position, each
with a 12-hex fingerprint of the matcher and commands. CI fails when the two drift apart or when a
fingerprint appears at a different position (reordering). Emberdoor solves the same problem with
`hooks/integrity.json` (sha256 per hook script and per `hooks.json` entry, M07).

**Consolidation.** Six Bash checks run in one process (`pre:bash:dispatcher`), and eight
synchronous plus four asynchronous `PostToolUse` checks run in two processes, each preserving
per-hook switches — a deliberate latency measure.

**Input bounds.** stdin is capped at 1 MiB (`ECC_HOOK_INPUT_MAX_BYTES` can only lower it) and has
an idle deadline (3000 ms default) so a caller that never closes stdin cannot hang a hook. A
streaming scanner recovers the tool name from a truncated payload. Truncated input is a block for
the Bash dispatcher, GateGuard, config protection and MCP health; everything else fails open. A
watchdog kills orphaned hooks (parent death polled every 2 s, 330 s hard deadline).

**Three ways to block**: exit 2; a `PreToolUse` deny decision; a `Stop`/`PostToolUse` block
decision. Denial text names the bypass environment variables only when the user opts in
(`ECC_SHOW_RECOVERY_HINTS`).

**Enforced vs advisory** (full per-hook table in Appendix A.1):

| Class | Hooks |
|---|---|
| Blocking | `block-no-verify` (all profiles; also `core.hooksPath` overrides and command-supplied git aliases), GateGuard on Edit/Write/NotebookEdit and on Bash/PowerShell, config protection (existing linter/formatter configs), MCP health (unhealthy server during back-off), commit quality (strict only), Hookify rules with `action: block`, plan-canvas pending feedback (blocks Stop), session-evaluation nudge (opt-in, once per session) |
| Advisory (adds context or stderr) | tmux and push reminders, doc-file warning, suggest-compact, context monitor, context gate (inert unless `ECC_CONTEXT_GATE_MODE=enforce`), design-quality check, console-log warnings, PR-created note, Hookify `warn` rules |
| Mutating | `auto-tmux-dev` rewrites dev-server commands into a detached tmux session; `stop:format-typecheck` runs Biome/Prettier over files edited in the turn; `post:quality-gate` can fix with `ECC_QUALITY_GATE_FIX` |
| Record-only | observation capture, activity tracker, metrics bridge, command logs, cost tracker, skill-run tracker, session files, governance capture (stderr only, opt-in), session-end marker |

**GateGuard** (the fact-forcing gate). It denies the **first** edit of each file and the first
destructive shell command, and asks for concrete facts chosen by the target's class (importers and
public API for code, loader and behaviour change for instruction files, reader and effect for
config, the quoted user instruction always). The agent answers by doing the investigation; a
completed search in the same turn that names the file, a comment- or whitespace-only edit, or a
sibling of a new file already gated then passes. Sensitive targets (secrets, auth, payments,
migrations, CI) are always gated. State lives per session; metrics are opt-in and carry only codes.
ECC ships an evaluation corpus (21 fixture files), a replay evaluator reporting denials, redundant
denials and must-deny bypasses with SARIF output, and a latency harness with bootstrap intervals.
Its own published comparison (measured on a branch, synthetic corpus) and an effectiveness trial
(25/48 vs 18/48 tasks, p = 0.21, about 37% more turns and 40% more cost) are honest about their
limits. **No false-block rate on benign work is published.** Emberdoor's nearest equivalent is the
read-before-write gate (M08), which escalates instead of denying and asks nothing.

**Hookify** (user rules as data). Untracked `.claude/hookify.*.local.md` files declare an event
(`bash`, `file`, `prompt`, `stop`, `all`), a regex or AND-combined conditions, and `warn` or
`block`. Files tracked by git are ignored unless `ECC_HOOKIFY_ALLOW_TRACKED=1`, because opening a
repository must not activate repository-authored instructions; even then the messages are labelled
untrusted. Symlinked, oversized, malformed or catastrophic-regex rules are skipped with a
diagnostic; each regex has a 25 ms timeout (a timeout on a block rule fails closed); the whole
evaluation has a 1 s budget; Stop rules respect `stop_hook_active` to avoid loops.

**Other harness hook files.** Codex and Qoder get one `SessionStart` bootstrap each; Antigravity
gets one pre-tool guard (config protection) that denies when no trusted runtime can be bound;
Hermes/OpenClaw get two Python hooks.

### 2.3 Token and context controls

- **suggest-compact** fires after 50 tool calls then every 25, and on a token signal (160k on a 200k
  window, 250k on a 1M window, repeating every 60k); silent while the context gate is active.
- **Context monitor** injects one note per tier: ≤ 35% and ≤ 25% context remaining (read from the
  statusline's observation, ignored if older than 60 s), cost above $5/$10/$50 (from a hard-coded
  rate table multiplied by transcript usage), more than 20 files modified, and five identical calls
  in a row (loop warning).
- **Context gate**, opt-in: at ≥ 90% it orders a clean stopping point, a checkpoint file and a resume
  command; at ≥ 96% an immediate checkpoint. Prompt guidance only; never blocks a tool.
- **SessionStart cap**: 8000 characters by default, `0` or `off` disables injection.
- **Context profiles** (`lean@1`, `full@1`) decide which skills are loaded up front and which are
  "routed" through a local retrieval index (BM25F-style fields fused with hashed character n-grams,
  no model, no network). The lean profile enforces an 8,000-token budget at build time. CI holds the
  router to top-3 ≥ 0.88, top-1 ≥ 0.80 and zero wrong loads on a prompt corpus. Token figures are
  bytes ÷ 4 over discovery metadata only, and the design document states that real usage is
  unobserved.
- **Statusline** (Claude Code `statusLine` command): model, current task, cost, tokens, elapsed
  time and a coloured context bar; an extended mode adds rate-limit and cache-hit figures and the
  hook profile with its disabled-hook count.

### 2.4 Observability surfaces (dashboard, control pane, canvases, `ecc2`)

| Surface | Shows | Source | Serving and safety | Actions |
|---|---|---|---|---|
| `dashboard-web.js` | capability catalogue tabs (agents, skills, commands, rules, MCPs with env values masked, hooks) and an Activity tab (last 200 tool calls with input summary and session prefix) | repository files; last 256 KB of `~/.claude/metrics/tool-usage.jsonl` | port 3456, loopback-only bind enforced, Host allowlist and Origin check, no token, no CSP | read-only; Activity polls every 3 s |
| `ecc_dashboard.py` | the same catalogue in a Tk window | repository files | no network | opens files and a terminal |
| `control-pane.js` | sessions (state, harness, worktree branch, updated), totals (sessions, running, unread, tokens), work items (ready/running/blocked/done, owner kind, "need owner"), knowledge search, connectors; an "agent airspace" proximity canvas; a control-plane projection with events and lanes | `ecc2.db` and `state.db` (two SQLite files); `git diff` per worktree for proximity | port 8765, loopback by default but `--host` is not checked for loopback; Host/Origin guard; no token; no CSP | **mutating by default**: runs `cargo run -- graph …`, claims and moves work items (`--read-only` turns it off) |
| `plan-canvas.js` / `ui-canvas.js` | plan or HTML mockup review with annotations, verdicts and agent presence (thinking, typing, waiting); editable mockups | JSON in `~/.claude/plan-canvas/` | port 4517, loopback; strict CSP on the app page; sandboxed artifacts; **loads Mermaid from a public CDN**; idle exit after 30 min | human feedback is delivered to the agent; a Stop hook blocks the agent's stop to hand it queued feedback |
| statusline | see §2.3 | statusline input, a per-session bridge file | terminal | none |
| `ecc2` (Rust alpha, binary `ecc-tui`) | terminal panes: sessions, output, metrics, a board with lanes (Inbox, In progress, Review, Blocked, Done, Stopped) and status details (queued, scoping, actively editing, awaiting review, needs heartbeat, blocked by failure), timeline, context graph, worktree diff, conflict protocol | `ecc2.db` (21 tables) | a `remote serve` endpoint on 127.0.0.1 with a bearer token — the only token-protected surface | starts, stops, resumes, delegates sessions; merges worktrees; risk-scores tool calls into allow/review/confirm/block; desktop and webhook alerts with quiet hours; budget defaults of $10 and 500k tokens with alerts at 50/75/90% |

"Per agent" in ECC means per ECC session: hook data is keyed by Claude session id and never broken
down per subagent. **Agent proximity** models collision risk between parallel agents from three
signals (same lines edited, import relationships, folder closeness) and sends advisory or
steer/hold messages above 0.35 and 0.70; its "shadow trail" audit log is not wired into anything.

### 2.5 Evals, coordination, tests and CI

- **Eval harness library**: an append-only, sha256-linked journal ("capsule") with five lineages,
  verification that names the exact tampered entry, byte-stable projections, offline receipts with
  a detached-signature interface, content-addressed replay fixtures (a missing fixture is an error;
  high side-effect classes are refused in replay), side-effect classes SE0–SE4 with a default-deny
  payload allowlist and secret canaries. **Live gate execution is disabled**: it always throws
  "isolation required" because no OS containment exists — an honest refusal. `gan-harness.sh` is a
  planner → generator → evaluator loop through `claude -p` (up to 15 iterations, pass at a weighted
  score ≥ 7.0). There is no `evals/` dataset directory.
- **Coordination**: plan-driven worktree + tmux orchestration (dry-run by default, rollback on
  failure); a worktree lifecycle classifier (dirty, predicted conflict via `git merge-tree`,
  merge-ready, merged, stale after 7 days) whose cleanup never removes dirty or unmerged work;
  GitHub issue claiming/decomposition with state in a marked JSON block; SQLite work items; a Codex
  worker runner; a release approval gate over decision registers.
- **Tests**: 646 files under `tests/` (576 test files by name pattern: 542 `*.test.js`, 34 `test_*.py`) run by a custom runner
  that executes each file in its own process, checks every planned file ran and counts match, and
  writes a JSON report. CI runs on Ubuntu, Windows and macOS with npm, pnpm, yarn and bun lanes,
  coverage at 80% (c8 and pytest-cov), packed-install lifecycle tests on all three OSes, and 27
  `scripts/ci/` validators (hooks schema keys, invisible/bidi Unicode, no personal absolute paths,
  workflow security, supply-chain IOC scan, issue and PR burst guards, and asset validators).

### 2.6 Memory, sessions and continuous learning

ECC has **four separate memory mechanisms** that do not share storage, schema or retrieval. That is
the single most important architectural fact for Emberdoor, which has one.

| Mechanism | Storage | Written by | Read by | Enforced or trusted |
|---|---|---|---|---|
| **Observations** (continuous-learning v2) | `~/.local/share/ecc-homunculus/projects/<id>/observations.jsonl` (XDG-aware; overridable) | async `PreToolUse` and `PostToolUse` capture under `standard`/`strict`; every tool call's input (pre) or output (post), each cut to 5000 characters | the background observer | regex secret scrubbing ("defence in depth, not a guarantee"); 10 MB rotation; 30-day deletion of archives |
| **Instincts** | Markdown/YAML files under `projects/<id>/instincts/personal/`, `inherited/`, and a global `personal/` | a background `claude --print` loop (Haiku by default) that reads the last 500 observation lines and writes instinct files itself; **off by default** | `SessionStart` injects up to 6 instincts with confidence ≥ 0.7, ranked by confidence + project-scope + stack-match boosts | confidence is whatever the model writes; the documented reinforcement and decay rules exist only in prose, no code changes confidence |
| **Session files** | `~/.claude/session-data/YYYY-MM-DD-<id>-session.tmp` | `Stop` (async): a mechanical summary — last 10 user messages (200 chars each), up to 20 tools, up to 30 edited files; an LLM summary (Haiku via `claude -p`) when context is below 20% or every 50 messages; `PreCompact` rewrites the summary block | `SessionStart` on `startup`: the matching prior summary for the same worktree or repo from the last 7 days, wrapped as "historical reference only", total injection capped at 8000 characters | no secret redaction was found for session files; retention 30 days |
| **Memory vault** | one Markdown file per memory (`ecc.memory.v1`) under `<repo>/.ecc/memory/{project,team}/` and `~/.ecc/memory/` | explicit CLI (`ecc memory save`) or MCP tool `memory_save`; create-only, secret-pattern refusal | explicit CLI or MCP `memory_search`/`memory_read`; lexical scoring; nothing injects vault memories automatically | trust field has one value, `unreviewed`; MCP server opt-in; user scope behind a flag |

**Instinct lifecycle as implemented** (as opposed to as documented):

1. Capture → observations (needs `bash` and Python; skipped in subagent sessions and non-interactive
   entrypoints; a `disabled` file or `ECC_SKIP_OBSERVE=1` turns it off).
2. Analysis → the observer loop, gated by a 5-minute interval, at least 20 observations, a 60-second
   cooldown, a 120-second timeout, active hours 08:00–23:00, a 30-minute idle exit and a per-project
   300-second throttle. On native Windows it is skipped unless explicitly allowed.
3. Confidence → the prompt asks for 0.5 / 0.7 / 0.85 by sighting count (3–5, 6–10, 11+). Nothing in
   code reinforces, contradicts or decays a value afterwards.
4. Promotion → the same instinct id in ≥ 2 projects with average confidence ≥ 0.8 is promoted to the
   global store after a `[y/N]` prompt (or `--force`).
5. Export/import → multi-document YAML; import rejects non-https URLs, private or loopback addresses,
   files over 2 MB and system paths, keeps the highest-confidence copy per id, replaces an existing
   instinct only on strictly higher confidence, and lands files in `inherited/`. **There is no
   signature, author or trust check, and bodies are imported verbatim.**
6. Evolution → `/evolve` clusters instincts by trigger-keyword overlap (≥ 0.5 of the smaller set and
   ≥ 2 shared keywords). Clusters of ≥ 2 become skill candidates, `workflow` instincts with
   confidence ≥ 0.7 become command candidates, clusters of ≥ 3 with mean confidence ≥ 0.75 become
   agent candidates. With `--generate` it writes them **without an approval step** into an
   `evolved/` directory (not into `~/.claude`, so nothing activates automatically).
7. Prune → deletes files older than 30 days from `pending/` directories that nothing writes to.

**Skill health.** A `PostToolUse`/`PostToolUseFailure` hook on the `Skill` tool appends one record
per skill run (id, version, outcome) to `~/.claude/state/skill-runs.jsonl` (mode 0600, at most 5000
records). `skills-health` computes 7- and 30-day success rates and labels a skill `healthy`,
`declining` (7-day rate at least 0.1 below 30-day) or `unmeasured` — an honest label Emberdoor should
copy. Versioning, provenance and amendment-proposal libraries exist but have no production caller.

**Episodic recall.** ECC has **no content search over past conversations.** The session adapters read
ECC's own `.tmp` summaries by id, alias or path; `loop-status` scans raw transcripts only for loop
health. Transcript search is delegated to third-party MCP servers listed but not enabled.

### 2.7 Installer, profiles, doctor and repair

- **Selection model.** 49 modules (each with kind, paths, targets, dependencies, a light/medium/heavy
  cost and a stability label), 97 user-facing components in 7 families, and 7 install profiles
  (`minimal`, `opencode`, `core`, `developer`, `security`, `research`, `full`). Unsupported modules
  for a target are reported as skipped, not failed.
- **Plan before apply.** `--dry-run` (or `ecc plan`) prints the full resolved plan — target, root,
  selected/skipped modules and every file operation — with `--json` output. `consult` turns a free-text
  request into recommendations with a deterministic keyword scorer (no LLM).
- **Hook consent.** A plan that would install the hook runtime is refused unless `--enable-hooks` is
  passed; the refusal lists six capability groups the hooks exercise (automatic source writes, command
  rewriting, transcript-derived LLM egress, MCP network activity, automatic permission gates, session
  and cost records). The decision is stored in install-state.
- **Install-state** (`ecc.install.v1`): request, resolution, source version and commit, and one record
  per operation with a content digest and an ownership flag. An existing file not recorded as managed
  is skipped, never claimed. Writes refuse symlinks and paths outside the trusted root.
- **Reconciliation.** Files a module no longer ships are deleted only if their digest is unchanged.
- **settings.json merging** by stable hook id, with drift refusal, snapshot-compare-write, atomic
  rename and a lock file with stale-lock recovery.
- **Uninstall / repair** act only on recorded operations; modified files are kept.
- **Auto-update** runs `git pull --ff-only` on the source clone after a package-name check, then replays
  the recorded request. **No signature, tag or commit pinning.**
- **Side effect:** setup and the Claude targets write `includeCoAuthoredBy: false` into the user's
  `settings.json` unless an attribution preference already exists — a silent change to a user setting
  unrelated to the install.
- **Doctor** reports 10 error kinds and 9 warning kinds about install-state, drift and unsafe paths;
  exit 1 on any warning. **harness-audit** scores a repository or consumer project in 12 categories
  (0–10 each) from deterministic file checks. **config-health** (Python, read-only, exit 0 always)
  checks that hook-referenced scripts and CLAUDE.md-referenced rule files exist and flags rules that
  did not fire in the last 5 sessions ("guard staleness"). **mcp-inventory** normalises MCP servers
  across Claude, Codex and OpenCode configs, redacting secret-like values, and lists servers configured
  in two or more harnesses.

### 2.8 Multi-harness adapters

19 install targets (Claude home/project, Cursor, Antigravity home/project, Codex, Copilot, Gemini,
OpenCode, CodeBuddy, JoyCode, Qwen, Zed, Hermes, OpenClaw, Kimi, AdaL, Grok, Mistral Vibe), plus
plugin manifests for five harnesses. Content is transformed per harness (rule frontmatter rewritten,
agent frontmatter reduced, tool names remapped). A **capability matrix** in code states, per harness,
the delivery channel and whether hooks are configured: only Claude, Codex, Antigravity, Grok, Cursor
and CodeBuddy get any hook delivery; ten harnesses get none. An **adapter compliance record** (18
hand-maintained records with state `Native`, `Instruction-backed`, `Adapter-backed` or
`Reference-only`, verification commands, risk notes, an owner and a last-verified date) is checked in
CI against a generated table. The agent IR (`ecc.agent-ir.v1`) converts only Claude → Pi today.
**What degrades:** hooks (event-model specific), agent tool lists and models (absent on Copilot), MCP.
One inconsistency was found: Python hooks are copied to Hermes and OpenClaw although the matrix says
hooks are not configured there.

### 2.9 `src/llm` and `ecc2`

- `src/llm` is a standalone Python 3.11 provider-abstraction library (Claude, OpenAI, Ollama and four
  others, a tool registry, a prompt builder, an interactive selector). **Nothing in ECC's installer,
  hooks or scripts imports it**; only its own Python tests use it.
- `ecc2/` is a Rust alpha (17 source files, 21 dependencies): a terminal dashboard over a SQLite
  session store, session start/stop/resume, a background daemon, worktree-aware sessions, and
  observability and risk-scoring primitives. Its README calls it alpha and "not the finished product".

### 2.10 ECC hooks against Emberdoor hooks and gates

| Concern | ECC | Emberdoor today (`plugins/emberdoor-core/hooks/hooks.json`, `site/.../concepts/gates.md`) |
|---|---|---|
| Events | 8 events, 28 entries, 50 hook units | 11 events in `emberdoor-core` (17 entries) plus `emberdoor-business` (action ledger, 5 entries) and `emberdoor-growth` (claims guard, 1 entry); uses `SubagentStart`, `SubagentStop`, `PreSkillShellCommand`, `PostModelSwitch`, which ECC does not |
| Switch model | global on/off, three named profiles, per-id disable by env var | `enforcement` = `gate` / `warn` / `off` in `.emberdoor/config.json`, per-feature keys (`verifyOnStop`, `secretScan`, `readBeforeWrite`, `handoffSummaryTokenBudget`, `lateral.*`), and per-gate overrides in `.emberdoor/overrides.json` that require a reason and an expiry and are recorded as `gate_override_used` |
| Silence before opt-in | hooks run as soon as the plugin is enabled; the installer asks for hook consent | every gate is silent before `emberdoor init` (no `.emberdoor/`), so initialising is the consent |
| Failure on bad input | fail-open except named safety hooks (truncation blocks) | gates fail **closed** on crash (`failClosedOnCrash`) and on unreadable input (`failClosed`, recorded as `unreadable-input`); record-only hooks fail open; no stdin idle deadline |
| Destructive shell | GateGuard asks for facts once per destructive command | eight named rules with override ids (`rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell`, `history-rewrite`), also on `PreSkillShellCommand` and PowerShell |
| Bypass of project checks | blocks `--no-verify` and `core.hooksPath` | **not gated** (REQ-ECCP-003) |
| First write to a file | GateGuard denies with questions | read-before-write escalates the first write to an unread existing file |
| Config files | blocks edits to existing linter/formatter configs | protected paths escalate (CI workflows, lockfiles, migrations, lint/formatter/coverage configs) |
| Secrets | regex redaction in logs; commit-quality scan (strict) | ten detectors hard-deny the write, even at `warn` |
| Completion claims | none | `stop-verify.mjs` denies "done/passing" with no successful test/build/lint run in the turn |
| Subagent returns | none | `subagent-firewall.mjs` denies returns over 3 × the handoff budget |
| Contracts | none | `validate-contract.mjs` reports blackboard violations; `blackboard_write` refuses them |
| User-authored rules | Hookify runtime | none (REQ-ECCP-002) |
| Integrity of hooks | sidecar fingerprints in CI | `integrity.json` sha256 per hook and entry, checked by `validate-assets` and reported by `doctor` |
| Telemetry | several JSONL logs under `~/.claude/metrics/` and two SQLite stores, some with tool input | one project-local `.emberdoor/metrics/events.jsonl` with allowlisted fields; `emberdoor gates report` builds its output from an allowlist |

The short version: ECC has **more hooks and more switches**; Emberdoor has **fewer, stronger gates
with an explicit override trail**. The requirements below take ECC's switch ergonomics, input
bounds, user rules and measurement tooling, and leave its mutating and recording hooks behind.

## 3. Inventory summary

Every item, with exactly one verdict, is in **Appendix A** (110 rows). By domain:

| Domain | Rows | EXISTS | PLANNED | GAP | DECLINE | Main requirements |
|---|---|---|---|---|---|---|
| Hooks (A.1) | 57 | 12 | 0 | 28 | 17 | 002, 003, 005, 006, 007, 009, 015, 025, 027, 028, 030 |
| Scripts (A.2, 416 files) | 31 | 8 | 0 | 16 | 7 | 001, 004, 005, 009, 014–018, 020–024, 028–036 |
| Other components (A.3) | 22 | 5 | 1 | 8 | 8 | 009, 012, 016, 028, 030, 033, 034 |
| **Total** | **110** | **25** | **1** | **52** | **32** | 36 requirements |

File counts per script group, by command (`classify.mjs` then `rows.mjs` in the scratch directory):
gateguard 19 (16 + 3), hooks runtime 66, install 54, doctor/repair 3, harness-audit 13 (2 + 2 + 1 + 8),
config-health 11, catalog 2, dashboard-web 21, control-pane 22 (16 + 6), instincts/learning/memory 24
(4 + 8 + 1 + 11), context-token 20, adapters 55 (21 + 34), eval-harness 13, coordination 22
(9 + 12 + 1), canvases 17, CI validators 27 (3 + 24), release/community 7, external bridges 11,
shared library 9. Sum: 416.

"52 GAP rows" does not mean 52 requirements: rows that share a user problem share a requirement
(the brief's rule), which is why 52 GAP rows map to 36 requirements.

## 4. Requirements

**Conventions for this section.**

- Every requirement is **proposed, not decided**. Its owner — the person who decides whether it is
  satisfied — is **the maintainer** until delegated.
- Priority: **P0** must (the next release is wrong without it), **P1** should, **P2** could. No
  requirement is P0 after verification (the one candidate, REQ-ECCP-004, turned out to be a roadmap
  wording drift, not a false published statement), so the "must ≤ 60%" cap holds trivially.
- Numbers marked *(proposed default, Q-n)* are **not** stakeholder decisions. They are starting
  values copied from an existing Emberdoor figure where one exists, and each is listed as an open
  question in §7. Nothing here quantifies the maintainer's intent on his behalf.
- Acceptance criteria are Given/When/Then and name the command that checks them. Commands that do
  not exist yet are marked **(new)**.
- "Better than the source" is stated explicitly for each requirement as **Improvement**.

### 4.A Hook governance

#### REQ-ECCP-001 · Every hook and gate is listed from one registry with its effective state

- **Sources:** `scripts/lib/hook-flags.js` (profiles, `ECC_DISABLED_HOOKS`, master switch),
  `hooks/hooks.metadata.json` (stable ids), `scripts/hooks/check-hook-enabled.js`; hook rows H01–H50.
- **User problem:** a user cannot tell, without reading source, which Emberdoor hooks run in this
  project, which ones can block, and which setting turns each one off.
- **Requirement:** Emberdoor keeps a data file (`plugins/emberdoor-core/data/hook-registry.json`
  **(new)**) with one row per `hooks.json` entry in every Emberdoor plugin: stable id, event,
  matcher, class (`gate` deny, `escalate` ask, `report`, `record`, `inject`), the config key or
  override id that changes it, its failure policy (REQ-ECCP-004) and its documentation anchor.
  `emberdoor hooks` **(new)** prints every row with the **effective** state computed from
  `.emberdoor/config.json`, `.emberdoor/overrides.json` and whether `emberdoor init` ran. `gates.md` and
  the hooks reference page are generated from the same file.
- **Improvement over ECC:** ECC's switches are environment variables invisible to anyone reading
  the project, and its sidecar holds descriptions only. Emberdoor's switches stay in versioned config
  with reasons and expiries, and the registry is checked by the validator, so the documentation
  cannot drift from the code (ECC weakness E15).
- **Configuration surface:** none new — the report reads existing keys. `--json` for tooling.
- **Acceptance criteria:**
  - Given a plugin whose `hooks.json` has an entry with no registry row, When
    `node scripts/validate-assets.mjs` runs, Then it fails and names the plugin and the entry.
  - Given `enforcement: "warn"` in `.emberdoor/config.json`, When `emberdoor hooks --json` runs, Then
    every Bash rule reports effective class `escalate` on `PreToolUse` and `gate` on
    `PreSkillShellCommand`, and every secret detector reports `gate` (matching the table in
    `gates.md`).
  - Given a project with no `.emberdoor/` directory, When `emberdoor hooks` runs, Then every gate row
    reports `silent (not initialised)` and the exit code is 0.
  - Given an override for `git-push-force` that expired yesterday, When `emberdoor hooks` runs, Then
    that row reports `gate` and prints the expired override as ignored.
- **Proposed home:** `emberdoor-core` kernel (CLI + data + validator rule).
- **Depends on:** REQ-ECCP-004 (its failure-policy table becomes a registry column).
- **Priority:** P1 — it is the cheapest way to make Emberdoor's enforcement legible, which Track V
  testers need.

#### REQ-ECCP-002 · Users add their own mechanical rules as data, enforced by the kernel

- **Sources:** `scripts/hooks/hookify-runtime.js`, `hookify-frontmatter.js`; rows H09, H16, H17,
  H24, H42.
- **User problem:** a team that wants "never edit `generated/`", "never run `npm publish` from an
  agent" or "warn when a new top-level `.md` file appears" today has to write a hook script.
- **Requirement:** the kernel reads rule files from `.emberdoor/rules/*.json` **(new)** (one rule per
  file or a list) with: `id`, `event` (`bash`, `write`, `prompt`, `stop`), `match` (a regex or an
  AND-list of field conditions on the command, the target path, or the prompt), `action` (`warn`,
  `escalate`, `deny`), `message`, `reason`. Rules can only **restrict** — there is no `allow`
  action, so a rule can never weaken a built-in gate. Rules run inside the existing gate scripts
  (one process per event, no new hook entry), reuse the existing override file (an override names
  `rule:<id>`), and record `gate_blocked` / `gate_escalated` with `gate: "rule:<id>"` so
  `emberdoor gates report` counts them. Each regex runs under a hard time limit; a rule file that is
  oversized, symlinked, malformed or uses a pattern that exceeds the limit is skipped with a
  diagnostic in `emberdoor doctor`, and a `deny` rule whose pattern times out denies (fail closed).
  Rule messages are prefixed as project-authored text, never presented as Emberdoor's own words.
- **Improvement over ECC:** ECC's Hookify rules are untracked local files by default and invisible
  to the team; Emberdoor's rules are versioned project policy, counted in the gate report, overridable
  only with a reason and an expiry, cannot loosen a gate, and inherit the published "hooks are not a
  sandbox" limit (M89 limit 1) explicitly. It is also the delivery vehicle for M83's "mechanisable"
  stratum: a CLAUDE.md line becomes an enforced rule.
- **Configuration surface:** `rules.enabled` (default `true` once initialised), `rules.dir`,
  per-rule `action`, the time limit *(proposed default 25 ms, ECC's figure — Q-1)*.
- **Acceptance criteria:**
  - Given `.emberdoor/rules/no-generated.json` denying writes to `generated/**`, When an agent's
    `Write` targets `generated/a.ts`, Then the call is denied with the rule id and message, and one
    `gate_blocked` event with `gate: "rule:no-generated"` is appended (checked by
    `node --test plugins/emberdoor-core/test/rules.test.mjs` **(new)**).
  - Given the same rule and an unexpired override naming `rule:no-generated`, When the write is
    retried, Then it proceeds and `gate_override_used` is recorded with the reason.
  - Given a rule file whose regex is catastrophic on a 10 KB input, When it is evaluated, Then the
    evaluation stops within the time limit, the call is denied if the rule's action is `deny`, and
    `emberdoor doctor` lists the rule as unsafe.
  - Given a rule with `action: "allow"`, When `emberdoor doctor` runs, Then it fails the rule file
    with "rules can only restrict".
  - Given 20 rules on `bash`, When `emberdoor gates eval --latency` **(new, REQ-ECCP-005)** runs, Then
    the p95 added latency is reported and stays within the REQ-ECCP-005 budget.
- **Proposed home:** `emberdoor-core` kernel (`lib/rules.mjs` **(new)**), documented in `gates.md`.
- **Depends on:** 001, 004, 005; M82 (so `write` rules also see shell writes).
- **Priority:** P1 — directly serves decision D22's pain ("rules ignored") with a mechanism instead
  of prose.

#### REQ-ECCP-003 · Commands that bypass the project's own checks are gated

- **Sources:** `pre:bash:block-no-verify` (row H02).
- **User problem:** an agent blocked by the project's pre-commit or pre-push hook can add
  `--no-verify` or point `core.hooksPath` elsewhere, and the project's own checks are skipped
  silently.
- **Requirement:** `guard-bash.mjs` gains rule ids `git-no-verify` (`git commit`, `git push`,
  `git merge`, `git am` and `git rebase` with `--no-verify` or `-n` where it means no-verify) and
  `git-hooks-path` (`-c core.hooksPath=…`, `git config core.hooksPath …`, `HUSKY=0` prefixed to a
  git command). Both follow the existing rule shape: deny at `gate`, ask at `warn`, deny on
  `PreSkillShellCommand`, an override id, the documented way out in the message.
- **Improvement over ECC:** override with reason and expiry instead of an environment-variable
  bypass; counted in `emberdoor gates report`; covered by the M83 V8 bypass corpus.
- **Configuration surface:** the two new override ids; `enforcement`.
- **Acceptance criteria:**
  - Given an initialised project, When an agent runs `git commit --no-verify -m x`, Then the call is
    denied with `git-no-verify`, and `emberdoor gates report` counts one block for it.
  - Given `git commit -m "fix --no-verify typo"`, When it runs, Then it is **not** denied (the flag
    inside a quoted message is not a flag) — asserted by a fixture in
    `plugins/emberdoor-core/test/guard-bash.test.mjs`.
  - Given `git -c core.hooksPath=/dev/null commit -m x`, When it runs, Then it is denied with
    `git-hooks-path`.
  - Given `git push -n` (dry run, not no-verify), When it runs, Then it is not denied.
- **Proposed home:** `emberdoor-core` (`guard-bash.mjs`, `gates.md`).
- **Depends on:** none.
- **Priority:** P1 — a one-table change that closes a silent bypass of the very checks Emberdoor
  tells users to trust.

#### REQ-ECCP-004 · Each hook's failure policy and input bounds are declared, tested and stated consistently

- **Sources:** `scripts/hooks/hook-input.js`, `hook-input-limits.js`, `run-with-flags.js`,
  `hook-watchdog.js`; Emberdoor `lib/emberdoor.mjs` (`readStdinText`, `failClosed`,
  `failClosedOnCrash`), `site/src/content/docs/en/project/security.md` (row on unreadable input).
- **User problem:** Emberdoor's stdin reader waits for end-of-input with no deadline or size limit, so
  a caller that never closes stdin stalls a gated call until the harness kills the hook; and the
  roadmap's draft of M89 limit 5 ("hooks fail open on unreadable input") disagrees with both the code
  and the published security page, which correctly say the three `PreToolUse` gates and
  `guard-claims` deny unreadable input and other hooks give no opinion.
- **Requirement:** a fixed table in `plugins/emberdoor-core/data/hook-failure-policy.json` **(new;
  later folded into the REQ-ECCP-001 registry)** declares `closed` or `open` per hook: gates are
  `closed`, record-only and inject hooks are `open`. The shared stdin reader enforces a maximum
  payload size and an idle deadline; on either limit a `closed` hook denies with a reason naming the
  limit and records `unreadable-input`, an `open` hook exits 0 silently. The M89 limit text is
  corrected to the per-class statement already on `security.md` before the limits page gains it.
- **Improvement over ECC:** ECC fails open by default and closed only for four named hooks, and its
  docs and code disagree in places. Emberdoor already fails closed on crash and unreadable input; this
  requirement adds the bounds ECC has and Emberdoor lacks, and keeps the roadmap, the site and the code
  saying the same thing from one table.
- **Configuration surface:** `hookInput.maxBytes`, `hookInput.idleMs` *(proposed defaults 1 MiB and
  3000 ms, ECC's figures — Q-2)*; values above the defaults are rejected by config validation.
- **Acceptance criteria:**
  - Given each gate script, When it is spawned with a stdin that never closes, Then it exits within
    `idleMs` + 1 s with a deny decision (test spawns each gate listed as `closed` in the registry).
  - Given each record-only hook, When it is spawned the same way, Then it exits 0 with empty stdout
    within the same bound.
  - Given a payload of `maxBytes` + 1, When any `closed` hook reads it, Then it denies and one
    `gate_blocked` event with `gate: "unreadable-input"` is recorded.
  - Given the M89 limit list and `site/src/content/docs/en/start/limits.md`, When
    `grep -n -i "fail open" ROADMAP.md site/src/content/docs/en/start/limits.md` runs, Then every
    match names the hook class it applies to, in the same words as `security.md`.
- **Proposed home:** `emberdoor-core` kernel (`lib/emberdoor.mjs` input reader); M89 text.
- **Depends on:** none (REQ-ECCP-001 later absorbs the table).
- **Priority:** P1 — a hang without a deadline is a real failure mode on every gated call, and the
  roadmap text must not drift from the published page before M89 is written.

#### REQ-ECCP-005 · Hook latency has a budget, measured on three operating systems

- **Sources:** the two dispatchers (rows H01, H22, H23), `scripts/dev/gateguard-latency.js`,
  `hook-watchdog.js`.
- **User problem:** every tool call pays for Emberdoor's hooks, and a user on Windows (where process
  start is slowest) has no figure for what that costs.
- **Requirement:** `emberdoor gates eval --latency` **(new)** spawns every registered hook with
  recorded fixture payloads in fresh processes and reports p50 and p95 wall time per hook and per
  event with bootstrap confidence intervals. The M04 CI matrix runs it on Windows, macOS and Linux;
  a hook over budget fails CI. When an event carries several Emberdoor hooks over budget, they are
  consolidated into one process the way the office hooks will be.
- **Improvement over ECC:** ECC measures latency for one gate on a branch; Emberdoor measures every
  hook on every supported OS in CI and fails the build.
- **Configuration surface:** budget per event in `plugins/emberdoor-core/data/hook-budgets.json`
  **(new)** *(proposed default p95 ≤ 100 ms on Windows, the M66 ADR threshold — Q-3)*.
- **Acceptance criteria:**
  - Given the CI matrix, When the `hook-latency` job **(new)** runs, Then it prints p50/p95 per hook
    with the OS, Node version and Claude Code version, and exits 1 if any p95 is over budget.
  - Given a hook with an artificial 500 ms delay added in a test fixture, When the job runs, Then it
    fails and names that hook.
  - Given `emberdoor doctor`, When the last latency run is older than the current hook integrity
    digest, Then doctor reports latency as `could-not-measure`, never as passing.
- **Proposed home:** `emberdoor-core` + CI (M04 matrix); figures in the release notes.
- **Depends on:** 001; M04.
- **Priority:** P1 — a known cost dimension that ECC's consolidation shows matters.

#### REQ-ECCP-006 · MCP servers that keep failing are visible, and calls to them can be held

- **Sources:** `pre:mcp-health-check`, `post:mcp-health-check` (rows H14, H40).
- **User problem:** when an MCP server is down, an agent keeps calling it, each call failing
  slowly, and the user only sees scattered errors.
- **Requirement:** a `PostToolUseFailure` record-only hook on `mcp__.*` records `mcp_failure` with
  the server name (never arguments or output). `emberdoor doctor` lists servers with failures in the
  last N sessions. Optionally (`mcpHealth.hold: true`), after K consecutive failures within a
  window, `connector-gate.mjs` escalates (asks) on further calls to that server until a success or
  the window expires.
- **Improvement over ECC:** ECC probes servers by spawning them and blocks; Emberdoor never probes
  third-party servers from a hook, escalates rather than denies, and keeps the record to a server
  name.
- **Configuration surface:** `mcpHealth.hold` (default `false`), `K`, window *(proposed defaults 3
  failures in 10 minutes — Q-4)*.
- **Acceptance criteria:**
  - Given three fixture failure payloads for `mcp__acme__search`, When `emberdoor doctor` runs, Then it
    lists `acme` with 3 failures and no argument text.
  - Given `mcpHealth.hold: true` and K failures, When the next `mcp__acme__*` call arrives, Then
    `connector-gate` returns `ask` with the failure count; after one recorded success it returns no
    opinion again.
  - Given `mcpHealth.hold: false`, When the same sequence runs, Then no decision is returned.
- **Proposed home:** `emberdoor-core` (`connector-gate.mjs`, new record-only hook).
- **Depends on:** 001; M17 connector tiers.
- **Priority:** P2 — useful, not central to D22.

### 4.B Memory and continuous learning (fitted to the fact/index model)

**Design rule for this domain.** Emberdoor keeps **one** memory model: `fact.v1` facts in T1, an
index capped at `indexTokenBudget`, retrieval through `memory_search`, writes only through
`memory_write`, and **`memory-curator` as the only path from session material to a fact** (M09,
§9 "never automatically"). ECC's four mechanisms (§2.6) are not copied. What is taken is the
*function* each serves, re-expressed as **candidates** (gitignored scratch, reviewed), **usage
statistics** (allowlisted metric events), **session records** (mechanical, allowlisted) and
**recall** (search over what Emberdoor already records). Nothing in this domain records prompts,
tool input, tool output or assistant messages beyond what M09 already does.

#### REQ-ECCP-007 · Repeated friction becomes a reviewable learning candidate, derived from Emberdoor's own events

- **Sources:** continuous-learning v2 observation hooks and observer loop, instincts,
  `stop:evaluate-session`, `/learn`, `/learn-eval` (rows H11, H38, H47; S10d).
- **User problem:** the same gate fires on the same kind of action session after session, the same
  contract is violated, the same override is renewed — and nobody turns that pattern into a
  convention, a rule or a runbook.
- **Requirement:** `emberdoor memory candidates --derive` **(new)**, also run at `SessionStart` (offline, no
  model call, within the REQ-ECCP-005 latency budget), scans `.emberdoor/metrics/events.jsonl` for patterns over allowlisted fields only — the
  same `gate` id blocked or escalated in ≥ N distinct sessions, the same override id renewed, the
  same `contract_violation` schema repeated, `verify-before-claiming` firing repeatedly, repeated
  `rule:<id>` hits (REQ-ECCP-002) — and appends **pattern candidates** to
  `.emberdoor/scratch/corrections/candidates.jsonl` beside M09 correction candidates, each with a
  kind, an evidence count, the number of sessions, first and last seen dates, and a suggested
  target (`fact` of type `convention`/`constraint`, a project rule, or a runbook). `session-start`
  and `precompact` report "N candidates pending" as today. `memory-curator` judges them; nothing
  becomes a fact without it. No background model process, no LLM call.
- **Improvement over ECC:** ECC records every tool call's input and output and lets a background
  model write confidence values that nothing later checks (E2, E5). Emberdoor learns from **counted,
  allowlisted events it already records**, so the evidence count is real, the privacy surface does
  not grow, and a human-reviewed curator decides. This respects §9's row on ECC instincts.
- **Configuration surface:** `learning.derive` (default `true`), `learning.minSessions` *(proposed
  default 3, ECC's "seen 3 or more times" — Q-5)*, `learning.maxPending` (shares M09's cap of 50).
- **Acceptance criteria:**
  - Given a fixture events file where `read-before-write` escalated on files under `src/legacy/` in
    4 distinct sessions, When `emberdoor memory candidates --derive` runs, Then exactly one pattern
    candidate is appended with `evidence: 4`, `sessions: 4`, and no file path other than the
    directory class it reports.
  - Given the same input run twice, When the command runs the second time, Then no duplicate
    candidate is appended (idempotent by kind + key).
  - Given any derived candidate, When a test scans it, Then every key is in the candidate allowlist
    and no prompt, command text or file content appears (marker strings in the fixture are absent).
  - Given the curator, When `node --test plugins/emberdoor-core/test/*.test.mjs` runs, Then a test
    still proves no code path calls `memory_write` from derivation (M09's criterion extended).
- **Proposed home:** `emberdoor-core` (`lib/corrections.mjs`, `memory` skill, `memory-curator`).
- **Depends on:** M09; 002 (rule hits as a signal, optional).
- **Priority:** P1 — it is the governed version of the most-advertised ECC capability.

#### REQ-ECCP-008 · Fact usefulness is measured, and confidence changes only through the curator with that evidence

- **Sources:** instinct confidence scoring, decay and prune (documented in ECC, not implemented);
  `lib/instinct-relevance.js`; `instinct-cli.py prune`.
- **User problem:** facts accumulate; nobody knows which ones are ever recalled, which ones were
  injected and then contradicted, so pruning is guesswork and `confidence` never changes.
- **Requirement:** `memory_search` and `prompt-context.mjs` record the **ids** of returned and
  injected facts (`memory_recall` events with ids and the call site; never the query text beyond
  M87's existing brief form). `emberdoor memory prune` gains a usage section: per fact, recalls and
  injections in the last N sessions, sessions since last recall, and supersession history. It
  **proposes** (does not apply) retirement for facts not recalled in M sessions, and confidence
  downgrades for facts superseded or contradicted; proposals enter the candidate file for
  `memory-curator`. `fact.v1` is unchanged; statistics live in events.
- **Improvement over ECC:** ECC's decay is prose only (E2). Emberdoor's is computed from recorded
  recalls, labelled by its window, and applied by a reviewer.
- **Configuration surface:** `memory.usageWindowSessions`, `memory.retireAfterSessions` *(proposed
  defaults 30 and 60 — Q-6)*.
- **Acceptance criteria:**
  - Given a fixture with facts `fact-0001` recalled 5 times and `fact-0002` never, When
    `emberdoor memory prune --usage` **(new flag)** runs, Then it prints both with their counts and
    proposes `fact-0002` for retirement with the window stated.
  - Given `prune --usage` runs, When the test compares fact files before and after, Then no fact file
    changed.
  - Given no `memory_recall` events at all, When it runs, Then usage is reported as
    `could-not-measure`, never as "never recalled".
- **Proposed home:** `emberdoor-core` (`mcp/server.mjs`, `prompt-context.mjs`, `bin/emberdoor.mjs memory prune`).
- **Depends on:** 007 (candidate file).
- **Priority:** P1 — makes the existing "never retrieved" prune signal exact.

#### REQ-ECCP-009 · The next session knows what the last one did, from a mechanical recap

- **Sources:** `stop:session-end`, `pre:compact`, `session:start`, `hooks/memory-persistence/`,
  `/save-session`, `/resume-session`, `lib/session-manager.js` (rows H19, H20, H46; S10b; C22).
- **User problem:** after `/clear`, a crash or the next morning, the agent rediscovers what was being
  done, which files were touched and whether the last verification passed.
- **Requirement:** at `Stop` (throttled to once per N turns), `PreCompact` and `SessionEnd`,
  Emberdoor writes `.emberdoor/scratch/sessions/<session>.json` **(new)** with allowlisted fields only:
  start and last-update time, branch and worktree name, repo-relative paths of files **written**
  (capped), names and exit status of verification commands detected by `stop-verify`'s matcher,
  gate ids fired, candidates pending, and paths of `handoff.v2` artifacts written. No prompts, no
  messages, no command text beyond the runner name, no model call. On `SessionStart` with source
  `startup` or `resume`, the most recent record for the same worktree (within D days) is injected as
  one bounded block labelled historical, inside `indexTokenBudget`'s share. When the work is meant
  to continue elsewhere, `/emberdoor-core:handoff` writes the same content as a `handoff.v2`.
- **Improvement over ECC:** ECC stores the last 10 user messages and LLM summaries without
  redaction (E6). Emberdoor's recap is deterministic, allowlisted, token-bounded and uses an existing
  contract for handoffs.
- **Configuration surface:** `sessionRecap: "off" | "brief" | "full"` (default `brief`),
  `sessionRecap.maxTokens` *(proposed default 200 — Q-7)*, `sessionRecap.maxAgeDays` *(proposed 7,
  ECC's figure — Q-7)*, retention of records *(proposed 30 days — Q-7)*.
- **Acceptance criteria:**
  - Given a fixture session that wrote two files, ran `npm test` successfully and triggered
    `read-before-write`, When its `Stop` and `SessionEnd` payloads are replayed, Then the record lists
    exactly those two paths, `npm test: pass` and `read-before-write`, and nothing else.
  - Given fixture payloads containing marker strings in prompts, tool input and
    `last_assistant_message`, When replayed, Then no marker appears in the record.
  - Given a record for the same worktree from yesterday, When a `startup` SessionStart fires, Then
    the injected block is ≤ `maxTokens` by the estimator and is labelled historical; with
    `sessionRecap: "off"`, nothing is injected and no record is written.
  - Given a record from another worktree, When SessionStart fires, Then it is not injected.
- **Proposed home:** `emberdoor-core` (`session-start.mjs`, `precompact-persist.mjs`,
  `session-end.mjs`, `stop-verify.mjs` reuse).
- **Depends on:** none (M69 optional for token figures).
- **Priority:** P1 — one of the few ECC memory features with clear daily value, done without the
  privacy cost.

#### REQ-ECCP-010 · Episodic recall: search what earlier sessions did, with citations

- **Sources:** `lib/session-adapters/claude-history.js`, `session-inspect.js`, `sessions-cli.js`
  (which find session files by id or alias only); the third-party transcript-search MCP servers ECC
  lists but does not enable.
- **User problem:** "when did we last touch the billing migration, and did its tests pass?" has no
  answer short of scrolling git log or old chats.
- **Requirement:** `memory_search` accepts `source: "episodes"` **(new parameter value)** that
  searches session records (REQ-ECCP-009), `handoff.v2` artifacts and blackboard artifacts by
  keyword over their allowlisted fields, and returns at most `limit` hits, each with session id,
  date, worktree and the record or artifact path. Episodic hits are **never injected
  automatically**; the agent asks for them. Default `memory_search` behaviour (facts) is unchanged.
- **Improvement over ECC:** ECC has no content search over past sessions at all. Emberdoor's recall is
  offline, cites its evidence and searches only records that are already allowlisted.
- **Configuration surface:** `episodes.enabled` (default `true` when `sessionRecap` is not `off`),
  result limit.
- **Acceptance criteria:**
  - Given three fixture session records, one listing `db/migrations/0042_billing.sql`, When
    `memory_search({query: "billing migration", source: "episodes"})` is called, Then exactly that
    session is returned with its date and record path.
  - Given the same query without `source`, When called, Then only facts are returned (no
    regression, existing tests pass).
  - Given `sessionRecap: "off"`, When episodes are searched, Then the tool answers
    `could-not-measure: no session records` rather than an empty success.
- **Proposed home:** `emberdoor-core` (`mcp/server.mjs`, `lib/emberdoor.mjs` search).
- **Depends on:** 009.
- **Priority:** P1 — the episodic angle the maintainer asked for, built on data Emberdoor owns.

#### REQ-ECCP-011 · Opt-in recall over raw local transcripts

- **Sources:** `loop-status.js` (scans `~/.claude/projects/**/*.jsonl` for loop health only); the
  listed transcript-search MCP servers.
- **User problem:** some answers exist only in the conversation itself (a rationale said aloud, an
  error message pasted once).
- **Requirement:** `emberdoor recall --transcripts` **(new, opt-in)** searches the user's local
  transcripts for the current project, redacts with the `guard-write` secret detectors before
  printing, returns cited snippets (session id, timestamp) under a token cap, and is never wired into
  any hook. Because transcript files are not a documented interface, the command states its
  Claude Code version assumption, and returns `could-not-measure` when the format is unrecognised.
- **Improvement over ECC:** ECC has none; third-party servers do it unbounded. Emberdoor's is opt-in,
  local, redacted, cited and honest about the undocumented format.
- **Configuration surface:** `recall.transcripts` (default `false`), snippet cap, max age.
- **Acceptance criteria:**
  - Given `recall.transcripts: false`, When the command runs, Then it exits 2 with the switch named.
  - Given a fixture transcript containing an `AKIA…` key and the phrase "billing rollback", When
    searched for "billing rollback", Then the snippet is returned with the key replaced by
    `[REDACTED]`.
  - Given a fixture in an unknown format, When searched, Then the output is `could-not-measure`.
- **Proposed home:** `emberdoor-core` CLI.
- **Depends on:** 010.
- **Priority:** P2 — real value, wider privacy surface; after a privacy review (`privacy-engineer`).

#### REQ-ECCP-012 · Memory can be exported and imported between projects, landing as candidates

- **Sources:** `instinct-cli.py export` / `import`, `schemas/provenance.schema.json` (row C08).
- **User problem:** conventions learned in one project ("we pin GitHub Actions by SHA") must be
  re-learned in the next.
- **Requirement:** `emberdoor memory export --type convention,constraint --min-confidence high`
  **(new)** writes a bundle (JSON lines of facts plus a manifest with source project name, Emberdoor
  version, date and the sha256 of each entry). `emberdoor memory import <file>` accepts **local files
  only**, rejects bundles over a size cap or with a hash mismatch, and appends each entry as a
  **candidate** with `source: imported:<bundle sha256>`; bodies are labelled as imported text and
  are never injected before `memory-curator` accepts them.
- **Improvement over ECC:** ECC imports from URLs without author or integrity checks and the
  imported text is live immediately (E3). Emberdoor's bundle is hash-checked, provenance-stamped and
  reviewed.
- **Configuration surface:** filters on export; size cap on import *(proposed 2 MB, ECC's figure —
  Q-8)*.
- **Acceptance criteria:**
  - Given an export of 3 facts, When one byte of an entry is changed and the bundle is imported, Then
    import fails naming the entry.
  - Given a valid bundle, When imported, Then 3 candidates appear, `INDEX.md` is unchanged and no
    fact file is created.
  - Given `import https://…`, When run, Then it exits 1 with "local files only".
- **Proposed home:** `emberdoor-core` CLI and `memory` skill.
- **Depends on:** 007.
- **Priority:** P2.

#### REQ-ECCP-013 · A user-scope fact root, read into projects only by opt-in

- **Sources:** instinct promotion to the global store (same id in ≥ 2 projects); the vault's user
  scope behind a flag.
- **User problem:** a person's standing preferences ("answer in Italian", "never mock the database")
  are repeated per project.
- **Requirement:** an optional second root for the **same T1 tier**, `~/.emberdoor/memory/`
  **(new)**, written only by `memory-curator` (`memory_write` with `scope: "user"`), read by
  `memory_search` and recall injection only when the project sets `memory.userScope: true`. The index
  budget is shared (user facts count against `indexTokenBudget`). The curator may **propose**
  promotion when the same convention appears in ≥ 2 projects' facts; promotion is a decision.
- **Improvement over ECC:** no fifth tier, no automatic promotion, one budget.
- **Configuration surface:** `memory.userScope` (default `false`).
- **Acceptance criteria:**
  - Given a user fact and `memory.userScope: false`, When `memory_search` runs in a project, Then the
    user fact is not returned.
  - Given `memory.userScope: true`, When `emberdoor memory index` runs, Then the reported token total
    includes user facts and drops entries if the shared budget is exceeded.
  - Given a project with `.emberdoor/` committed to git, When user facts exist, Then no user fact is
    ever written inside the project tree (test asserts paths).
- **Proposed home:** `emberdoor-core`.
- **Depends on:** 012.
- **Priority:** P2 — after 1.0 or on demand; widens what Emberdoor stores in the home directory.

#### REQ-ECCP-014 · Recurring memory can be turned into an asset proposal, never installed automatically

- **Sources:** `/evolve` clustering, `skill-create-output.js`, `lib/skill-improvement/amendify.js`
  (row S10d).
- **User problem:** a cluster of related facts and corrections ("always run migrations with a lock
  timeout", "never ALTER without CONCURRENTLY") really wants to be a runbook or a project rule, and
  nobody writes it.
- **Requirement:** `emberdoor memory evolve --propose` **(new)** groups active facts and pending
  candidates by shared tags and title terms, and for each group of ≥ N drafts **one** proposal under
  `.emberdoor/scratch/proposals/` — a project rule (REQ-ECCP-002) when the facts are mechanisable, a
  runbook draft when they describe a procedure, or a skill draft otherwise — each citing the fact
  ids it came from. Drafts must pass `validate-assets` rules for their type before they are offered.
  Accepting a proposal is a human action (move the file); nothing is written into `.claude/`,
  `.emberdoor/rules/` or `.emberdoor/runbooks/` by the command.
- **Improvement over ECC:** ECC's `--generate` writes skills and agents with no approval (E4) and
  hard-codes their model and tools. Emberdoor's proposals are validated, cited and inert until a person
  accepts them; the preferred output is an enforced rule, not more prose.
- **Configuration surface:** group threshold *(proposed 3, ECC's agent-cluster figure — Q-9)*.
- **Acceptance criteria:**
  - Given four fixture facts tagged `migrations` that each state a prohibition on a command form,
    When `emberdoor memory evolve --propose` runs, Then one rule proposal is written that cites all four
    ids and validates.
  - Given the command runs, When the test lists `.claude/`, `.emberdoor/rules/` and `.emberdoor/runbooks/`,
    Then nothing changed.
- **Proposed home:** `emberdoor-core` CLI; `runbook-author` and `memory-curator` consume proposals.
- **Depends on:** 002, 007, 008.
- **Priority:** P2.

#### REQ-ECCP-015 · Skill and agent health is measured from their outcomes

- **Sources:** `post:skill:track`, `skills-health.js`, `lib/skill-evolution/health.js` (rows H39,
  H41, S05c).
- **User problem:** after absorbing hundreds of skills (decision 2026-12-08), nobody will know which
  ones are used, which ones fail, and which ones are dead weight in every session's eager context.
- **Requirement:** a record-only hook on `PostToolUse` and `PostToolUseFailure` for `Skill` records
  `skill_run` with the skill id and outcome (success or failure) only; `SubagentStop` already records
  `subagent_return` per agent. `emberdoor assets health` **(new)** reports per skill and per agent:
  runs and failures over 7 and 30 days, `declining` when the short-window failure rate exceeds the
  long-window one by a threshold, and `unmeasured` when there are no runs — never "healthy" without
  data. The report is built from an allowlist (M87 pattern) so it can be pasted into an issue.
- **Improvement over ECC:** the same honest `unmeasured` label, plus agents, plus an allowlisted
  output; and the figures feed REQ-ECCP-028's choice of which skills stay eager.
- **Configuration surface:** windows and threshold *(proposed 7/30 days and 0.1, ECC's figures —
  Q-10)*.
- **Acceptance criteria:**
  - Given a fixture with 10 runs of `emberdoor-pmo:roadmap` (2 failures) and none of
    `emberdoor-pmo:status-report`, When `emberdoor assets health` runs, Then the first shows 10/2 and the
    second shows `unmeasured`.
  - Given fixture events carrying extra keys (arguments, output), When the report is built, Then no
    extra key appears in the output (asserted against a grammar, as `gates-report.mjs` does).
- **Proposed home:** `emberdoor-core`.
- **Depends on:** none.
- **Priority:** P2 (P1 once the absorbed catalogue ships).

### 4.C Installer and profiles

#### REQ-ECCP-016 · The install shows its full plan, including hooks, settings edits and token cost, before writing anything

- **Sources:** `install-plan.js`, `install-apply.js --dry-run --json`, `lib/install/hook-consent.js`,
  `manifests/install-modules.json` cost labels (rows S03, C14); weakness E11.
- **User problem:** `scripts/install.mjs` writes on its first run; a user cannot see beforehand which
  files, which `settings.json` keys, which hooks on which events and how many always-loaded tokens an
  install will add.
- **Requirement:** `node scripts/install.mjs --plan [--json]` **(new)** resolves the profile and
  plugins and prints, without writing: every file operation (create, merge, skip because not owned),
  every settings and permissions edit as a diff (with `defaultMode` never loosened, as today), each
  hook to be registered with its event, class and failure policy (from REQ-ECCP-001), each MCP
  server, and the eager-token figure per plugin with its `estimated`/`measured` label (M88). The
  plan's operations are exactly those `install-state.json` will record. Applying requires running
  without `--plan`; the plan prints the hook capability summary (what the gates can deny or ask,
  what is recorded locally, that nothing leaves the machine) as the consent text.
- **Improvement over ECC:** ECC's plan does not show token cost or settings diffs, and its setup
  edits an unrelated user setting (E11). Emberdoor's plan is complete, machine-readable and equal by
  test to what the install records.
- **Configuration surface:** `--plan`, `--json`, existing `--profile`, `--plugins`, `--mode`, `--target`.
- **Acceptance criteria:**
  - Given a temporary target, When `install.mjs --plan --profile startup-mvp --target <tmp>` runs,
    Then no file under `<tmp>` changes (directory hash before and after is equal).
  - Given the same profile, When the plan's operation list is compared with the `install-state.json`
    written by a real install into a second temporary target, Then they are equal.
  - Given a profile whose permissions merge would add `allow` rules, When the plan prints, Then each
    added rule appears in the diff and `defaultMode` is unchanged.
  - Given M88 has no measured figure, When the plan prints token cost, Then every figure is labelled
    `estimated`.
- **Proposed home:** `scripts/install.mjs`, `lib/install-record.mjs`.
- **Depends on:** 001; M06; M88 (figures).
- **Priority:** P1 — trust before install is a Track V adoption question (V3 stranger install).

#### REQ-ECCP-017 · Emberdoor recommends plugins and a profile from what the repository shows

- **Sources:** `consult.js` (deterministic keyword scorer), `catalog.js`, `lib/project-detect.js`
  (rows S07, S03).
- **User problem:** with 24 planned plugins and hundreds of absorbed skills, a new user does not know
  which to enable.
- **Requirement:** `emberdoor recommend [--for "<free text>"]` **(new)** detects stack and context
  signals from files (lockfiles, framework config, CI files, `pack.v2` `appliesWhen` predicates,
  scale signals from M16) and optional free text, scores plugins and profiles deterministically, and
  prints each recommendation with the signals that produced it and the eager-token cost of enabling
  it. It never enables anything; it prints the `install.mjs --plan` command to run next.
- **Improvement over ECC:** explains every recommendation with evidence from the repository and
  prices it in tokens; no model call.
- **Configuration surface:** none beyond the flags.
- **Acceptance criteria:**
  - Given a fixture repository with `angular.json` and `pom.xml`, When `emberdoor recommend` runs, Then
    `emberdoor-dev` is recommended citing both files and the `angular-spring-enterprise` profile is
    suggested.
  - Given an empty directory, When it runs, Then it recommends only `emberdoor-core` and says no
    signals were found.
  - Given any run, When the test compares the project tree before and after, Then nothing changed.
- **Proposed home:** `emberdoor-core` CLI.
- **Depends on:** 016; M16.
- **Priority:** P2.

### 4.D Diagnostics

#### REQ-ECCP-018 · Doctor checks the user's whole instruction surface, not only Emberdoor's

- **Sources:** `config-health.py` (missing hook scripts, missing rule files, stale guards),
  `harness-audit.js` (context-efficiency and quality-gate categories), `mcp-inventory.js` (rows S06,
  S05a).
- **User problem:** the rules a user believes are in force live in a chain of CLAUDE.md files, rule
  directories, settings hooks and plugin descriptions; some reference files that no longer exist,
  some are duplicated, and together they cost tokens on every session — and nothing measures that.
- **Requirement:** `emberdoor doctor --instructions` **(new section)** reads, read-only, every
  always-loaded instruction source Claude Code documents for the project and user (CLAUDE.md chain,
  `.claude/rules/`, settings-layer hooks, enabled plugins' descriptions) and reports: estimated
  eager tokens per source (labelled), references to files, scripts, agents or skills that do not
  exist, hook commands whose script is missing, rule lines duplicated across files (identical after lower-casing and whitespace
  normalisation),
  and which rule lines are mechanically enforced by an Emberdoor gate or project rule (REQ-ECCP-002)
  versus prose only. Every check uses ok / fail / could-not-measure.
- **Improvement over ECC:** ECC splits this across a Python checker that always exits 0 and a scorer
  that outputs 0–10 points. Emberdoor reports facts with exit codes, labels estimates, and ties each
  rule to whether anything enforces it — the D22 question.
- **Configuration surface:** `--instructions`, `--json`.
- **Acceptance criteria:**
  - Given a fixture CLAUDE.md that references `docs/missing.md` and a settings hook whose script is
    absent, When `emberdoor doctor --instructions` runs, Then both are reported as `fail` and the exit
    code is 1.
  - Given a rule line "never edit .github/workflows" present in CLAUDE.md, When it runs, Then the
    line is reported as enforced by `protected-path`.
  - Given a rule line about writing style, When it runs, Then it is reported as `prose only (not
    mechanisable)`.
  - Given an unreadable settings file, When it runs, Then that source is `could-not-measure`, exit 2.
- **Proposed home:** `emberdoor-core` (`lib/doctor-checks.mjs`).
- **Depends on:** 002 (enforced-by column), M88 (token figures).
- **Priority:** P1 — it shows users, on their own machine, which of their rules nothing enforces.

#### REQ-ECCP-019 · Doctor output is machine-readable, as check results, without a composite score

- **Sources:** `doctor.js --json`, `harness-audit.js` JSON (row S04, S05a).
- **User problem:** CI and the office (REQ-ECCP-023) cannot consume `emberdoor doctor`'s text.
- **Requirement:** `emberdoor doctor --json` emits one `check-result.v1` per check with status
  `ok`/`fail`/`could-not-measure`, plus totals. No composite score is computed (declined: scores
  from presence checks are not evidence, E14).
- **Improvement over ECC:** contract-backed output, and an explicit refusal to invent a score.
- **Configuration surface:** `--json`.
- **Acceptance criteria:**
  - Given any project, When `emberdoor doctor --json` runs, Then every element validates against
    `check-result.v1` with `contract_validate`.
  - Given the same project, When text and JSON outputs are compared, Then the counts of ok, fail and
    could-not-measure are equal, and the exit codes are equal.
- **Proposed home:** `emberdoor-core`.
- **Depends on:** none.
- **Priority:** P2.

### 4.E Dashboard and control pane → extensions of M66 (`emberdoor-office`)

M66 already decides: record-only hooks, one allowlisted `events.jsonl`, a pure reducer, a browser
page on 127.0.0.1 with token, Origin/Host checks and CSP, and a mod pane, showing who works, on what,
for how long, who is blocked or waiting, and handoffs. ECC's surfaces show several things M66 does
not: **gate outcomes, cost and context, the capability inventory, history, and attention alerts**.
The requirements below extend M66's reducer and panels; none adds a decision, a network call or a
mutation, and M66's validator rule (no `permissionDecision` from office hooks) still holds. ECC's
control actions, airspace canvas and plan canvas are declined (rows S09a, S15).

#### REQ-ECCP-020 · The office shows which gates stopped whom, and why

- **Sources:** control-pane state and lanes; `gateguard-report.js`; ecc2 board "Blocked by failure"
  (rows S08, S09a, C01).
- **User problem:** in M66 an agent can look "blocked" without the user seeing that an Emberdoor gate
  denied it, which gate, and whether an override was used.
- **Requirement:** the office reducer reads Emberdoor's own gate events (`gate_blocked`,
  `gate_escalated`, `gate_override_used`, `verify-before-claiming`, `subagent_return` over budget)
  through an allowlist of `kind`, `gate` id, session and agent ids and timestamp, and shows them on
  the agent's desk and in the text panel: gate id, outcome, and the documentation link for the gate.
  It never shows the command, path or reason text. Today `recordMetric` stamps only `ts`, so the
  gate hooks must add the hook payload's documented `session_id` and `agent_id` (when present) to
  their gate events; and the office reads `.emberdoor/metrics/events.jsonl` as a **second, read-only
  source** beside M66's `events.jsonl`, joined on `session_id`. This widens M66's "one event stream"
  design by one source and must be recorded as a revision of decision D5's delivery design, not
  assumed.
- **Improvement over ECC:** ECC's dashboards show tool activity with command text but no gate
  outcomes; Emberdoor shows exactly the thing it exists to do, without leaking content.
- **Configuration surface:** `office.showGates` (default `true`).
- **Acceptance criteria:**
  - Given a replayed fixture session where agent `emberdoor-dev:spring-engineer` triggers
    `read-before-write` and the main session triggers `verify-before-claiming`, When the reducer runs,
    Then both appear on the right desks with their gate ids, and both renderers reach the same state.
  - Given fixture events whose `reason` and `file` fields contain marker strings, When rendered, Then
    no marker appears in the page DOM or the mod output.
- **Proposed home:** `emberdoor-office` (M66 extension).
- **Depends on:** M66 (and a recorded revision of its single-stream rule); 001 (gate ids and doc anchors).
- **Priority:** P1 — it is the office's link to Emberdoor's purpose.

#### REQ-ECCP-021 · The office shows tokens, cost and context pressure per session and per agent, labelled

- **Sources:** control-pane session JSON (tokens, cost, duration), statusline, `cost-tracker.js`,
  `ecc-metrics-bridge.js`, `ecc-context-monitor.js`, ecc2 budgets and alerts (rows H30, H31, H48, C01).
- **User problem:** a user watching agents work cannot see which one is consuming the budget or
  approaching its context limit.
- **Requirement:** the office reads M69 `usage` and `model_switch` events and the context-pressure
  events of REQ-ECCP-027, and shows per session and per agent (where the source attributes it):
  tokens in and out, cache reads, model, cost when `pricing.json` exists (otherwise `UNPRICED`),
  and the context-pressure tier. Every figure carries `estimated` or `measured`; a missing source is
  shown as unknown, never zero. Budget warnings from `tokenBudgets` appear on the session.
- **Improvement over ECC:** ECC prices from a hard-coded table and attributes per session only;
  Emberdoor labels every figure, prices only from a dated `pricing.json`, and attributes per agent
  when the source allows.
- **Configuration surface:** `office.showCost` (default `true`).
- **Acceptance criteria:**
  - Given a fixture with measured usage for two agents and no `pricing.json`, When rendered, Then
    each agent shows its tokens labelled `measured` and cost `UNPRICED`.
  - Given a fixture with no usage events, When rendered, Then tokens show `unknown`.
- **Proposed home:** `emberdoor-office`.
- **Depends on:** M66, M69, 027.
- **Priority:** P1.

#### REQ-ECCP-022 · The office shows memory and handoff state

- **Sources:** control-pane knowledge search and work items; ecc2 `handoff_backlog`, message lanes.
- **User problem:** the user cannot see that learning candidates are piling up, which facts were
  injected into the session, or which handoffs await a reply.
- **Requirement:** an office panel shows pending candidate count (M09 + REQ-ECCP-007), the ids of
  facts injected this session (REQ-ECCP-008 events), `handoff.v2` artifacts by status, and
  undispositioned signals at wave end (M15). Ids and counts only.
- **Improvement over ECC:** derived from contracts and allowlisted events instead of a second
  database.
- **Configuration surface:** `office.showMemory` (default `true`).
- **Acceptance criteria:**
  - Given a fixture with 4 pending candidates and a `handoff.v2` in `awaiting-reply`, When rendered,
    Then the panel shows `4` and the handoff with its `to` agent.
- **Proposed home:** `emberdoor-office`.
- **Depends on:** M66, 007, 008.
- **Priority:** P2.

#### REQ-ECCP-023 · The office shows what is installed and whether it is intact

- **Sources:** `dashboard-web.js` capability tabs, `ecc_dashboard.py` (rows S08, C20).
- **User problem:** the user cannot see at a glance which Emberdoor plugins, agents, skills and hooks
  are enabled and whether any hook script drifted.
- **Requirement:** a static inventory view built from `emberdoor doctor --json` (REQ-ECCP-019) and
  `emberdoor hooks --json` (REQ-ECCP-001): enabled plugins, counts of agents and skills per plugin,
  hooks with their effective state, integrity `match`/`drift`, and asset health labels from
  REQ-ECCP-015. Refreshed on demand, not polled.
- **Improvement over ECC:** shows effective state and integrity, not just a file catalogue.
- **Configuration surface:** none.
- **Acceptance criteria:**
  - Given a fixture where one hook script's hash differs from `integrity.json`, When the view
    renders, Then that hook is marked `drift`.
- **Proposed home:** `emberdoor-office`.
- **Depends on:** M66, 001, 015, 019.
- **Priority:** P2.

#### REQ-ECCP-024 · The office can replay a past session and export a redacted snapshot

- **Sources:** `sessions-cli.js`, `session-inspect.js`, ecc2 timeline (rows S08, C01).
- **User problem:** after the fact, a user (or a bug report) needs to see what happened in a session,
  and M66's replay exists only for tests.
- **Requirement:** the office lists past sessions from `events.jsonl` and replays one through the
  reducer at chosen speed; `office export <session>` **(new)** writes a JSON snapshot containing only
  allowlisted fields, safe to attach to an issue.
- **Improvement over ECC:** replay from the same reducer the live view uses, and an export that is
  safe by construction.
- **Configuration surface:** retention follows M66's size cap and rotation.
- **Acceptance criteria:**
  - Given a fixture session, When replayed, Then the final reducer state equals the live run's state.
  - Given an exported snapshot, When a test checks its keys, Then every key is in the M66 allowlist.
- **Proposed home:** `emberdoor-office`.
- **Depends on:** M66.
- **Priority:** P2.

#### REQ-ECCP-025 · The user is told when an agent needs them

- **Sources:** `stop:desktop-notify`, ecc2 `notifications.rs` (quiet hours, approval events)
  (rows H49, C01).
- **User problem:** an agent waits on an approval (`ask`) or finishes while the user is in another
  window.
- **Requirement:** opt-in notifications driven by the office reducer: an agent waiting on an
  escalation longer than T, a session finished, a budget warning. Delivery through the platform's
  own mechanism where one exists without dependencies (macOS `osascript`, Windows toast through
  PowerShell, Linux `notify-send` if present), else a terminal bell. The notification text is a
  fixed template with ids only, never the assistant's message.
- **Improvement over ECC:** ECC shows 100 characters of the assistant's reply and does nothing on
  plain Linux; Emberdoor's text carries no content and degrades explicitly.
- **Configuration surface:** `office.notify` (default `false`), threshold T *(proposed 60 s — Q-11)*,
  quiet hours.
- **Acceptance criteria:**
  - Given `office.notify: true` and a fixture where an `ask` remains unanswered for T + 1 s, When the
    reducer runs, Then exactly one notification request is emitted with the agent id and no message
    text.
  - Given a platform with no notifier, When a notification is due, Then the fallback is used and
    `emberdoor doctor` reports the notifier as unavailable.
- **Proposed home:** `emberdoor-office`.
- **Depends on:** M66.
- **Priority:** P2.

#### REQ-ECCP-026 · An optional Emberdoor statusline

- **Sources:** `scripts/hooks/ecc-statusline.js`, `lib/statusline-render.js`.
- **User problem:** the enforcement level, the last gate that fired and the context pressure are
  invisible during normal work.
- **Requirement:** `emberdoor statusline` **(new)** prints one line for Claude Code's `statusLine`
  command: enforcement level, last gate fired (id), pending candidates, context-pressure tier and
  budget state, each labelled. It is applied only by `emberdoor profile` with a printed diff, never by
  plugin install.
- **Improvement over ECC:** shows Emberdoor's state rather than only cost; never written into
  settings silently.
- **Configuration surface:** fields to show; applied or not via `emberdoor profile`.
- **Acceptance criteria:**
  - Given a fixture statusline input and metrics, When `emberdoor statusline` runs, Then it prints one
    line within a fixed width and exits 0 within the REQ-ECCP-005 budget.
  - Given `emberdoor profile` applies it, When the test reads settings, Then only the `statusLine` key
    changed and the diff was printed first.
- **Proposed home:** `emberdoor-core` CLI (or `emberdoor-office`).
- **Depends on:** 001, 027.
- **Priority:** P2.

### 4.F Token and context controls

#### REQ-ECCP-027 · Context pressure is signalled, and a checkpoint can be required at a threshold

- **Sources:** `suggest-compact.js`, `ecc-context-monitor.js`, `context-gate.js` (rows H10, H18, H31).
- **User problem:** sessions run into compaction or the context limit in the middle of work, and
  what was in flight is lost or summarised badly.
- **Requirement:** Emberdoor measures context usage from a documented source when one exists (the
  M69 spike decides which; otherwise the figure is `could-not-measure` and nothing fires). At
  configured tiers it injects one note per tier per session. At the top tier, in `checkpoint` mode,
  it instructs the agent to stop at a clean point and write a `handoff.v2` with the session recap
  (REQ-ECCP-009), then prints the resume instruction; `precompact-persist` does the same if
  compaction happens first. It never blocks a tool. Each tier crossing is recorded as
  `context_pressure` (tier only).
- **Improvement over ECC:** ECC derives context from a statusline side file and cost from a
  hard-coded table, with three overlapping hooks. Emberdoor has one hook, a documented source or an
  honest `could-not-measure`, and a contract-backed checkpoint.
- **Configuration surface:** `context.tiers` *(proposed 65/80/90% used — Q-12)*, `context.mode` =
  `off` | `advise` (default) | `checkpoint`.
- **Acceptance criteria:**
  - Given a fixture source reporting 81% used and tiers 65/80/90, When the hook runs twice, Then
    exactly one 80% note is injected and one `context_pressure` event recorded.
  - Given `context.mode: "checkpoint"` and 91%, When the hook runs, Then the note names the
    `handoff.v2` path to write and no tool call is denied.
  - Given no documented source, When the hook runs, Then nothing is injected and `emberdoor doctor`
    reports context pressure as `could-not-measure`.
- **Proposed home:** `emberdoor-core`.
- **Depends on:** M69 spike; 009.
- **Priority:** P1.

#### REQ-ECCP-028 · Skill discovery stays within the eager-token budget at catalogue scale

- **Sources:** `lib/context-profiles.js`, `context-selection.js`, `context-retrieval.js`,
  `context-routing-index.js`, `manifests/context-profiles/*`, `ci/evaluate-context-routing.js`
  (rows S11, C10, C15, H52, H53).
- **User problem:** absorbing hundreds of skills (decision 2026-12-08) means hundreds of skill
  descriptions loaded into every session, which breaks M88's eager budget and the user's context.
- **Requirement:** when the enabled skills' descriptions exceed the eager budget, Emberdoor ships a
  **routed mode**: only a core set (chosen from REQ-ECCP-015 usage and the profile) stays eagerly
  described; the rest are discoverable through an Emberdoor MCP tool `skill_search` **(new)** backed by
  an offline lexical index over names, descriptions and triggers, and `prompt-context.mjs` suggests
  at most K routed skills when a prompt's score passes the routing threshold (Q-13). A CI gate holds routing quality on a frozen
  prompt corpus (top-1, top-3, zero wrong suggestions) and M88's measured eager figure.
- **Improvement over ECC:** ECC's figures are byte estimates over metadata and explicitly
  unobserved (E13). Emberdoor's eager figure is measured (M88), routing quality is gated in CI, and the
  eager set is chosen from usage data.
- **Configuration surface:** `skills.mode` = `eager` | `routed` | `auto` (default `auto`: routed
  only above budget), `skills.eagerSet`, K *(proposed 3 — Q-13)*, routing thresholds *(proposed
  top-3 ≥ 0.88, top-1 ≥ 0.80, ECC's — Q-13)*.
- **Acceptance criteria:**
  - Given 400 fixture skills and `skills.mode: auto`, When `emberdoor tokens --budget` runs, Then the
    eager figure is within M88's budget and the report names the mode.
  - Given the frozen routing corpus, When `node scripts/eval-skill-routing.mjs` **(new)** runs in CI,
    Then it prints top-1, top-3 and wrong-suggestion counts and fails below threshold.
  - Given `skills.mode: eager`, When the same budget check runs over budget, Then it fails with the
    overage, never silently routes.
- **Proposed home:** `emberdoor-core` (MCP tool, index builder), M88 extension.
- **Depends on:** 015; M88.
- **Priority:** P1 — without it the absorption decision contradicts the token budget.

### 4.G Multi-harness (after the Track V gate, D24)

#### REQ-ECCP-029 · A harness capability matrix and adapter record exist before any pilot harness

- **Sources:** `lib/harness-capabilities.js`, `harness-adapter-compliance.js` and its 18 records
  (rows S05b, S12b).
- **User problem:** a user of another harness cannot tell which Emberdoor protections would exist
  there and which would silently disappear.
- **Requirement:** `plugins/emberdoor-core/data/harness-matrix.json` **(new)** lists, per candidate
  harness: hook events available and their payload fields, which Emberdoor gates map to which event,
  which degrade to advisory or are absent, how assets are delivered, a verification command, the
  date verified, sources read and an owner. A validator checks fields, dates and source links;
  documentation is generated from it. No harness is called "supported" unless every Emberdoor gate
  has a stated mapping.
- **Improvement over ECC:** ECC's matrix and records live in code and markdown that disagree in one
  case (E15); Emberdoor's is data, checked, and states lost protections per gate — the honest form of
  M89 limit 8.
- **Configuration surface:** none (data).
- **Acceptance criteria:**
  - Given a matrix row without `verifiedOn` or with a source link that 404s in a recorded check,
    When `validate-assets` runs, Then it fails naming the row.
  - Given the generated page, When it is compared with the data, Then they are equal.
- **Proposed home:** `emberdoor-core` data + site; the pilot-harness milestone D24 requires.
- **Depends on:** Track V gate.
- **Priority:** P1 for the research artefact (it is the prerequisite D24 names), P2 for anything
  built on it.

#### REQ-ECCP-030 · Emberdoor assets are emitted for a pilot harness from a neutral form, with degradation stated

- **Sources:** `lib/agent-ir.js`, `schemas/agent.schema.json`, `agent-convert.js`, the content
  transforms and the 19 install targets (rows S12a, S12b, C12, H54–H57).
- **User problem:** a team using a second harness beside Claude Code wants the same agents, skills
  and gates there.
- **Requirement:** a neutral representation for agents, skills and rules, and one emitter per pilot
  harness (at most two before 1.0, per D24), with golden-file tests. Every emitted asset that loses a
  gate on that harness carries a generated notice naming the gate. Install for the harness uses the
  same install record (M06) and plan (REQ-ECCP-016).
- **Improvement over ECC:** two harnesses done fully instead of nineteen partially; losses stated in
  the asset itself.
- **Configuration surface:** `--target <harness>` on `install.mjs`.
- **Acceptance criteria:**
  - Given the pilot harness, When `node scripts/emit-harness.mjs --target <h>` **(new)** runs, Then
    the output equals the golden files and every asset whose gate is absent carries the notice.
- **Proposed home:** new pilot-harness milestone.
- **Depends on:** 029, 016.
- **Priority:** P2.

#### REQ-ECCP-031 · The kernel MCP server works from any MCP-capable harness

- **Sources:** `memory-mcp.mjs` (`ECC_MEMORY_HARNESS`, `sourceHarness`, `targetHarnesses`) (row S10a).
- **User problem:** a team switching harness loses access to its memory, contracts and runbooks.
- **Requirement:** `plugins/emberdoor-core/mcp/server.mjs` runs unchanged under the pilot harness's MCP
  client; writes record the harness id in `source`; a conformance test drives every tool over stdio
  with no Claude Code present.
- **Improvement over ECC:** one memory model shared across harnesses rather than a parallel vault.
- **Configuration surface:** `EMBERDOOR_HARNESS` environment value recorded in `source`.
- **Acceptance criteria:**
  - Given a stdio client fixture, When it calls `memory_write`, `memory_search`, `contract_validate`
    and `runbook_get`, Then each returns the same result as under Claude Code's fixture.
- **Proposed home:** `emberdoor-core`.
- **Depends on:** 029.
- **Priority:** P2.

#### REQ-ECCP-032 · The agent-surface audit covers other harnesses' configuration

- **Sources:** `mcp-inventory.js` and readers for Claude Code, Codex and OpenCode, with redaction
  (row S06).
- **User problem:** an MCP server or hook configured in another harness on the same machine is an
  unseen part of the attack surface.
- **Requirement:** `emberdoor-core:audit-agent-surface` reads, read-only, the documented configuration
  files of harnesses in the matrix (REQ-ECCP-029), redacts secret-like values with the `guard-write`
  detectors, and lists servers configured in more than one harness.
- **Improvement over ECC:** part of an existing security audit with findings, not a separate list.
- **Configuration surface:** harnesses to include.
- **Acceptance criteria:**
  - Given fixture Codex and Claude configs both defining server `github` with a token, When the audit
    runs, Then `github` is listed for both and the token is `[REDACTED]`.
- **Proposed home:** `emberdoor-core` skill.
- **Depends on:** 029.
- **Priority:** P2.

### 4.H Gate quality and evals

#### REQ-ECCP-033 · Every blocking gate has a measured false-block rate and a regression corpus

- **Sources:** `scripts/dev/gateguard-eval.js` (denials, redundant denials, must-deny bypasses,
  SARIF), `tests/fixtures/gateguard-scenarios/`, `gateguard-report.js` (rows S01b, C19).
- **User problem:** a gate that blocks benign work trains users to turn it off; today nobody knows
  how often each Emberdoor gate does that.
- **Requirement:** `evals/gates/` **(new)** holds, per blocking gate and per project rule template, a
  frozen corpus of benign and harmful tool-call payloads (hash-pinned). `emberdoor gates eval`
  **(new)** replays them through the hooks without a model and reports per gate: true blocks, false
  blocks, misses, with Wilson intervals. CI fails when a gate's false-block count rises or a
  must-block is missed. This complements M83, which measures prevention on rule corpora but not
  false blocks on benign work.
- **Improvement over ECC:** ECC measured one gate on a branch with a synthetic corpus and published
  no false-block rate; Emberdoor measures every gate, in CI, with the method beside the figure.
- **Configuration surface:** none (corpus and thresholds in the repository).
- **Acceptance criteria:**
  - Given the corpus, When `emberdoor gates eval --json` runs, Then each gate reports counts and an
    interval, and the corpus sha256 matches the pinned value.
  - Given a change that makes `rm-recursive-force` match `rm -r build/` without `-f`, When CI runs,
    Then the job fails naming the new false block.
  - Given a gate's default is proposed to move from `escalate` to `deny` (or `lateralStrike` to
    `block`), When the proposal is reviewed, Then a recorded false-block figure from this eval is
    required (rule added to `AUTHORING.md`).
- **Proposed home:** `emberdoor-core` + `evals/`; extends M83.
- **Depends on:** 001; M83.
- **Priority:** P1 — it is how "no weak points" becomes a number instead of a claim.

#### REQ-ECCP-034 · Eval runs carry receipts and can be re-scored offline

- **Sources:** `lib/eval-harness/{capsule,envelope,receipt,replay}.js`,
  `schemas/capsule-envelope.schema.json` (rows S13, C11).
- **User problem:** a published eval figure cannot be checked later: which dataset, which Emberdoor
  version, which hooks, which model produced it?
- **Requirement:** every run file under `evals/runs/` carries a receipt: dataset sha256, Emberdoor
  version and commit, `integrity.json` digest, Claude Code version, model ids, arms, start and end,
  and the sha256 of each recorded output. `node evals/<suite>/run.mjs --rescore <run>` **(new)**
  recomputes every score from recorded outputs without any model call and must reproduce the
  published figures exactly. A receipt is append-only: a run file whose receipt does not match its
  content fails validation.
- **Improvement over ECC:** ECC's capsule library is thorough but has no dataset and no published
  run; Emberdoor applies the receipt to the evals it actually publishes (M83, M84).
- **Configuration surface:** none.
- **Acceptance criteria:**
  - Given a run file, When one recorded output byte changes, Then `--rescore` fails naming the item.
  - Given an unchanged run file, When `--rescore` runs, Then every published figure is reproduced.
- **Proposed home:** `evals/`; M84 extension. A contract, if needed, is a new `vN` file.
- **Depends on:** M84.
- **Priority:** P2.

### 4.I Coordination

#### REQ-ECCP-035 · Parallel agents are warned before they edit the same code

- **Sources:** `lib/agent-proximity/*`, `proximity-tick.js`, `coordination-inventory.js`,
  `worktree-lifecycle.js` predicted conflicts (rows S09b, S14a).
- **User problem:** in a wave of parallel agents in separate worktrees, two agents change the same
  lines and the conflict appears only at convergence.
- **Requirement:** at wave checkpoints, `emberdoor-orchestrator` runs an overlap check across the
  wave's worktrees (same files changed, predicted merge conflict via `git merge-tree`) and records an
  advisory `signal` for the owners; the office shows the pair. No message is injected into another
  agent's context automatically.
- **Improvement over ECC:** uses git's own conflict prediction and Emberdoor's signal routing instead
  of a heuristic airspace model with automatic steer/hold messages.
- **Configuration surface:** `orchestration.overlapCheck` (default `true` in multi-worktree waves).
- **Acceptance criteria:**
  - Given two fixture worktrees that change the same function, When the check runs, Then one signal
    names both worktrees and the file, and `git merge-tree` predicted a conflict.
  - Given non-overlapping changes, When it runs, Then no signal is recorded.
- **Proposed home:** `emberdoor-core` orchestration (playbooks).
- **Depends on:** M15 signals.
- **Priority:** P2.

### 4.J Asset hygiene

#### REQ-ECCP-036 · Shipped assets contain no invisible Unicode, no personal paths and no unknown hook keys

- **Sources:** `ci/check-unicode-safety.js`, `ci/validate-no-personal-paths.js`,
  `ci/check-hooks-schema-keys.js` (row S16a).
- **User problem:** an invisible or bidirectional character in an agent or skill can hide
  instructions from a reviewer; a personal absolute path leaks a maintainer's username; an unknown key
  in `hooks.json` is reported as an error when Claude Code loads the plugin.
- **Requirement:** `scripts/validate-assets.mjs` fails on: zero-width and bidirectional-control
  characters in any shipped text file (with an explicit allowlist for files that need them, e.g.
  Italian or RTL documentation); absolute home-directory paths for macOS, Linux and Windows users in
  shipped files; keys in any plugin's `hooks.json` outside the set the Claude Code hooks reference
  documents.
- **Improvement over ECC:** folded into the one validator that already gates every commit.
- **Configuration surface:** the allowlist file.
- **Acceptance criteria:**
  - Given a fixture agent file containing U+202E, When `node scripts/validate-assets.mjs` runs, Then
    it fails naming the file, line and code point.
  - Given a skill containing `/Users/alice/`, When it runs, Then it fails naming the file.
  - Given a `hooks.json` with a `description` key on an entry, When it runs, Then it fails naming the
    key.
- **Proposed home:** `scripts/validate-assets.mjs`.
- **Depends on:** none.
- **Priority:** P1 — three validator rules, and an injection vector matters more once hundreds of absorbed skills
  arrive.


## 5. Puzzle fit

### 5.1 How the requirements attach to the kernel

| Kernel piece (exists today) | Requirements that attach to it | How they attach |
|---|---|---|
| **Gates** (`guard-bash`, `guard-write`, `connector-gate`, `stop-verify`, `subagent-firewall`, `.emberdoor/overrides.json`, `enforcement`) | 001, 002, 003, 004, 005, 006, 033 | 001 makes every gate and hook listable from one registry; 002 lets the user add gates as data, reusing the existing decision functions, override file and metric kinds; 003 adds rules to the existing `guard-bash` table; 004 and 005 set the failure and latency contract every gate (old and new) must meet; 033 proves each gate's false-block rate before its default is raised. Nothing adds a second decision path. |
| **Metrics log** (`.emberdoor/metrics/events.jsonl`, `recordMetric`, the M87 allowlisted `gates report`) | 007, 008, 009, 015, 020, 021, 024 | Every new signal is a new allowlisted event `kind` on the same log, never a new file per feature. Learning candidates (007), fact-usage statistics (008), skill outcomes (015) and the office panels (020, 021) are all *reads* of that log. This keeps one redaction boundary. |
| **Memory** (`fact.v1`, `memory_write`, `memory_search`, `memory_index`, `INDEX.md` ≤ 4000 tokens, `memory-curator`, correction candidates M09) | 007, 008, 010, 012, 013, 014 | Everything new enters as a **candidate** in gitignored scratch, beside the M09 correction candidates, and only `memory-curator` promotes it. Confidence stays the `high/medium/low` enum of `fact.v1` (frozen); usage statistics live in events, not in the fact. User scope (013) is a second *root* for the same T1 tier, not a fifth tier. Episodic recall (010) searches records that already exist. |
| **Contracts** (`handoff.v2`, `check-result.v1`, `plan.v1`, `requirement.v1`) | 009, 019, 027, 034 | The session recap (009) and the context checkpoint (027) are written as `handoff.v2` artifacts where they hand work on, so the orchestrator and M66 read them with no new contract. Doctor JSON (019) emits `check-result.v1`. Eval receipts (034) may need a new contract version; the rule "never edit a published schema, add vN+1" applies. |
| **Runbooks** (`runbook_list`, `runbook_get`, prompt-context trigger) | 014, 018 | Evolution proposals (014) can draft a runbook; instruction-surface health (018) checks runbook references the way it checks rule references. |
| **Orchestration** (`emberdoor-orchestrator`, playbooks, waves, `subagent-firewall`, worktrees) | 027, 035 | The context checkpoint is the single-session analogue of a wave boundary; the overlap advisory (035) runs at wave convergence. |
| **Install record and doctor** (M06, M07, `integrity.json`) | 016, 017, 018, 019, 032 | The plan preview (016) is the dry-run of the same operations `install-state.json` records; doctor gains sections, not a second tool. |
| **Token accounting** (M69 `usage`/`model_switch`, `emberdoor tokens`, M88 budgets) | 005, 021, 027, 028 | Every figure keeps the `estimated`/`measured` label. 028 is the mechanism that keeps M88's eager budget true once hundreds of absorbed skills exist. |
| **M66 office** (record-only hooks, `events.jsonl`, reducer, two renderers) | 020–026 | All are reducer extensions over allowlisted events: no new hook decides anything, the office stays outside every gate, and its validator rule (no `permissionDecision`) still holds. |

### 5.2 How the requirements depend on each other

```
004 failure policy ──> 001 registry ──┬─> 002 project rules ──> 018 instruction health
                                      │          └──> 014 evolution (drafts rules)
                                      ├─> 033 gate eval (with M83)
                                      └─> 005 latency budget
                                └──> 026 statusline, 023 capability view
M09 candidates ──> 007 event candidates ──> 008 fact usage ──> 012 export/import ──> 013 user scope
009 session recap ──> 010 episodic recall ──> 011 transcript recall (opt-in)
                 └──> 024 office history
M69 usage ──> 021 office cost ──> 027 context pressure ──> 026 statusline
015 asset health ──> 028 skill routing (which skills stay eager)
029 capability matrix ──> 030 IR emitters ──> 031 kernel MCP across harnesses ──> 032 cross-harness inventory
016 plan preview <── 028 (token cost per plugin) ; 017 recommender ──> 016
036 asset hygiene — independent, can ship first
```

### 5.3 Where each would naturally land (proposed, not decided)

| Phase / track | Requirements | Why there |
|---|---|---|
| **Track V (now, Phase 1 tail)** — only what supports the D22 mechanism and its honesty | 004, 003, 036, 001, 033 | They harden or measure the gates that Track V puts in front of testers; 004 and 003 have no dependencies, 001 needs only 004, and 033 needs 001 and M83 (itself a Track V milestone). |
| **Phase 1 kernel, after M69** | 005, 007, 008, 009, 016, 027 | Kernel-only, no new plugin, no new contract; each reads an existing log or adds an allowlisted event kind. |
| **M66 extension (Phase 2 start)** | 020, 021, 022, 023, 024, 025, 026 | M66 is the first Phase 2 milestone and is opt-in; these are additions to its reducer and panels. |
| **Phase 2 (after the Track V gate)** | 002, 018, 010, 012, 014, 015, 017, 019, 028, 035, 006 | Feature breadth; 002 and 028 are the largest and most valuable; 018 follows 002 because its "enforced by" column reads project rules. |
| **After Track V, with the pilot-harness milestone (D24)** | 029 first, then 030, 031, 032 | D24 allows 1–2 pilot harnesses only after the gate; 029 is the research artefact that milestone needs. |
| **After 1.0 or on demand** | 011, 013 | Both widen the privacy surface (raw transcripts, a home-directory memory root) and need their own threat model. |

### 5.4 Memory: each ECC function and its Emberdoor shape

| ECC function | ECC mechanism | Emberdoor shape (one model) | Requirement |
|---|---|---|---|
| Notice repeated behaviour | observations of every tool call + background model | counted patterns over allowlisted gate/contract/override events | 007 |
| Hold a learned pattern | instinct file with model-written confidence | `fact.v1` written by `memory-curator` from a candidate | 007 (existing curator) |
| Strengthen or weaken a pattern | documented, not implemented | recall/injection statistics per fact id → curator proposals | 008 |
| Load relevant patterns | SessionStart injection, ≤ 6, ranked | `prompt-context.mjs` targeted recall, ≤ 5 per prompt (exists) | — (EXISTS) |
| Carry state to the next session | session `.tmp` files with user messages, LLM summaries | mechanical allowlisted session record; `handoff.v2` for real handoffs | 009 |
| Recall past sessions | none (id/alias lookup only) | `memory_search source: episodes` with citations; opt-in transcript recall | 010, 011 |
| Share across projects | instinct export/import, global promotion | hash-checked bundle → candidates; opt-in user-scope root, same tier | 012, 013 |
| Turn patterns into assets | `/evolve --generate` without approval | validated, cited, inert proposals (rule, runbook, skill) | 014 |
| Know which skills work | skill-run tracker and health | skill/agent outcome events and `emberdoor assets health` | 015 |
| Share across harnesses | memory vault with harness fields | the kernel MCP server under other harnesses | 031 |

## 6. Weaknesses register ("no weak points" turned into a list)

Each weakness gets either a requirement that removes it or a published limit. None is claimed away.

### 6.1 Weaknesses of ECC's platform machinery (what Emberdoor must not copy)

| # | Weakness (observed at commit 4adeee6) | Evidence | Emberdoor stance |
|---|---|---|---|
| E1 | Four memory systems (observations, instincts, session files, vault) with four storages and no shared retrieval | §2.4 | One memory model; every new input is a candidate in the same pipeline (007–014) |
| E2 | Documented confidence reinforcement and decay are not implemented; the model writes the number | `observer.md`, SKILL.md vs `instinct-cli.py` | 008: usage is measured from events; confidence changes only through the curator |
| E3 | Instinct import has no signature, author or trust check; bodies imported verbatim | `instinct-cli.py` import | 012: imports land as candidates with a content hash; text is labelled untrusted; never injected before review |
| E4 | Evolution writes generated skills/agents with no approval step | `/evolve --generate` | 014: proposals only, under scratch, validator-checked, human acceptance |
| E5 | Observations record tool input and output (5000 chars each); activity rows record full Bash commands, truncated Write content, file paths and diff previews; protection is regex redaction | `observe.sh`, `session-activity-tracker.js` | Allowlist, not denylist: Emberdoor events carry ids and counts, never tool input (M66, M69, M87 pattern). 007 derives learning from its own events only |
| E6 | Session summary files have no secret redaction found; LLM summaries send the last 25 turns to a model via `claude -p` | `session-end.js`, `llm-summary.js` | 009 is mechanical and allowlisted; no model call |
| E7 | Hooks fail open on any error (except named safety hooks) | dispatcher code | Emberdoor already fails closed on gate crash and unreadable input (`failClosedOnCrash`, `failClosed` in `lib/emberdoor.mjs`); 004 publishes the per-hook policy |
| E8 | Metrics hooks (cost tracker, metrics bridge) run even under the `minimal` profile; activity is per Claude session, never per subagent | `hooks.json`, dispatcher | Emberdoor metrics exist only after `emberdoor init`; M66 attributes per `agent_id` |
| E9 | Control pane actions are on by default and `--host` is not checked for loopback; no auth token, no CSP | `control-pane/server.js` | M66 is read-only, refuses non-loopback binds, requires a per-run token and a CSP (already in M66 exit criteria); 023–025 keep it read-only |
| E10 | Plan canvas loads a script from a public CDN | `plan-canvas` | M66 "nothing fetched from outside" test; declined for Emberdoor |
| E11 | Setup silently writes `includeCoAuthoredBy: false` into user settings | `claude-commit-attribution.js` | 016: every settings edit is listed in the plan before it happens; Emberdoor never edits user settings outside `emberdoor profile` with a printed diff |
| E12 | Auto-update pulls the source clone with no signature, tag or commit pinning | `auto-update.js` | Declined; updates go through the plugin marketplace; integrity manifest (M07) detects drift |
| E13 | Context-profile token savings are estimates (bytes ÷ 4) and explicitly unobserved | `context-profiles.js`, design doc | 028 and M88: measured figures with method and date, or labelled `estimated` |
| E14 | Composite readiness scores (0–10 per category) from file-presence checks | `harness-audit.js` | Declined: Emberdoor reports checks and counts with `could-not-measure`, never a composite score (019) |
| E15 | Code and docs disagree in several places (prompts said to be captured but are not; governance capture said to write a table but prints to stderr; hooks copied to harnesses the matrix says have none) | memory and dashboard read-outs | 001 and 029 derive documentation from data that CI checks |
| E16 | Two SQLite state stores with overlapping `sessions` tables and no retention | `state.db`, `ecc2.db` | Emberdoor keeps JSONL logs with caps; no database dependency (kernel stays stdlib) |
| E17 | Platform breadth before depth: 19 install targets, ten without any hook delivery, a Rust alpha and an unused Python library in the same repository | §2.6, §2.7 | D24 ordering; 029 states per harness what is lost |

### 6.2 Weaknesses of Emberdoor in this area

| # | Weakness | Evidence | Requirement or published limit |
|---|---|---|---|
| F1 | The roadmap's draft M89 limit 5 ("hooks fail open on unreadable input") disagrees with the code and with the published `security.md`, which both say the gates deny | `lib/emberdoor.mjs` `failClosed`; `site/.../project/security.md` line 62; ROADMAP M89 | 004 — correct the roadmap text before the limits page takes it |
| F2 | No stdin idle deadline or size limit: `readStdinText` waits for end-of-input, so a caller that never closes stdin leaves a gate waiting until the harness timeout | `lib/emberdoor.mjs` `readStdinText` (grep for a timeout found none) | 004 |
| F3 | No single place lists every hook with its id, class, current effective state and the key that changes it; `gates.md` is hand-written | `site/.../concepts/gates.md` | 001 |
| F4 | Users cannot add their own mechanical rules without writing a hook | — | 002 |
| F5 | `git commit --no-verify` and `core.hooksPath` overrides are not gated, so the project's own pre-commit checks can be skipped silently | `guard-bash.mjs` rule table | 003 |
| F6 | Hook latency is measured only for the planned office hooks (M66), not for the gates every user pays for | ROADMAP M66 | 005 |
| F7 | Nothing records which facts are actually retrieved per id (`memory_search` logs only a hit count), so `prune`'s "never retrieved" cannot be exact | `mcp/server.mjs` `recordMetric(... hits)` | 008 |
| F8 | A new session does not know what the last one did beyond facts and git; there is no session recap | `session-start.mjs` | 009 |
| F9 | No episodic recall of any kind | — | 010, 011 |
| F10 | No install dry-run: `install.mjs` writes on first run | `scripts/install.mjs` | 016 |
| F11 | Doctor checks the Emberdoor layer, not the user's whole instruction surface (CLAUDE.md chain, rules, settings hooks) for broken references and size | `bin/emberdoor.mjs doctor` | 018 |
| F12 | Absorbing hundreds of skills (decision 2026-12-08) will break M88's eager budget unless discovery is routed | M88 budget ≤ 1,000 eager tokens for three plugins | 028 |
| F13 | Claude Code only | M89 limit 8 | 029–032 after Track V; until then the limit stays published |
| F14 | False-block rates of the gates are not measured on benign corpora (M83 measures prevention, not false blocks) | ROADMAP M83 | 033 |
| F15 | No validator rejects invisible or bidirectional Unicode or personal absolute paths in shipped assets | `scripts/validate-assets.mjs` (grep found none) | 036 |
| F16 | The office (M66) will show work but not gate outcomes, cost or context pressure | ROADMAP M66 outcome list | 020, 021 |
| F17 | The hook surface is decided by the harness: shell writes route around `Write|Edit` hooks | R26, M82 | M82 (planned); limit stays published |
| F18 | Hooks are not a sandbox | M89 limit 1 | published limit; 002 inherits it and must say so |

## 7. Open questions for the maintainer

Each question blocks a default value or a scope choice. None is answered here on the maintainer's
behalf. Format: question — what it blocks — awaiting.

| # | Question | Blocks | Awaiting |
|---|---|---|---|
| Q-1 | What per-regex time limit should project rules have? ECC uses 25 ms; is that the number, and is a timeout on a `warn` rule silent or reported? | REQ-ECCP-002 | maintainer |
| Q-2 | Are 1 MiB maximum payload and 3000 ms stdin idle deadline acceptable defaults for every hook, and may users lower but never raise them? | REQ-ECCP-004 | maintainer |
| Q-3 | Is the M66 ADR threshold (p95 ≤ 100 ms per hook on Windows) the budget for **all** Emberdoor hooks, or only for the office's record-only hooks? Is there a per-event total? | REQ-ECCP-005 | maintainer |
| Q-4 | After how many consecutive MCP failures, in what window, should calls to that server be held (asked)? | REQ-ECCP-006 | maintainer |
| Q-5 | How many distinct sessions make a pattern worth a candidate (ECC's prompt says 3)? | REQ-ECCP-007 | maintainer |
| Q-6 | Over how many sessions is usage measured, and after how many sessions without recall is a fact proposed for retirement? | REQ-ECCP-008 | maintainer |
| Q-7 | Session recap: token cap for the injected block, maximum age for injection, and retention of records? | REQ-ECCP-009 | maintainer |
| Q-8 | Maximum import bundle size? | REQ-ECCP-012 | maintainer |
| Q-9 | How many related facts make an evolution proposal? | REQ-ECCP-014 | maintainer |
| Q-10 | Asset health windows and the "declining" threshold (ECC: 7/30 days, 0.1)? | REQ-ECCP-015 | maintainer |
| Q-11 | How long may an agent wait on an approval before the office notifies? | REQ-ECCP-025 | maintainer |
| Q-12 | Context-pressure tiers (ECC mixes 35%/25% remaining, 90%/96% used)? Should `checkpoint` ever be the default? | REQ-ECCP-027 | maintainer |
| Q-13 | Routing: how many suggestions per prompt, and are ECC's routing thresholds (top-3 ≥ 0.88, top-1 ≥ 0.80, zero wrong loads) the bar? Which skills form the eager core? | REQ-ECCP-028 | maintainer |
| Q-14 | §9 rejects "automatic skills learned from logged prompts". Does the maintainer agree that REQ-ECCP-007 (counted events, curator review, no prompts) is outside that rejection, or does it need a §11 revision entry first? | REQ-ECCP-007, 014 | maintainer |
| Q-15 | Should project rules (REQ-ECCP-002) committed to git be trusted by default? ECC distrusts tracked rules because opening a repository must not activate its instructions; in Emberdoor, rules can only restrict, but their messages still reach the model. | REQ-ECCP-002 | maintainer |
| Q-16 | A third-party episodic-memory plugin is installed on the maintainer's machine. Should Emberdoor's episodic recall (010/011) stay limited to Emberdoor's own records, so the two do not compete, or replace it? | REQ-ECCP-010, 011 | maintainer |
| Q-17 | Which one or two pilot harnesses (D24) should REQ-ECCP-029 research first? No harness milestone exists in the roadmap today (§11 open item). | REQ-ECCP-029–032 | maintainer |
| Q-18 | The roadmap's M89 limit 5 says hooks fail open on unreadable input; the code and `security.md` say the gates deny and other hooks give no opinion. May the roadmap text be corrected to the `security.md` wording? | REQ-ECCP-004 | maintainer |
| Q-19 | Should the statusline (026) and notifications (025) live in `emberdoor-office` (opt-in, outside gates) or in the kernel CLI? | REQ-ECCP-025, 026 | maintainer |

### 7.1 Facts proposed for memory (not written — the brief confines this agent to its worktree)

These are candidates for `memory-curator`, to be written through `memory_write` from the main
checkout if the maintainer agrees:

- `constraint` — "ECC 2.2.3 (commit 4adeee6) implements no code that changes instinct confidence
  after creation; reinforcement and decay exist only in its documentation." Source: this file §2.6.
- `constraint` — "Emberdoor gates deny on crash and on unreadable input (`failClosed`,
  `failClosedOnCrash` in `plugins/emberdoor-core/lib/emberdoor.mjs`); only record-only hooks fail open."
  Source: code read 2026-12-08, matching `site/.../project/security.md`; the roadmap's M89 limit 5
  draft says otherwise.
- `decision` candidate — "ECC capabilities are absorbed as candidates, usage statistics and
  allowlisted records within the single `fact.v1` model; no second memory system." Needs the
  maintainer's confirmation (Q-14).

### 7.2 Traceability status

- No `requirement.v1` artifacts were written to `.emberdoor/blackboard/` and no facts were written:
  the brief allows one deliverable file and forbids touching the main checkout, where the MCP server
  writes. The 36 requirements are therefore **not yet contract-validated**; validating them is the
  first step when they are accepted.
- Requirement → test traceability: none of the 36 has a test yet (all are proposed). The
  `@REQ-[0-9]{4}` tag convention does not match the `REQ-ECCP-NNN` format; tests for accepted
  requirements should carry `@REQ-ECCP-NNN` and the traceability grep in the `write-requirements`
  skill must be widened to that pattern. Until then the matrix is **unverified**.

## Appendix A — Inventory with one verdict per row

Verdict vocabulary (shared brief): **EXISTS** (cite path) · **PLANNED** (cite milestone) · **GAP**
(cite REQ) · **DECLINE** (reason). Emberdoor paths are relative to the repository root.

### A.1 Hooks (57 rows: 50 registered hook units, 3 unregistered hook scripts, 4 per-harness hook files)

Columns: event · hook id · what it does · class (B = blocks, A = advisory, M = mutates, R = record-only) · profiles · failure mode, with the `hooks.json` timeout in seconds where one is set ("open" = the hook exits 0 with no opinion on its own error; "closed" = it blocks) · verdict.

| # | Event | Hook id | What it does | Class | Profiles | Failure mode (timeout) | Verdict |
|---|---|---|---|---|---|---|---|
| H01 | PreToolUse | `pre:bash:dispatcher` | runs the six Bash sub-hooks in one process; truncated input or dispatcher error blocks | B (container) | all | closed on truncated input or dispatcher error; a sub-hook crash is skipped (open) | EXISTS — `plugins/emberdoor-core/hooks/guard-bash.mjs` is already one process per Bash call |
| H02 | PreToolUse | `pre:bash:block-no-verify` | blocks `--no-verify`, `-c core.hooksPath=` and command-supplied git aliases, including in `\| sh` pipelines | B | all | closed (also blocks when its shell-analysis budget is exceeded) | GAP — REQ-ECCP-003 |
| H03 | PreToolUse | `pre:bash:auto-tmux-dev` | rewrites dev-server commands to run in a detached tmux session (or `start` on Windows) | M | standard, strict | open | DECLINE — silently rewrites the user's command; environment-specific |
| H04 | PreToolUse | `pre:bash:tmux-reminder` | suggests tmux for long-running commands | A | strict | open | DECLINE — terminal-multiplexer preference, not a rule |
| H05 | PreToolUse | `pre:bash:git-push-reminder` | reminds to review before `git push` | A | strict | open | DECLINE — advisory noise; force-push is already gated (`git-push-force` in `guard-bash.mjs`) |
| H06 | PreToolUse | `pre:bash:commit-quality` | on `git commit`, lints staged files; blocks on `debugger`, possible secrets or linter failure | B | strict | open on internal error | DECLINE — duplicates the project's own pre-commit; REQ-ECCP-003 keeps those from being bypassed, `guard-write` catches secrets at write time |
| H07 | PreToolUse | `pre:bash:gateguard-fact-force` | denies destructive commands until rollback and affected files are stated; gates the first routine command per session | B | standard, strict | closed on truncated input; open if state cannot be persisted (5 s) | EXISTS — destructive rules in `plugins/emberdoor-core/hooks/guard-bash.mjs` (gate quality measured by REQ-ECCP-033) |
| H08 | PreToolUse | `pre:powershell:gateguard-fact-force` | the same for PowerShell | B | standard, strict | closed on truncated input (5 s) | EXISTS — `guard-bash.mjs` on `PowerShell` with `lib/pwsh-scan.mjs` (M05) |
| H09 | PreToolUse | `pre:write:doc-file-warning` | warns on ad-hoc `.md`/`.txt` files outside structured directories | A | standard, strict | open (30 s) | GAP — REQ-ECCP-002 (expressible as a user rule, not a default) |
| H10 | PreToolUse | `pre:edit-write:suggest-compact` | suggests `/compact` by tool count and token signal | A | standard, strict | open (30 s) | GAP — REQ-ECCP-027 |
| H11 | PreToolUse | `pre:observe:continuous-learning` | async capture of every tool call's input into observations | R | standard, strict | open; async, killed after 9 s (10 s) | GAP — REQ-ECCP-007 (learning from Emberdoor's own events; tool input never recorded) |
| H12 | PreToolUse | `pre:governance-capture` | opt-in detection of secrets, sensitive paths and approval-worthy operations, printed to stderr | R | standard, strict | open (10 s) | EXISTS — gate events in `.emberdoor/metrics/events.jsonl` and `plugins/emberdoor-business/hooks/action-ledger.mjs` |
| H13 | PreToolUse | `pre:config-protection` | blocks edits to existing linter/formatter configs | B | standard, strict | closed on truncated input (5 s) | EXISTS — default `protectedPaths` in `plugins/emberdoor-core/lib/emberdoor.mjs` (M08) |
| H14 | PreToolUse | `pre:mcp-health-check` | probes an MCP server and blocks calls during back-off when unhealthy | B | standard, strict | closed on truncated input; `ECC_MCP_HEALTH_FAIL_OPEN` makes it open (30 s) | GAP — REQ-ECCP-006 |
| H15 | PreToolUse | `pre:edit-write:gateguard-fact-force` | denies the first edit of each file until investigation facts are given | B | standard, strict | closed on truncated input or doubt; open if state cannot be persisted (5 s) | EXISTS — read-before-write in `plugins/emberdoor-core/hooks/guard-write.mjs` + `track-read.mjs` (M08; escalates instead of denying) |
| H16 | PreToolUse | `pre:hookify-runtime` | evaluates user rule files before tools | B/A | all | open on bad config; closed when a block rule regex times out (10 s) | GAP — REQ-ECCP-002 |
| H17 | UserPromptSubmit | `prompt:hookify-runtime` | evaluates user prompt rules | B/A | all | as H16 (10 s) | GAP — REQ-ECCP-002 |
| H18 | UserPromptSubmit | `user-prompt:context-gate` | opt-in checkpoint-and-restart protocol at ≥ 90% context | A | standard, strict | open (10 s) | GAP — REQ-ECCP-027 |
| H19 | PreCompact | `pre:compact` | writes an LLM summary into the session file | R | standard, strict | open; falls back to a log line (30 s) | GAP — REQ-ECCP-009 (mechanical, no model call) |
| H20 | SessionStart | `session:start` | injects prior session summary, instincts, learned skills, package manager; 8000-char cap | A | all | open | GAP — REQ-ECCP-009 |
| H21 | SessionStart | `session-start:plan-canvas-sessions` | lists open plan-canvas reviews | A | standard, strict | open (30 s) | DECLINE — plan canvas declined (row S15) |
| H22 | PostToolUse | `post:dispatcher:sync` | runs eight synchronous post-tool sub-hooks in one process | container | per sub-hook | open; a sub-hook non-zero exit is reported and the rest continue (30 s) | GAP — REQ-ECCP-005 (consolidation as a latency remedy) |
| H23 | PostToolUse | `post:dispatcher:async` | runs four background post-tool sub-hooks in one process | container | per sub-hook | open; async (45 s) | GAP — REQ-ECCP-005 |
| H24 | PostToolUse | `post:hookify-runtime` | user rules after a tool ran | A/B | all | as H16 | GAP — REQ-ECCP-002 |
| H25 | PostToolUse | `post:edit:design-quality-check` | warns when UI edits look like generic templates | A | standard, strict | open | DECLINE — taste heuristic; `emberdoor-dev:ux-review` and `ux-architect` exist |
| H26 | PostToolUse | `post:edit:accumulator` | remembers edited JS/TS files for the Stop formatter | R | standard, strict | open | DECLINE — only feeds H44 |
| H27 | PostToolUse | `post:edit:console-warn` | reports `console.log` lines | A | standard, strict | open | DECLINE — language lint belongs to the project's linter |
| H28 | PostToolUse | `post:governance-capture` | as H12 after the tool | R | standard, strict | open | EXISTS — `plugins/emberdoor-business/hooks/action-ledger.mjs` |
| H29 | PostToolUse | `post:session-activity-tracker` | one row per tool call with command text, truncated parameters, paths and diff previews | R | standard, strict | open | DECLINE — records tool input; contradicts Emberdoor's allowlist rule (weakness E5) |
| H30 | PostToolUse | `post:ecc-metrics-bridge` | per-session temp file with cost, tokens, files modified, last tools, context remaining | R | all | open | EXISTS — `plugins/emberdoor-core/lib/usage.mjs`, `emberdoor usage`, `emberdoor tokens` (M69; the context-remaining part is REQ-ECCP-027) |
| H31 | PostToolUse | `post:ecc-context-monitor` | context, cost, scope and loop warnings | A | standard, strict | open | GAP — REQ-ECCP-027 |
| H32 | PostToolUse | `post:bash:dispatcher` | runs the four post-Bash sub-hooks | container | all | open; async | DECLINE — container; its children are verdicted H33–H36 |
| H33 | PostToolUse | `post:bash:command-log-audit` | appends redacted commands to a log | R | per dispatcher | open | EXISTS — `plugins/emberdoor-business/hooks/action-ledger.mjs` (allowlisted) |
| H34 | PostToolUse | `post:bash:command-log-cost` | appends commands to a cost log | R | per dispatcher | open | EXISTS — `plugins/emberdoor-core/lib/usage.mjs` (counts, never commands) and `emberdoor-economics:ai-spend-report` |
| H35 | PostToolUse | `post:bash:pr-created` | prints the PR URL and a review command | A | standard, strict | open | DECLINE — low value |
| H36 | PostToolUse | `post:bash:build-complete` | prints a build-complete message | A | standard, strict | open | DECLINE — low value |
| H37 | PostToolUse | `post:quality-gate` | per-file formatter/linter check, optional fix | A/M | standard, strict | open; async | DECLINE — project tooling; `stop-verify.mjs` already requires evidence before claims |
| H38 | PostToolUse | `post:observe:continuous-learning` | async capture of tool output into observations | R | standard, strict | open; async | GAP — REQ-ECCP-007 |
| H39 | PostToolUse | `post:skill:track` | records a Skill run and its outcome | R | standard, strict | open; async | GAP — REQ-ECCP-015 |
| H40 | PostToolUseFailure | `post:mcp-health-check` | marks a failing MCP server unhealthy, optional reconnect | R | standard, strict | open (30 s) | GAP — REQ-ECCP-006 |
| H41 | PostToolUseFailure | `post:skill:track` | records a failed Skill run | R | standard, strict | open (30 s) | GAP — REQ-ECCP-015 |
| H42 | Stop | `stop:hookify-runtime` | user completion rules can warn or request another turn | A/B | all | as H16 (10 s) | GAP — REQ-ECCP-002 |
| H43 | Stop | `stop:plan-canvas-pending` | blocks the stop to deliver browser feedback | B | all | open (30 s budget) | DECLINE — plan canvas declined |
| H44 | Stop | `stop:format-typecheck` | batch-formats and typechecks files edited in the turn | M | standard, strict | open; 270 s internal budget (300 s) | DECLINE — silently rewrites source at turn end; project tooling |
| H45 | Stop | `stop:check-console-log` | warns about `console.log` in modified files | A | standard, strict | open (30 s) | DECLINE — language lint |
| H46 | Stop | `stop:session-end` | writes or updates the session summary file | R | all | open; async (10 s) | GAP — REQ-ECCP-009 |
| H47 | Stop | `stop:evaluate-session` | opt-in, once per session, asks the agent to extract patterns | B (opt-in) | all | open (10 s) | GAP — REQ-ECCP-007 |
| H48 | Stop | `stop:cost-tracker` | appends cumulative token and cost rows per session | R | all | open; async (10 s) | EXISTS — `emberdoor usage ingest` (`plugins/emberdoor-core/lib/usage.mjs`, M69) and `emberdoor-economics:ai-spend-report` |
| H49 | Stop | `stop:desktop-notify` | desktop notification with the first line of the reply | A | standard, strict | open; async (10 s) | GAP — REQ-ECCP-025 |
| H50 | SessionEnd | `session:end:marker` | lifecycle marker; stops the observer when no leases remain | R | all | open; async (10 s) | EXISTS — `plugins/emberdoor-core/hooks/session-end.mjs` |
| H51 | (unregistered) | `insaits-security-monitor` | opt-in third-party security monitor, blocks on critical findings | B | manual | open by default (`INSAITS_FAIL_MODE`), 14 s wrapper timeout | DECLINE — owned by the security parity analysis; third-party service |
| H52 | (unregistered) | `context-prompt-suggestions` | suggests up to 3 skills per prompt from the routing index | A | opt-in | open; 150 ms budget, 1000 ms max | GAP — REQ-ECCP-028 |
| H53 | (unregistered) | `context-routing-index` | builds the skill routing index at session start | R | opt-in | open; async | GAP — REQ-ECCP-028 |
| H54 | Codex | `hooks/codex-hooks.json` (1 entry) | SessionStart bootstrap | A | — | harness-defined | GAP — REQ-ECCP-030 (after Track V) |
| H55 | Qoder | `hooks/qoder-hooks.json` (1 entry) | SessionStart bootstrap | A | — | harness-defined (30 s) | GAP — REQ-ECCP-030 |
| H56 | Antigravity | `hooks/antigravity-hooks.json` (1 entry) | pre-tool config protection; denies when no trusted runtime binds | B | — | closed when no trusted runtime binds (3 s stdin) | GAP — REQ-ECCP-030 |
| H57 | Hermes/OpenClaw | `hooks/hermes/` (2 Python hooks) | config protection (blocks) and console-log warning | B/A | — | config protection blocks, otherwise open | GAP — REQ-ECCP-030 |

### A.2 Scripts (31 rows covering all 416 files under `scripts/`)

Groups follow the brief's list (install, doctor, harness-audit, config-health, gateguard,
dashboard-web, control-pane, catalog, eval-harness, instincts/learning, coordination, adapters)
plus the groups needed to place every file. Membership is by ordered path rules in the scratch
classifier; counts are its output.

| # | Group (files) | Representative files | What it is | Verdict |
|---|---|---|---|---|
| S01a | gateguard gating (16) | `hooks/gateguard-fact-force.js`, `hooks/gateguard-heredoc.js`, `lib/gateguard-*.js` (10), `lib/shell-split.js`, `lib/shell-substitution.js`, `lib/powershell-destructive-command.js`, `hooks/lib/shell-scan.js` | fact-forcing gate and shell analysis | EXISTS — `guard-bash.mjs`, `guard-write.mjs` read-before-write, `lib/pwsh-scan.mjs`, `lib/shell-pwsh.mjs` |
| S01b | gateguard eval and report (3) | `dev/gateguard-eval.js`, `dev/gateguard-latency.js`, `gateguard-report.js` | replay corpus scoring, latency with confidence intervals, decision report | GAP — REQ-ECCP-033 |
| S02 | hooks runtime (66) | `hooks/*.js` (the hook scripts of A.1), `hooks/run-with-flags.js`, `hooks/hook-input*.js`, `hooks/hook-watchdog.js`, `lib/hook-flags.js`, `lib/hooks-config.js`, `dsh/generate-hooks-config.js` | profiles, switches, sidecar ids, input bounds, dispatchers, watchdog | GAP — REQ-ECCP-001, 004, 005 (individual hooks verdicted in A.1) |
| S03 | install (54) | `ecc.js`, `install-apply.js`, `install-guided.js`, `install-plan.js`, `setup.js`, `uninstall.js`, `auto-update.js`, `lib/install/*` (29), `lib/install-*.js`, `lib/package-manager.js` | plan/dry-run, selective modules, hook consent, ownership-guarded install-state, settings merge with lock | GAP — REQ-ECCP-016 (install record, uninstall and repair already EXIST in M06) |
| S04 | doctor and repair (3) | `doctor.js`, `repair.js`, `list-installed.js` | install-state drift diagnosis and restoration | EXISTS — `emberdoor doctor`, `emberdoor repair`, `emberdoor uninstall` in `plugins/emberdoor-core/bin/emberdoor.mjs` (M06, M07) |
| S05a | harness-audit scorer (2) | `harness-audit.js`, `lib/harness-audit-consumer.js` | 12-category 0–10 scores from file-presence checks | DECLINE — composite scores from presence checks are not evidence (weakness E14); the useful checks are absorbed by REQ-ECCP-018 |
| S05b | adapter compliance (2) | `harness-adapter-compliance.js`, `lib/harness-adapter-compliance.js` | per-harness support records checked against a generated table | GAP — REQ-ECCP-029 |
| S05c | skills health (1) | `skills-health.js` | 7/30-day skill success rates, `unmeasured` label | GAP — REQ-ECCP-015 |
| S05d | maintainer operations audits (8) | `platform-audit.js`, `observability-readiness.js`, `discussion-audit.js`, `preview-pack-smoke.js`, `feedback.js`, `lib/github-*.js`, `lib/feedback-links.js` | audits of ECC's own repositories, queues and releases | DECLINE — ECC-internal maintenance; Emberdoor's equivalents are `emberdoor-oss:triage-inbox`, `emberdoor-pmo:status-report` and the `publish-release` runbook |
| S06 | config health and MCP inventory (11) | `config-health.py` + 3 helpers, `mcp-inventory.js`, `lib/mcp-inventory/*` (5), `lib/mcp-config.js` | broken hook/rule references, stale guards, cross-harness MCP list with redaction | GAP — REQ-ECCP-018, 032 |
| S07 | catalog and consult (2) | `catalog.js`, `consult.js` | component discovery; deterministic free-text recommender | GAP — REQ-ECCP-017 |
| S08 | dashboard-web, status and sessions (21) | `dashboard-web.js`, `status.js`, `sessions-cli.js`, `session-inspect.js`, `loop-status.js`, `operator-readiness-dashboard.js`, `lib/state-store/*` (6), `lib/session-adapters/*` (6), `lib/statusline-render.js`, `lib/session-cost-snapshot.js`, `lib/ecc_dashboard_runtime.py` | capability catalogue page, activity feed, SQLite status, session snapshots, stale-loop detection | GAP — REQ-ECCP-020 to 024, 026 (as M66 extensions; the SQLite store itself is declined, E16) |
| S09a | control pane server and actions (16) | `control-pane.js`, `lib/control-pane/*` (13), `lib/loopback-guard.js`, `lib/platform-launch.js` | local web control plane that mutates work items and runs commands | DECLINE — M66 is a read-only viewer outside every gate (decision D5); actions-by-default and an unchecked `--host` are weaknesses E9 |
| S09b | agent proximity (6) | `lib/agent-proximity/*` (5), `proximity-tick.js` | collision risk between parallel agents, advisory messages | GAP — REQ-ECCP-035 |
| S10a | memory vault and MCP (4) | `memory.js`, `memory-mcp.mjs`, `lib/memory-vault.js`, `lib/memory-vault-format.js` | explicit cross-harness memory files with lexical search | EXISTS — `.emberdoor/memory/facts/`, `memory_write`/`memory_search` in `plugins/emberdoor-core/mcp/server.mjs` (cross-harness use: REQ-ECCP-031) |
| S10b | session files, aliases, summaries (8) | `lib/session-manager.js`, `lib/session-aliases.js`, `lib/session-bridge.js`, `lib/transcript-context.js`, `lib/llm-summary.js`, `lib/observer-sessions.js` (+ 2 `.d.ts`) | session summary persistence, aliases, LLM summaries | GAP — REQ-ECCP-009, 010 |
| S10c | instinct relevance (1) | `lib/instinct-relevance.js` | ranking of instincts for SessionStart injection | EXISTS — targeted recall in `plugins/emberdoor-core/hooks/prompt-context.mjs` (≤ 5 facts per prompt) |
| S10d | skill evolution and improvement (11) | `lib/skill-evolution/*` (6), `lib/skill-improvement/*` (4), `skill-create-output.js` | run tracking, health, versioning, provenance, amendment proposals | GAP — REQ-ECCP-014, 015 |
| S11 | context and token profiles (20) | `profile.js`, `lib/context-*.js` (18), `lib/agent-compress.js` | lean/full profiles, routing index, carriers, selection under a byte budget | GAP — REQ-ECCP-028 |
| S12a | install targets (21) | `lib/install-targets/*` (19 adapters + helpers + registry) | per-harness install roots | GAP — REQ-ECCP-030 (after Track V, D24) |
| S12b | converters and capability matrix (34) | `agent-convert.js`, `gemini-adapt-agents.js`, `qwen-adapt-agents.js`, `sync-ecc-to-codex.sh`, `build-opencode*.js`, `build-pi-core.js`, `lib/agent-ir.js`, `lib/agent-tool-map.js`, `lib/harness-capabilities.js`, `codex/*`, `codex-git-hooks/*`, `antigravity/*` | agent IR, tool-name maps, per-harness setup | GAP — REQ-ECCP-029, 030 |
| S13 | eval harness (13) | `eval-harness.js`, `lib/eval-harness/*` (10), `gan-harness.sh`, `dev/generate-skill-triggers.js` | tamper-evident eval journals, receipts, replay; GAN loop | GAP — REQ-ECCP-034 (the GAN loop is DECLINED inside the requirement: `emberdoor-ai:build-eval-suite` exists) |
| S14a | worktree orchestration (9) | `orchestrate-worktrees.js`, `orchestration-status.js`, `worktree-lifecycle.js`, `orchestrate-codex-worker.sh`, `lib/tmux-worktree-orchestrator.js`, `lib/orchestration-session.js`, `lib/worktree-lifecycle/*` (2), `lib/dev-command.js` | parallel workers in worktrees, lifecycle classification | EXISTS — `plugins/emberdoor-core/agents/emberdoor-orchestrator.md`, `skills/orchestrate`, `scripts/fanout.mjs`, playbooks |
| S14b | GitHub and work-item coordination (12) | `github-coordination.js`, `lib/github-coordination/*` (6), `work-items.js`, `coordination-inventory.js` (+ lib), `lib/work-item-verification.js` | issue claiming, decomposition, work items | EXISTS — `emberdoor-pmo:tracker-operator`, `sync-tracker`, `groom-backlog` |
| S14c | release approval gate (1) | `release-approval-gate.js` | checks release decision registers | EXISTS — `.foundry/runbooks/publish-release.md` |
| S15 | plan and UI canvases (17) | `plan-canvas.js`, `ui-canvas.js`, `lib/plan-canvas/*` (6), `lib/ui-canvas/*` (9) | browser review of plans and editable mockups | DECLINE — a second local web product with a public-CDN script (E10); review happens in the conversation and in PRs |
| S16a | asset hygiene validators (3) | `ci/check-unicode-safety.js`, `ci/validate-no-personal-paths.js`, `ci/check-hooks-schema-keys.js` | invisible Unicode, personal paths, hook schema keys | GAP — REQ-ECCP-036 |
| S16b | other CI validators and guards (24) | `ci/validate-{agents,commands,rules,skills,hooks,install-manifests,…}.js`, `ci/issue-submission-guard.js`, `ci/pr-burst-guard.js`, `ci/scan-supply-chain-iocs.js`, `ci/validate-workflow-security.js` | asset validation, repository guards, supply chain | EXISTS — `scripts/validate-assets.mjs` enforces `AUTHORING.md`; supply-chain and workflow-security items are owned by the security parity analysis |
| S17 | release and community (7) | `release.sh`, `release-video-suite.js`, `discord/*` (4), `codemaps/generate.ts` | ECC's own release, video and Discord tooling | DECLINE — project-internal; Emberdoor has `emberdoor-oss:version-bump` and the `publish-release` runbook |
| S18 | external bridges (11) | `ito.js`, `nasiko.js`, `astra-review.js` (+ 4 lib), `claw.js`, `lib/compute-sponsor.js`, `lib/ito-environment.js`, `lib/nasiko-release.js` | bridges to third-party CLIs and services | DECLINE — third-party services outside the mission |
| S19 | shared library (9) | `lib/atomic-write.js`, `lib/path-safety.js`, `lib/utils.js` (+ `.d.ts`), `lib/inspection.js`, `lib/file-tail.js`, `lib/invocation-environment.js`, `lib/windows-bash.js`, `lib/resolve-formatter.js` | implementation utilities | DECLINE — no user-facing capability; Emberdoor's own stdlib helpers live in `plugins/emberdoor-core/lib/` |

### A.3 Other components (22 rows)

| # | Component (files) | What it is | Verdict |
|---|---|---|---|
| C01 | `ecc2/` (17 Rust source files, 21 dependencies) | alpha terminal control plane over SQLite with a daemon, session lifecycle, risk scoring, alerts | DECLINE — Rust toolchain and a mutating daemon break the zero-dependency kernel and the read-only office; its useful ideas are REQ-ECCP-021, 025 and 035 |
| C02 | `src/llm/` (24 Python files) | provider-abstraction library used only by its own tests | DECLINE — Emberdoor runs inside the harness; designing such a library is `emberdoor-ai:agent-architect` work, not kernel |
| C03 | `integrations/aura/` (7 files) | opt-in third-party trust check that calls a remote service and blocks when unreachable | DECLINE — network dependency; owned by the security parity analysis |
| C04 | `mcp-configs/mcp-servers.json` (1 file, 37 servers) | catalogue of third-party MCP servers with placeholder secrets, copied by hand | PLANNED — M70 (`plugins/emberdoor-core/data/connectors.json` with researched, sourced rows; additional servers enter as `proposed` rows under §4.13, none is copied) |
| C05 | schemas: `hooks`, `hooks-metadata`, `plugin` (3) | hook and plugin shape validation | EXISTS — `plugins/emberdoor-core/hooks/integrity.json` and `scripts/validate-assets.mjs` |
| C06 | schemas: `install-state`, `install-modules`, `install-profiles`, `install-components`, `ecc-install-config` (5) | install selection and record | EXISTS — `.emberdoor/install-state.json` (M06) and `profiles/*.json` |
| C07 | schema: `memory` (1) | `ecc.memory.v1` document | EXISTS — `plugins/emberdoor-core/schemas/fact.v1.schema.json` |
| C08 | schema: `provenance` (1) | provenance of learned or imported skills | GAP — REQ-ECCP-012 |
| C09 | schema: `state-store` (1) | SQLite entity shapes | DECLINE — no database in the kernel (E16) |
| C10 | schemas: `context-carrier`, `context-pack-registry`, `context-profile` (3) | context selection declarations | GAP — REQ-ECCP-028 |
| C11 | schema: `capsule-envelope` (1) | eval journal entry | GAP — REQ-ECCP-034 |
| C12 | schema: `agent` (1) | harness-neutral agent IR | GAP — REQ-ECCP-030 |
| C13 | schema: `package-manager` (1) | package-manager preference | DECLINE — stack detection, not governance |
| C14 | manifests: `install-modules`, `install-profiles`, `install-components` (3) | module catalogue with cost labels | GAP — REQ-ECCP-016 (cost shown in the plan) |
| C15 | manifests: `context-profiles/*` (2), `context-packs/*` (2) | lean/full profiles and trigger packs | GAP — REQ-ECCP-028 |
| C16 | manifests: `install-assets/*` (3) | packaging fragments | DECLINE — ECC packaging detail |
| C17 | manifest: `pi-core.json` (1) | curated Pi package | DECLINE — harness-specific packaging (revisit with REQ-ECCP-030) |
| C18 | `tests/` suites (625 files outside the GateGuard corpus) | per-file-process runner, three-OS CI, coverage 80% | EXISTS — `node --test 'plugins/*/test/*.test.mjs'` and the M04 matrix |
| C19 | `tests/fixtures/gateguard-scenarios/` (21 files) | replay corpus for a gate | GAP — REQ-ECCP-033 |
| C20 | `ecc_dashboard.py` (1) | Tk desktop catalogue window | DECLINE — M66 already ships two renderers (D5); a third adds a Python dependency |
| C21 | `install.sh`, `install.ps1` (2) | shell and PowerShell entry points to the Node installer | EXISTS — `scripts/install.mjs` (Node, cross-platform) |
| C22 | `hooks/memory-persistence/` (2) | lifecycle contract for session persistence hooks | GAP — REQ-ECCP-009 |

