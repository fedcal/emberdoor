---
title: Configuration
description: "Every key of .foundry/config.json with type, default, allowed values and reading hook, and the exact message foundry doctor prints for each mistake."
sidebar:
  order: 2
last_reviewed: "2026-12-08"
---

`.foundry/config.json` is the only configuration file Foundry reads. [`foundry init`](/foundry/en/reference/cli/#foundry-init)
creates it. Every key is optional: a missing key takes the default in the table below.

The tables on this page are generated from `plugins/foundry-core/lib/foundry.mjs` by
`site/scripts/gen-configuration.mjs`. Run `node site/scripts/gen-configuration.mjs --check` to confirm
they still match the code.

:::caution[Claude Code asks before it writes this file]
A write to `.foundry/config.json`, `overrides.json` or `approvals.json` from a Claude Code session is
always confirmed by a person, and `guard-bash` rule `foundry-config-write` denies a shell command that
writes them. Edit the file in your editor or in a reviewed commit.
:::

## Keys

<!-- gen:keys -->
| Key | Type | Default | Allowed values | Read by |
|---|---|---|---|---|
| `indexTokenBudget` | `number` | `4000` | a positive number | session-start hook (index size); `foundry doctor`, `foundry tokens`; `token_report` |
| `handoffSummaryTokenBudget` | `number` | `300` | a positive number | subagent-firewall hook (hard cap); `blackboard_write` reply text |
| `enforcement` | `string` | `"gate"` | one of "gate", "warn", "off" | every blocking hook |
| `protectedPaths` | `string[]` | 42 globs, [listed below](#default-protected-paths) | an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock") | guard-write hook (protected-path gate) |
| `readBeforeWrite` | `boolean` | `true` | true or false | guard-write hook (read-before-write gate) |
| `secretScan` | `boolean` | `true` | true or false | guard-write hook (secret scan of written text). Not read by guard-bash |
| `verifyOnStop` | `boolean` | `true` | true or false | stop-verify hook |
| `memoryRetrieval` | `object` | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | an object; sub-keys `maxFacts` (a positive number), `minScore` (a number >= 0), `promptMinScore` (a number >= 0) | `maxFacts`: prompt-context hook, `memory_search`. `minScore`: `memory_search` only. `promptMinScore`: prompt-context hook only |
| `tokenBudgets` | `object` | `{}` | `{ "<wave or workflow>": { "tokens": <positive number>, "mode": "warn", "scope": "wave"|"workflow" } }` | session-end hook (warn only) |
| `scale` | `string` | unset (resolves to `solo`) | a scale id such as "solo", "sme" or "enterprise" | connector-gate hook; `foundry doctor`, `foundry profile --scale` |
| `lateral` | `object` | `{"enabled":false}` | an object of the form { "enabled": true } or { "enabled": false } | lateral-inject and strike-check hooks |
| `lateralStrike` | `string` | `"off"` | one of "off", "warn", "block" | strike-check hook |
| `connectors` | `object` | unset (gate on, no custom tool classes) | an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] } } | connector-gate hook |
| `runtime` | `object` | `{"unsupported":"warn"}` | an object of the form { "unsupported": "warn" } or { "unsupported": "block" } | session-start hook (the preflight message); guard-bash, guard-write and connector-gate hooks (the block); `foundry doctor` |
<!-- /gen:keys -->

The `handoffSummaryTokenBudget` key limits the text a subagent may return; `indexTokenBudget` limits the
always-loaded memory index. Neither is a model context limit. See [Token accounting](/foundry/en/reference/token-accounting/).

### `enforcement`

| Value | Effect |
|---|---|
| `"gate"` (default) | Every blocking hook acts: `guard-bash` denies, `guard-write` denies or asks, `connector-gate` asks, `subagent-firewall` and `stop-verify` block. |
| `"warn"` | Only `guard-bash` changes: a rule that would deny the command asks instead. A command that a skill injects while loading cannot be asked, so it is still denied. `guard-write` secret detection still denies and its path gates still ask. |
| `"off"` | Every blocking hook returns no opinion. `foundry uninstall --apply` requires this (see the [CLI](/foundry/en/reference/cli/#foundry-uninstall-and-foundry-repair)). |

### `memoryRetrieval`

`maxFacts` caps the hits of the `memory_search` tool (when the call passes no `limit`) and, as
`min(5, maxFacts)`, the facts the `UserPromptSubmit` hook injects. `minScore` filters `memory_search` hits.
`promptMinScore` is the score a fact needs before the hook injects it.

:::note[Two thresholds, two keys]
`minScore` (default `1`) belongs to the `memory_search` tool and `promptMinScore` (default `3`) to
`hooks/prompt-context.mjs`: the tool answers a question the model asked, the hook adds context to
every prompt, so it asks for a stronger match. The hook does not read `minScore`. `foundry profile`
writes the effective configuration to `config.json`, so most files carry `"minScore": 1` that
nobody chose; a hook that read it would recall at `1` instead of `3`. Lower `promptMinScore` to make
the hook recall weaker matches (`0` injects any fact that shares a word with the prompt), raise it
to make it quieter. A value `foundry doctor` rejects (a negative number, a string) leaves the default.
:::

### `tokenBudgets`

Each entry names a wave or a workflow and gives a token ceiling. The `SessionEnd` hook compares measured
usage (from [`foundry usage ingest`](/foundry/en/reference/token-accounting/#ingesting)) against it and
writes a `budgetWarnings` field on its telemetry event. A budget never stops a wave: `"mode": "stop"` is
rejected because no hook is verified to stop a running wave.

```json
{ "tokenBudgets": { "audit-2026-12": { "tokens": 400000, "mode": "warn", "scope": "wave" } } }
```

### `connectors`

`connectors.gate: false` switches the Tier 2 connector gate off and nothing else does except
`enforcement: "off"`. `connectors.toolClasses` maps a class (`local`, `read`, `outward`, `irreversible`) to
regular expressions over full `mcp__<server>__<tool>` names. A name that matches `read` or `local` is not
asked; a name no table knows is treated as `outward`.

### `lateral` and `lateralStrike`

The "scan wide, strike narrow" protocol is opt-in. `lateral.enabled: true` makes the `SubagentStart` hook
inject the protocol card into pilot agents. `lateralStrike` controls the `SubagentStop` trace check:
`"off"` (default) does nothing, `"warn"` tells the subagent a `STRIKE:` line is missing, `"block"` sends it
back once. Neither does anything until `lateral.enabled` is `true`.

### `scale`

`scale` has no default: an unset scale is reported by `foundry doctor` as a note and resolves to `solo`. An id
that no scale defines resolves to the strictest scale, never to the default. Set it with
`foundry profile <id> --scale solo|sme|enterprise`, which also enables the plugins that scale lists.

## Plugin-owned keys

A plugin that reads its own settings from `.foundry/config.json` declares them in
`data/config-keys.json` at its root: one top-level key (its namespace) and, for each key under it, a
type from `boolean`, `string`, `number`, `object`, `array`. `foundry doctor` loads the declarations
of the enabled plugins and checks those keys with the kernel's own. The kernel only reports: the
value stays in the file as written, because the plugin's hook reads it itself. A declaration cannot
claim a kernel key or a namespace another plugin declared first; doctor fails with `every enabled
plugin declares its config keys correctly` when one tries. A key no enabled plugin declares is an
unknown setting, and so is a declared key whose plugin is disabled.

<!-- gen:pluginKeys -->
| Key | Type | Declared by | Read by | Message for a wrong type (probe value: `null`) |
|---|---|---|---|---|
| `business.actionLedger` | `boolean` | `foundry-business` | `hooks/action-ledger.mjs` | `config.json: "business.actionLedger" must be true or false, got null — declared by foundry-business` |
| `business.actionClasses` | `object` | `foundry-business` | `hooks/action-ledger.mjs` | `config.json: "business.actionClasses" must be an object, got null — declared by foundry-business` |
| `business.authorisation` | `string or object` | `foundry-business` | `hooks/action-ledger.mjs` | `config.json: "business.authorisation" must be a string or an object, got null — declared by foundry-business` |
| `business.fleetLint` | `object` | `foundry-business` | `scripts/fleet-lint.mjs` | `config.json: "business.fleetLint" must be an object, got null — declared by foundry-business` |
| `growth.claimGuard` | `boolean` | `foundry-growth` | `hooks/guard-claims.mjs` | `config.json: "growth.claimGuard" must be true or false, got null — declared by foundry-growth` |
<!-- /gen:pluginKeys -->

## Default protected paths

`protectedPaths` replaces this list when you set it, so copy the entries you want to keep. The four
`.foundry/` configuration files are asked about regardless of the list. Globs support `*` (within one path segment), `**`
(across segments), and `?`. There is no brace expansion, so write one glob per line. On macOS and Windows the
match ignores case.

<!-- gen:protected -->
```
.github/workflows/**
**/*.lock
package-lock.json
db/migrations/**
**/.foundry/config.json
**/.foundry/config.local.json
**/.foundry/overrides.json
**/.foundry/approvals.json
**/.eslintrc
**/.eslintrc.*
**/eslint.config.*
**/.stylelintrc
**/.stylelintrc.*
**/stylelint.config.*
**/ruff.toml
**/.ruff.toml
**/.flake8
**/.pylintrc
**/.golangci.yml
**/.golangci.yaml
**/.golangci.toml
**/clippy.toml
**/.clippy.toml
**/.prettierrc
**/.prettierrc.*
**/prettier.config.*
**/biome.json
**/biome.jsonc
**/.editorconfig
**/rustfmt.toml
**/.rustfmt.toml
**/.clang-format
**/.nycrc
**/.nycrc.*
**/.c8rc
**/.c8rc.*
**/.coveragerc
**/codecov.yml
**/.codecov.yml
**/jest.config.*
**/vitest.config.*
**/karma.conf.*
```
<!-- /gen:protected -->

## What `foundry init` writes

<!-- gen:init -->
```json
{
  "enforcement": "gate",
  "indexTokenBudget": 4000,
  "handoffSummaryTokenBudget": 300,
  "secretScan": true,
  "verifyOnStop": true,
  "protectedPaths": [
    "<the globs listed below>"
  ]
}
```
<!-- /gen:init -->

## Layers

`.foundry/config.json` is the team layer. Three more files can set the same keys:

| Layer | File | Tracked | Who writes it |
|---|---|---|---|
| managed | macOS `/Library/Application Support/Foundry/managed-config.json`; Linux and WSL `/etc/foundry/managed-config.json`; Windows `C:\Program Files\Foundry\managed-config.json` | n/a | an administrator |
| local | `.foundry/config.local.json` | never (`foundry init` adds it to `.gitignore`) | you, for this project |
| team | `.foundry/config.json` | yes | the team, in a reviewed commit |
| global | `~/.config/foundry/config.json` (`$XDG_CONFIG_HOME/foundry/config.json` when that variable holds an absolute path); on Windows `%APPDATA%\foundry\config.json` | no | you, for every project |

**Precedence.** For each key, down to a sub-key such as `connectors.gate` or `memoryRetrieval.maxFacts`, the value in effect is the one from the nearest layer that sets it: local, else team, else global, else the built-in default. A list is taken whole from that layer, exactly as a team list replaces the default list. The global layer is below the team layer, so a global value applies only to a key no governing team file sets. A key the managed file sets has that value, whatever any other layer or lock says.

**A key the team does not lock is free.** A personal layer may loosen it, `enforcement: "off"` included: the local file switches the gates off in one project, and a global file does so in every project whose team file does not set `enforcement`. What is loosened is said on every run of `foundry doctor` and `foundry config show`, and at the start of every session, with the file and the value. A personal file that changes during a session can tighten a gate at once, but loosens it only from the next session start ([the session record](/foundry/en/concepts/gates/#configuration-layer-files-are-always-gated)). Writes to the configuration files themselves stay gated under any layer's `off`.

**Locks.** The reserved key `locks`, read from the team file only, holds a key at the team's position:

```json
{
  "enforcement": "gate",
  "secretScan": true,
  "locks": {
    "enforcement": { "min": "warn" },
    "secretScan": "locked",
    "indexTokenBudget": "locked"
  }
}
```

- `"locked"` holds the key at the team's value, or at the default when the team file sets none. For a key that switches a protection that is a floor: a personal layer may be stricter, never looser. A locked `protectedPaths`, `connectors.toolClasses.outward` or `connectors.toolClasses.irreversible` only grows (the team's entries plus the personal ones); a locked `connectors.toolClasses.read` or `connectors.toolClasses.local`, and any key without an order such as `indexTokenBudget`, stays the team's.
- `{ "min": VALUE }` is for `enforcement`, `lateralStrike`, `runtime.unsupported`, `handoffSummaryTokenBudget` and `scale`: a personal layer may go down to `VALUE` and no further.
- A lock names a key in any case (`Enforcement` locks `enforcement`, and is reported), and a namespace covers every key below it (`connectors` locks all of `connectors.*`). A lock on `connectors.gate` also holds `connectors.toolClasses.read` and `connectors.toolClasses.local`, the lists that exempt a tool from that gate.
- A lock Foundry cannot read (an unknown value, a `min` on a key that has no order) is reported and reads as `"locked"`. A lock on a name that is no setting is reported and locks nothing. A `locks` that is not an object, and a team file that does not parse, hold every gate key at the team's position. `locks` in a personal layer locks nothing and is reported.

**The local file.** With several governing `.foundry/` directories, one local file is read: the outermost directory's. A local file further down could have arrived with a clone or an archive. A local file that is a symbolic link is not read. A local file that git tracks is not read either: in the index or in the last commit, under any name the file system may take for the same one (another case, a look-alike letter, another way to compose an accent), as the same file under another name, or inside a submodule that is the `.foundry` directory. A file whose name on disk is not exactly `config.local.json` is not read, tracked or not, and session start says so. `foundry doctor` fails naming it. Read it before you act, since its values came with the repository; then untrack it (`git rm --cached .foundry/config.local.json` and a commit) or delete it. Git is asked only when the file exists. When git cannot answer inside a repository, or `.foundry` is a symbolic link, the file is not read either.

**What cannot be read holds the strict side.** A managed file that cannot be read, or that names a setting Foundry does not know, holds every gate key at its strictest value, except `lateral.enabled` and `lateralStrike`, which switch a way of working on; a managed value of the wrong type holds that setting at its strictest. A global file that `XDG_CONFIG_HOME` or `APPDATA` would put inside the project is not read; the default location is read instead. Each of these is a failure in `foundry doctor` and in `foundry config show`.

**Plugin keys.** The plugins read their keys (such as `growth.claimGuard` or `business.actionLedger`) from the team file only, so `foundry config show` reports a personal or managed value for one as refused. `overrides.json` and `approvals.json` have no personal variant.

**Who reads what.** The gates, the other kernel hooks, the MCP server and the CLI read the layers. `foundry profile` and `foundry uninstall` read and write the team file alone, so a personal value is never copied into the tracked file, and no command writes a personal layer. The hooks of `foundry-growth` and `foundry-business` take `enforcement` from the same layers, through the `foundry-core` installed beside them, and their own keys from the team file; when `foundry-core` cannot be loaded, both come from the team file.

### `foundry config show`

```text
$ foundry config show --origin
layers
  managed /etc/foundry/managed-config.json   absent
  global  /home/ada/.config/foundry/config.json   ok
  local   .foundry/config.local.json   ok
  team    .foundry/config.json   ok
governing directories: 1

key                       value   origin   lock        note
enforcement               "warn"  local    min "warn"  loosened: team "gate"
secretScan                true    team     locked      refused: local false (locked by the team file)
indexTokenBudget          4000    team     free        shadowed: global 9000
...
loosened: 1   refused: 1   shadowed: 1   unreadable layers: 0   tracked local file ignored: 0
```

One line per key. **loosened**: a key that switches a protection is less strict than the team's position because a personal layer set it; allowed for an unlocked key, always printed. **refused**: a personal value that is not applied (below a lock, of the wrong type, an unknown key, overridden by the managed file). **shadowed**: a value that loses by precedence and needs no action. `--json` prints the same with `"format": 1`.

| Exit code | Meaning |
|---|---|
| 0 | every layer file that exists was read and no personal value was refused |
| 1 | a value was refused, a lock is wrong, a tracked local file is being ignored, something made Foundry hold the strict side (a `held:` line), or `--strict` and at least one key is loosened |
| 2 | a layer file exists and could not be read (invalid JSON, not an object, a linked local file, git could not say whether the local file is tracked); 2 wins over 1 |

`foundry doctor` prints one note per loosened key, fails on every refused value, wrong lock, tracked local file and reason to hold the strict side, and reports an unreadable layer as could-not-measure. Both answer for a session that starts now: in a session already open, a personal value that appeared after its start is held back, and the deny reasons of that session say so.

## When several `.foundry/` directories apply

A gate does not read one config file. It reads every `.foundry/` from the working directory up to the
outermost directory that holds a `.git` (with no `.git` above, only the nearest `.foundry/`). The merge never
weakens a gate:

| Setting | Merged value |
|---|---|
| `enforcement` | the strictest vote (`gate` over `warn` over `off`); a `.foundry/` with no `config.json` votes `gate` |
| `secretScan`, `readBeforeWrite`, `connectors.gate` | on unless every config turns it off |
| `protectedPaths` | the union of all lists |
| `connectors.toolClasses.outward` and `.irreversible` | the union |
| `connectors.toolClasses.read` and `.local` | only patterns that every config lists |
| `scale` | the value when all configs agree, otherwise an id no scale defines, which resolves to the strictest |
| gate overrides and approvals | an entry counts only if every governing `.foundry/` has it active |

A `.foundry/` planted in a subdirectory therefore cannot loosen the project above it.

## Mistakes `foundry doctor` reports

A value of the wrong type is refused and the built-in default is used, so a typo never disarms a gate.
`foundry doctor` prints the check `every setting in config.json has the right type` and, indented under it,
one of these messages per mistake. The probe value is what the generator wrote to produce the message.

<!-- gen:messages -->
| Situation | Exact message |
|---|---|
| `.foundry/config.json` does not exist | `config.json missing — running on built-in defaults; run `foundry init`` |
| the file is not valid JSON | `config.json is not valid JSON — every setting in it is being ignored` |
| the file holds a JSON value that is not an object | `config.json must contain a JSON object, not array — every setting in it is being ignored` |
| a key Foundry does not read | `config.json: unknown setting "protectedPath" — Foundry reads none of it` |
| `indexTokenBudget` has the wrong type (probe value: `null`) | `config.json: "indexTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `handoffSummaryTokenBudget` has the wrong type (probe value: `null`) | `config.json: "handoffSummaryTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `enforcement` has the wrong type (probe value: `null`) | `config.json: "enforcement" must be one of "gate", "warn", "off", got null — using the built-in default instead` |
| `protectedPaths` has the wrong type (probe value: `null`) | `config.json: "protectedPaths" must be an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock"), got null — using the built-in default instead` |
| `readBeforeWrite` has the wrong type (probe value: `null`) | `config.json: "readBeforeWrite" must be true or false, got null — using the built-in default instead` |
| `secretScan` has the wrong type (probe value: `null`) | `config.json: "secretScan" must be true or false, got null — using the built-in default instead` |
| `verifyOnStop` has the wrong type (probe value: `null`) | `config.json: "verifyOnStop" must be true or false, got null — using the built-in default instead` |
| `memoryRetrieval` has the wrong type (probe value: `null`) | `config.json: "memoryRetrieval" must be an object, got null — using the built-in default instead` |
| `scale` has the wrong type (probe value: `null`) | `config.json: "scale" must be a scale id such as "solo", "sme" or "enterprise", got null — using the built-in default instead` |
| `lateral` has the wrong type (probe value: `null`) | `config.json: "lateral" must be an object of the form { "enabled": true } or { "enabled": false }, got null — using the built-in default instead` |
| `lateralStrike` has the wrong type (probe value: `null`) | `config.json: "lateralStrike" must be one of "off", "warn", "block", got null — using the built-in default instead` |
| `connectors` has the wrong type (probe value: `null`) | `config.json: "connectors" must be an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] } }, got null — using the built-in default instead` |
| `runtime` has the wrong type (probe value: `null`) | `config.json: "runtime" must be an object of the form { "unsupported": "warn" } or { "unsupported": "block" }, got null — using the built-in default instead` |
| an unknown key under `memoryRetrieval` | `config.json: unknown setting "memoryRetrieval.maxFact" — Foundry reads none of it` |
| `memoryRetrieval.maxFacts` out of range (probe value: `-1`) | `config.json: "memoryRetrieval.maxFacts" must be a positive number, got -1 — using the built-in default instead` |
| `memoryRetrieval.minScore` out of range (probe value: `-1`) | `config.json: "memoryRetrieval.minScore" must be a number >= 0, got -1 — using the built-in default instead` |
| `memoryRetrieval.promptMinScore` out of range (probe value: `-1`) | `config.json: "memoryRetrieval.promptMinScore" must be a number >= 0, got -1 — using the built-in default instead` |
| `tokenBudgets` is not an object | `config.json: "tokenBudgets" must be an object of { "<wave or workflow>": { "tokens": n, "mode": "warn" } }` |
| `tokenBudgets.<name>.tokens` is missing, zero or negative | `config.json: tokenBudgets.wave1.tokens must be a positive number — entry ignored` |
| `tokenBudgets.<name>.mode` is `"stop"` | `config.json: tokenBudgets.wave1: mode "stop" is not supported: no hook is verified to stop a running wave or workflow in interactive and headless mode (ROADMAP §4.12 question 9). Use "warn". — entry ignored` |
| `tokenBudgets.<name>.mode` is any other value (probe: `"x"`) | `config.json: tokenBudgets.wave1: mode must be "warn", got "x" — entry ignored` |
| `tokenBudgets.<name>.scope` is not `wave` or `workflow` | `config.json: tokenBudgets.wave1.scope must be "wave" or "workflow" — entry ignored` |
<!-- /gen:messages -->

Unknown keys are kept in the file but are never read. A key that starts with `_` is a comment by
convention and is neither read nor reported.
