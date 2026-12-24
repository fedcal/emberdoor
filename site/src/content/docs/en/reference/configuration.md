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
A write to `.foundry/config.json`, `overrides.json`, `approvals.json` or `decisions.jsonl` from a Claude Code session is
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
| `protectedPaths` | `string[]` | 41 globs, [listed below](#default-protected-paths) | an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock") | guard-write hook (protected-path gate) |
| `readBeforeWrite` | `boolean` | `true` | true or false | guard-write hook (read-before-write gate) |
| `hookTiming` | `boolean` | `true` | true or false | every hook (hook_timing event, lib/foundry.mjs) |
| `secretScan` | `boolean` | `true` | true or false | guard-write hook (secret scan of written text). Not read by guard-bash |
| `verifyOnStop` | `boolean` | `true` | true or false | stop-verify hook |
| `memoryRetrieval` | `object` | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | an object; sub-keys `maxFacts` (a positive number), `minScore` (a number >= 0), `promptMinScore` (a number >= 0) | `maxFacts`: prompt-context hook, `memory_search`. `minScore`: `memory_search` only. `promptMinScore`: prompt-context hook only |
| `tokenBudgets` | `object` | `{}` | `{ "<wave or workflow>": { "tokens": <positive number>, "mode": "warn", "scope": "wave"|"workflow" } }` | session-end hook (warn only) |
| `scale` | `string` | unset (resolves to `solo`) | a scale id such as "solo", "sme" or "enterprise" | connector-gate hook; `foundry doctor`, `foundry profile --scale` |
| `lateral` | `object` | `{"enabled":false}` | an object of the form { "enabled": true } or { "enabled": false } | lateral-inject and strike-check hooks |
| `lateralStrike` | `string` | `"off"` | one of "off", "warn", "block" | strike-check hook |
| `connectors` | `object` | unset (gate on, no custom tool classes) | an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] } } | connector-gate hook |
| `diagnose` | `object` | unset (gate on, no custom tool classes) | an object of the form { "maxFieldChars": 500, "export": false } (maxFieldChars an integer from 100 to 2000) | `foundry transcript slice` and `foundry transcript diagnose` (`maxFieldChars` bounds every excerpt; `export` gates `--out`) |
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
| `business.strategyMinOptions` | `number` | `foundry-business` | `registers/strategy-options.json` | `config.json: "business.strategyMinOptions" must be a number, got null — declared by foundry-business` |
| `business.processRunbookAbove` | `number` | `foundry-business` | `registers/processes.json` | `config.json: "business.processRunbookAbove" must be a number, got null — declared by foundry-business` |
| `deals.dataRoomFiles` | `array` | `foundry-deals` | `registers/data-room.json` | `config.json: "deals.dataRoomFiles" must be an array, got null — declared by foundry-deals` |
| `architecture.deployableUnits` | `array` | `foundry-dev` | `registers/landscape.json` | `config.json: "architecture.deployableUnits" must be an array, got null — declared by foundry-dev` |
| `finance.treasury` | `object` | `foundry-economics` | `scripts/cash-forecast.mjs` | `config.json: "finance.treasury" must be an object, got null — declared by foundry-economics` |
| `finance.tolerances` | `object` | `foundry-economics` | `scripts/cash-forecast-check.mjs` | `config.json: "finance.tolerances" must be an object, got null — declared by foundry-economics` |
| `games.engine` | `string` | `foundry-games` | `scripts/run-game.mjs` | `config.json: "games.engine" must be a string, got null — declared by foundry-games` |
| `games.run` | `object` | `foundry-games` | `scripts/run-game.mjs` | `config.json: "games.run" must be an object, got null — declared by foundry-games` |
| `games.tests` | `object` | `foundry-games` | `scripts/run-game.mjs` | `config.json: "games.tests" must be an object, got null — declared by foundry-games` |
| `games.assets` | `object` | `foundry-games` | `scripts/check-assets.mjs` | `config.json: "games.assets" must be an object, got null — declared by foundry-games` |
| `growth.claimGuard` | `boolean` | `foundry-growth` | `hooks/guard-claims.mjs` | `config.json: "growth.claimGuard" must be true or false, got null — declared by foundry-growth` |
| `marketing.limitMaxAgeDays` | `number` | `foundry-marketing` | `lib/publication.mjs` | `config.json: "marketing.limitMaxAgeDays" must be a number, got null — declared by foundry-marketing` |
| `marketing.disclosureWording` | `array` | `foundry-marketing` | `lib/publication.mjs` | `config.json: "marketing.disclosureWording" must be an array, got null — declared by foundry-marketing` |
| `marketing.approvers` | `array` | `foundry-marketing` | `scripts/check-post.mjs`, `scripts/check-video.mjs` | `config.json: "marketing.approvers" must be an array, got null — declared by foundry-marketing` |
| `marketing.assetFiles` | `array` | `foundry-marketing` | `registers/asset-rights.json` | `config.json: "marketing.assetFiles" must be an array, got null — declared by foundry-marketing` |
| `marketing.phoneWidth` | `number` | `foundry-marketing` | `scripts/check-image-set.mjs` | `config.json: "marketing.phoneWidth" must be a number, got null — declared by foundry-marketing` |
| `marketing.minTextPx` | `number` | `foundry-marketing` | `scripts/check-image-set.mjs` | `config.json: "marketing.minTextPx" must be a number, got null — declared by foundry-marketing` |
| `marketing.maxLineChars` | `number` | `foundry-marketing` | `scripts/check-subtitles.mjs` | `config.json: "marketing.maxLineChars" must be a number, got null — declared by foundry-marketing` |
| `marketing.maxLines` | `number` | `foundry-marketing` | `scripts/check-subtitles.mjs` | `config.json: "marketing.maxLines" must be a number, got null — declared by foundry-marketing` |
| `marketing.maxCps` | `number` | `foundry-marketing` | `scripts/check-subtitles.mjs` | `config.json: "marketing.maxCps" must be a number, got null — declared by foundry-marketing` |
| `marketing.languages` | `array` | `foundry-marketing` | `scripts/check-video.mjs` | `config.json: "marketing.languages" must be an array, got null — declared by foundry-marketing` |
| `marketing.loudnessTarget` | `number` | `foundry-marketing` | `scripts/check-video.mjs` | `config.json: "marketing.loudnessTarget" must be a number, got null — declared by foundry-marketing` |
| `marketing.loudnessTolerance` | `number` | `foundry-marketing` | `scripts/check-video.mjs` | `config.json: "marketing.loudnessTolerance" must be a number, got null — declared by foundry-marketing` |
| `marketing.truePeakMax` | `number` | `foundry-marketing` | `scripts/check-video.mjs` | `config.json: "marketing.truePeakMax" must be a number, got null — declared by foundry-marketing` |
| `people.maxPeople` | `number` | `foundry-people` | `registers/skill-holders.json` | `config.json: "people.maxPeople" must be a number, got null — declared by foundry-people` |
| `people.hoursPerWeek` | `number` | `foundry-people` | `registers/skill-needs.json` | `config.json: "people.hoursPerWeek" must be a number, got null — declared by foundry-people` |
| `research.survey` | `object` | `foundry-research` | `scripts/report-survey.mjs` | `config.json: "research.survey" must be an object, got null — declared by foundry-research` |
| `risk.exerciseIntervalDays` | `number` | `foundry-risk` | `registers/critical-activities.json` | `config.json: "risk.exerciseIntervalDays" must be a number, got null — declared by foundry-risk` |
| `sales.promotions` | `object` | `foundry-sales` | `scripts/check-price-floor.mjs` | `config.json: "sales.promotions" must be an object, got null — declared by foundry-sales` |
| `sales.catalogue` | `object` | `foundry-sales` | `scripts/check-catalogue.mjs` | `config.json: "sales.catalogue" must be an object, got null — declared by foundry-sales` |
| `security.alertQueue` | `object` | `foundry-security` | `registers/alert-queue.json` | `config.json: "security.alertQueue" must be an object, got null — declared by foundry-security` |
| `support.experience` | `object` | `foundry-support` | `scripts/experience-metrics.mjs` | `config.json: "support.experience" must be an object, got null — declared by foundry-support` |
<!-- /gen:pluginKeys -->

## Default protected paths

`protectedPaths` replaces this list when you set it, so copy the entries you want to keep. The three
`.foundry/` files are asked about regardless of the list. Globs support `*` (within one path segment), `**`
(across segments), and `?`. There is no brace expansion, so write one glob per line. On macOS and Windows the
match ignores case.

<!-- gen:protected -->
```
.github/workflows/**
**/*.lock
package-lock.json
db/migrations/**
**/.foundry/config.json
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
| `hookTiming` has the wrong type (probe value: `null`) | `config.json: "hookTiming" must be true or false, got null — using the built-in default instead` |
| `secretScan` has the wrong type (probe value: `null`) | `config.json: "secretScan" must be true or false, got null — using the built-in default instead` |
| `verifyOnStop` has the wrong type (probe value: `null`) | `config.json: "verifyOnStop" must be true or false, got null — using the built-in default instead` |
| `memoryRetrieval` has the wrong type (probe value: `null`) | `config.json: "memoryRetrieval" must be an object, got null — using the built-in default instead` |
| `scale` has the wrong type (probe value: `null`) | `config.json: "scale" must be a scale id such as "solo", "sme" or "enterprise", got null — using the built-in default instead` |
| `lateral` has the wrong type (probe value: `null`) | `config.json: "lateral" must be an object of the form { "enabled": true } or { "enabled": false }, got null — using the built-in default instead` |
| `lateralStrike` has the wrong type (probe value: `null`) | `config.json: "lateralStrike" must be one of "off", "warn", "block", got null — using the built-in default instead` |
| `connectors` has the wrong type (probe value: `null`) | `config.json: "connectors" must be an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] } }, got null — using the built-in default instead` |
| `diagnose` has the wrong type (probe value: `null`) | `config.json: "diagnose" must be an object of the form { "maxFieldChars": 500, "export": false } (maxFieldChars an integer from 100 to 2000), got null — using the built-in default instead` |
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
