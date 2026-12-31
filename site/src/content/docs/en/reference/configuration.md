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
A write to `.emberdoor/config.json`, `overrides.json`, `approvals.json`, `rules.json` or `decisions.jsonl` from a Claude Code session is
always confirmed by a person, and `guard-bash` rule `emberdoor-config-write` denies a shell command that
writes them. Edit the file in your editor or in a reviewed commit.
:::

## Keys

<!-- gen:keys -->
| Key | Type | Default | Allowed values | Read by |
|---|---|---|---|---|
| `indexTokenBudget` | `number` | `4000` | a positive number | session-start hook (index size); `emberdoor doctor`, `emberdoor tokens`; `token_report` |
| `handoffSummaryTokenBudget` | `number` | `300` | a positive number | subagent-firewall hook (hard cap); `blackboard_write` reply text |
| `enforcement` | `string` | `"gate"` | one of "gate", "warn", "off" | every blocking hook |
| `protectedPaths` | `string[]` | 42 globs, [listed below](#default-protected-paths) | an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock") | guard-write hook (protected-path gate) |
| `secretPaths` | `string[]` | `[]` | an array of glob strings, such as ["**/secrets.yml"] | guard-read and guard-bash hooks ([secret-path-read](/en/reference/gates/secret-path-read/) gate) |
| `rebuildablePaths` | `string[]` | `[]` | an array of glob strings, such as ["dist/**"] | guard-bash hook ([worktree-files](/en/reference/gates/worktree-files/) gate) |
| `readBeforeWrite` | `boolean` | `true` | true or false | guard-write hook (read-before-write gate) |
| `hookTiming` | `boolean` | `true` | true or false | every hook (hook_timing event, lib/emberdoor.mjs) |
| `hookStdin` | `object` | unset (gate on, no custom tool classes) | an object of the form { "<hook id>": { "idleMs": 4000, "maxBytes": 8388608 } } with whole numbers above zero | every hook, before it reads its input ([hookStdin](#hookstdin)); `emberdoor doctor` |
| `securityLevels` | `object` | unset (the level follows `enforcement`) | `{ "<category>": "relaxed"|"standard"|"strict"|"locked" }`, with the categories `shell`, `git`, `network`, `fileWrites`, `secrets`, `connectors` | guard-bash, guard-write and connector-gate hooks, for the gates of the category ([securityLevels](#securitylevels)); `emberdoor security`, `emberdoor doctor` |
| `secretScan` | `boolean` | `true` | true or false | guard-write and guard-bash hooks, `memory_write`, `blackboard_write` (the search for credentials) |
| `verifyOnStop` | `boolean` | `true` | true or false | stop-verify and receipt-relay hooks |
| `defaultBranchCommit` | `string` | `"ask"` | one of "off", "ask", "deny" | guard-bash hook ([git-commit-default-branch](/en/reference/gates/git-commit-default-branch/) gate) |
| `commitMessage` | `string` | `"warn"` | one of "off", "warn", "deny" | guard-bash hook ([commit-message](/en/reference/gates/commit-message/) gate) |
| `memoryRetrieval` | `object` | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | an object; sub-keys `maxFacts` (a positive number), `minScore` (a number >= 0), `promptMinScore` (a number >= 0) | `maxFacts`: prompt-context hook, `memory_search`. `minScore`: `memory_search` only. `promptMinScore`: prompt-context hook only |
| `tokenBudgets` | `object` | `{}` | `{ "<wave or workflow>": { "tokens": <positive number>, "mode": "warn", "scope": "wave"|"workflow" } }` | session-end hook (warn only) |
| `learning` | `object` | `{"correctionSessions":0}` | an object of the form { "correctionSessions": 3 } (a whole number of 2 or more, or 0 to switch it off) | prompt-context hook; `emberdoor memory candidates` |
| `overheadBudget` | `object` | `{"eagerTokens":5000,"recallTokens":150}` | an object of the form { "eagerTokens": 5000, "recallTokens": 150 } with positive numbers | `emberdoor tokens --budget` |
| `scale` | `string` | unset (resolves to `solo`) | a scale id such as "solo", "sme" or "enterprise" | connector-gate hook; `emberdoor doctor`, `emberdoor profile --scale` |
| `lateral` | `object` | `{"enabled":false}` | an object of the form { "enabled": true } or { "enabled": false } | lateral-inject and strike-check hooks |
| `lateralStrike` | `string` | `"off"` | one of "off", "warn", "block" | strike-check hook |
| `connectors` | `object` | unset (gate on, no custom tool classes) | an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] }, "map": { "<connector id>": "<server name>" } } | connector-gate hook |
| `diagnose` | `object` | unset (gate on, no custom tool classes) | an object of the form { "maxFieldChars": 500, "export": false } (maxFieldChars an integer from 100 to 2000) | `emberdoor transcript slice` and `emberdoor transcript diagnose` (`diagnose.maxFieldChars` bounds every excerpt; `diagnose.export` gates `--out`) |
| `runtime` | `object` | `{"unsupported":"warn"}` | an object of the form { "unsupported": "warn" } or { "unsupported": "block" } | session-start hook (the preflight message); guard-bash, guard-write and connector-gate hooks (the block); `emberdoor doctor` |
| `verify` | `object` | `{"gate":"receipt","profiles":{},"stacks":[],"claims":{},"unrecognised":"claim","refuse":"phrases","warnings":false,"subagents":true}` | an object { "gate": "receipt"|"phrase", "stacks": [{ "id": "<id>", "markers": ["<file>"], "profile": { "<kind>": "<command>" }, "recognise": { "<kind>": ["<command>"] } }], "profiles": { "test"|"build"|"lint"|"typecheck": ["<command>", ...] }, "claims": { "test"|"build"|"lint"|"typecheck"|"done": ["test"|"build"|"lint"|"typecheck", ...] }, "unrecognised": "claim"|"silent", "refuse": "phrases"|"claims", "warnings": true|false, "subagents": true|false } | stop-verify hook (`verify.gate`, `verify.claims`, `verify.unrecognised`, `verify.refuse`, `verify.warnings`, `verify.subagents`) and receipt-relay hook; `emberdoor doctor` (`verify.profiles`, the `verify profile` line); `lib/stacks.mjs` (`verify.stacks`) |
| `tdd` | `object` | `{"level":"warn","failFirst":true}` | an object { "level": "off"|"warn", "failFirst": true|false } ("gate" is not accepted: test-order evidence warns, it never blocks) | stop-verify hook, through `lib/receipt-build.mjs` (`tdd.level`, `tdd.failFirst`; recorded in the receipt; never blocks) |
| `disciplines` | `object` | `{"design":"warn","debug":"warn","routing":"off","failedFixes":3,"fixRounds":5,"escalateRound":3,"smallChange":{"files":2,"lines":60}}` | an object { "design": "off"|"warn", "debug": "off"|"warn", "routing": "on"|"off", "failedFixes", "fixRounds", "escalateRound": 1 to 1000, "smallChange": { "files": n, "lines": n } } ("gate" is not accepted: a discipline advises, it never blocks; the order of tests is set by `tdd.level`) | guard-write hook, through `lib/disciplines.mjs` ([below](#disciplines); it warns and never blocks) |
| `stacks` | `object` | unset (no pack runs by itself) | an object of the form { "packs": ["<pack id>", ...] } | `emberdoor stacks check` without a name: `stacks.packs`, the packs to run. With two state folders, only a pack that both name |
<!-- /gen:keys -->

The `handoffSummaryTokenBudget` key limits the text a subagent may return; `indexTokenBudget` limits the
always-loaded memory index. Neither is a model context limit. See [Token accounting](/en/reference/token-accounting/).

### `enforcement`

| Value | Effect |
|---|---|
| `"gate"` (default) | Every blocking hook acts: `guard-bash` denies, `guard-write` denies or asks, `connector-gate` asks, `subagent-firewall` blocks, `stop-verify` blocks a short list of phrases, and more with `verify.refuse`. |
| `"warn"` | Only `guard-bash` changes: a rule that would deny the command asks instead. A command that a skill injects while loading cannot be asked, so it is still denied. `guard-write` secret detection still denies and its path gates still ask. |
| `"off"` | Every blocking hook returns no opinion. `emberdoor uninstall --apply` requires this (see the [CLI](/en/reference/cli/#emberdoor-uninstall-and-emberdoor-repair)). |

### `disciplines`

Working habits that Emberdoor mentions to the agent before a Write or an Edit of a source file. They **never block**:
the write goes on, and each is said once in a session. `"gate"` is refused with a message.

| Key | Default | What it does |
|---|---|---|
| `disciplines.design` | `"warn"` | Warns when the session changes source and no approved `design.v1` record covers it. An approval stops counting when the design changes, and one that names a branch counts on that branch only. |
| `disciplines.debug` | `"warn"` | Warns before one more fix after `failedFixes` in a row that left the same tests failing, and asks for a `debug.v1` record with a hypothesis. |
| `disciplines.routing` | `"off"` | `"on"` adds at most one line to a request, naming the skill of `emberdoor-workflow` that may fit it. Off by default: on 65 sentences that a reviewer wrote to test it, 26 of its 28 hints were wrong. Silent when that plugin is not enabled, and never sent to a subagent. It goes by words, so it can be wrong; the line says to ignore it then. |
| `disciplines.failedFixes` | `3` | How many failed fixes come before that warning. |
| `disciplines.fixRounds` | `5` | How many rounds of review and repair the `emberdoor-fix-loop` workflow makes before it stops and asks a person. |
| `disciplines.escalateRound` | `3` | From this round on, the repair goes to a stronger model. |
| `disciplines.smallChange.files` | `2` | The size a session may change at the `solo` scale with no design: this many source files, and no more lines than the next key says. At any other scale there is no such exemption. Both numbers are a starting point, not a measured value. |
| `disciplines.smallChange.lines` | `60` | The lines of source that go with it. |

The order of tests has its own key, `tdd.level`. `emberdoor doctor` prints every discipline with its level, its key and
the layer it came from. What it misses: a file written by a shell command, a failed fix of an earlier turn that no
`debug.v1` records, and whether a person really gave the approval, because the record says only what its writer put.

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

### `overheadBudget`

`overheadBudget.eagerTokens` and `overheadBudget.recallTokens` are the ceilings of `emberdoor tokens --budget`: what the
enabled assets add once per session, and what an irrelevant prompt pulls in. Naming one keeps the default of the other.

### `hookStdin`

A hook reads its input until Claude Code closes it. If that never happens, or if the input is very large, the hook stops at
a limit: a gate then denies the call, and any other hook does nothing. `hookStdin` raises or lowers the two limits of one
hook, named by its id as `emberdoor hooks list` prints it. `idleMs` is the longest wait with nothing new arriving;
`maxBytes` is the largest input. Name one or both.

```json
{ "hookStdin": { "guard-bash": { "idleMs": 4000, "maxBytes": 8388608 } } }
```

Two ceilings hold whatever you write. The wait is at most half of the timeout Claude Code gives the hook, because a gate that
Claude Code stops lets the call through, and the input is at most 268435456 bytes. `emberdoor doctor` says when a ceiling applies, and
fails on a name that is no hook. A stop gate (`stop-verify`,
`strike-check`, `subagent-firewall`) gives no opinion at its limit: a lower one would switch it off, so its limits can only be raised. `emberdoor doctor` says so when you set a lower one. The hook of `emberdoor-office` reads no configuration, so its limits are fixed.

### `securityLevels`

One level per category of gate, when `enforcement` alone is too coarse. The categories are `shell`, `git`, `network`,
`fileWrites`, `secrets` and `connectors`.

```json
{ "securityLevels": { "git": "strict", "connectors": "locked" } }
```

| Level | What it means |
|---|---|
| `relaxed` | Destructive commands ask instead of being denied. Some findings are only recorded. |
| `standard` | What Emberdoor does without this setting, with `enforcement: "gate"`. |
| `strict` | Some findings that were only recorded now ask. |
| `locked` | What would ask is denied, and no override opens it. Connector calls still ask, unless they cannot be undone. |

The level of each key: `securityLevels.shell` covers destructive shell and database commands, `securityLevels.git` commands that
rewrite history, lose work or commit on the default branch, `securityLevels.network` downloads piped into a shell,
`securityLevels.fileWrites` protected paths, unread files and the switch that turns hooks off, `securityLevels.secrets`
credentials in written text, and `securityLevels.connectors` MCP tools that send or cannot be undone.
`emberdoor security --table` prints the decision of every gate at every level, and `emberdoor security --explain git` says what each
one misses.

- A category you do not name follows `enforcement`. A category you name keeps its level under `enforcement: "warn"`.
- `enforcement: "off"` switches every level off.
- A word that is no level reads as `locked`, and `emberdoor doctor` reports it.
- A named level also outweighs the flag of its gate: `secretScan: false` changes nothing once `securityLevels.secrets` is set.
- A credential in a file is denied at every level.
- With two state folders, or a team lock, the strictest level of each category holds.
- When `config.json` cannot be read and may have held a level, every category is at `locked` until a person repairs it. That is so when its text names `securityLevels` or was cut short. The session says it once, and `emberdoor doctor` names the file.

The network rule reads the text of a command. It is not an egress firewall.

### `secretPaths`

Names of files that hold credentials in this project, added to the built-in list of the gate
[`secret-path-read`](/en/reference/gates/secret-path-read/). A name can only be added, never taken from the built-in list.
A folder's name covers everything in it.

```json
{ "secretPaths": ["**/vault.yml", "config/credentials/**"] }
```

### `rebuildablePaths`

Files that your build makes again. `git worktree remove` is refused when the worktree holds files never committed
([`worktree-files`](/en/reference/gates/worktree-files/)); the ones on this list do not count, and a removal that they
alone would stop goes on with a note that names the list. Empty by default. List only what a command brings back.

```json
{ "rebuildablePaths": ["dist/**", "coverage/**"] }
```

### `learning`

`learning.correctionSessions` is the number of different sessions in which you must state the same harmless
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
| `accounting.currency` | `string` | `emberdoor-accounting` | `scripts/check-journal.mjs`, `scripts/check-close.mjs`, `scripts/seal-journal.mjs` | `config.json: "accounting.currency" must be a string, got null — declared by emberdoor-accounting` |
| `accounting.decimals` | `number` | `emberdoor-accounting` | `scripts/check-journal.mjs`, `scripts/check-close.mjs`, `scripts/seal-journal.mjs` | `config.json: "accounting.decimals" must be a number, got null — declared by emberdoor-accounting` |
| `accounting.tolerances` | `object` | `emberdoor-accounting` | `scripts/check-close.mjs`, `scripts/seal-journal.mjs` | `config.json: "accounting.tolerances" must be an object, got null — declared by emberdoor-accounting` |
| `business.actionLedger` | `boolean` | `emberdoor-business` | `hooks/action-ledger.mjs` | `config.json: "business.actionLedger" must be true or false, got null — declared by emberdoor-business` |
| `business.actionClasses` | `object` | `emberdoor-business` | `hooks/action-ledger.mjs` | `config.json: "business.actionClasses" must be an object, got null — declared by emberdoor-business` |
| `business.authorisation` | `string or object` | `emberdoor-business` | `hooks/action-ledger.mjs` | `config.json: "business.authorisation" must be a string or an object, got null — declared by emberdoor-business` |
| `business.strategyMinOptions` | `number` | `emberdoor-business` | `registers/strategy-options.json` | `config.json: "business.strategyMinOptions" must be a number, got null — declared by emberdoor-business` |
| `business.processRunbookAbove` | `number` | `emberdoor-business` | `registers/processes.json` | `config.json: "business.processRunbookAbove" must be a number, got null — declared by emberdoor-business` |
| `business.fleetLint` | `object` | `emberdoor-business` | `scripts/fleet-lint.mjs` | `config.json: "business.fleetLint" must be an object, got null — declared by emberdoor-business` |
| `inventory.readingBudget` | `number` | `emberdoor-core` | `lib/inventory/cli.mjs` | `config.json: "inventory.readingBudget" must be a number, got null — declared by emberdoor-core` |
| `inventory.maxFileBytes` | `number` | `emberdoor-core` | `lib/inventory/cli.mjs` | `config.json: "inventory.maxFileBytes" must be a number, got null — declared by emberdoor-core` |
| `deals.dataRoomFiles` | `array` | `emberdoor-deals` | `registers/data-room.json` | `config.json: "deals.dataRoomFiles" must be an array, got null — declared by emberdoor-deals` |
| `architecture.deployableUnits` | `array` | `emberdoor-dev` | `registers/landscape.json` | `config.json: "architecture.deployableUnits" must be an array, got null — declared by emberdoor-dev` |
| `architecture.residency` | `object` | `emberdoor-dev` | `scripts/check-residency.mjs` | `config.json: "architecture.residency" must be an object, got null — declared by emberdoor-dev` |
| `finance.treasury` | `object` | `emberdoor-economics` | `scripts/cash-forecast.mjs` | `config.json: "finance.treasury" must be an object, got null — declared by emberdoor-economics` |
| `finance.tolerances` | `object` | `emberdoor-economics` | `scripts/cash-forecast-check.mjs` | `config.json: "finance.tolerances" must be an object, got null — declared by emberdoor-economics` |
| `games.engine` | `string` | `emberdoor-games` | `scripts/run-game.mjs` | `config.json: "games.engine" must be a string, got null — declared by emberdoor-games` |
| `games.run` | `object` | `emberdoor-games` | `scripts/run-game.mjs` | `config.json: "games.run" must be an object, got null — declared by emberdoor-games` |
| `games.tests` | `object` | `emberdoor-games` | `scripts/run-game.mjs` | `config.json: "games.tests" must be an object, got null — declared by emberdoor-games` |
| `games.assets` | `object` | `emberdoor-games` | `scripts/check-assets.mjs` | `config.json: "games.assets" must be an object, got null — declared by emberdoor-games` |
| `growth.claimGuard` | `boolean` | `emberdoor-growth` | `hooks/guard-claims.mjs` | `config.json: "growth.claimGuard" must be true or false, got null — declared by emberdoor-growth` |
| `infra.backups` | `object` | `emberdoor-infra` | `registers/backups.json` | `config.json: "infra.backups" must be an object, got null — declared by emberdoor-infra` |
| `marketing.limitMaxAgeDays` | `number` | `emberdoor-marketing` | `lib/publication.mjs` | `config.json: "marketing.limitMaxAgeDays" must be a number, got null — declared by emberdoor-marketing` |
| `marketing.disclosureWording` | `array` | `emberdoor-marketing` | `lib/publication.mjs` | `config.json: "marketing.disclosureWording" must be an array, got null — declared by emberdoor-marketing` |
| `marketing.approvers` | `array` | `emberdoor-marketing` | `scripts/check-post.mjs` | `config.json: "marketing.approvers" must be an array, got null — declared by emberdoor-marketing` |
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
| `migration.rehearsal` | `object` | `emberdoor-ops` | `scripts/check-cutover.mjs` | `config.json: "migration.rehearsal" must be an object, got null — declared by emberdoor-ops` |
| `people.maxPeople` | `number` | `emberdoor-people` | `registers/skill-holders.json` | `config.json: "people.maxPeople" must be a number, got null — declared by emberdoor-people` |
| `people.hoursPerWeek` | `number` | `emberdoor-people` | `registers/skill-needs.json` | `config.json: "people.hoursPerWeek" must be a number, got null — declared by emberdoor-people` |
| `research.survey` | `object` | `emberdoor-research` | `scripts/report-survey.mjs` | `config.json: "research.survey" must be an object, got null — declared by emberdoor-research` |
| `risk.exerciseIntervalDays` | `number` | `emberdoor-risk` | `registers/critical-activities.json` | `config.json: "risk.exerciseIntervalDays" must be a number, got null — declared by emberdoor-risk` |
| `sales.promotions` | `object` | `emberdoor-sales` | `scripts/check-price-floor.mjs` | `config.json: "sales.promotions" must be an object, got null — declared by emberdoor-sales` |
| `sales.catalogue` | `object` | `emberdoor-sales` | `scripts/check-catalogue.mjs` | `config.json: "sales.catalogue" must be an object, got null — declared by emberdoor-sales` |
| `security.alertQueue` | `object` | `emberdoor-security` | `registers/alert-queue.json` | `config.json: "security.alertQueue" must be an object, got null — declared by emberdoor-security` |
| `security.vulnerabilityLists` | `object` | `emberdoor-security` | `scripts/triage-vulnerabilities.mjs` | `config.json: "security.vulnerabilityLists" must be an object, got null — declared by emberdoor-security` |
| `security.incidents` | `object` | `emberdoor-security` | `scripts/check-incident.mjs` | `config.json: "security.incidents" must be an object, got null — declared by emberdoor-security` |
| `support.experience` | `object` | `emberdoor-support` | `scripts/experience-metrics.mjs` | `config.json: "support.experience" must be an object, got null — declared by emberdoor-support` |
<!-- /gen:pluginKeys -->

## Default protected paths

`protectedPaths` replaces this list when you set it, so copy the entries you want to keep. The four
`.emberdoor/` configuration files are asked about regardless of the list. Globs support `*` (within one path segment), `**`
(across segments), and `?`. There is no brace expansion, so write one glob per line. On macOS and Windows the
match ignores case, and reads look-alike characters that macOS treats as plain letters as those letters.

<!-- gen:protected -->
```
.github/workflows/**
**/*.lock
package-lock.json
db/migrations/**
**/.emberdoor/config.json
**/.emberdoor/config.local.json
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

The four configuration files, `decisions.jsonl` and `rules.json`, in the state folder, are protected even when your list leaves them out, under every name the folder has had.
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

## Layers

`.emberdoor/config.json` is the team layer. Three more files can set the same keys:

| Layer | File | Tracked | Who writes it |
|---|---|---|---|
| managed | macOS `/Library/Application Support/Emberdoor/managed-config.json`; Linux and WSL `/etc/emberdoor/managed-config.json`; Windows `C:\Program Files\Emberdoor\managed-config.json` | n/a | an administrator |
| local | `.emberdoor/config.local.json` | never (`emberdoor init` adds it to `.gitignore`) | you, for this project |
| team | `.emberdoor/config.json` | yes | the team, in a reviewed commit |
| global | `~/.config/emberdoor/config.json` (`$XDG_CONFIG_HOME/emberdoor/config.json` when that variable holds an absolute path); on Windows `%APPDATA%\emberdoor\config.json` | no | you, for every project |

**Precedence.** For each key, down to a sub-key such as `connectors.gate` or `memoryRetrieval.maxFacts`, the value in effect is the one from the nearest layer that sets it: local, else team, else global, else the built-in default. A list is taken whole from that layer, exactly as a team list replaces the default list. The global layer is below the team layer, so a global value applies only to a key no governing team file sets. A key the managed file sets has that value, whatever any other layer or lock says.

**A key the team does not lock is free.** A personal layer may loosen it, `enforcement: "off"` included: the local file switches the gates off in one project, and a global file does so in every project whose team file does not set `enforcement`. What is loosened is said on every run of `emberdoor doctor` and `emberdoor config show`, and at the start of every session, with the file and the value. A personal file that changes during a session can tighten a gate at once, but loosens it only from the next session start ([the session record](/en/concepts/gates/#configuration-layer-files-are-always-gated)). Writes to the configuration files themselves stay gated under any layer's `off`.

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
- `{ "min": VALUE }` is for a key whose values have an order: `enforcement`, `lateralStrike`, `defaultBranchCommit`, `runtime.unsupported`, `verify.gate`, `verify.unrecognised`, `verify.refuse`, `tdd.level`, `handoffSummaryTokenBudget`, `overheadBudget.eagerTokens`, `overheadBudget.recallTokens` and `scale`: a personal layer may go down to `VALUE` and no further.
- A lock names a key in any case (`Enforcement` locks `enforcement`, and is reported), and a namespace covers every key below it (`connectors` locks all of `connectors.*`). A lock on `connectors.gate` also holds `connectors.toolClasses.read` and `connectors.toolClasses.local`, the lists that exempt a tool from that gate.
- A lock Emberdoor cannot read (an unknown value, a `min` on a key that has no order) is reported and reads as `"locked"`. A lock on a name that is no setting is reported and locks nothing. A `locks` that is not an object, and a team file that does not parse, hold every gate key at the team's position. `locks` in a personal layer locks nothing and is reported.

**The local file.** With several governing `.emberdoor/` directories, one local file is read: the outermost directory's. A local file further down could have arrived with a clone or an archive. A local file that is a symbolic link is not read. A local file that git tracks is not read either: in the index or in the last commit, under any name the file system may take for the same one (another case, a look-alike letter, another way to compose an accent), as the same file under another name, or inside a submodule that is the `.emberdoor` directory. A file whose name on disk is not exactly `config.local.json` is not read, tracked or not, and session start says so. `emberdoor doctor` fails naming it. Read it before you act, since its values came with the repository; then untrack it (`git rm --cached .emberdoor/config.local.json` and a commit) or delete it. Git is asked only when the file exists. When git cannot answer inside a repository, or `.emberdoor` is a symbolic link, the file is not read either.

**What cannot be read holds the strict side.** A managed file that cannot be read, or that names a setting Emberdoor does not know, holds every gate key at its strictest value, except `lateral.enabled` and `lateralStrike`, which switch a way of working on; a managed value of the wrong type holds that setting at its strictest. A global file that `XDG_CONFIG_HOME` or `APPDATA` would put inside the project is not read; the default location is read instead. Each of these is a failure in `emberdoor doctor` and in `emberdoor config show`.

**Plugin keys.** The plugins read their keys (such as `growth.claimGuard` or `business.actionLedger`) from the team file only, so `emberdoor config show` reports a personal or managed value for one as refused. `overrides.json` and `approvals.json` have no personal variant.

**Who reads what.** The gates, the other kernel hooks, the MCP server and the CLI read the layers. `emberdoor profile` and `emberdoor uninstall` read and write the team file alone, so a personal value is never copied into the tracked file, and no command writes a personal layer. The hooks of `emberdoor-growth` and `emberdoor-business` take `enforcement` from the same layers, through the `emberdoor-core` installed beside them, and their own keys from the team file; when `emberdoor-core` cannot be loaded, both come from the team file.

### `emberdoor config show`

```text
$ emberdoor config show --origin
layers
  managed /etc/emberdoor/managed-config.json   absent
  global  /home/ada/.config/emberdoor/config.json   ok
  local   .emberdoor/config.local.json   ok
  team    .emberdoor/config.json   ok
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
| 1 | a value was refused, a lock is wrong, a tracked local file is being ignored, something made Emberdoor hold the strict side (a `held:` line), or `--strict` and at least one key is loosened |
| 2 | a layer file exists and could not be read (invalid JSON, not an object, a linked local file, git could not say whether the local file is tracked); 2 wins over 1 |

`emberdoor doctor` prints one note per loosened key, fails on every refused value, wrong lock, tracked local file and reason to hold the strict side, and reports an unreadable layer as could-not-measure. Both answer for a session that starts now: in a session already open, a personal value that appeared after its start is held back, and the deny reasons of that session say so.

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
| `indexTokenBudget` has the wrong type (probe value: `null`) | `config.json: "indexTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `handoffSummaryTokenBudget` has the wrong type (probe value: `null`) | `config.json: "handoffSummaryTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `enforcement` has the wrong type (probe value: `null`) | `config.json: "enforcement" must be one of "gate", "warn", "off", got null — using the built-in default instead` |
| `protectedPaths` has the wrong type (probe value: `null`) | `config.json: "protectedPaths" must be an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock"), got null — using the built-in default instead` |
| `secretPaths` has the wrong type (probe value: `null`) | `config.json: "secretPaths" must be an array of glob strings, such as ["**/secrets.yml"], got null — using the built-in default instead` |
| `rebuildablePaths` has the wrong type (probe value: `null`) | `config.json: "rebuildablePaths" must be an array of glob strings, such as ["dist/**"], got null — using the built-in default instead` |
| `readBeforeWrite` has the wrong type (probe value: `null`) | `config.json: "readBeforeWrite" must be true or false, got null — using the built-in default instead` |
| `hookTiming` has the wrong type (probe value: `null`) | `config.json: "hookTiming" must be true or false, got null — using the built-in default instead` |
| `hookStdin` has the wrong type (probe value: `null`) | `config.json: "hookStdin" must be an object of the form { "<hook id>": { "idleMs": 4000, "maxBytes": 8388608 } } with whole numbers above zero, got null — using the built-in default instead` |
| `securityLevels` has the wrong type (probe value: `null`) | `config.json: "securityLevels" must be an object such as { "git": "strict" }, got null: every category is "locked" until it is corrected` |
| `secretScan` has the wrong type (probe value: `null`) | `config.json: "secretScan" must be true or false, got null — using the built-in default instead` |
| `verifyOnStop` has the wrong type (probe value: `null`) | `config.json: "verifyOnStop" must be true or false, got null — using the built-in default instead` |
| `defaultBranchCommit` has the wrong type (probe value: `null`) | `config.json: "defaultBranchCommit" must be one of "off", "ask", "deny", got null — using the built-in default instead` |
| `commitMessage` has the wrong type (probe value: `null`) | `config.json: "commitMessage" must be one of "off", "warn", "deny", got null — using the built-in default instead` |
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
| `disciplines` has the wrong type (probe value: `null`) | `config.json: "disciplines" must be an object { "design": "off"|"warn", "debug": "off"|"warn", "routing": "on"|"off", "failedFixes", "fixRounds", "escalateRound": 1 to 1000, "smallChange": { "files": n, "lines": n } } ("gate" is not accepted: a discipline advises, it never blocks; the order of tests is set by `tdd.level`), got null — using the built-in default instead` |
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
