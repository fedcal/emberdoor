---
title: Configurazione
description: "Ogni chiave di .emberdoor/config.json con tipo, default, valori ammessi e hook che la legge, più il messaggio che emberdoor doctor stampa per ogni errore."
sidebar:
  order: 2
last_reviewed: "2026-12-08"
---

`.emberdoor/config.json` è l'unico file di configurazione che Emberdoor legge. Lo crea [`emberdoor init`](/it/reference/cli/#emberdoor-init).
Ogni chiave è facoltativa: una chiave mancante assume il valore predefinito della tabella qui sotto.

Le tabelle di questa pagina sono generate da `plugins/emberdoor-core/lib/emberdoor.mjs` con
`site/scripts/gen-configuration.mjs`. Esegui `node site/scripts/gen-configuration.mjs --check` per verificare
che coincidano ancora con il codice.

:::caution[Claude Code chiede conferma prima di scrivere questo file]
Una scrittura su `.emberdoor/config.json`, `overrides.json`, `approvals.json` o `decisions.jsonl` da una sessione di Claude Code
è sempre confermata da una persona, e la regola `emberdoor-config-write` di `guard-bash` nega un comando di
shell che li scrive. Modifica il file nel tuo editor o in un commit rivisto.
:::

## Chiavi

<!-- gen:keys -->
| Chiave | Tipo | Predefinito | Valori ammessi | Letta da |
|---|---|---|---|---|
| `industry` | `object` | non impostata (nessun pacchetto attivo; `actuation` vale `ask`) | an object with "packs" (a list of pack ids), "actuation" ("ask" or "deny"; "allow" is not a value: a command that can move a machine is never silent), "actuationCommands" (a list of command names or phrases of yours that also reach a machine), "protectedDataPaths" (a list of folders or globs), "claimScanPaths" (a list of globs), "lensMaxTokens" (a whole number above 0), "freshnessDays" (a whole number above 0), "scale" (solo, sme or enterprise), "healthcare" ({ "healthFieldNames": [...], "fixturePaths": [...], "validatorCommand": "..." }) | hook guard-bash (`actuation`, `actuationCommands`, `protectedDataPaths`, `packs`), hook guard-read (`protectedDataPaths`), hook lateral-inject (`packs`: le righe per un agente), `emberdoor industry` (`packs`, `claimScanPaths`, `scale`, `healthcare`), `emberdoor packs lint` (`lensMaxTokens`) |
| `indexTokenBudget` | `number` | `4000` | a positive number | hook session-start (dimensione dell'indice); `emberdoor doctor`, `emberdoor tokens`; `token_report` |
| `handoffSummaryTokenBudget` | `number` | `300` | a positive number | hook subagent-firewall (limite rigido); testo di risposta di `blackboard_write` |
| `enforcement` | `string` | `"gate"` | one of "gate", "warn", "off" | ogni hook bloccante |
| `protectedPaths` | `string[]` | 41 globs, [elenco sotto](#percorsi-protetti-predefiniti) | an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock") | hook guard-write (gate protected-path) |
| `readBeforeWrite` | `boolean` | `true` | true or false | hook guard-write (gate read-before-write) |
| `hookTiming` | `boolean` | `true` | true or false | ogni hook (evento hook_timing, lib/emberdoor.mjs) |
| `secretScan` | `boolean` | `true` | true or false | hook guard-write e guard-bash, `memory_write`, `blackboard_write` (la ricerca di credenziali) |
| `verifyOnStop` | `boolean` | `true` | true or false | hook stop-verify e receipt-relay |
| `defaultBranchCommit` | `string` | `"ask"` | one of "off", "ask", "deny" | hook guard-bash (gate [git-commit-default-branch](/it/reference/gates/git-commit-default-branch/)) |
| `memoryRetrieval` | `object` | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | an object; sub-keys `maxFacts` (a positive number), `minScore` (a number >= 0), `promptMinScore` (a number >= 0) | `maxFacts`: hook prompt-context, `memory_search`. `minScore`: solo `memory_search`. `promptMinScore`: solo hook prompt-context |
| `tokenBudgets` | `object` | `{}` | `{ "<wave or workflow>": { "tokens": <positive number>, "mode": "warn", "scope": "wave"|"workflow" } }` | hook session-end (solo avviso) |
| `learning` | `object` | `{"correctionSessions":0}` | an object of the form { "correctionSessions": 3 } (a whole number of 2 or more, or 0 to switch it off) | hook prompt-context; `emberdoor memory candidates` |
| `overheadBudget` | `object` | `{"eagerTokens":5000,"recallTokens":150}` | an object of the form { "eagerTokens": 5000, "recallTokens": 150 } with positive numbers | `emberdoor tokens --budget` |
| `scale` | `string` | non impostata (si risolve in `solo`) | a scale id such as "solo", "sme" or "enterprise" | hook connector-gate; `emberdoor doctor`, `emberdoor profile --scale` |
| `lateral` | `object` | `{"enabled":false}` | an object of the form { "enabled": true } or { "enabled": false } | hook lateral-inject e strike-check |
| `lateralStrike` | `string` | `"off"` | one of "off", "warn", "block" | hook strike-check |
| `connectors` | `object` | non impostata (gate attivo, nessuna classe di strumenti) | an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] }, "map": { "<connector id>": "<server name>" } } | hook connector-gate |
| `diagnose` | `object` | non impostata (gate attivo, nessuna classe di strumenti) | an object of the form { "maxFieldChars": 500, "export": false } (maxFieldChars an integer from 100 to 2000) | `emberdoor transcript slice` e `emberdoor transcript diagnose` (`maxFieldChars` limita ogni estratto; `export` abilita `--out`) |
| `runtime` | `object` | `{"unsupported":"warn"}` | an object of the form { "unsupported": "warn" } or { "unsupported": "block" } | hook session-start (il messaggio del preflight); hook guard-bash, guard-write e connector-gate (il blocco); `emberdoor doctor` |
| `verify` | `object` | `{"gate":"receipt","profiles":{},"stacks":[],"claims":{},"unrecognised":"claim","refuse":"phrases","warnings":false,"subagents":true}` | an object { "gate": "receipt"|"phrase", "stacks": [{ "id": "<id>", "markers": ["<file>"], "profile": { "<kind>": "<command>" }, "recognise": { "<kind>": ["<command>"] } }], "profiles": { "test"|"build"|"lint"|"typecheck": ["<command>", ...] }, "claims": { "test"|"build"|"lint"|"typecheck"|"done": ["test"|"build"|"lint"|"typecheck", ...] }, "unrecognised": "claim"|"silent", "refuse": "phrases"|"claims", "warnings": true|false, "subagents": true|false } | hook stop-verify (`gate`, `claims`, `unrecognised`, `refuse`, `warnings`, `subagents`) e hook receipt-relay; `emberdoor doctor` (`profiles`, la riga `verify profile`) |
| `tdd` | `object` | `{"level":"warn","failFirst":true}` | an object { "level": "off"|"warn", "failFirst": true|false } ("gate" is not accepted: test-order evidence warns, it never blocks) | hook stop-verify, tramite `lib/receipt-build.mjs` (registrato nella ricevuta; non blocca mai) |
| `stacks` | `object` | non impostata (nessun pacchetto viene eseguito da solo) | an object of the form { "packs": ["<pack id>", ...] } | `emberdoor stacks check` senza un nome: i pacchetti da eseguire. Con due cartelle di stato, solo un pacchetto che entrambe nominano |
<!-- /gen:keys -->

`handoffSummaryTokenBudget` limita il testo che un subagente può restituire; `indexTokenBudget` limita
l'indice di memoria sempre caricato. Nessuno dei due è un limite di contesto del modello. Vedi
[Contabilità dei token](/it/reference/token-accounting/).

### `enforcement`

| Valore | Effetto |
|---|---|
| `"gate"` (predefinito) | Ogni hook bloccante agisce: `guard-bash` nega, `guard-write` nega o chiede, `connector-gate` chiede, `subagent-firewall` blocca, `stop-verify` blocca un breve elenco di frasi, e di più con `verify.refuse`. |
| `"warn"` | Cambia solo `guard-bash`: una regola che negherebbe il comando chiede invece conferma. Un comando iniettato da una skill durante il caricamento non può chiedere, quindi viene comunque negato. In `guard-write` il rilevamento dei segreti continua a negare e i gate sui percorsi continuano a chiedere. |
| `"off"` | Ogni hook bloccante non esprime alcun parere. `emberdoor uninstall --apply` lo richiede (vedi la [CLI](/it/reference/cli/#emberdoor-uninstall-e-emberdoor-repair)). |

### `memoryRetrieval`

`maxFacts` limita i risultati dello strumento `memory_search` (quando la chiamata non passa `limit`) e, come
`min(5, maxFacts)`, i fatti che l'hook `UserPromptSubmit` inietta. `minScore` filtra i risultati di `memory_search`.
`promptMinScore` è il punteggio che un fatto deve raggiungere perché l'hook lo inietti.

:::note[Due soglie, due chiavi]
`minScore` (predefinito `1`) appartiene allo strumento `memory_search` e `promptMinScore`
(predefinito `3`) a `hooks/prompt-context.mjs`: lo strumento risponde a una domanda posta dal
modello, l'hook aggiunge contesto a ogni prompt, quindi richiede una corrispondenza più forte.
L'hook non legge `minScore`. `emberdoor profile` scrive in `config.json` la configurazione effettiva,
quindi la maggior parte dei file contiene `"minScore": 1` senza che nessuno l'abbia scelto; un hook
che la leggesse richiamerebbe a `1` invece che a `3`. Abbassa `promptMinScore` per far richiamare
all'hook corrispondenze più deboli (`0` inietta qualunque fatto che condivida una parola con il
prompt), alzala per renderlo più silenzioso. Un valore che `emberdoor doctor` rifiuta (un numero
negativo, una stringa) lascia il valore predefinito.
:::

### `tokenBudgets`

Ogni voce nomina una wave o un workflow e dà un tetto di token. L'hook `SessionEnd` confronta l'uso misurato
(da [`emberdoor usage ingest`](/it/reference/token-accounting/#ingestione)) con il tetto e scrive un campo
`budgetWarnings` sul proprio evento di telemetria. Un budget non ferma mai una wave: `"mode": "stop"` viene
rifiutato perché nessun hook è verificato nel fermare una wave in corso.

```json
{ "tokenBudgets": { "audit-2026-12": { "tokens": 400000, "mode": "warn", "scope": "wave" } } }
```

### `learning`

`correctionSessions` è il numero di sessioni diverse in cui devi esprimere la stessa preferenza innocua, di
lingua, formato, nomi o strumento ("usa sempre pnpm"), prima che Emberdoor la scriva nella memoria del progetto
senza una revisione. Il valore predefinito è `0`, spento: un fatto finisce in un commit, e qui nessuno viene interpellato.
Con `0` ogni correzione aspetta l'agente `memory-curator`. Scrivi `3` per accenderla. `1` viene rifiutato. Una
sessione conta solo se l'ha vista questo computer. Che cosa conta come la stessa istruzione, e quali non diventano mai
una regola da sole, è nella [pagina sulla memoria](/it/concepts/memory/#una-correzione-che-ripeti).

```json
{ "learning": { "correctionSessions": 3 } }
```

### `connectors`

`connectors.gate: false` spegne il gate dei connettori Tier 2; l'unica altra cosa che lo spegne è
`enforcement: "off"`. `connectors.toolClasses` associa una classe (`local`, `read`, `outward`, `irreversible`)
a espressioni regolari sui nomi completi `mcp__<server>__<tool>`. Un nome che corrisponde a `read` o `local`
non viene chiesto; un nome che nessuna tabella conosce è trattato come `outward`.

### `lateral` e `lateralStrike`

Il protocollo "scan wide, strike narrow" è opt-in. `lateral.enabled: true` fa sì che l'hook `SubagentStart`
inietti la scheda del protocollo negli agenti pilota. `lateralStrike` governa il controllo di traccia di
`SubagentStop`: `"off"` (predefinito) non fa nulla, `"warn"` avvisa il subagente che manca una riga `STRIKE:`,
`"block"` lo rimanda indietro una volta. Nessuno dei due fa nulla finché `lateral.enabled` non è `true`.

### `scale`

`scale` non ha un valore predefinito: una scala non impostata è segnalata da `emberdoor doctor` come nota e si
risolve in `solo`. Un id che nessuna scala definisce si risolve nella scala più rigida, mai nel predefinito.
Impostala con `emberdoor profile <id> --scale solo|sme|enterprise`, che abilita anche i plugin elencati da quella scala.

## Chiavi di proprietà dei plugin

Un plugin che legge le proprie impostazioni da `.emberdoor/config.json` le dichiara in
`data/config-keys.json` nella propria radice: una chiave di primo livello (il suo namespace) e, per
ogni chiave al suo interno, un tipo tra `boolean`, `string`, `number`, `object`, `array`.
`emberdoor doctor` carica le dichiarazioni dei plugin abilitati e controlla quelle chiavi insieme a
quelle del kernel. Il kernel si limita a segnalare: il valore resta nel file così com'è, perché è
l'hook del plugin a leggerlo. Una dichiarazione non può appropriarsi di una chiave del kernel né di
un namespace già dichiarato da un altro plugin; in quel caso doctor fallisce con `every enabled
plugin declares its config keys correctly`. Una chiave che nessun plugin abilitato dichiara è
un'impostazione sconosciuta, e lo è anche una chiave dichiarata il cui plugin è disabilitato.

<!-- gen:pluginKeys -->
| Chiave | Tipo | Dichiarata da | Letta da | Messaggio per un tipo sbagliato (valore di prova: `null`) |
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

## Percorsi protetti predefiniti

`protectedPaths` sostituisce questo elenco quando lo imposti, quindi copia le voci da mantenere. I tre file
`.emberdoor/` richiedono conferma a prescindere dall'elenco. I glob supportano `*` (dentro un segmento),
`**` (attraverso i segmenti) e `?`. Non c'è espansione delle graffe: scrivi un glob per riga. Su macOS e
Windows il confronto ignora le maiuscole, e legge come lettere semplici i caratteri simili che macOS tratta così.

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

I tre file della configurazione, `decisions.jsonl`, `compliance/profile.json`, `robotics/simulation.json` e la cartella `industry/decisions`, nella cartella di stato, sono protetti anche se il tuo elenco non li contiene, con ogni nome che la cartella ha avuto.
<!-- /gen:protected -->

## Cosa scrive `emberdoor init`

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

## Quando si applicano più directory `.emberdoor/`

Un gate non legge un solo file di configurazione. Legge ogni `.emberdoor/` dalla directory di lavoro fino alla
directory più esterna che contiene un `.git` (senza alcun `.git` sopra, solo il `.emberdoor/` più vicino). L'unione
non indebolisce mai un gate:

| Impostazione | Valore unito |
|---|---|
| `enforcement` | il voto più rigido (`gate` su `warn` su `off`); un `.emberdoor/` senza `config.json` vota `gate` |
| `secretScan`, `readBeforeWrite`, `connectors.gate` | attiva a meno che ogni configurazione la spenga |
| `protectedPaths` | l'unione di tutti gli elenchi |
| `connectors.toolClasses.outward` e `.irreversible` | l'unione |
| `connectors.toolClasses.read` e `.local` | solo i pattern che ogni configurazione elenca |
| `scale` | il valore, se tutte le configurazioni concordano; altrimenti un id che nessuna scala definisce, che si risolve nella più rigida |
| override e approvazioni | una voce conta solo se ogni `.emberdoor/` che governa la ha attiva |

Un `.emberdoor/` piantato in una sottodirectory non può quindi allentare il progetto sopra di essa.

## Errori che `emberdoor doctor` segnala

Un valore del tipo sbagliato viene rifiutato e si usa il predefinito, così un errore di battitura non disarma
mai un gate. `emberdoor doctor` stampa il controllo `every setting in config.json has the right type` e, sotto,
un messaggio per ogni errore. Il valore di prova è quello che il generatore ha scritto per ottenere il messaggio.

<!-- gen:messages -->
| Situazione | Messaggio esatto |
|---|---|
| `.emberdoor/config.json` non esiste | `config.json missing — running on built-in defaults; run `emberdoor init`` |
| il file non è JSON valido | `config.json is not valid JSON — every setting in it is being ignored` |
| il file contiene un valore JSON che non è un oggetto | `config.json must contain a JSON object, not array — every setting in it is being ignored` |
| una chiave che Emberdoor non legge | `config.json: unknown setting "protectedPath" — Emberdoor reads none of it` |
| `industry` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "industry" must be an object with "packs" (a list of pack ids), "actuation" ("ask" or "deny"; "allow" is not a value: a command that can move a machine is never silent), "actuationCommands" (a list of command names or phrases of yours that also reach a machine), "protectedDataPaths" (a list of folders or globs), "claimScanPaths" (a list of globs), "lensMaxTokens" (a whole number above 0), "freshnessDays" (a whole number above 0), "scale" (solo, sme or enterprise), "healthcare" ({ "healthFieldNames": [...], "fixturePaths": [...], "validatorCommand": "..." }), got null — using what is valid in it` |
| `indexTokenBudget` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "indexTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `handoffSummaryTokenBudget` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "handoffSummaryTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `enforcement` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "enforcement" must be one of "gate", "warn", "off", got null — using the built-in default instead` |
| `protectedPaths` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "protectedPaths" must be an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock"), got null — using the built-in default instead` |
| `readBeforeWrite` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "readBeforeWrite" must be true or false, got null — using the built-in default instead` |
| `hookTiming` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "hookTiming" must be true or false, got null — using the built-in default instead` |
| `secretScan` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "secretScan" must be true or false, got null — using the built-in default instead` |
| `verifyOnStop` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "verifyOnStop" must be true or false, got null — using the built-in default instead` |
| `defaultBranchCommit` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "defaultBranchCommit" must be one of "off", "ask", "deny", got null — using the built-in default instead` |
| `memoryRetrieval` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "memoryRetrieval" must be an object, got null — using the built-in default instead` |
| `learning` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "learning" must be an object of the form { "correctionSessions": 3 } (a whole number of 2 or more, or 0 to switch it off), got null — using the built-in default instead` |
| `overheadBudget` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "overheadBudget" must be an object of the form { "eagerTokens": 5000, "recallTokens": 150 } with positive numbers, got null — using the built-in default instead` |
| `scale` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "scale" must be a scale id such as "solo", "sme" or "enterprise", got null — using the built-in default instead` |
| `lateral` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "lateral" must be an object of the form { "enabled": true } or { "enabled": false }, got null — using the built-in default instead` |
| `lateralStrike` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "lateralStrike" must be one of "off", "warn", "block", got null — using the built-in default instead` |
| `connectors` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "connectors" must be an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] }, "map": { "<connector id>": "<server name>" } }, got null — using the built-in default instead` |
| `diagnose` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "diagnose" must be an object of the form { "maxFieldChars": 500, "export": false } (maxFieldChars an integer from 100 to 2000), got null — using the built-in default instead` |
| `runtime` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "runtime" must be an object of the form { "unsupported": "warn" } or { "unsupported": "block" }, got null — using the built-in default instead` |
| `verify` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "verify" must be an object { "gate": "receipt"|"phrase", "stacks": [{ "id": "<id>", "markers": ["<file>"], "profile": { "<kind>": "<command>" }, "recognise": { "<kind>": ["<command>"] } }], "profiles": { "test"|"build"|"lint"|"typecheck": ["<command>", ...] }, "claims": { "test"|"build"|"lint"|"typecheck"|"done": ["test"|"build"|"lint"|"typecheck", ...] }, "unrecognised": "claim"|"silent", "refuse": "phrases"|"claims", "warnings": true|false, "subagents": true|false }, got null — using the built-in default instead` |
| `tdd` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "tdd" must be an object { "level": "off"|"warn", "failFirst": true|false } ("gate" is not accepted: test-order evidence warns, it never blocks), got null — using the built-in default instead` |
| `stacks` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "stacks" must be an object of the form { "packs": ["<pack id>", ...] }, got null — using the built-in default instead` |
| una chiave sconosciuta sotto `memoryRetrieval` | `config.json: unknown setting "memoryRetrieval.maxFact" — Emberdoor reads none of it` |
| `memoryRetrieval.maxFacts` fuori intervallo (valore di prova: `-1`) | `config.json: "memoryRetrieval.maxFacts" must be a positive number, got -1 — using the built-in default instead` |
| `memoryRetrieval.minScore` fuori intervallo (valore di prova: `-1`) | `config.json: "memoryRetrieval.minScore" must be a number >= 0, got -1 — using the built-in default instead` |
| `memoryRetrieval.promptMinScore` fuori intervallo (valore di prova: `-1`) | `config.json: "memoryRetrieval.promptMinScore" must be a number >= 0, got -1 — using the built-in default instead` |
| `tokenBudgets` non è un oggetto | `config.json: "tokenBudgets" must be an object of { "<wave or workflow>": { "tokens": n, "mode": "warn" } }` |
| `tokenBudgets.<name>.tokens` manca, è zero o è negativo | `config.json: tokenBudgets.wave1.tokens must be a positive number — entry ignored` |
| `tokenBudgets.<name>.mode` vale `"stop"` | `config.json: tokenBudgets.wave1: mode "stop" is not supported: no hook is verified to stop a running wave or workflow in interactive and headless mode (ROADMAP §4.12 question 9). Use "warn". — entry ignored` |
| `tokenBudgets.<name>.mode` ha un altro valore (prova: `"x"`) | `config.json: tokenBudgets.wave1: mode must be "warn", got "x" — entry ignored` |
| `tokenBudgets.<name>.scope` non è `wave` né `workflow` | `config.json: tokenBudgets.wave1.scope must be "wave" or "workflow" — entry ignored` |
<!-- /gen:messages -->

Le chiavi sconosciute restano nel file ma non vengono mai lette. Una chiave che inizia con `_` è per
convenzione un commento e non viene né letta né segnalata.
