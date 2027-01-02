---
title: Environment variables
description: Every environment variable Emberdoor's code reads, who sets it, and which ones you can use.
sidebar:
  order: 3
last_reviewed: "2026-12-08"
---

Emberdoor reads few environment variables. The lists below are derived from the code by
`site/scripts/gen-environment.mjs`: the generator fails when the code reads a variable this page does
not describe, so a new variable cannot ship undocumented.

Names such as `EMBERDOOR_CLI`, `EMBERDOOR_HOOK`, `EMBERDOOR_PLUGIN_KEY`, `EMBERDOOR_TOOLS` and `EMBERDOOR_CHECK_CRASH`
appear in the source but are constants inside the code, not environment variables. `CLAUDECODE` is not read
either: the `guard-bash` rule `emberdoor-config-write` denies a command that clears it next to a
`emberdoor profile` or `emberdoor uninstall` call, and nothing depends on it being set.

## Variables you can set

<!-- gen:user -->
| Variable | Who sets it | Where it is read | What it does |
|---|---|---|---|
| `EMBERDOOR_PROJECT_DIR` | you | `scripts/quickstart-timing.mjs` | Pins the project root: the CLI and the MCP server both use the value as given, with no walk-up (one resolver, `resolveProjectRoot()` in `lib/emberdoor.mjs`). `quickstart-timing.mjs` reads it too. Hooks do not read it. The plugin's `.mcp.json` does not set it: it passes `CLAUDE_PROJECT_DIR` to the server, so set this variable yourself only to name an exact directory. |
| `EMBERDOOR_PROFILES_DIR` | you | `plugins/emberdoor-core/bin/emberdoor.mjs`<br>`plugins/emberdoor-core/hooks/connector-gate.mjs`<br>`plugins/emberdoor-core/hooks/session-start.mjs`<br>`plugins/emberdoor-core/lib/profiles-dir.mjs` | Pins the directory that holds profile JSON files and `scales.json`, but only in a project that has no governing `.emberdoor/`. One rule (`lib/profiles-dir.mjs`) for `emberdoor profile`, `emberdoor doctor`, `emberdoor models audit` and the hooks: in an initialised project the variable and the project's own `./profiles/` are ignored and the profiles shipped with the installation are used. `emberdoor profile` says so on stderr. The `SessionStart` and `connector-gate` hooks only run in an initialised project, so they never read it. The `guard-bash` rule `emberdoor-config-write` denies an `emberdoor profile` or `emberdoor uninstall` command that sets it. |
| `CARGO_HOME` | you | `plugins/emberdoor-dev/scripts/rust/check.mjs` | The folder of Cargo. The Rust pack of `emberdoor stacks check` reads `config.toml` there, to see whether a setting hides the warnings of Clippy. Without it: `.cargo` in your home folder. |
| `EMBERDOOR_WAVE` | you | `plugins/emberdoor-pmo/skills/run-sprint/SKILL.md` | Read only by a command inside the `run-sprint` skill (`process.env.EMBERDOOR_WAVE || 'current'`) to name the wave directory. No hook or CLI code reads it. |
<!-- /gen:user -->

Example, running the CLI against a project other than the current directory:

```bash
EMBERDOOR_PROJECT_DIR=/path/to/project node plugins/emberdoor-core/bin/emberdoor.mjs doctor
```

## Variables Claude Code sets

You do not set these for Emberdoor. Claude Code provides them to hooks, the MCP server and skills.

<!-- gen:runtime -->
| Variable | Who sets it | Where it is read | What it does |
|---|---|---|---|
| `CLAUDE_PROJECT_DIR` | Claude Code | `plugins/emberdoor-business/hooks/action-ledger.mjs`<br>`plugins/emberdoor-core/.mcp.json`<br>`plugins/emberdoor-core/hooks/connector-gate.mjs`<br>`plugins/emberdoor-core/hooks/permission-outcome.mjs`<br>`plugins/emberdoor-core/hooks/session-start.mjs`<br>`plugins/emberdoor-core/lib/emberdoor.mjs`<br>`plugins/emberdoor-core/lib/hooks-off.mjs`<br>`plugins/emberdoor-core/lib/test-authorization/governing.mjs`<br>`plugins/emberdoor-economics/skills/ai-spend-report/scripts/aggregate-events.mjs`<br>`plugins/emberdoor-growth/hooks/guard-claims.mjs`<br>`plugins/emberdoor-office/hooks/pane.mjs`<br>`plugins/emberdoor-office/hooks/record.mjs` | Set by Claude Code on every session. Where the CLI, the hooks and the MCP server start the walk-up to the nearest `.emberdoor/` or `.git/` when no explicit directory is given; the working directory is the fallback. The plugin's `.mcp.json` passes it to the MCP server. `scripts/install.mjs` sets it for the `emberdoor` CLI it launches. |
| `AI_AGENT` | Claude Code | `plugins/emberdoor-core/lib/runtime-version.mjs` | Set by Claude Code for the hooks and tools it starts, in the form `claude-code_2-1-339_harness` (measured in a hook on 2.1.339; a tool gets the suffix `_agent`, read again on 2.1.352; the variable is not in the Claude Code documentation). The compatibility preflight reads the running version from it; when it is absent or has another shape, Emberdoor asks `claude --version` instead. `scripts/quickstart-timing.mjs` sets it for the `emberdoor doctor` step, because a CI runner has no Claude Code. |
| `CLAUDE_PLUGIN_ROOT` | Claude Code | `plugins/emberdoor-business/hooks/hooks.json`<br>`plugins/emberdoor-core/.mcp.json`<br>`plugins/emberdoor-core/hooks/hooks.json`<br>`plugins/emberdoor-core/lib/integrity.mjs`<br>`plugins/emberdoor-core/lib/migrate.mjs`<br>`plugins/emberdoor-core/lib/own-entries.mjs`<br>`plugins/emberdoor-growth/hooks/hooks.json`<br>`plugins/emberdoor-office/hooks/hooks.json`<br>`scripts/install.mjs`<br>`scripts/lib/record-only.mjs`<br>`scripts/lib/self-contained.mjs`<br>`scripts/validate-assets.mjs` | Absolute path of the installed plugin. Claude Code expands `${CLAUDE_PLUGIN_ROOT}` in `hooks.json` and `.mcp.json`; the installer and `emberdoor doctor` (MCP probe) expand it the same way when they run those entries themselves. |
| `CLAUDE_PLUGIN_DATA` | Claude Code | `plugins/emberdoor-office/hooks/pane.mjs`<br>`plugins/emberdoor-office/hooks/record.mjs`<br>`plugins/emberdoor-office/lib/cli.mjs`<br>`plugins/emberdoor-office/scripts/office-record.mjs`<br>`plugins/emberdoor-office/scripts/office.mjs`<br>`scripts/install.mjs`<br>`scripts/validate-assets.mjs` | Per-plugin data directory that Claude Code provides to installed plugins. In a local-mode install `scripts/install.mjs` resolves it to `.emberdoor/plugin-data/<plugin>`. |
| `CLAUDE_CONFIG_DIR` | Claude Code | `plugins/emberdoor-core/lib/connectors.mjs`<br>`plugins/emberdoor-core/lib/corrections-key.mjs`<br>`plugins/emberdoor-core/lib/hooks-off.mjs`<br>`plugins/emberdoor-core/lib/renamed-rules.mjs`<br>`plugins/emberdoor-core/lib/task-team.mjs`<br>`plugins/emberdoor-office/lib/cli.mjs`<br>`plugins/emberdoor-office/lib/still-on.mjs` | A Claude Code setting that moves your personal settings folder. The connector gate, the `SessionStart` hook and `emberdoor migrate` read your `settings.json` from it, or from `~/.claude` when it is unset, to find permission rules written under an earlier name of the plugin. `emberdoor profile` and `scripts/install.mjs` find there, in `plugins/`, the name the marketplace is registered under. The hooks write there only in the folder `emberdoor/`: `corrections.key`, which the learning from corrections uses to tell the sessions this computer saw, and a `.gitignore` beside it. `emberdoor migrate --apply`, when you run it, also changes your `settings.json` and can keep its former content in `before-migrate/`. Use a full path: a relative one names another folder in each place a command starts from, so the key then stays in `~/.claude`, `migrate` writes nothing there, and your deny and ask rules are looked for in every folder it can mean. `emberdoor doctor` also reads the server names, and nothing else, from the `.claude.json` in it, or in your home folder. The proposal of a task's team does not read settings from it: when it names a folder other than `~/.claude`, which plugins are on counts as not known, and the team is not ready. |
| `CLAUDE_CODE_PLUGIN_CACHE_DIR` | Claude Code | `plugins/emberdoor-core/lib/marketplace.mjs`<br>`plugins/emberdoor-office/lib/cli.mjs` | A Claude Code setting that moves its plugins folder, `~/.claude/plugins` when unset. `emberdoor profile` and `scripts/install.mjs` read there, and never write, the name the marketplace is registered under. |
| `XDG_CONFIG_HOME` | Claude Code | `plugins/emberdoor-graph/lib/scope.mjs` | The base folder of personal settings on Linux and other systems. The code graph reads `git/ignore` under it, or under `~/.config` when unset, to leave out of the graph the files your own Git ignores. |
| `HOME` | Claude Code | `plugins/emberdoor-core/lib/shell-writes.mjs` | The folder bash takes as your home, also on Windows. The gate on shell commands reads it to know where `cd` alone, `~` and `$HOME` lead in a command of bash. |
| `CLAUDE_SKILL_DIR` | Claude Code | `scripts/lib/self-contained.mjs`<br>`scripts/validate-assets.mjs` | Macro `${CLAUDE_SKILL_DIR}` in skill prose. `scripts/validate-assets.mjs` checks that the file it points at exists. No Emberdoor code reads it as a variable. |
| `CLAUDE_CODE_SUBAGENT_MODEL` | Claude Code | `plugins/emberdoor-core/lib/models.mjs` | A Claude Code setting that `emberdoor models audit` and the `SessionStart` hook read from the process environment and from the `env` block of settings files, to report a session-level model override. Emberdoor does not set it. |
| `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` | Claude Code | `plugins/emberdoor-core/lib/models.mjs` | Same readers as `CLAUDE_CODE_SUBAGENT_MODEL`. When set with a model, every subagent uses that model and the per-agent `model:` field is ignored; the audit prints a note saying so. |
| `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS` | Claude Code | `scripts/validate-assets.mjs` | A Claude Code setting for the shared `SessionEnd` budget (1.5 s when unset). Only `scripts/validate-assets.mjs` mentions it, in a warning when a plugin declares a longer `SessionEnd` timeout. |
<!-- /gen:runtime -->

## Variables the desktop app sets

<!-- gen:app -->
| Variable | Who sets it | Where it is read | What it does |
|---|---|---|---|
| `EMBERDOOR_TASK_ORDER` | the desktop app | `plugins/emberdoor-core/lib/task-order.mjs` | The task, the run and the folder of a run that the desktop app started: one JSON object on one line. With it, `blackboard_write` keeps each `handoff.v3` with its task, and what the gates deny is on record there. Absent, empty, or left as `.mcp.json` writes it, there is no order and nothing is different. Do not set it yourself. A hook inherits the environment of Claude Code. The plugin's `.mcp.json` names the variable for the server, in a form that the documentation of Claude Code describes; that the value arrives there has not been tried yet. |
<!-- /gen:app -->

## Repository tooling

Used by scripts in an Emberdoor checkout and by CI. They do not affect an installed plugin.

<!-- gen:internal -->
| Variable | Who sets it | Where it is read | What it does |
|---|---|---|---|
| `EMBERDOOR_TODAY` | repository CI and scripts | `plugins/emberdoor-core/lib/eol-cli.mjs`<br>`plugins/emberdoor-dev/scripts/go/check.mjs`<br>`plugins/emberdoor-dev/scripts/react-next/check.mjs` | The date the `go` and `react-next` pack checks compare with the expiry of their dated tables; unset, it is today. The tests set it. A date in the past makes an expired table look current. |
| `EMBERDOOR_LIB_URL` | repository CI and scripts | `scripts/quickstart-timing.mjs` | `scripts/quickstart-timing.mjs` passes the file URL of `lib/emberdoor.mjs` to its own child process. Repository tooling; not for users. |
| `GITHUB_STEP_SUMMARY` | repository CI and scripts | `scripts/quickstart-timing.mjs` | GitHub Actions file that `scripts/quickstart-timing.mjs` appends its table to when set. |
| `GITHUB_ACTIONS` | repository CI and scripts | `scripts/check-sarif-schema.mjs`<br>`scripts/refresh-lifecycle.mjs` | Set by GitHub Actions. `scripts/refresh-lifecycle.mjs` records `verifiedOn` only when it is `true`, stores the address of the run (from `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` and `GITHUB_RUN_ID`), and prints its errors as annotations. |
| `GITHUB_EVENT_PATH` | repository CI and scripts | `scripts/mac-runner-hook.mjs` | Set by the GitHub Actions runner. `scripts/mac-runner-hook.mjs`, the job-started hook of the maintainers' own runner, reads the event payload from it to compare a pull request's head commit and head repository with the expected ones. |
| `PATH` | repository CI and scripts | `scripts/trials/integration-guides.mjs` | The operating system search path. `scripts/trials/integration-guides.mjs` passes it to the commands of the integration guides, which it runs in a temporary home directory. |
| `RUNNER_OS` | repository CI and scripts | `scripts/quickstart-timing.mjs` | GitHub Actions runner name used by `scripts/quickstart-timing.mjs` to label its table; falls back to `os.type()`. |
<!-- /gen:internal -->

## Root resolution order

| Reader | Order |
|---|---|
| `emberdoor` CLI | `EMBERDOOR_PROJECT_DIR` as given; else walk up from `CLAUDE_PROJECT_DIR`, else from the working directory, to the first directory holding `.emberdoor/` or `.git/` |
| MCP server | walk up from `EMBERDOOR_PROJECT_DIR`, else `CLAUDE_PROJECT_DIR`, else the working directory |
| Hooks | the `cwd` of the hook payload; `CLAUDE_PROJECT_DIR` or the process working directory when the payload has none |
