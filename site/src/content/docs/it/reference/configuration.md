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
Una scrittura su `.emberdoor/config.json`, `overrides.json`, `approvals.json`, `rules.json` o `decisions.jsonl` da una sessione di Claude Code
è sempre confermata da una persona, e la regola `emberdoor-config-write` di `guard-bash` nega un comando di
shell che li scrive. Modifica il file nel tuo editor o in un commit rivisto.
:::

## Chiavi

<!-- gen:keys -->
| Chiave | Tipo | Predefinito | Valori ammessi | Letta da |
|---|---|---|---|---|
| `indexTokenBudget` | `number` | `4000` | a positive number | hook session-start (dimensione dell'indice); `emberdoor doctor`, `emberdoor tokens`; `token_report` |
| `handoffSummaryTokenBudget` | `number` | `300` | a positive number | hook subagent-firewall (limite rigido); testo di risposta di `blackboard_write` |
| `enforcement` | `string` | `"gate"` | one of "gate", "warn", "off" | ogni hook bloccante |
| `protectedPaths` | `string[]` | 42 globs, [elenco sotto](#percorsi-protetti-predefiniti) | an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock") | hook guard-write (gate protected-path) |
| `secretPaths` | `string[]` | `[]` | an array of glob strings, such as ["**/secrets.yml"] | hook guard-read e guard-bash (gate [secret-path-read](/it/reference/gates/secret-path-read/)) |
| `rebuildablePaths` | `string[]` | `[]` | an array of glob strings, such as ["dist/**"] | hook guard-bash (gate [worktree-files](/it/reference/gates/worktree-files/)) |
| `readBeforeWrite` | `boolean` | `true` | true or false | hook guard-write (gate read-before-write) |
| `hookTiming` | `boolean` | `true` | true or false | ogni hook (evento hook_timing, lib/emberdoor.mjs) |
| `hookStdin` | `object` | non impostata (gate attivo, nessuna classe di strumenti) | an object of the form { "<hook id>": { "idleMs": 4000, "maxBytes": 8388608 } } with whole numbers above zero | ogni hook, prima di leggere il suo input ([hookStdin](#hookstdin)); `emberdoor doctor` |
| `securityLevels` | `object` | non impostata (il livello segue `enforcement`) | `{ "<category>": "relaxed"|"standard"|"strict"|"locked" }`, with the categories `shell`, `git`, `network`, `fileWrites`, `secrets`, `connectors` | hook guard-bash, guard-write e connector-gate, per i gate della categoria ([securityLevels](#securitylevels)); `emberdoor security`, `emberdoor doctor` |
| `secretScan` | `boolean` | `true` | true or false | hook guard-write e guard-bash, `memory_write`, `blackboard_write` (la ricerca di credenziali) |
| `verifyOnStop` | `boolean` | `true` | true or false | hook stop-verify e receipt-relay |
| `defaultBranchCommit` | `string` | `"ask"` | one of "off", "ask", "deny" | hook guard-bash (gate [git-commit-default-branch](/it/reference/gates/git-commit-default-branch/)) |
| `commitMessage` | `string` | `"warn"` | one of "off", "warn", "deny" | hook guard-bash (gate [commit-message](/it/reference/gates/commit-message/)) |
| `memoryRetrieval` | `object` | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | an object; sub-keys `maxFacts` (a positive number), `minScore` (a number >= 0), `promptMinScore` (a number >= 0) | `maxFacts`: hook prompt-context, `memory_search`. `minScore`: solo `memory_search`. `promptMinScore`: solo hook prompt-context |
| `tokenBudgets` | `object` | `{}` | `{ "<wave or workflow>": { "tokens": <positive number>, "mode": "warn", "scope": "wave"|"workflow" } }` | hook session-end (solo avviso) |
| `learning` | `object` | `{"correctionSessions":0}` | an object of the form { "correctionSessions": 3 } (a whole number of 2 or more, or 0 to switch it off) | hook prompt-context; `emberdoor memory candidates` |
| `overheadBudget` | `object` | `{"eagerTokens":5000,"recallTokens":150}` | an object of the form { "eagerTokens": 5000, "recallTokens": 150 } with positive numbers | `emberdoor tokens --budget` |
| `scale` | `string` | non impostata (si risolve in `solo`) | a scale id such as "solo", "sme" or "enterprise" | hook connector-gate; `emberdoor doctor`, `emberdoor profile --scale` |
| `lateral` | `object` | `{"enabled":false}` | an object of the form { "enabled": true } or { "enabled": false } | hook lateral-inject e strike-check |
| `lateralStrike` | `string` | `"off"` | one of "off", "warn", "block" | hook strike-check |
| `connectors` | `object` | non impostata (gate attivo, nessuna classe di strumenti) | an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] }, "map": { "<connector id>": "<server name>" } } | hook connector-gate |
| `diagnose` | `object` | non impostata (gate attivo, nessuna classe di strumenti) | an object of the form { "maxFieldChars": 500, "export": false } (maxFieldChars an integer from 100 to 2000) | `emberdoor transcript slice` e `emberdoor transcript diagnose` (`diagnose.maxFieldChars` limita ogni estratto; `diagnose.export` abilita `--out`) |
| `runtime` | `object` | `{"unsupported":"warn"}` | an object of the form { "unsupported": "warn" } or { "unsupported": "block" } | hook session-start (il messaggio del preflight); hook guard-bash, guard-write e connector-gate (il blocco); `emberdoor doctor` |
| `verify` | `object` | `{"gate":"receipt","profiles":{},"stacks":[],"claims":{},"unrecognised":"claim","refuse":"phrases","warnings":false,"subagents":true}` | an object { "gate": "receipt"|"phrase", "stacks": [{ "id": "<id>", "markers": ["<file>"], "profile": { "<kind>": "<command>" }, "recognise": { "<kind>": ["<command>"] } }], "profiles": { "test"|"build"|"lint"|"typecheck": ["<command>", ...] }, "claims": { "test"|"build"|"lint"|"typecheck"|"done": ["test"|"build"|"lint"|"typecheck", ...] }, "unrecognised": "claim"|"silent", "refuse": "phrases"|"claims", "warnings": true|false, "subagents": true|false } | hook stop-verify (`verify.gate`, `verify.claims`, `verify.unrecognised`, `verify.refuse`, `verify.warnings`, `verify.subagents`) e hook receipt-relay; `emberdoor doctor` (`verify.profiles`, la riga `verify profile`); `lib/stacks.mjs` (`verify.stacks`) |
| `tdd` | `object` | `{"level":"warn","failFirst":true}` | an object { "level": "off"|"warn", "failFirst": true|false } ("gate" is not accepted: test-order evidence warns, it never blocks) | hook stop-verify, tramite `lib/receipt-build.mjs` (`tdd.level`, `tdd.failFirst`; registrato nella ricevuta; non blocca mai) |
| `disciplines` | `object` | `{"design":"warn","debug":"warn","routing":"off","failedFixes":3,"fixRounds":5,"escalateRound":3,"smallChange":{"files":2,"lines":60}}` | an object { "design": "off"|"warn", "debug": "off"|"warn", "routing": "on"|"off", "failedFixes", "fixRounds", "escalateRound": 1 to 1000, "smallChange": { "files": n, "lines": n } } ("gate" is not accepted: a discipline advises, it never blocks; the order of tests is set by `tdd.level`) | hook guard-write, tramite `lib/disciplines.mjs` ([sotto](#disciplines); avvisa e non blocca mai) |
| `stacks` | `object` | non impostata (nessun pacchetto viene eseguito da solo) | an object of the form { "packs": ["<pack id>", ...] } | `emberdoor stacks check` senza un nome: `stacks.packs`, i pacchetti da eseguire. Con due cartelle di stato, solo un pacchetto che entrambe nominano |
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

### `disciplines`

Abitudini di lavoro che Emberdoor ricorda all'agente prima di un Write o di un Edit di un file sorgente. **Non bloccano
mai**: la scrittura prosegue, e ognuna viene detta una volta per sessione. `"gate"` è rifiutato con un messaggio.

| Chiave | Predefinito | Cosa fa |
|---|---|---|
| `disciplines.design` | `"warn"` | Avvisa quando la sessione cambia i sorgenti e nessun `design.v1` approvato la copre. Un'approvazione non vale più quando il progetto cambia, e una che nomina un branch vale solo su quel branch. |
| `disciplines.debug` | `"warn"` | Avvisa prima di un'altra correzione dopo `failedFixes` di fila che hanno lasciato falliti gli stessi test, e chiede un `debug.v1` con un'ipotesi. |
| `disciplines.routing` | `"off"` | `"on"` aggiunge al massimo una riga a una richiesta, con il nome della skill di `emberdoor-workflow` che può servire. Spento per impostazione predefinita: su 65 frasi scritte da un revisore per metterlo alla prova, 26 suggerimenti su 28 erano sbagliati. Tace se quel plugin non è attivo, e non arriva mai a un sottoagente. Va a parole, quindi può sbagliare; la riga stessa dice di ignorarla in quel caso. |
| `disciplines.failedFixes` | `3` | Quante correzioni fallite vengono prima dell'avviso. |
| `disciplines.fixRounds` | `5` | Quanti giri di revisione e correzione fa il workflow `emberdoor-fix-loop` prima di fermarsi e chiedere a una persona. |
| `disciplines.escalateRound` | `3` | Da questo giro in poi la correzione va a un modello più forte. |
| `disciplines.smallChange.files` | `2` | Quanto può cambiare una sessione alla scala `solo` senza un progetto: questi file sorgente, e non più righe di quelle della chiave seguente. Alle altre scale l'esenzione non c'è. I due numeri sono un punto di partenza, non un valore misurato. |
| `disciplines.smallChange.lines` | `60` | Le righe di sorgente che lo accompagnano. |

L'ordine dei test ha la sua chiave, `tdd.level`. `emberdoor doctor` stampa ogni disciplina con il livello, la chiave e
il livello di configurazione da cui viene. Cosa non vede: un file scritto da un comando di shell, una correzione fallita in un turno precedente che
nessun `debug.v1` registra, e se l'approvazione l'ha data davvero una persona, perché il record dice solo ciò che ha scritto l'autore.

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

### `overheadBudget`

`overheadBudget.eagerTokens` e `overheadBudget.recallTokens` sono i tetti di `emberdoor tokens --budget`: ciò che gli asset
attivi aggiungono una volta per sessione, e ciò che richiama un prompt che non c'entra. Se ne nomini uno, l'altro tiene il valore predefinito.

### `hookStdin`

Un hook legge il suo input finché Claude Code non lo chiude. Se non succede mai, o se l'input è molto grande, l'hook si ferma a
un limite: un gate allora nega la chiamata, ogni altro hook non fa nulla. `hookStdin` alza o abbassa i due limiti di un
hook, nominato con il suo id come lo stampa `emberdoor hooks list`. `idleMs` è l'attesa più lunga senza che arrivi nulla di nuovo;
`maxBytes` è l'input più grande. Scrivine uno o entrambi.

```json
{ "hookStdin": { "guard-bash": { "idleMs": 4000, "maxBytes": 8388608 } } }
```

Due tetti valgono qualunque cosa scrivi. L'attesa è al massimo metà del timeout che Claude Code dà all'hook, perché un gate che
Claude Code ferma lascia passare la chiamata, e l'input è al massimo 268435456 byte. `emberdoor doctor` dice quando vale un tetto, e
fallisce su un nome che non è un hook. Un gate di fine turno (`stop-verify`,
`strike-check`, `subagent-firewall`) al suo limite non dà un parere: uno più basso lo spegnerebbe, quindi i suoi limiti si possono solo alzare. `emberdoor doctor` lo dice quando ne imposti uno più basso. L'hook di `emberdoor-office` non legge la configurazione, quindi i suoi limiti sono fissi.

### `securityLevels`

Un livello per ogni categoria di gate, quando `enforcement` da solo è troppo grossolano. Le categorie sono `shell`, `git`, `network`,
`fileWrites`, `secrets` e `connectors`.

```json
{ "securityLevels": { "git": "strict", "connectors": "locked" } }
```

| Livello | Che cosa significa |
|---|---|
| `relaxed` | I comandi distruttivi chiedono conferma invece di essere negati. Alcuni casi vengono solo registrati. |
| `standard` | Quello che Emberdoor fa senza questa impostazione, con `enforcement: "gate"`. |
| `strict` | Alcuni casi che prima erano solo registrati ora chiedono conferma. |
| `locked` | Quello che chiederebbe conferma viene negato, e nessuna deroga lo apre. Le chiamate ai connettori chiedono ancora conferma, salvo quelle che non si possono annullare. |

Il livello di ogni chiave: `securityLevels.shell` copre i comandi distruttivi di shell e database, `securityLevels.git` i comandi che
riscrivono la storia, perdono lavoro o fanno commit sul ramo predefinito, `securityLevels.network` i download passati a una shell,
`securityLevels.fileWrites` i percorsi protetti, i file non letti e l'interruttore che spegne gli hook, `securityLevels.secrets` le
credenziali nel testo scritto, e `securityLevels.connectors` gli strumenti MCP che inviano o che non si possono annullare.
`emberdoor security --table` stampa la decisione di ogni gate a ogni livello, e `emberdoor security --explain git` dice che cosa sfugge
a ciascuno.

- Una categoria che non nomini segue `enforcement`. Una categoria che nomini mantiene il suo livello con `enforcement: "warn"`.
- `enforcement: "off"` spegne tutti i livelli.
- Una parola che non è un livello vale come `locked`, ed `emberdoor doctor` la segnala.
- Un livello nominato prevale anche sull'interruttore del suo gate: `secretScan: false` non cambia nulla se `securityLevels.secrets` è impostato.
- Una credenziale in un file è negata a ogni livello.
- Con due cartelle di stato, o con un blocco del team, vale il livello più severo di ogni categoria.
- Se `config.json` non si può leggere e poteva contenere un livello, ogni categoria sta a `locked` finché una persona non lo ripara. Vale quando il testo nomina `securityLevels` o è troncato. La sessione lo dice una volta, ed `emberdoor doctor` nomina il file.

La regola sulla rete legge il testo di un comando. Non è un firewall in uscita.

### `secretPaths`

Nomi di file che contengono credenziali in questo progetto, aggiunti all'elenco predefinito del gate
[`secret-path-read`](/it/reference/gates/secret-path-read/). Un nome si può solo aggiungere, mai togliere dall'elenco predefinito.
Il nome di una cartella vale per tutto quello che contiene.

```json
{ "secretPaths": ["**/vault.yml", "config/credentials/**"] }
```

### `rebuildablePaths`

File che la tua build ricrea. `git worktree remove` viene rifiutato quando il worktree contiene file mai messi in un commit
([`worktree-files`](/it/reference/gates/worktree-files/)); quelli di questo elenco non contano, e una rimozione che solo
loro fermerebbero prosegue con una nota che nomina l'elenco. È vuoto per impostazione predefinita. Elenca solo ciò che un comando ricrea.

```json
{ "rebuildablePaths": ["dist/**", "coverage/**"] }
```

### `learning`

`learning.correctionSessions` è il numero di sessioni diverse in cui devi esprimere la stessa preferenza innocua, di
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

## Percorsi protetti predefiniti

`protectedPaths` sostituisce questo elenco quando lo imposti, quindi copia le voci da mantenere. I quattro file
di configurazione in `.emberdoor/` richiedono conferma a prescindere dall'elenco. I glob supportano `*` (dentro un segmento),
`**` (attraverso i segmenti) e `?`. Non c'è espansione delle graffe: scrivi un glob per riga. Su macOS e
Windows il confronto ignora le maiuscole, e legge come lettere semplici i caratteri simili che macOS tratta così.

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

I quattro file della configurazione, `decisions.jsonl` e `rules.json`, nella cartella di stato, sono protetti anche se il tuo elenco non li contiene, con ogni nome che la cartella ha avuto.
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

## Livelli

`.emberdoor/config.json` è il livello del team. Altri tre file possono impostare le stesse chiavi:

| Livello | File | Tracciato | Chi lo scrive |
|---|---|---|---|
| gestito | macOS `/Library/Application Support/Emberdoor/managed-config.json`; Linux e WSL `/etc/emberdoor/managed-config.json`; Windows `C:\Program Files\Emberdoor\managed-config.json` | n/a | un amministratore |
| locale | `.emberdoor/config.local.json` | mai (`emberdoor init` lo aggiunge a `.gitignore`) | tu, per questo progetto |
| team | `.emberdoor/config.json` | sì | il team, in un commit rivisto |
| globale | `~/.config/emberdoor/config.json` (`$XDG_CONFIG_HOME/emberdoor/config.json` quando la variabile contiene un percorso assoluto); su Windows `%APPDATA%\emberdoor\config.json` | no | tu, per ogni progetto |

**Precedenza.** Per ogni chiave, fino a una sottochiave come `connectors.gate` o `memoryRetrieval.maxFacts`, il valore in vigore è quello del livello più vicino che la imposta: locale, altrimenti team, altrimenti globale, altrimenti il valore predefinito. Una lista viene presa intera da quel livello, esattamente come una lista del team sostituisce quella predefinita. Il livello globale sta sotto quello del team, quindi un valore globale vale solo per una chiave che nessun file del team imposta. Una chiave impostata dal file gestito ha quel valore, qualunque cosa dicano gli altri livelli o i blocchi.

**Una chiave che il team non blocca è libera.** Un livello personale può allentarla, `enforcement: "off"` compreso: il file locale spegne i gate in un progetto, e un file globale li spegne in ogni progetto il cui file del team non imposta `enforcement`. Ciò che è allentato viene detto a ogni esecuzione di `emberdoor doctor` e di `emberdoor config show`, e all'avvio di ogni sessione, con il file e il valore. Un file personale che cambia durante una sessione può irrigidire un gate subito, ma lo allenta solo dal prossimo avvio di sessione ([la registrazione della sessione](/it/concepts/gates/#i-file-dei-livelli-di-configurazione-sono-sempre-sotto-gate)). Le scritture sui file di configurazione restano sotto gate con l'`off` di qualunque livello.

**Blocchi.** La chiave riservata `locks`, letta solo dal file del team, tiene una chiave alla posizione del team:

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

- `"locked"` tiene la chiave al valore del team, o a quello predefinito quando il file del team non la imposta. Per una chiave che accende una protezione è un minimo: un livello personale può essere più severo, mai più permissivo. Una `protectedPaths`, `connectors.toolClasses.outward` o `connectors.toolClasses.irreversible` bloccata può solo crescere (le voci del team più quelle personali); una `connectors.toolClasses.read` o `connectors.toolClasses.local` bloccata, e ogni chiave senza un ordine come `indexTokenBudget`, resta quella del team.
- `{ "min": VALORE }` vale per una chiave i cui valori hanno un ordine: `enforcement`, `lateralStrike`, `defaultBranchCommit`, `runtime.unsupported`, `verify.gate`, `verify.unrecognised`, `verify.refuse`, `tdd.level`, `handoffSummaryTokenBudget`, `overheadBudget.eagerTokens`, `overheadBudget.recallTokens` e `scale`: un livello personale può scendere fino a `VALORE` e non oltre.
- Un blocco nomina una chiave con qualunque combinazione di maiuscole (`Enforcement` blocca `enforcement`, e viene segnalato), e uno spazio dei nomi copre ogni chiave sotto di esso (`connectors` blocca tutte le `connectors.*`). Un blocco su `connectors.gate` tiene anche `connectors.toolClasses.read` e `connectors.toolClasses.local`, le liste che esentano uno strumento da quel gate.
- Un blocco che Emberdoor non sa leggere (un valore sconosciuto, un `min` su una chiave senza ordine) viene segnalato e vale come `"locked"`. Un blocco su un nome che non è un'impostazione viene segnalato e non blocca nulla. Un `locks` che non è un oggetto, e un file del team che non si riesce a leggere, tengono ogni chiave di gate alla posizione del team. `locks` in un livello personale non blocca nulla e viene segnalato.

**Il file locale.** Con più directory `.emberdoor/` che governano, viene letto un solo file locale: quello della directory più esterna. Un file locale più in basso potrebbe essere arrivato con un clone o un archivio. Un file locale che è un link simbolico non viene letto. Nemmeno un file locale tracciato da git viene letto: nell'indice o nell'ultimo commit, con qualunque nome che il file system possa prendere per lo stesso (altre maiuscole, una lettera che somiglia, un altro modo di comporre un accento), come stesso file sotto un altro nome, o dentro un submodule che è la cartella `.emberdoor`. Un file il cui nome su disco non è esattamente `config.local.json` non viene letto, tracciato o no, e l'avvio della sessione lo dice. `emberdoor doctor` fallisce nominandolo. Leggilo prima di agire, perché i suoi valori sono arrivati con il repository; poi smetti di tracciarlo (`git rm --cached .emberdoor/config.local.json` e un commit) o cancellalo. Git viene interrogato solo quando il file esiste. Quando git non sa rispondere dentro un repository, o `.emberdoor` è un link simbolico, il file non viene letto.

**Ciò che non si può leggere tiene il lato severo.** Un file gestito che non si riesce a leggere, o che nomina un'impostazione che Emberdoor non conosce, tiene ogni chiave di gate al valore più severo, tranne `lateral.enabled` e `lateralStrike`, che accendono un modo di lavorare; un valore gestito del tipo sbagliato tiene quell'impostazione al valore più severo. Un file globale che `XDG_CONFIG_HOME` o `APPDATA` metterebbero dentro il progetto non viene letto; al suo posto si legge la posizione predefinita. Ognuno di questi casi è un fallimento in `emberdoor doctor` e in `emberdoor config show`.

**Chiavi dei plugin.** I plugin leggono le loro chiavi (come `growth.claimGuard` o `business.actionLedger`) solo dal file del team, quindi `emberdoor config show` segnala come rifiutato un valore personale o gestito per una di esse. `overrides.json` e `approvals.json` non hanno una variante personale.

**Chi legge cosa.** I gate, gli altri hook del kernel, il server MCP e la CLI leggono i livelli. `emberdoor profile` e `emberdoor uninstall` leggono e scrivono solo il file del team, quindi un valore personale non viene mai copiato nel file tracciato, e nessun comando scrive un livello personale. Gli hook di `emberdoor-growth` e `emberdoor-business` prendono `enforcement` dagli stessi livelli, tramite il `emberdoor-core` installato accanto a loro, e le proprie chiavi dal file del team; quando `emberdoor-core` non si può caricare, entrambi vengono dal file del team.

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

Una riga per chiave. **loosened**: una chiave che accende una protezione è meno severa della posizione del team perché l'ha impostata un livello personale; permesso per una chiave non bloccata, sempre stampato. **refused**: un valore personale che non viene applicato (sotto un blocco, del tipo sbagliato, una chiave sconosciuta, scavalcato dal file gestito). **shadowed**: un valore che perde per precedenza e non richiede alcuna azione. `--json` stampa lo stesso contenuto con `"format": 1`.

| Codice di uscita | Significato |
|---|---|
| 0 | ogni file dei livelli che esiste è stato letto e nessun valore personale è stato rifiutato |
| 1 | un valore è stato rifiutato, un blocco è sbagliato, un file locale tracciato viene ignorato, qualcosa ha fatto tenere a Emberdoor il lato severo (una riga `held:`), oppure `--strict` e almeno una chiave è allentata |
| 2 | un file dei livelli esiste e non si è potuto leggere (JSON non valido, non un oggetto, un file locale che è un link, git non ha saputo dire se il file locale è tracciato); 2 prevale su 1 |

`emberdoor doctor` stampa una nota per ogni chiave allentata, fallisce per ogni valore rifiutato, blocco sbagliato, file locale tracciato e motivo per tenere il lato severo, e segnala un livello illeggibile come could-not-measure. Entrambi rispondono per una sessione che parte adesso: in una sessione già aperta, un valore personale comparso dopo il suo avvio viene trattenuto, e i motivi dei dinieghi di quella sessione lo dicono.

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
| `indexTokenBudget` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "indexTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `handoffSummaryTokenBudget` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "handoffSummaryTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `enforcement` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "enforcement" must be one of "gate", "warn", "off", got null — using the built-in default instead` |
| `protectedPaths` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "protectedPaths" must be an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock"), got null — using the built-in default instead` |
| `secretPaths` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "secretPaths" must be an array of glob strings, such as ["**/secrets.yml"], got null — using the built-in default instead` |
| `rebuildablePaths` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "rebuildablePaths" must be an array of glob strings, such as ["dist/**"], got null — using the built-in default instead` |
| `readBeforeWrite` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "readBeforeWrite" must be true or false, got null — using the built-in default instead` |
| `hookTiming` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "hookTiming" must be true or false, got null — using the built-in default instead` |
| `hookStdin` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "hookStdin" must be an object of the form { "<hook id>": { "idleMs": 4000, "maxBytes": 8388608 } } with whole numbers above zero, got null — using the built-in default instead` |
| `securityLevels` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "securityLevels" must be an object such as { "git": "strict" }, got null: every category is "locked" until it is corrected` |
| `secretScan` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "secretScan" must be true or false, got null — using the built-in default instead` |
| `verifyOnStop` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "verifyOnStop" must be true or false, got null — using the built-in default instead` |
| `defaultBranchCommit` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "defaultBranchCommit" must be one of "off", "ask", "deny", got null — using the built-in default instead` |
| `commitMessage` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "commitMessage" must be one of "off", "warn", "deny", got null — using the built-in default instead` |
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
| `disciplines` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "disciplines" must be an object { "design": "off"|"warn", "debug": "off"|"warn", "routing": "on"|"off", "failedFixes", "fixRounds", "escalateRound": 1 to 1000, "smallChange": { "files": n, "lines": n } } ("gate" is not accepted: a discipline advises, it never blocks; the order of tests is set by `tdd.level`), got null — using the built-in default instead` |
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
