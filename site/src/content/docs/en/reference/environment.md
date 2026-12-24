---
title: Environment variables
description: Every environment variable Foundry's code reads, who sets it, and which ones you can use.
sidebar:
  order: 3
last_reviewed: "2026-12-08"
---

Foundry reads few environment variables. The lists below are derived from the code by
`site/scripts/gen-environment.mjs`: the generator fails when the code reads a variable this page does
not describe, so a new variable cannot ship undocumented.

Names such as `FOUNDRY_CLI`, `FOUNDRY_HOOK`, `FOUNDRY_PLUGIN_KEY`, `FOUNDRY_TOOLS` and `FOUNDRY_CHECK_CRASH`
appear in the source but are constants inside the code, not environment variables. `CLAUDECODE` is not read
either: the `guard-bash` rule `foundry-config-write` denies a command that clears it next to a
`foundry profile` or `foundry uninstall` call, and nothing depends on it being set.

## Variables you can set

<!-- gen:user -->
| Variable | Who sets it | Where it is read | What it does |
|---|---|---|---|
| `FOUNDRY_PROJECT_DIR` | you | `scripts/quickstart-timing.mjs` | Pins the project root: the CLI and the MCP server both use the value as given, with no walk-up (one resolver, `resolveProjectRoot()` in `lib/foundry.mjs`). `quickstart-timing.mjs` reads it too. Hooks do not read it. The plugin's `.mcp.json` does not set it: it passes `CLAUDE_PROJECT_DIR` to the server, so set this variable yourself only to name an exact directory. |
| `FOUNDRY_PROFILES_DIR` | you | `plugins/foundry-core/bin/foundry.mjs`<br>`plugins/foundry-core/hooks/connector-gate.mjs`<br>`plugins/foundry-core/hooks/session-start.mjs`<br>`plugins/foundry-core/lib/profiles-dir.mjs`<br>`plugins/foundry-core/lib/switchboard-write.mjs` | Pins the directory that holds profile JSON files and `scales.json`, but only in a project that has no governing `.foundry/`. One rule (`lib/profiles-dir.mjs`) for `foundry profile`, `foundry doctor`, `foundry models audit` and the hooks: in an initialised project the variable and the project's own `./profiles/` are ignored and the profiles shipped with the installation are used. `foundry profile` says so on stderr. The `SessionStart` and `connector-gate` hooks only run in an initialised project, so they never read it. The `guard-bash` rule `foundry-config-write` denies a `foundry profile` or `foundry uninstall` command that sets it. |
| `FOUNDRY_WAVE` | you | `plugins/foundry-pmo/skills/run-sprint/SKILL.md` | Read only by a command inside the `run-sprint` skill (`process.env.FOUNDRY_WAVE || 'current'`) to name the wave directory. No hook or CLI code reads it. |
<!-- /gen:user -->

Example, running the CLI against a project other than the current directory:

```bash
FOUNDRY_PROJECT_DIR=/path/to/project node plugins/foundry-core/bin/foundry.mjs doctor
```

## Variables Claude Code sets

You do not set these for Foundry. Claude Code provides them to hooks, the MCP server and skills.

<!-- gen:runtime -->
| Variable | Who sets it | Where it is read | What it does |
|---|---|---|---|
| `CLAUDE_PROJECT_DIR` | Claude Code | `plugins/foundry-business/hooks/action-ledger.mjs`<br>`plugins/foundry-core/.mcp.json`<br>`plugins/foundry-core/hooks/connector-gate.mjs`<br>`plugins/foundry-core/hooks/session-start.mjs`<br>`plugins/foundry-core/lib/foundry.mjs`<br>`plugins/foundry-economics/skills/ai-spend-report/scripts/aggregate-events.mjs`<br>`plugins/foundry-growth/hooks/guard-claims.mjs` | Set by Claude Code on every session. Where the CLI, the hooks and the MCP server start the walk-up to the nearest `.foundry/` or `.git/` when no explicit directory is given; the working directory is the fallback. The plugin's `.mcp.json` passes it to the MCP server. `scripts/install.mjs` sets it for the `foundry` CLI it launches. |
| `AI_AGENT` | Claude Code | `plugins/foundry-core/lib/runtime-version.mjs` | Set by Claude Code for the hooks and tools it starts, in the form `claude-code_2-1-339_harness` (measured in a hook on 2.1.339; a tool gets the suffix `_agent`, read again on 2.1.352; the variable is not in the Claude Code documentation). The compatibility preflight reads the running version from it; when it is absent or has another shape, Foundry asks `claude --version` instead. `scripts/quickstart-timing.mjs` sets it for the `foundry doctor` step, because a CI runner has no Claude Code. |
| `CLAUDE_PLUGIN_ROOT` | Claude Code | `plugins/foundry-business/hooks/hooks.json`<br>`plugins/foundry-core/.mcp.json`<br>`plugins/foundry-core/hooks/hooks.json`<br>`plugins/foundry-core/lib/integrity.mjs`<br>`plugins/foundry-core/lib/migrate.mjs`<br>`plugins/foundry-growth/hooks/hooks.json`<br>`scripts/install.mjs`<br>`scripts/validate-assets.mjs` | Absolute path of the installed plugin. Claude Code expands `${CLAUDE_PLUGIN_ROOT}` in `hooks.json` and `.mcp.json`; the installer and `foundry doctor` (MCP probe) expand it the same way when they run those entries themselves. |
| `CLAUDE_PLUGIN_DATA` | Claude Code | `scripts/install.mjs`<br>`scripts/validate-assets.mjs` | Per-plugin data directory that Claude Code provides to installed plugins. In a local-mode install `scripts/install.mjs` resolves it to `.foundry/plugin-data/<plugin>`. |
| `CLAUDECODE` | Claude Code | `plugins/foundry-core/lib/migrate.mjs` | Set by Claude Code in the commands it starts. `foundry migrate --apply` reads it so that permissions are added only from your own terminal, never by an agent. The `foundry-config-write` rule denies a command that clears it before `foundry profile`, `foundry uninstall` or `foundry migrate`. |
| `CLAUDE_CONFIG_DIR` | Claude Code | `plugins/foundry-core/lib/renamed-rules.mjs` | A Claude Code setting that moves your personal settings folder. The connector gate, the `SessionStart` hook and `foundry migrate` read your `settings.json` from it, or from `~/.claude` when it is unset, to find permission rules written under an earlier name of the plugin. The hooks never write there. |
| `CLAUDE_SKILL_DIR` | Claude Code | `scripts/validate-assets.mjs` | Macro `${CLAUDE_SKILL_DIR}` in skill prose. `scripts/validate-assets.mjs` checks that the file it points at exists. No Foundry code reads it as a variable. |
| `CLAUDE_CODE_SUBAGENT_MODEL` | Claude Code | `plugins/foundry-core/lib/models.mjs` | A Claude Code setting that `foundry models audit` and the `SessionStart` hook read from the process environment and from the `env` block of settings files, to report a session-level model override. Foundry does not set it. |
| `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` | Claude Code | `plugins/foundry-core/lib/models.mjs` | Same readers as `CLAUDE_CODE_SUBAGENT_MODEL`. When set with a model, every subagent uses that model and the per-agent `model:` field is ignored; the audit prints a note saying so. |
| `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS` | Claude Code | `scripts/validate-assets.mjs` | A Claude Code setting for the shared `SessionEnd` budget (1.5 s when unset). Only `scripts/validate-assets.mjs` mentions it, in a warning when a plugin declares a longer `SessionEnd` timeout. |
<!-- /gen:runtime -->

## Repository tooling

Used by scripts in a Foundry checkout and by CI. They do not affect an installed plugin.

<!-- gen:internal -->
| Variable | Who sets it | Where it is read | What it does |
|---|---|---|---|
| `FOUNDRY_LIB_URL` | repository CI and scripts | `scripts/quickstart-timing.mjs` | `scripts/quickstart-timing.mjs` passes the file URL of `lib/foundry.mjs` to its own child process. Repository tooling; not for users. |
| `GITHUB_STEP_SUMMARY` | repository CI and scripts | `scripts/quickstart-timing.mjs` | GitHub Actions file that `scripts/quickstart-timing.mjs` appends its table to when set. |
| `GITHUB_ACTIONS` | repository CI and scripts | `scripts/refresh-lifecycle.mjs` | Set by GitHub Actions. `scripts/refresh-lifecycle.mjs` records `verifiedOn` only when it is `true`, stores the address of the run (from `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` and `GITHUB_RUN_ID`), and prints its errors as annotations. |
| `RUNNER_OS` | repository CI and scripts | `scripts/quickstart-timing.mjs` | GitHub Actions runner name used by `scripts/quickstart-timing.mjs` to label its table; falls back to `os.type()`. |
<!-- /gen:internal -->

## Root resolution order

| Reader | Order |
|---|---|
| `foundry` CLI | `FOUNDRY_PROJECT_DIR` as given; else walk up from `CLAUDE_PROJECT_DIR`, else from the working directory, to the first directory holding `.foundry/` or `.git/` |
| MCP server | walk up from `FOUNDRY_PROJECT_DIR`, else `CLAUDE_PROJECT_DIR`, else the working directory |
| Hooks | the `cwd` of the hook payload; `CLAUDE_PROJECT_DIR` or the process working directory when the payload has none |
