---
title: Configuration
description: "Every key of .emberdoor/config.json with type, default, allowed values and reading hook, and the exact message emberdoor doctor prints for each mistake."
sidebar:
  order: 2
last_reviewed: "2026-12-08"
---

`.emberdoor/config.json` is the only configuration file Emberdoor reads. [`emberdoor init`](/en/reference/cli/#emberdoor-init)
creates it. Every key is optional: a missing key takes the default in the table below.

The tables on this page are generated from `plugins/emberdoor-core/lib/emberdoor.mjs` by
`site/scripts/gen-configuration.mjs`. Run `node site/scripts/gen-configuration.mjs --check` to confirm
they still match the code.

:::caution[Claude Code asks before it writes this file]
A write to `.emberdoor/config.json`, `overrides.json`, `approvals.json` or `decisions.jsonl` from a Claude Code session is
always confirmed by a person, and `guard-bash` rule `emberdoor-config-write` denies a shell command that
writes them. Edit the file in your editor or in a reviewed commit.
:::

## Keys

<!-- gen:keys -->
| Key | Type | Default | Allowed values | Read by |
|---|---|---|---|---|
| `industry` | `object` | unset (no pack is on; `actuation` is `ask`) | an object with "packs" (a list of pack ids), "actuation" ("ask" or "deny"; "allow" is not a value: a command that can move a machine is never silent), "actuationCommands" (a list of command names or phrases of yours that also reach a machine), "protectedDataPaths" (a list of folders or globs), "claimScanPaths" (a list of globs), "lensMaxTokens" (a whole number above 0), "freshnessDays" (a whole number above 0), "scale" (solo, sme or enterprise), "healthcare" ({ "healthFieldNames": [...], "fixturePaths": [...], "validatorCommand": "..." }) | guard-bash hook (`actuation`, `actuationCommands`, `protectedDataPaths`, `packs`), guard-read hook (`protectedDataPaths`), lateral-inject hook (`packs`: the lines for an agent), `emberdoor industry` (`packs`, `claimScanPaths`, `scale`, `healthcare`), `emberdoor packs lint` (`lensMaxTokens`) |
| `indexTokenBudget` | `number` | `4000` | a positive number | session-start hook (index size); `emberdoor doctor`, `emberdoor tokens`; `token_report` |
| `handoffSummaryTokenBudget` | `number` | `300` | a positive number | subagent-firewall hook (hard cap); `blackboard_write` reply text |
| `enforcement` | `string` | `"gate"` | one of "gate", "warn", "off" | every blocking hook |
| `protectedPaths` | `string[]` | 41 globs, [listed below](#default-protected-paths) | an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock") | guard-write hook (protected-path gate) |
| `readBeforeWrite` | `boolean` | `true` | true or false | guard-write hook (read-before-write gate) |
| `hookTiming` | `boolean` | `true` | true or false | every hook (hook_timing event, lib/emberdoor.mjs) |
| `secretScan` | `boolean` | `true` | true or false | guard-write and guard-bash hooks, `memory_write`, `blackboard_write` (the search for credentials) |
| `verifyOnStop` | `boolean` | `true` | true or false | stop-verify and receipt-relay hooks |
| `defaultBranchCommit` | `string` | `"ask"` | one of "off", "ask", "deny" | guard-bash hook ([git-commit-default-branch](/en/reference/gates/git-commit-default-branch/) gate) |
| `memoryRetrieval` | `object` | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | an object; sub-keys `maxFacts` (a positive number), `minScore` (a number >= 0), `promptMinScore` (a number >= 0) | `maxFacts`: prompt-context hook, `memory_search`. `minScore`: `memory_search` only. `promptMinScore`: prompt-context hook only |
| `tokenBudgets` | `object` | `{}` | `{ "<wave or workflow>": { "tokens": <positive number>, "mode": "warn", "scope": "wave"|"workflow" } }` | session-end hook (warn only) |
| `learning` | `object` | `{"correctionSessions":0}` | an object of the form { "correctionSessions": 3 } (a whole number of 2 or more, or 0 to switch it off) | prompt-context hook; `emberdoor memory candidates` |
| `overheadBudget` | `object` | `{"eagerTokens":5000,"recallTokens":150}` | an object of the form { "eagerTokens": 5000, "recallTokens": 150 } with positive numbers | `emberdoor tokens --budget` |
| `scale` | `string` | unset (resolves to `solo`) | a scale id such as "solo", "sme" or "enterprise" | connector-gate hook; `emberdoor doctor`, `emberdoor profile --scale` |
| `lateral` | `object` | `{"enabled":false}` | an object of the form { "enabled": true } or { "enabled": false } | lateral-inject and strike-check hooks |
| `lateralStrike` | `string` | `"off"` | one of "off", "warn", "block" | strike-check hook |
| `connectors` | `object` | unset (gate on, no custom tool classes) | an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] }, "map": { "<connector id>": "<server name>" } } | connector-gate hook |
| `diagnose` | `object` | unset (gate on, no custom tool classes) | an object of the form { "maxFieldChars": 500, "export": false } (maxFieldChars an integer from 100 to 2000) | `emberdoor transcript slice` and `emberdoor transcript diagnose` (`maxFieldChars` bounds every excerpt; `export` gates `--out`) |
| `runtime` | `object` | `{"unsupported":"warn"}` | an object of the form { "unsupported": "warn" } or { "unsupported": "block" } | session-start hook (the preflight message); guard-bash, guard-write and connector-gate hooks (the block); `emberdoor doctor` |
| `verify` | `object` | `{"gate":"receipt","profiles":{},"stacks":[],"claims":{},"unrecognised":"claim","refuse":"phrases","warnings":false,"subagents":true}` | an object { "gate": "receipt"|"phrase", "stacks": [{ "id": "<id>", "markers": ["<file>"], "profile": { "<kind>": "<command>" }, "recognise": { "<kind>": ["<command>"] } }], "profiles": { "test"|"build"|"lint"|"typecheck": ["<command>", ...] }, "claims": { "test"|"build"|"lint"|"typecheck"|"done": ["test"|"build"|"lint"|"typecheck", ...] }, "unrecognised": "claim"|"silent", "refuse": "phrases"|"claims", "warnings": true|false, "subagents": true|false } | stop-verify hook (`gate`, `claims`, `unrecognised`, `refuse`, `warnings`, `subagents`) and receipt-relay hook; `emberdoor doctor` (`profiles`, the `verify profile` line) |
| `tdd` | `object` | `{"level":"warn","failFirst":true}` | an object { "level": "off"|"warn", "failFirst": true|false } ("gate" is not accepted: test-order evidence warns, it never blocks) | stop-verify hook, through `lib/receipt-build.mjs` (recorded in the receipt; never blocks) |
| `stacks` | `object` | unset (no pack runs by itself) | an object of the form { "packs": ["<pack id>", ...] } | `emberdoor stacks check` without a name: the packs to run. With two state folders, only a pack that both name |
<!-- /gen:keys -->

The `handoffSummaryTokenBudget` key limits the text a subagent may return; `indexTokenBudget` limits the
always-loaded memory index. Neither is a model context limit. See [Token accounting](/en/reference/token-accounting/).

### `enforcement`

| Value | Effect |
|---|---|
| `"gate"` (default) | Every blocking hook acts: `guard-bash` denies, `guard-write` denies or asks, `connector-gate` asks, `subagent-firewall` blocks, `stop-verify` blocks a short list of phrases, and more with `verify.refuse`. |
| `"warn"` | Only `guard-bash` changes: a rule that would deny the command asks instead. A command that a skill injects while loading cannot be asked, so it is still denied. `guard-write` secret detection still denies and its path gates still ask. |
| `"off"` | Every blocking hook returns no opinion. `emberdoor uninstall --apply` requires this (see the [CLI](/en/reference/cli/#emberdoor-uninstall-and-emberdoor-repair)). |

### `memoryRetrieval`

`maxFacts` caps the hits of the `memory_search` tool (when the call passes no `limit`) and, as
`min(5, maxFacts)`, the facts the `UserPromptSubmit` hook injects. `minScore` filters `memory_search` hits.
`promptMinScore` is the score a fact needs before the hook injects it.

:::note[Two thresholds, two keys]
`minScore` (default `1`) belongs to the `memory_search` tool and `promptMinScore` (default `3`) to
`hooks/prompt-context.mjs`: the tool answers a question the model asked, the hook adds context to
every prompt, so it asks for a stronger match. The hook does not read `minScore`. `emberdoor profile`
writes the effective configuration to `config.json`, so most files carry `"minScore": 1` that
nobody chose; a hook that read it would recall at `1` instead of `3`. Lower `promptMinScore` to make
the hook recall weaker matches (`0` injects any fact that shares a word with the prompt), raise it
to make it quieter. A value `emberdoor doctor` rejects (a negative number, a string) leaves the default.
:::

### `tokenBudgets`

Each entry names a wave or a workflow and gives a token ceiling. The `SessionEnd` hook compares measured
usage (from [`emberdoor usage ingest`](/en/reference/token-accounting/#ingesting)) against it and
writes a `budgetWarnings` field on its telemetry event. A budget never stops a wave: `"mode": "stop"` is
rejected because no hook is verified to stop a running wave.

```json
{ "tokenBudgets": { "audit-2026-12": { "tokens": 400000, "mode": "warn", "scope": "wave" } } }
```

### `learning`

`correctionSessions` is the number of different sessions in which you must state the same harmless
preference, of language, format, naming or tool ("always use pnpm"), before Emberdoor writes it to project
memory without a review. The default is `0`, off: a fact is committed, and here nobody is asked.
With `0` every correction waits for the `memory-curator` agent. Set `3` to turn it on. `1` is refused. A session
counts only when this computer saw it. What counts as the same instruction, and which ones never become
a rule on their own, is on the [memory page](/en/concepts/memory/#a-correction-you-repeat).

```json
{ "learning": { "correctionSessions": 3 } }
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

`scale` has no default: an unset scale is reported by `emberdoor doctor` as a note and resolves to `solo`. An id
that no scale defines resolves to the strictest scale, never to the default. Set it with
`emberdoor profile <id> --scale solo|sme|enterprise`, which also enables the plugins that scale lists.

## Plugin-owned keys

A plugin that reads its own settings from `.emberdoor/config.json` declares them in
`data/config-keys.json` at its root: one top-level key (its namespace) and, for each key under it, a
type from `boolean`, `string`, `number`, `object`, `array`. `emberdoor doctor` loads the declarations
of the enabled plugins and checks those keys with the kernel's own. The kernel only reports: the
value stays in the file as written, because the plugin's hook reads it itself. A declaration cannot
claim a kernel key or a namespace another plugin declared first; doctor fails with `every enabled
plugin declares its config keys correctly` when one tries. A key no enabled plugin declares is an
unknown setting, and so is a declared key whose plugin is disabled.

<!-- gen:pluginKeys -->
| Key | Type | Declared by | Read by | Message for a wrong type (probe value: `null`) |
|---|---|---|---|---|
| `accounting.currency` | `string` | `emberdoor-accounting` | `scripts/check-journal.mjs`, `scripts/check-close.mjs`, `scripts/seal-journal.mjs`, `scripts/statements-tie-check.mjs` | `config.json: "accounting.currency" must be a string, got null — declared by emberdoor-accounting` |
| `accounting.decimals` | `number` | `emberdoor-accounting` | `scripts/check-journal.mjs`, `scripts/check-close.mjs`, `scripts/seal-journal.mjs`, `scripts/statements-tie-check.mjs` | `config.json: "accounting.decimals" must be a number, got null — declared by emberdoor-accounting` |
| `accounting.jurisdiction` | `string` | `emberdoor-accounting` | `scripts/check-invoice-rules.mjs`, `scripts/check-invoice-statuses.mjs`, `scripts/check-records-chain.mjs`, `scripts/check-nexus-facts.mjs` | `config.json: "accounting.jurisdiction" must be a string, got null — declared by emberdoor-accounting` |
| `accounting.tolerances` | `object` | `emberdoor-accounting` | `scripts/check-close.mjs`, `scripts/seal-journal.mjs`, `scripts/statements-tie-check.mjs`, `scripts/check-invoice-rules.mjs` | `config.json: "accounting.tolerances" must be an object, got null — declared by emberdoor-accounting` |
| `business.actionLedger` | `boolean` | `emberdoor-business` | `hooks/action-ledger.mjs` | `config.json: "business.actionLedger" must be true or false, got null — declared by emberdoor-business` |
| `business.actionClasses` | `object` | `emberdoor-business` | `hooks/action-ledger.mjs` | `config.json: "business.actionClasses" must be an object, got null — declared by emberdoor-business` |
| `business.authorisation` | `string or object` | `emberdoor-business` | `hooks/action-ledger.mjs` | `config.json: "business.authorisation" must be a string or an object, got null — declared by emberdoor-business` |
| `business.strategyMinOptions` | `number` | `emberdoor-business` | `registers/strategy-options.json` | `config.json: "business.strategyMinOptions" must be a number, got null — declared by emberdoor-business` |
| `business.processRunbookAbove` | `number` | `emberdoor-business` | `registers/processes.json` | `config.json: "business.processRunbookAbove" must be a number, got null — declared by emberdoor-business` |
| `business.okrRange` | `object` | `emberdoor-business` | `scripts/okr-lint.mjs` | `config.json: "business.okrRange" must be an object, got null — declared by emberdoor-business` |
| `business.okrOrphans` | `string` | `emberdoor-business` | `scripts/okr-lint.mjs` | `config.json: "business.okrOrphans" must be a string, got null — declared by emberdoor-business` |
| `business.okrDepth` | `number` | `emberdoor-business` | `scripts/okr-lint.mjs` | `config.json: "business.okrDepth" must be a number, got null — declared by emberdoor-business` |
| `business.deliberationMinViews` | `number` | `emberdoor-business` | `scripts/deliberation-lint.mjs` | `config.json: "business.deliberationMinViews" must be a number, got null — declared by emberdoor-business` |
| `business.deliberationRoles` | `object` | `emberdoor-business` | `scripts/deliberation-lint.mjs` | `config.json: "business.deliberationRoles" must be an object, got null — declared by emberdoor-business` |
| `business.critiqueOptionalWhenReversible` | `boolean` | `emberdoor-business` | `scripts/deliberation-lint.mjs` | `config.json: "business.critiqueOptionalWhenReversible" must be true or false, got null — declared by emberdoor-business` |
| `business.killCriterionGrades` | `array` | `emberdoor-business` | `scripts/assumption-lint.mjs` | `config.json: "business.killCriterionGrades" must be an array, got null — declared by emberdoor-business` |
| `business.commsVariants` | `array` | `emberdoor-business` | `scripts/comms-check.mjs` | `config.json: "business.commsVariants" must be an array, got null — declared by emberdoor-business` |
| `business.scenariosMax` | `number` | `emberdoor-business` | `registers/scenarios.json` | `config.json: "business.scenariosMax" must be a number, got null — declared by emberdoor-business` |
| `business.portfolioHours` | `number` | `emberdoor-business` | `registers/portfolio.json` | `config.json: "business.portfolioHours" must be a number, got null — declared by emberdoor-business` |
| `business.healthMaxExportAgeDays` | `number` | `emberdoor-business` | `registers/programme-checks.json` | `config.json: "business.healthMaxExportAgeDays" must be a number, got null — declared by emberdoor-business` |
| `inventory.readingBudget` | `number` | `emberdoor-core` | `lib/inventory/cli.mjs` | `config.json: "inventory.readingBudget" must be a number, got null — declared by emberdoor-core` |
| `inventory.history` | `boolean` | `emberdoor-core` | `lib/inventory/cli.mjs` | `config.json: "inventory.history" must be true or false, got null — declared by emberdoor-core` |
| `inventory.historyCommits` | `number` | `emberdoor-core` | `lib/inventory/cli.mjs` | `config.json: "inventory.historyCommits" must be a number, got null — declared by emberdoor-core` |
| `inventory.maxFileBytes` | `number` | `emberdoor-core` | `lib/inventory/cli.mjs` | `config.json: "inventory.maxFileBytes" must be a number, got null — declared by emberdoor-core` |
| `deals.dataRoomFiles` | `array` | `emberdoor-deals` | `registers/data-room.json` | `config.json: "deals.dataRoomFiles" must be an array, got null — declared by emberdoor-deals` |
| `architecture.deployableUnits` | `array` | `emberdoor-dev` | `registers/landscape.json` | `config.json: "architecture.deployableUnits" must be an array, got null — declared by emberdoor-dev` |
| `architecture.foldersWithoutInterface` | `array` | `emberdoor-dev` | `skills/design-palette/scripts/project-folders.mjs` | `config.json: "architecture.foldersWithoutInterface" must be an array, got null — declared by emberdoor-dev` |
| `finance.treasury` | `object` | `emberdoor-economics` | `scripts/cash-forecast.mjs` | `config.json: "finance.treasury" must be an object, got null — declared by emberdoor-economics` |
| `finance.grants` | `object` | `emberdoor-economics` | `scripts/timesheet-check.mjs` | `config.json: "finance.grants" must be an object, got null — declared by emberdoor-economics` |
| `finance.tolerances` | `object` | `emberdoor-economics` | `scripts/cash-forecast-check.mjs`, `scripts/reconcile-ledger-budget.mjs` | `config.json: "finance.tolerances" must be an object, got null — declared by emberdoor-economics` |
| `games.engine` | `string` | `emberdoor-games` | `scripts/run-game.mjs` | `config.json: "games.engine" must be a string, got null — declared by emberdoor-games` |
| `games.run` | `object` | `emberdoor-games` | `scripts/run-game.mjs` | `config.json: "games.run" must be an object, got null — declared by emberdoor-games` |
| `games.tests` | `object` | `emberdoor-games` | `scripts/run-game.mjs` | `config.json: "games.tests" must be an object, got null — declared by emberdoor-games` |
| `games.assets` | `object` | `emberdoor-games` | `scripts/check-assets.mjs` | `config.json: "games.assets" must be an object, got null — declared by emberdoor-games` |
| `graph.include` | `array` | `emberdoor-graph` | `lib/scope.mjs` | `config.json: "graph.include" must be an array, got null — declared by emberdoor-graph` |
| `graph.exclude` | `array` | `emberdoor-graph` | `lib/scope.mjs` | `config.json: "graph.exclude" must be an array, got null — declared by emberdoor-graph` |
| `graph.aliases` | `object` | `emberdoor-graph` | `lib/scope.mjs` | `config.json: "graph.aliases" must be an object, got null — declared by emberdoor-graph` |
| `graph.artifact` | `string` | `emberdoor-graph` | `lib/store.mjs` | `config.json: "graph.artifact" must be a string, got null — declared by emberdoor-graph` |
| `graph.maxFileBytes` | `number` | `emberdoor-graph` | `lib/scope.mjs` | `config.json: "graph.maxFileBytes" must be a number, got null — declared by emberdoor-graph` |
| `graph.maxFiles` | `number` | `emberdoor-graph` | `lib/scope.mjs` | `config.json: "graph.maxFiles" must be a number, got null — declared by emberdoor-graph` |
| `graph.deadlineSeconds` | `number` | `emberdoor-graph` | `lib/scope.mjs` | `config.json: "graph.deadlineSeconds" must be a number, got null — declared by emberdoor-graph` |
| `graph.queryBudget` | `number` | `emberdoor-graph` | `lib/cli.mjs` | `config.json: "graph.queryBudget" must be a number, got null — declared by emberdoor-graph` |
| `graph.queryDepth` | `number` | `emberdoor-graph` | `lib/cli.mjs` | `config.json: "graph.queryDepth" must be a number, got null — declared by emberdoor-graph` |
| `growth.claimGuard` | `boolean` | `emberdoor-growth` | `hooks/guard-claims.mjs` | `config.json: "growth.claimGuard" must be true or false, got null — declared by emberdoor-growth` |
| `infra.backups` | `object` | `emberdoor-infra` | `registers/backups.json` | `config.json: "infra.backups" must be an object, got null — declared by emberdoor-infra` |
| `legal.noticeWindowDays` | `number` | `emberdoor-legal` | `registers/contracts.json` | `config.json: "legal.noticeWindowDays" must be a number, got null — declared by emberdoor-legal` |
| `marketing.socialChannels` | `array` | `emberdoor-marketing` |  | `config.json: "marketing.socialChannels" must be an array, got null — declared by emberdoor-marketing` |
| `marketing.limitMaxAgeDays` | `number` | `emberdoor-marketing` | `lib/publication.mjs` | `config.json: "marketing.limitMaxAgeDays" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.disclosureWording` | `array` | `emberdoor-marketing` | `lib/publication.mjs` | `config.json: "marketing.disclosureWording" must be an array, got null — declared by emberdoor-marketing` |
| `marketing.approvers` | `array` | `emberdoor-marketing` | `scripts/check-post.mjs`, `scripts/check-video.mjs` | `config.json: "marketing.approvers" must be an array, got null — declared by emberdoor-marketing` |
| `marketing.assetFiles` | `array` | `emberdoor-marketing` | `registers/asset-rights.json` | `config.json: "marketing.assetFiles" must be an array, got null — declared by emberdoor-marketing` |
| `marketing.phoneWidth` | `number` | `emberdoor-marketing` | `scripts/check-image-set.mjs` | `config.json: "marketing.phoneWidth" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.minTextPx` | `number` | `emberdoor-marketing` | `scripts/check-image-set.mjs` | `config.json: "marketing.minTextPx" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.maxLineChars` | `number` | `emberdoor-marketing` | `scripts/check-subtitles.mjs` | `config.json: "marketing.maxLineChars" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.maxLines` | `number` | `emberdoor-marketing` | `scripts/check-subtitles.mjs` | `config.json: "marketing.maxLines" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.maxCps` | `number` | `emberdoor-marketing` | `scripts/check-subtitles.mjs` | `config.json: "marketing.maxCps" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.languages` | `array` | `emberdoor-marketing` | `scripts/check-video.mjs` | `config.json: "marketing.languages" must be an array, got null — declared by emberdoor-marketing` |
| `marketing.loudnessTarget` | `number` | `emberdoor-marketing` | `scripts/check-video.mjs` | `config.json: "marketing.loudnessTarget" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.loudnessTolerance` | `number` | `emberdoor-marketing` | `scripts/check-video.mjs` | `config.json: "marketing.loudnessTolerance" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.truePeakMax` | `number` | `emberdoor-marketing` | `scripts/check-video.mjs` | `config.json: "marketing.truePeakMax" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.channelLimits` | `object` | `emberdoor-marketing` | `scripts/check-calendar.mjs` | `config.json: "marketing.channelLimits" must be an object, got null — declared by emberdoor-marketing` |
| `marketing.paths` | `object` | `emberdoor-marketing` | `scripts/check-segments.mjs`, `scripts/check-plan.mjs`, `scripts/check-brand-kit.mjs` | `config.json: "marketing.paths" must be an object, got null — declared by emberdoor-marketing` |
| `marketing.utmMediums` | `array` | `emberdoor-marketing` | `scripts/check-campaign-links.mjs` | `config.json: "marketing.utmMediums" must be an array, got null — declared by emberdoor-marketing` |
| `marketing.listening` | `object` | `emberdoor-marketing` | `scripts/listen.mjs` | `config.json: "marketing.listening" must be an object, got null — declared by emberdoor-marketing` |
| `marketing.disclosure` | `object` | `emberdoor-marketing` | `scripts/check-partners.mjs` | `config.json: "marketing.disclosure" must be an object, got null — declared by emberdoor-marketing` |
| `marketing.report` | `object` | `emberdoor-marketing` | `scripts/campaign-report.mjs` | `config.json: "marketing.report" must be an object, got null — declared by emberdoor-marketing` |
| `marketing.tracking` | `object` | `emberdoor-marketing` | `scripts/tracking-check.mjs` | `config.json: "marketing.tracking" must be an object, got null — declared by emberdoor-marketing` |
| `marketing.site` | `object` | `emberdoor-marketing` | `scripts/check-site.mjs` | `config.json: "marketing.site" must be an object, got null — declared by emberdoor-marketing` |
| `marketing.siteHosts` | `array` | `emberdoor-marketing` | `scripts/check-paid-search.mjs` | `config.json: "marketing.siteHosts" must be an array, got null — declared by emberdoor-marketing` |
| `marketing.allowedDestinations` | `array` | `emberdoor-marketing` | `scripts/check-paid-search.mjs` | `config.json: "marketing.allowedDestinations" must be an array, got null — declared by emberdoor-marketing` |
| `office.notify` | `boolean` | `emberdoor-office` | `lib/cli.mjs` | `config.json: "office.notify" must be true or false, got null — declared by emberdoor-office` |
| `office.notifyAfterSeconds` | `number` | `emberdoor-office` | `lib/cli.mjs` | `config.json: "office.notifyAfterSeconds" must be a number, got null — declared by emberdoor-office` |
| `office.quietHours` | `string` | `emberdoor-office` | `lib/cli.mjs` | `config.json: "office.quietHours" must be a string, got null — declared by emberdoor-office` |
| `people.maxPeople` | `number` | `emberdoor-people` | `registers/skill-holders.json` | `config.json: "people.maxPeople" must be a number, got null — declared by emberdoor-people` |
| `people.hoursPerWeek` | `number` | `emberdoor-people` | `registers/skill-needs.json` | `config.json: "people.hoursPerWeek" must be a number, got null — declared by emberdoor-people` |
| `people.accessInactiveDays` | `number` | `emberdoor-people` | `scripts/access-review.mjs` | `config.json: "people.accessInactiveDays" must be a number, got null — declared by emberdoor-people` |
| `people.accessReviewDays` | `number` | `emberdoor-people` | `scripts/access-review.mjs` | `config.json: "people.accessReviewDays" must be a number, got null — declared by emberdoor-people` |
| `procurement.categories` | `array` | `emberdoor-procurement` | `scripts/vendor-score.mjs` | `config.json: "procurement.categories" must be an array, got null — declared by emberdoor-procurement` |
| `research.survey` | `object` | `emberdoor-research` | `scripts/report-survey.mjs` | `config.json: "research.survey" must be an object, got null — declared by emberdoor-research` |
| `research.documents` | `object` | `emberdoor-research` | `skills/docs-site/scripts/doc-normalise.mjs` | `config.json: "research.documents" must be an object, got null — declared by emberdoor-research` |
| `research.insights` | `object` | `emberdoor-research` | `scripts/insight-lint.mjs` | `config.json: "research.insights" must be an object, got null — declared by emberdoor-research` |
| `risk.exerciseIntervalDays` | `number` | `emberdoor-risk` | `registers/critical-activities.json` | `config.json: "risk.exerciseIntervalDays" must be a number, got null — declared by emberdoor-risk` |
| `robotics.simulation` | `object` | `emberdoor-robotics` | `lib/simulate.mjs` | `config.json: "robotics.simulation" must be an object, got null — declared by emberdoor-robotics` |
| `robotics.hardwarePaths` | `array` | `emberdoor-robotics` | `lib/simulate.mjs` | `config.json: "robotics.hardwarePaths" must be an array, got null — declared by emberdoor-robotics` |
| `robotics.staticAnalysis` | `object` | `emberdoor-robotics` | `lib/firmware.mjs` | `config.json: "robotics.staticAnalysis" must be an object, got null — declared by emberdoor-robotics` |
| `robotics.requireQualityDeclaration` | `boolean` | `emberdoor-robotics` | `lib/workspace.mjs` | `config.json: "robotics.requireQualityDeclaration" must be true or false, got null — declared by emberdoor-robotics` |
| `sales.promotions` | `object` | `emberdoor-sales` | `scripts/check-price-floor.mjs` | `config.json: "sales.promotions" must be an object, got null — declared by emberdoor-sales` |
| `sales.catalogue` | `object` | `emberdoor-sales` | `scripts/check-catalogue.mjs` | `config.json: "sales.catalogue" must be an object, got null — declared by emberdoor-sales` |
| `sales.pipeline` | `object` | `emberdoor-sales` | `scripts/check-pipeline.mjs`, `scripts/won-to-intent.mjs` | `config.json: "sales.pipeline" must be an object, got null — declared by emberdoor-sales` |
| `sales.forecast` | `object` | `emberdoor-sales` | `scripts/forecast.mjs` | `config.json: "sales.forecast" must be an object, got null — declared by emberdoor-sales` |
| `sales.answers` | `object` | `emberdoor-sales` | `scripts/answers-lint.mjs` | `config.json: "sales.answers" must be an object, got null — declared by emberdoor-sales` |
| `security.alertQueue` | `object` | `emberdoor-security` | `registers/alert-queue.json` | `config.json: "security.alertQueue" must be an object, got null — declared by emberdoor-security` |
| `security.vulnerabilityLists` | `object` | `emberdoor-security` | `scripts/triage-vulnerabilities.mjs` | `config.json: "security.vulnerabilityLists" must be an object, got null — declared by emberdoor-security` |
| `security.incidents` | `object` | `emberdoor-security` | `scripts/check-incident.mjs` | `config.json: "security.incidents" must be an object, got null — declared by emberdoor-security` |
| `support.experience` | `object` | `emberdoor-support` | `scripts/experience-metrics.mjs` | `config.json: "support.experience" must be an object, got null — declared by emberdoor-support` |
| `support.assistant` | `object` | `emberdoor-support` | `scripts/check-assistant.mjs` | `config.json: "support.assistant" must be an object, got null — declared by emberdoor-support` |
| `sustainability.factorsFile` | `string` | `emberdoor-sustainability` | `scripts/emissions-inventory.mjs` | `config.json: "sustainability.factorsFile" must be a string, got null — declared by emberdoor-sustainability` |
<!-- /gen:pluginKeys -->

## Default protected paths

`protectedPaths` replaces this list when you set it, so copy the entries you want to keep. The three
`.emberdoor/` files are asked about regardless of the list. Globs support `*` (within one path segment), `**`
(across segments), and `?`. There is no brace expansion, so write one glob per line. On macOS and Windows the
match ignores case, and reads look-alike characters that macOS treats as plain letters as those letters.

<!-- gen:protected -->
```
.github/workflows/**
**/*.lock
package-lock.json
db/migrations/**
**/.emberdoor/config.json
**/.emberdoor/overrides.json
**/.emberdoor/approvals.json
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

The three configuration files, `decisions.jsonl`, `compliance/profile.json`, `robotics/simulation.json` and the folder `industry/decisions`, in the state folder, are protected even when your list leaves them out, under every name the folder has had.
<!-- /gen:protected -->

## What `emberdoor init` writes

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

## When several `.emberdoor/` directories apply

A gate does not read one config file. It reads every `.emberdoor/` from the working directory up to the
outermost directory that holds a `.git` (with no `.git` above, only the nearest `.emberdoor/`). The merge never
weakens a gate:

| Setting | Merged value |
|---|---|
| `enforcement` | the strictest vote (`gate` over `warn` over `off`); a `.emberdoor/` with no `config.json` votes `gate` |
| `secretScan`, `readBeforeWrite`, `connectors.gate` | on unless every config turns it off |
| `protectedPaths` | the union of all lists |
| `connectors.toolClasses.outward` and `.irreversible` | the union |
| `connectors.toolClasses.read` and `.local` | only patterns that every config lists |
| `scale` | the value when all configs agree, otherwise an id no scale defines, which resolves to the strictest |
| gate overrides and approvals | an entry counts only if every governing `.emberdoor/` has it active |

A `.emberdoor/` planted in a subdirectory therefore cannot loosen the project above it.

## Mistakes `emberdoor doctor` reports

A value of the wrong type is refused and the built-in default is used, so a typo never disarms a gate.
`emberdoor doctor` prints the check `every setting in config.json has the right type` and, indented under it,
one of these messages per mistake. The probe value is what the generator wrote to produce the message.

<!-- gen:messages -->
| Situation | Exact message |
|---|---|
| `.emberdoor/config.json` does not exist | `config.json missing — running on built-in defaults; run `emberdoor init`` |
| the file is not valid JSON | `config.json is not valid JSON — every setting in it is being ignored` |
| the file holds a JSON value that is not an object | `config.json must contain a JSON object, not array — every setting in it is being ignored` |
| a key Emberdoor does not read | `config.json: unknown setting "protectedPath" — Emberdoor reads none of it` |
| `industry` has the wrong type (probe value: `null`) | `config.json: "industry" must be an object with "packs" (a list of pack ids), "actuation" ("ask" or "deny"; "allow" is not a value: a command that can move a machine is never silent), "actuationCommands" (a list of command names or phrases of yours that also reach a machine), "protectedDataPaths" (a list of folders or globs), "claimScanPaths" (a list of globs), "lensMaxTokens" (a whole number above 0), "freshnessDays" (a whole number above 0), "scale" (solo, sme or enterprise), "healthcare" ({ "healthFieldNames": [...], "fixturePaths": [...], "validatorCommand": "..." }), got null — using what is valid in it` |
| `indexTokenBudget` has the wrong type (probe value: `null`) | `config.json: "indexTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `handoffSummaryTokenBudget` has the wrong type (probe value: `null`) | `config.json: "handoffSummaryTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `enforcement` has the wrong type (probe value: `null`) | `config.json: "enforcement" must be one of "gate", "warn", "off", got null — using the built-in default instead` |
| `protectedPaths` has the wrong type (probe value: `null`) | `config.json: "protectedPaths" must be an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock"), got null — using the built-in default instead` |
| `readBeforeWrite` has the wrong type (probe value: `null`) | `config.json: "readBeforeWrite" must be true or false, got null — using the built-in default instead` |
| `hookTiming` has the wrong type (probe value: `null`) | `config.json: "hookTiming" must be true or false, got null — using the built-in default instead` |
| `secretScan` has the wrong type (probe value: `null`) | `config.json: "secretScan" must be true or false, got null — using the built-in default instead` |
| `verifyOnStop` has the wrong type (probe value: `null`) | `config.json: "verifyOnStop" must be true or false, got null — using the built-in default instead` |
| `defaultBranchCommit` has the wrong type (probe value: `null`) | `config.json: "defaultBranchCommit" must be one of "off", "ask", "deny", got null — using the built-in default instead` |
| `memoryRetrieval` has the wrong type (probe value: `null`) | `config.json: "memoryRetrieval" must be an object, got null — using the built-in default instead` |
| `learning` has the wrong type (probe value: `null`) | `config.json: "learning" must be an object of the form { "correctionSessions": 3 } (a whole number of 2 or more, or 0 to switch it off), got null — using the built-in default instead` |
| `overheadBudget` has the wrong type (probe value: `null`) | `config.json: "overheadBudget" must be an object of the form { "eagerTokens": 5000, "recallTokens": 150 } with positive numbers, got null — using the built-in default instead` |
| `scale` has the wrong type (probe value: `null`) | `config.json: "scale" must be a scale id such as "solo", "sme" or "enterprise", got null — using the built-in default instead` |
| `lateral` has the wrong type (probe value: `null`) | `config.json: "lateral" must be an object of the form { "enabled": true } or { "enabled": false }, got null — using the built-in default instead` |
| `lateralStrike` has the wrong type (probe value: `null`) | `config.json: "lateralStrike" must be one of "off", "warn", "block", got null — using the built-in default instead` |
| `connectors` has the wrong type (probe value: `null`) | `config.json: "connectors" must be an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] }, "map": { "<connector id>": "<server name>" } }, got null — using the built-in default instead` |
| `diagnose` has the wrong type (probe value: `null`) | `config.json: "diagnose" must be an object of the form { "maxFieldChars": 500, "export": false } (maxFieldChars an integer from 100 to 2000), got null — using the built-in default instead` |
| `runtime` has the wrong type (probe value: `null`) | `config.json: "runtime" must be an object of the form { "unsupported": "warn" } or { "unsupported": "block" }, got null — using the built-in default instead` |
| `verify` has the wrong type (probe value: `null`) | `config.json: "verify" must be an object { "gate": "receipt"|"phrase", "stacks": [{ "id": "<id>", "markers": ["<file>"], "profile": { "<kind>": "<command>" }, "recognise": { "<kind>": ["<command>"] } }], "profiles": { "test"|"build"|"lint"|"typecheck": ["<command>", ...] }, "claims": { "test"|"build"|"lint"|"typecheck"|"done": ["test"|"build"|"lint"|"typecheck", ...] }, "unrecognised": "claim"|"silent", "refuse": "phrases"|"claims", "warnings": true|false, "subagents": true|false }, got null — using the built-in default instead` |
| `tdd` has the wrong type (probe value: `null`) | `config.json: "tdd" must be an object { "level": "off"|"warn", "failFirst": true|false } ("gate" is not accepted: test-order evidence warns, it never blocks), got null — using the built-in default instead` |
| `stacks` has the wrong type (probe value: `null`) | `config.json: "stacks" must be an object of the form { "packs": ["<pack id>", ...] }, got null — using the built-in default instead` |
| an unknown key under `memoryRetrieval` | `config.json: unknown setting "memoryRetrieval.maxFact" — Emberdoor reads none of it` |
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
