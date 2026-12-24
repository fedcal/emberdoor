# Emberdoor runtime performance benchmarks — 2026-12-08

Status: **complete** for macOS arm64 (one machine). Raw numbers: `evals/perf/results/*.json`.

## Scope and method

Deterministic, free benchmarks of Emberdoor's own runtime: no model calls, no network. Every run
uses a throwaway project created with `emberdoor init` under a scratch directory; the main
checkout's `.emberdoor/` is never touched. Scripts are Node standard library only and live in
`evals/perf/`:

| Script | Measures |
|---|---|
| `evals/perf/bench-hooks.mjs` | every hook registration in `plugins/*/hooks/hooks.json`, cold and warm, plus per-tool-call chains |
| `evals/perf/bench-cli.mjs` | `emberdoor` subcommand wall time; memory scaling at 19/200/2,000 facts; `gates report` vs metrics log size |
| `evals/perf/bench-mcp.mjs` | MCP server start-up, first call and steady-state per-call latency; `memory_search` scaling |
| `evals/perf/check-token-surface.mjs` | the `emberdoor tokens` plugin-surface figure against an independent character count |

Reproduce: `EMBERDOOR_BENCH_SCRATCH=<dir> node evals/perf/<script>.mjs` (flags in each file header).

## Machine

| Field | Value |
|---|---|
| Machine | MacBook Pro, Apple M6, 12 cores, 16 GiB |
| OS | macOS 27.2.1 (Darwin 27.2.0, arm64) |
| Node | v26.13.1 |
| Build measured | `9059b0f` on `bench/perf-2026-12-08` (= `phase1/integration` + this harness) |
| Load | 1-min load average 1.26–1.94 during the hook run (other desktop work present) |

Single machine, single run per section: every figure here is `confidence: medium` for this
machine and `low` for any other OS (see G7). Percentiles are nearest-rank over raw samples, never
averaged across runs.

## 1. Per-hook latency

Workload: each of the 37 cases below, spawned as Claude Code spawns a command hook (`node
<script>`, JSON payload on stdin, `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PROJECT_DIR` set, cwd at the
project). Closed model, one spawn at a time, cases round-robin, N = 200 warm runs per case after
one cold run. Project: fresh `emberdoor init`, 19 facts, read ledger reset each round. All 23
registrations in the four `hooks.json` files are covered (the script fails otherwise), and every
case's decision was identical on all 201 runs (0 mismatches). "Cold" is the first spawn in the run;
the OS page cache could not be purged. The floor is `node empty.mjs` measured the same way: it is
Node start-up, which Emberdoor cannot remove except by not spawning.

### Per hook (N = 200 warm runs each, plus 1 cold; ms, spawn to exit)

| case | plugin | event | outcome | payload B | cold | p50 | p95 | p99 | max | p50 − floor |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| floor:empty-node | — | floor | exit0:silent | 78 | 18.04 | 17.65 | 19.12 | 20.44 | 21.78 | 0.00 |
| session-start | emberdoor-core | SessionStart | exit0:context | 164 | 28.91 | 28.29 | 30.01 | 32.26 | 34.69 | 10.64 |
| prompt-context:relevant | emberdoor-core | UserPromptSubmit | exit0:context | 215 | 23.34 | 23.2 | 24.68 | 25.68 | 28.83 | 5.55 |
| prompt-context:irrelevant | emberdoor-core | UserPromptSubmit | exit0:silent | 213 | 25.37 | 24.02 | 26.04 | 26.91 | 29.14 | 6.37 |
| guard-bash:allow-small | emberdoor-core | PreToolUse | exit0:silent | 200 | 23.7 | 23.51 | 25.24 | 27.12 | 27.86 | 5.86 |
| guard-bash:allow-95KB | emberdoor-core | PreToolUse | exit0:silent | 105078 | 35.28 | 34.89 | 37 | 38.84 | 46.02 | 17.24 |
| guard-bash:block-rm-rf | emberdoor-core | PreToolUse | deny(exit2) | 204 | 24.1 | 24.45 | 26.24 | 27.26 | 28.52 | 6.80 |
| guard-bash:block-force-push | emberdoor-core | PreToolUse | deny(exit2) | 218 | 24.57 | 24.04 | 25.38 | 27.09 | 29.24 | 6.39 |
| guard-bash:pwsh-allow | emberdoor-core | PreToolUse | exit0:silent | 213 | 23.67 | 24.17 | 25.66 | 26.29 | 29.25 | 6.52 |
| guard-bash:skill-shell | emberdoor-core | PreSkillShellCommand | exit0:silent | 210 | 23.22 | 23.41 | 25.35 | 26.89 | 42.14 | 5.76 |
| guard-bash:skill-pwsh | emberdoor-core | PreSkillShellCommand | exit0:silent | 218 | 24.5 | 24.01 | 25.82 | 26.84 | 30.43 | 6.36 |
| guard-write:allow-new-small | emberdoor-core | PreToolUse | exit0:silent | 306 | 21.85 | 22.69 | 24.6 | 26.06 | 26.62 | 5.04 |
| guard-write:allow-new-1MB | emberdoor-core | PreToolUse | exit0:silent | 1066285 | 26.68 | 25.07 | 26.84 | 28.69 | 29.26 | 7.42 |
| guard-write:block-secret | emberdoor-core | PreToolUse | deny(exit2) | 325 | 22.02 | 22.8 | 24.64 | 25.83 | 26.25 | 5.15 |
| guard-write:escalate-unread-existing | emberdoor-core | PreToolUse | exit0:ask | 311 | 23.25 | 23.34 | 25 | 25.92 | 48.09 | 5.69 |
| connector-gate:read | emberdoor-core | PreToolUse | exit0:silent | 201 | 21.99 | 22.45 | 24.11 | 25.1 | 26.05 | 4.80 |
| connector-gate:outward | emberdoor-core | PreToolUse | exit0:ask | 209 | 23.1 | 23.26 | 24.87 | 26.87 | 28.17 | 5.61 |
| validate-contract:blackboard | emberdoor-core | PostToolUse | exit0:context | 357 | 22.28 | 22.28 | 24.07 | 25.75 | 26.67 | 4.63 |
| validate-contract:other | emberdoor-core | PostToolUse | exit0:silent | 333 | 21.79 | 21.29 | 22.83 | 23.82 | 24.05 | 3.64 |
| track-read:read | emberdoor-core | PostToolUse | exit0:silent | 338 | 21.92 | 21.76 | 23.49 | 24.86 | 28.83 | 4.11 |
| track-read:write | emberdoor-core | PostToolUse | exit0:silent | 334 | 23.09 | 21.97 | 23.71 | 25.09 | 28.57 | 4.32 |
| lateral-inject | emberdoor-core | SubagentStart | exit0:silent | 192 | 22.31 | 21.5 | 23.54 | 24.8 | 58.29 | 3.85 |
| subagent-firewall | emberdoor-core | SubagentStop | exit0:silent | 235 | 21.68 | 21.99 | 23.79 | 26.58 | 27.4 | 4.34 |
| strike-check | emberdoor-core | SubagentStop | exit0:silent | 235 | 21.32 | 21.45 | 23.51 | 25.55 | 30.98 | 3.80 |
| stop-verify:transcript-50-lines | emberdoor-core | Stop | exit0:silent | 299 | 23.02 | 21.83 | 23.26 | 24.8 | 24.86 | 4.18 |
| stop-verify:transcript-20MB | emberdoor-core | Stop | exit0:silent | 298 | 26.04 | 26.12 | 27.88 | 28.1 | 32.23 | 8.47 |
| precompact-persist | emberdoor-core | PreCompact | exit0:text | 160 | 23.75 | 23.62 | 25.19 | 25.99 | 27.13 | 5.97 |
| session-end | emberdoor-core | SessionEnd | exit0:silent | 160 | 23.42 | 22.29 | 24.35 | 25.66 | 26.83 | 4.64 |
| model-switch | emberdoor-core | PostModelSwitch | exit0:silent | 148 | 22.02 | 21.58 | 23.12 | 25.74 | 26.66 | 3.93 |
| action-ledger:bash | emberdoor-business | PostToolUse | exit0:silent | 260 | 19.38 | 19.1 | 20.75 | 22.3 | 22.88 | 1.45 |
| action-ledger:outward-bash | emberdoor-business | PostToolUse | exit0:silent | 275 | 20.98 | 20.03 | 21.81 | 23.09 | 23.96 | 2.38 |
| action-ledger:mcp | emberdoor-business | PostToolUse | exit0:silent | 271 | 19.33 | 19.91 | 21.47 | 22.75 | 23.41 | 2.26 |
| action-ledger:failure | emberdoor-business | PostToolUseFailure | exit0:silent | 284 | 18.63 | 18.98 | 20.55 | 22 | 39.38 | 1.33 |
| action-ledger:failure-mcp | emberdoor-business | PostToolUseFailure | exit0:silent | 277 | 21.33 | 18.92 | 20.89 | 21.53 | 32.34 | 1.27 |
| action-ledger:skill-shell | emberdoor-business | PreSkillShellCommand | exit0:silent | 210 | 18.6 | 18.92 | 20.53 | 21.09 | 22.36 | 1.27 |
| guard-claims:plain | emberdoor-growth | PreToolUse | exit0:silent | 336 | 18.7 | 19.26 | 20.84 | 21.74 | 21.92 | 1.61 |
| guard-claims:claims | emberdoor-growth | PreToolUse | exit0:ask | 377 | 20.3 | 20.49 | 21.93 | 22.64 | 23.99 | 2.84 |

Decision mismatches across runs: 0. 1-min load average during the run: 1.26–1.94. Metrics log at end: 220497 bytes. Wall time 227.837 s.

## 2. Total added latency per tool call (N = 100; ms)

| tool call | hooks (per event) | sequential p50 | p95 | p99 | concurrent-per-event p50 | p95 | p99 | max |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bash call, core (showcase set) | guard-bash:allow-small | 23.58 | 25.24 | 25.59 | 23.58 | 25.16 | 25.9 | 26.04 |
| Bash call, core + business | guard-bash:allow-small → action-ledger:bash | 42.48 | 44.47 | 45.95 | 42.49 | 45.35 | 46.32 | 48.26 |
| Write call, core (showcase set) | guard-write:allow-new-small → validate-contract:other + track-read:write | 67.83 | 73.68 | 84.19 | 46.71 | 51.47 | 55.84 | 90.54 |
| Write call, core + business + growth | guard-write:allow-new-small + guard-claims:plain → validate-contract:other + track-read:write + action-ledger:bash | 107.19 | 113.13 | 117.83 | 48.15 | 52.36 | 53.38 | 55.78 |
| Read call, core | track-read:read | 22.2 | 23.83 | 24.92 | 22.16 | 23.92 | 24.52 | 27.33 |
| MCP call, core + business | connector-gate:read → action-ledger:mcp | 42.51 | 46.67 | 47.95 | 42.74 | 45.72 | 48.14 | 49.16 |
| User prompt, core | prompt-context:relevant | 23.88 | 26.59 | 27.57 | 23.94 | 26.82 | 27.43 | 27.5 |


**Inactive paths.** In this project, five hooks ran on a no-op path because their feature is off by default: `lateral-inject`, `subagent-firewall`, `strike-check`, `session-end` and `model-switch`. `evals/perf/bench-hooks-active.mjs` timed them again (N = 100, `lateral.enabled: true`, raw samples kept in `results/hooks-active.json`):

| case | decision | p50 | p95 |
|---|---|---|---|
| floor | — | 17.27 | 18.61 |
| `lateral-inject`, pilot agent | context injected | 21.73 | 23.10 |
| `subagent-firewall`, 4,000-char reply over 3× budget | block | 21.90 | 23.18 |
| `model-switch` with from/to | metric recorded | 21.23 | 22.25 |
| `strike-check`, reply with no `STRIKE:` line | still silent | 21.58 | 23.07 |

The `strike-check` block path was **not reached**: `lateral.enabled: true` and a pilot agent were not enough, so its active cost is unmeasured. `session-end` was not re-timed with `tokenBudgets` configured.

**Reading.** Every hook path measured is between 19 and 35 ms p50 on this machine, and the highest p95 is
37.0 ms (`guard-bash` on a 95 KB command). No hook is near the 100 ms p95 line M66 sets for
Windows. Of each hook's time, 17.65 ms (p50) is the Node start-up floor. Emberdoor's own work is
1–7 ms p50 per hook, with two exceptions:
- `guard-bash` on a 95 KB, 2,000-line command adds 17.2 ms over the floor, compared with 5.9 ms for
  `ls -la`. The cost grows with command size.
- `session-start` adds 10.6 ms. That includes three `git` subprocesses, which fail at once here
  because the project is not a repository. See §1b.

Cold and warm p50 differ by under 2 ms for every case except `action-ledger:failure-mcp` (cold 21.33 ms against a 18.92 ms p50), because the page cache stays warm. The real
cold start, the first hook after boot or after a plugin update, was not measured.

**Chains.** Claude Code runs the hooks matched for one event in parallel, while PreToolUse and
PostToolUse fire at different points in the call. The concurrent-per-event column is what the user
waits for, and it adds across events:
- The showcase set (core) adds 23.6 ms p50 to a Bash call and 46.7 ms p50 (51.5 p95) to a Write call.
- With business and growth also enabled, a Write call costs 48.2 ms p50. If the hooks ran
  serially, it would cost 107 ms.

## 3. CLI wall time, and 5. scaling

Workload: each command was spawned 30 times, one at a time, after one cold run. The project was a
fresh `emberdoor init` seeded with 19 facts, matching this repository's own memory size on
2026-12-08. The timing runs from spawn to exit.

Four rows exited 2 (could-not-measure) in a bare project: `gates report` (no metrics log),
`models audit` (no agents directory), `packs list` and `packs check` (no enabled plugin). Those
rows time the discovery path only. §3b times them again with real inputs.

### CLI (N = 30; ms)

| command | exit | cold | p50 | p95 | p99 | max |
| --- | --- | --- | --- | --- | --- | --- |
| `node (empty script, floor)` | 0 | 19.14 | 17.16 | 18.98 | 19.18 | 19.18 |
| `emberdoor --help` | 0 | 24.11 | 24.88 | 26.47 | 26.54 | 26.54 |
| `emberdoor doctor` | 0 | 101.16 | 80.48 | 83.97 | 85.46 | 85.46 |
| `emberdoor tokens` | 0 | 32.52 | 27.23 | 29.38 | 30.34 | 30.34 |
| `emberdoor gates report` | 2 | 24.42 | 24.88 | 25.55 | 26.16 | 26.16 |
| `emberdoor memory index` | 0 | 29.95 | 30.09 | 32.03 | 32.54 | 32.54 |
| `emberdoor memory search database` | 0 | 26.77 | 26.14 | 27.4 | 27.4 | 27.4 |
| `emberdoor models audit` | 2 | 27.18 | 25.89 | 27.11 | 28.44 | 28.44 |
| `emberdoor packs list` | 2 | 25.15 | 25.09 | 26.2 | 26.49 | 26.49 |
| `emberdoor packs check jurisdiction/global-baseline` | 2 | 26.01 | 25.45 | 26.95 | 27.24 | 27.24 |
| `emberdoor runbooks` | 0 | 25.71 | 24.6 | 27.19 | 27.85 | 27.85 |

### Memory scaling (ms)

| facts | seed s | writeFact last-50 p50 | p95 | memory index p50 | p95 | INDEX.md B | search 1% p50 | p95 | search none p50 | prompt-context hit p50 | p95 | prompt-context none p50 | p95 | tokens p50 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 19 | 0.01 | 0.49 | 0.77 | 29.57 | 31.17 | 2030 | 25.99 | 27.96 | 25.98 | 23.48 | 25.8 | 24.11 | 25.15 | 26.99 |
| 200 | 0.61 | 5.07 | 5.71 | 33.66 | 35.58 | 16289 | 29.95 | 31.24 | 30.01 | 26.71 | 28.27 | 28.17 | 32.19 | 30.26 |
| 2000 | 57.62 | 56.63 | 60.91 | 111.01 | 120.55 | 16226 | 56.82 | 58.8 | 56.58 | 53.36 | 55.75 | 54.03 | 55.05 | 55.73 |

### `emberdoor gates report` vs metrics log size (ms)

| log | lines | exit | p50 | p95 | p99 | max |
| --- | --- | --- | --- | --- | --- | --- |
| empty | 0 | 0 | 25.17 | 26.09 | 28.34 | 28.34 |
| 100KB | 1202 | 0 | 26.14 | 27.64 | 27.98 | 27.98 |
| 1MB | 12301 | 0 | 30.38 | 33.17 | 36.33 | 36.33 |
| 5MB | 61501 | 0 | 48.19 | 49.96 | 53.16 | 53.16 |
| 5MB+rolled 5MB | 123002 | 0 | 68.2 | 69.96 | 70.09 | 70.09 |


**Reading.**

- **Every CLI command runs in 25–31 ms p50, except `doctor` at 80 ms p50 (84 ms p95).** Its work
  above the Node floor is about 63 ms.
- **`writeFact`, the library call behind `memory_write`, is O(n) in the number of facts.** One call
  costs 0.49 ms at 19 facts, 5.07 ms at 200 and 56.6 ms at 2,000. That is about 28 µs per existing
  fact, so building a memory one fact at a time is O(n²): seeding 2,000 facts took 57.6 s.
- **The `prompt-context` hook runs on every user prompt and is also O(n).** It reads and parses
  every fact file each time (`searchFacts` → `activeFacts`). It costs 23.5 ms p50 at 19 facts,
  26.7 ms at 200 and 53.4 ms at 2,000, which is about +15 µs per fact. A linear extrapolation,
  not measured, puts it near 100 ms p50 at about 5,000 facts.
- **`memory search` follows the same curve:** 26 → 30 → 57 ms. It costs the same whether the
  query matches 1% of the facts or none, which confirms that the scan, not the ranking, dominates.
- **`memory index` costs 111 ms p50 at 2,000 facts.** `INDEX.md` stays at about 16 KB from 200
  facts upward because the token budget truncates it.
- **`gates report` is linear in log size: about 4 ms per MB plus a 25 ms floor.** The log rolls at
  5 MB and the report reads two generations, so the worst case is bounded. At 10 MB (123,002
  events) it costs 68 ms p50.

### 3b. Commands that need real inputs (N = 30; ms)

`evals/perf/bench-cli-extra.mjs` runs `models audit` with `--agents` pointed at every plugin's
`agents/` directory (13 directories, 81 agents). It runs `packs` against the `pack.v2` fixtures in
`emberdoor-core/test/fixtures/packs`, because no shipped pack declares `checks[]` today
(`grep -rl '"checks"' plugins` matches only fixtures and the schema).

| command | exit | p50 | p95 | p99 | max | first output |
| --- | --- | --- | --- | --- | --- | --- |
| `emberdoor models audit --agents x13` | 0 | 36.35 | 38.55 | 47.53 | 47.53 | Model audit: 81 agent(s); registry checked 2026-11-30, expires 2027-02-28 / scal |
| `emberdoor packs list (fixtures)` | 0 | 27.8 | 31.08 | 33.57 | 33.57 | jurisdiction/fx-na pack.v2 1 controls fx-legal / standard/fx-std pack.v2 2 contr |
| `emberdoor packs check standard/fx-std (fixtures)` | 1 | 49.74 | 52.7 | 53.86 | 53.86 | [ / { |
| `emberdoor packs check tax/it (fixtures)` | 2 | 28.51 | 31.34 | 34.2 | 34.2 | [ / { |

`packs check standard/fx-std` exits 1 because the fixture's checks find gaps, so that run did the
real work: 49.7 ms p50. `tax/it` exits 2 by fixture design.

### 1b. `session-start` in a real git repository (N = 50; ms)

`evals/perf/bench-session-git.mjs` ran the hook in a throwaway `git clone --no-hardlinks` of this
repository (974 tracked files, 32 MB `.git`). Clean tree: p50 43.48, p95 47.86, p99 197.56 (a
single outlier), max 197.56. With 2,000 untracked files: p50 43.45, p95 44.93, max 45.77. Compared
with the non-repository case in §1 (28.3 ms p50), the three `git` subprocesses
(`rev-parse`, `status --porcelain`, `log -1`) add about 15 ms. A single `git status --porcelain` wrapped in a Node spawn took 33 ms, which is about 17 ms of Node floor plus about 16 ms of git, so it is not a git-only figure. SessionStart fires once per session, on resume, on clear and
on compact, so this is not a per-tool-call cost.

## 4. MCP server

Workload: `node plugins/emberdoor-core/mcp/server.mjs` with newline-delimited JSON-RPC over stdio,
framed as `test/mcp.test.mjs` frames it, and `EMBERDOOR_PROJECT_DIR` pointing at a throwaway
project with 19 facts and one runbook. Start-up was measured over 30 fresh processes. The first
call on each fresh server is reported apart from steady state. Steady state is one warm server
with sequential calls (one in flight, closed model) after a discarded warm-up call. Each reply
was checked: errors count JSON-RPC errors and `isError: true`. The scaling rows reuse the 19-,
200- and 2,000-fact projects from §5.


| measure | N | errors | p50 | p95 | p99 | max |
| --- | --- | --- | --- | --- | --- | --- |
| start-up (spawn → initialize reply) | 30 | 0 | 21.59 | 23.23 | 33.95 | 33.95 |
| first memory_search on a fresh server | 30 | — | 1.61 | 1.84 | 2 | 2 |
| memory_search (warm) | 500 | 0 | 0.31 | 0.35 | 0.49 | 0.65 |
| runbook_get (warm) | 500 | 0 | 0.05 | 0.06 | 0.08 | 0.15 |
| runbook_list (warm) | 500 | 0 | 0.06 | 0.08 | 0.11 | 0.16 |
| contract_validate (warm) | 500 | 0 | 0.04 | 0.06 | 0.09 | 0.13 |
| blackboard_write (warm) | 500 | 0 | 0.17 | 0.34 | 1.39 | 2.09 |
| token_report (warm) | 100 | 0 | 0.92 | 1.25 | 1.34 | 1.54 |
| memory_search @ 19 facts, 1% hit | 200 | 0 | 0.32 | 0.42 | 0.5 | 0.75 |
| memory_search @ 19 facts, no hit | 200 | 0 | 0.55 | 0.61 | 0.83 | 0.89 |
| memory_search @ 200 facts, 1% hit | 200 | 0 | 2.33 | 2.6 | 2.97 | 3.06 |
| memory_search @ 200 facts, no hit | 200 | 0 | 4.44 | 5.03 | 5.42 | 7.47 |
| memory_search @ 2000 facts, 1% hit | 200 | 0 | 25 | 28.46 | 30.12 | 31.76 |
| memory_search @ 2000 facts, no hit | 200 | 0 | 46.06 | 50.74 | 54.17 | 56.98 |


**Reading.**

- **Start-up costs 21.6 ms p50, close to the Node floor.** Once the server is warm, every tool
  answers in under 1 ms p50 at 19 facts.
- **`memory_search` is O(n) in facts on every call.** Nothing is cached between calls: each call
  re-reads and re-parses every fact file through `searchFacts` → `activeFacts`. A matching query
  costs 0.32 ms at 19 facts, 2.33 ms at 200 and 25.0 ms at 2,000.
- **Defect D2: a query that matches nothing costs about twice as much** (46.1 ms at 2,000
  facts). `mcp/server.mjs:164` calls `activeFacts(ROOT)` a second time only to print the count
  in the "no match" message. That repeated scan is about 46% of the no-hit time, from
  (46.06 − 25.00) / 46.06.

Source for the chain model in §2: the Claude Code hooks reference
(code.claude.com/docs/en/hooks, read 2026-12-08) says "When an event fires, its matching hooks run
in parallel."

## 7. Context cost: is the `emberdoor tokens` surface estimate right?

`evals/perf/check-token-surface.mjs` parsed the YAML frontmatter of all 165 agent and skill files
(81 agents and 84 skills across 13 plugins) with its own parser, including block scalars and
multi-line continuations. It compared each full `description` with what
`emberdoor tokens` reads (`/^description:\s*(.+)$/m`, `bin/emberdoor.mjs:442`). It also ran
`emberdoor tokens` in a throwaway project with `HOME` set to that project, so no settings file
enabled a plugin and the CLI printed its "upper bound" mode.

| Figure | Value |
|---|---|
| Description characters, my own parse (all plugins) | 82,392 |
| Description characters, Emberdoor's regex | 82,392 (0 files undercounted) |
| Σ ceil(chars / 4), computed independently | 20,663 |
| `emberdoor tokens` "plugin surface (upper bound)" | ~20,663 tokens, exit 0 |
| Largest plugins by description characters | emberdoor-dev 15,933 · emberdoor-pmo 10,566 · emberdoor-growth 9,935 |

**Verdict.** The character count is exact today because every description is a single line. The
figure is still an estimate of the wrong quantity, for three reasons:

1. **Characters ÷ 4 is unverified.** No tokenizer and no model call were used, so this benchmark
   cannot confirm the token count. Only `emberdoor usage ingest` of measured usage can (M88).
2. **The regex silently undercounts a folded description.** A `description: >` block scalar would
   be counted as 1 character. Nothing in `validate-assets.mjs` forbids block scalars: it checks only
   presence, a 40-character minimum and the when-to-use clause (lines 329–391). This is defect D4,
   latent today.
3. **What the harness loads is not what the files contain.** The listing also carries the
   `plugin:name` prefix of each entry, which the estimate omits. The harness may also drop
   descriptions. In the session that ran this benchmark, the injected skill listing showed
   descriptions for `emberdoor-core`, `emberdoor-dev` and `emberdoor-research` skills, but **names only**
   for the `emberdoor-quality`, `emberdoor-ops`, `emberdoor-pmo`, `emberdoor-economics`,
   `emberdoor-legal`, `emberdoor-oss`, `emberdoor-ai`, `emberdoor-data` and `emberdoor-growth` skills, and for `emberdoor-dev:write-migration`. So
   the real eager cost of the full set is **lower** than 20,663, and those skills are routed by
   name alone. That is a routing-quality cost that no Emberdoor figure shows. This was observed once,
   on Claude Code's own listing. The truncation rule was not read from documentation.

## 6. Repository gates

First run: build `5f85508`, with the `evals/perf/` scripts present, so the new files also passed the asset validator. No benchmark was running at the time, but ordinary desktop work was. Re-run at the final HEAD: see the row marked HEAD.

| Gate | Runs | Result | Wall time |
|---|---|---|---|
| `node scripts/validate-assets.mjs` | 3 | exit 0 each time, "No errors. 1 warning" (`emberdoor-legal/packs/eu.json` appliesWhen vocabulary) | 0.24 s cold, then 0.16 s and 0.15 s |
| `node --test 'plugins/*/test/*.test.mjs'` | 1 | exit 0, 2,264 tests in 312 suites, 2,264 pass, 0 fail, 0 skipped | 15.53 s (runner `duration_ms` 15,517.6) |
| HEAD: `validate-assets.mjs` | 1 | exit 0, "No errors. 1 warning" (same warning) | 0.22 s |
| HEAD: `node --test 'plugins/*/test/*.test.mjs'` | 1 | exit 0, 2,264 tests, 2,264 pass, 0 fail | 15.43 s |
| `(cd site && npm run build)` | 0 | **not run**: `site/node_modules` is absent in this worktree, and nothing under `site/` changed (`git diff --stat 8faf139..HEAD -- site` is empty) | — |

No `AKIA…` credential pattern appears in `evals/` or `docs/research/`. The results store hook stderr, so this was checked. No file in the main checkout's `.emberdoor/` contains the benchmark session id `bench-session-0001`. `action-ledger` did real work in the hook run: 602 rows in the throwaway project's `.emberdoor/audit/actions.jsonl` (outward `git push`, MCP and failure rows).

## Where Emberdoor is lacking in producing measurements

Each gap below was checked against the code on `bench/perf-2026-12-08` before it was written down.

| # | Gap | Evidence (command and result) |
|---|---|---|
| G1 | No hook records its own duration. Hooks run on every tool call, yet nothing measures them in the field. | `grep -rn "duration_ms\|durationMs\|performance.now\|hrtime" plugins/*/hooks plugins/emberdoor-core/lib plugins/emberdoor-core/bin plugins/emberdoor-core/mcp` matches only `lib/checks.mjs:260` (pack checks) and `lib/model-routing.mjs:103`. The metric kinds written by `recordMetric` are `gate_blocked`, `gate_escalated`, `gate_override_used`, `contract_valid`, `contract_violation`, `blackboard_write`, `memory_search`, `memory_write`, `strike_trace` and `subagent_return`. None carries a duration. |
| G2 | No benchmark command. A user or reviewer cannot ask Emberdoor "what do you cost me per tool call?" | `emberdoor --help` lists no `bench`, `perf` or timing subcommand. `doctor` checks integrity but prints no latency. |
| G3 | No performance regression gate in CI. | `.github/workflows/validate.yml` runs `scripts/quickstart-timing.mjs --runs 3`. That script prints a table, and its test asserts only `0 < seconds < 60` per step. No job compares hook or CLI latency with a stored baseline, and no result is retained by commit SHA. |
| G4 | Token figures are estimates. | `emberdoor tokens` labels every surface figure `[estimated]` (`Math.ceil(chars / 4)`, `lib/emberdoor.mjs:409`). Measured figures exist only after `emberdoor usage ingest`. The estimate counts description text only and cannot see what the harness actually loads (see §7). |
| G5 | The MCP server reports no timing. | `mcp/server.mjs` records `memory_search`, `memory_write` and `blackboard_write` events with no duration, and `token_report` returns estimates. |
| G6 | No stated latency budget for hooks or the CLI outside M66. | ROADMAP M66 has the only hook-latency criterion: "p95 wall time per hook invocation … reported by `doctor` … ≤ 100 ms on Windows". M66 is opt-in, in Phase 2, and "outside every kernel gate". No Phase 1 or Track V milestone budgets hook latency. |
| G7 | Benchmarks cover macOS only. | This run used one Apple M6 machine. M04's matrix (3 OS × 3 Node lines) exists in CI, but nothing measures hook latency on its legs. Windows process spawn is the risk M66 names. |

## Performance defects found

No hook exceeds 100 ms p95 on this machine. The defects below are scaling defects. They have no
budget impact at today's 19 facts and grow linearly with the size of the project's memory.

| ID | Defect | Evidence (this run) | Attribution | Severity |
|---|---|---|---|---|
| D1 | `writeFact`, behind `memory_write`, is O(n) per call, so building a memory is O(n²) | 0.49 → 5.07 → 56.6 ms p50 per call at 19, 200 and 2,000 facts. Seeding 2,000 facts took 57.6 s | `lib/emberdoor.mjs` `writeFactLocked` calls `activeFacts(root)`, a full read and parse, and then `nextFactId(root)`, which calls `listFacts` and reads and parses everything again. That is two full scans per write (code reading; not CPU-profiled) | low today, medium at about 1k facts |
| D2 | A `memory_search` that matches nothing scans every fact twice | MCP, 2,000 facts: hit 25.0 ms p50, no hit 46.1 ms p50 | `mcp/server.mjs:164` calls `activeFacts(ROOT)` again only for the count in the message. That is about 46% of no-hit time | low |
| D3 | The `prompt-context` hook, which runs on **every** user prompt, is O(n) in facts, with no cache or inverted index | 23.5 → 26.7 → 53.4 ms p50 at 19, 200 and 2,000 facts, irrelevant prompt 54.0 ms. Unmeasured linear extrapolation: about 100 ms at about 5k facts | `hooks/prompt-context.mjs` → `searchFacts` → `activeFacts`, which reads every fact file per prompt | low today, medium past 2k facts |
| D4 | The plugin-surface estimate reads only the first line of `description:` | 0 undercounted files today, but a `description: >` block scalar would count as 1 character, and `validate-assets` does not forbid it | `bin/emberdoor.mjs:442` regex `/^description:\s*(.+)$/m` | low (latent) |
| D5 | `guard-bash` cost grows with command length | p50 over the floor: 5.9 ms for `ls -la`, 17.2 ms for a 95 KB, 2,000-line command | Per-segment tokenise and regex passes in `hooks/guard-bash.mjs`, plus the PowerShell twins. Only two sizes were measured, so the growth curve is not established | info |
| D6 | `stop-verify` reads the whole transcript to keep its last 400 lines | 20 MB transcript: 26.1 ms p50, against 21.8 ms for 50 lines. Memory use is O(file size) | `hooks/stop-verify.mjs:45` `readFileSync(...).split('\n').slice(-400)` | info |

## Requirements

Each requirement is checkable by a command. A proposed home names an existing ROADMAP milestone
where one fits; otherwise it proposes a new milestone, **M92 · Runtime cost, measured and gated**,
in Track V before M91 (launch). `grep -n 'M9[2-9]' ROADMAP.md` matches nothing on this branch, so the id is free. M04 (target 0.2.5) is a dependency for its OS × Node matrix, not a home. M85 (first gate in five minutes, three OS) already times `quickstart-timing.mjs` on the M04 matrix, so it is the natural home for the CI wiring of REQ-003 and REQ-008. M66 already carries the only hook-latency criterion, but M66 is
opt-in, sits in Phase 2 and is "outside every kernel gate", so the kernel would ship without a
hook budget.

**REQ-BENCH-P-001 · Hooks time themselves.** Every hook in every `hooks.json` appends a
`hook_timing` metric event `{ hook, event, duration_ms, decision }`, measured in process from `performance.timeOrigin` to the decision. This is **in-process time**: it cannot see the spawn and Node start-up (the 17–19 ms floor, about 75% of each hook here), so the REQ-BENCH-P-003 budget is judged on spawn-to-exit from `emberdoor bench`, never on this event. The allowlist stays counts and ids only, and nothing is
transmitted.
- *Given* a project after `emberdoor init`, *when* `guard-bash.mjs` runs once on `{"tool_input":{"command":"ls"}}`,
  *then* `grep -c '"kind":"hook_timing"' .emberdoor/metrics/events.jsonl` prints `1` and the event has a numeric `duration_ms`.
- *Given* 50 such events per hook, *when* `emberdoor doctor --json` runs, *then* it prints p50 and p95 per hook and exits 0.
- Home: new M92, with M66 reusing it (M66: "p95 wall time per hook … reported by `doctor`").

**REQ-BENCH-P-002 · A benchmark command.** Promote `evals/perf/bench-hooks.mjs` to
`emberdoor bench hooks [--n N] [--json]`, run in a temporary `emberdoor init` project.
- *Given* any checkout, *when* `emberdoor bench hooks --n 20 --json` runs, *then* it exits 0. The
  JSON has p50, p95, p99 and max for every registration in every enabled `hooks.json`, plus the
  Node floor, and it exits 1 if a registration has no case.
- Home: new M92.

**REQ-BENCH-P-003 · A hook latency budget, gated in CI on all three operating systems.** Budget,
spawn to exit, closed model, after warm-up. Per hook: p95 ≤ 100 ms on Windows and ≤ 60 ms on
Linux and macOS. Per tool call, concurrent per event and summed across events, for the showcase
set: p95 ≤ 150 ms on Windows. This run measured 51.5 ms p95 for a Write call on macOS.
- *Given* the M04 matrix, *when* `emberdoor bench hooks --n 50 --budget` runs on each OS leg, *then*
  it exits 1 if any figure is over budget, and the workflow job fails.
- Home: new M92 for the budget. The CI job runs beside `quickstart-timing.mjs` on the M85/M04 legs. This turns the M66 Windows
  threshold into a kernel gate.

**REQ-BENCH-P-004 · Regression gate with history and a stated noise floor.** Results are stored
as `evals/perf/results/<sha>.json`, or as a CI artefact retained by SHA. The nightly job on `main`
compares with the median of the last 7 runs.
- *Given* 7 stored runs, *when* `emberdoor bench compare --baseline median7` runs, *then* it exits 1
  on a p95 regression above 10% or a p99 regression above 15% for any hook.
- *Given* 5 runs on one commit, *when* `emberdoor bench noise` runs, *then* it prints the p95 spread,
  and the gate threshold is rejected if it is tighter than that spread.
- Today, `quickstart-timing.mjs` runs in CI with only a `0 < s < 60` assertion and no history.
- Home: new M92.

**REQ-BENCH-P-005 · Memory recall does not scale with fact count.** Cache parsed facts by mtime,
or keep an inverted term index next to `INDEX.md`, so that `prompt-context`, `memory search`,
`memory_search` and `writeFact` stop re-reading every fact.
- *Given* 2,000 facts, *when* `prompt-context.mjs` runs 30 times on an irrelevant prompt, *then*
  p95 ≤ floor + 15 ms. Today it is 55.1 ms p95 against a 17.2 ms floor.
- *Given* 2,000 facts, *when* `writeFact` is called 50 times, *then* p95 ≤ 5 ms. Today it is 60.9 ms.
- *Given* 2,000 facts, *when* `memory_search` runs with no match, *then* its p50 is within 10% of a
  matching query (fixes D2).
- Home: new M92. The command is `node evals/perf/bench-cli.mjs --sizes 2000` plus `bench-mcp.mjs`.

**REQ-BENCH-P-006 · Measured, not estimated, plugin surface.** This extends M88. The estimator
parses YAML descriptions completely, counts the `plugin:name` prefix, and reports per plugin
which entries the harness listed **without** a description, taken from measured usage or a
captured listing.
- *Given* a fixture skill with `description: >` over three lines, *when* `emberdoor tokens --json`
  runs, *then* the surface counts the full folded text (fixes D4).
- *Given* an ingested session, *when* `emberdoor tokens --budget` runs, *then* the eager figure
  labelled `[measured]` is compared with the M88 budget (≤ 1,000 for core + dev + quality), and the
  command exits 1 when it is over.
- Home: M88.

**REQ-BENCH-P-007 · MCP tool latency is visible.** `token_report`, or a new `perf_report` tool,
returns p50 and p95 per MCP tool (in-process time) from `hook_timing`-style events written by `mcp/server.mjs`.
- *Given* 100 `memory_search` calls, *when* `token_report` is called, *then* the reply contains a
  `memory_search p95` figure labelled `[measured]`.
- Home: new M92.

**REQ-BENCH-P-008 · Cold start is measured where it hurts.** Measure the first hook spawn after
boot or after a plugin update on Windows, where antivirus scanning of `node.exe` children is the
risk M66 names, and record it apart from warm figures.
- *Given* the Windows M04 leg, *when* `emberdoor bench hooks --cold` runs in a fresh runner, *then*
  the JSON has a `cold` figure per hook, and the release notes quote it.
- Home: M85, which already runs timed steps on three operating systems, with M66 reusing the figure.

## Runbook

No benchmarking runbook exists (`.emberdoor/runbooks/` has `author-new-plugin`, `change-lateral-protocol` and `publish-release`). The reproduction block below is proposed as the seed of a `run-benchmarks` runbook. It is not created here because runbooks live in the main checkout's `.emberdoor/`, which this run must not touch.

## Raw data and reproduction

Raw results, with every percentile, the machine block and the per-case decision, are in
`evals/perf/results/{hooks,cli,cli-extra,mcp,session-git,token-surface}.json`. `node
evals/perf/report.mjs` re-renders every table above from them. This run did not keep the per-sample arrays, except `hooks-active.json`: its distributions are summarised as min, p50, p95, p99, max and mean per case. The scripts now write `samples` arrays, so the next run keeps raw numbers. Reproduce on
any machine with:

```bash
export EMBERDOOR_BENCH_SCRATCH="$(mktemp -d)"
node evals/perf/bench-hooks.mjs --n 200 --chain-n 100   # ~4 min
node evals/perf/bench-cli.mjs --n 30                    # ~2 min (seeding 2,000 facts is ~1 min, D1)
node evals/perf/bench-mcp.mjs --starts 30 --calls 500
node evals/perf/bench-cli-extra.mjs --n 30
git clone -q --no-hardlinks . "$EMBERDOOR_BENCH_SCRATCH/gitproj" && node evals/perf/bench-session-git.mjs --repo "$EMBERDOOR_BENCH_SCRATCH/gitproj"
node evals/perf/check-token-surface.mjs
node evals/perf/report.mjs
```

What was **not** measured: Windows and Linux; Node 22 and 24; soak, meaning hook latency as
`events.jsonl` and the read ledger grow over a long session (the hook run grew the metrics log to
220 KB with no p50 drift above 2 ms between halves); CPU profiles; and the real tokenizer.
