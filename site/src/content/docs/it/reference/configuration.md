---
title: Configurazione
description: "Ogni chiave di .foundry/config.json con tipo, default, valori ammessi e hook che la legge, più il messaggio che foundry doctor stampa per ogni errore."
sidebar:
  order: 2
last_reviewed: "2026-12-08"
---

`.foundry/config.json` è l'unico file di configurazione che Foundry legge. Lo crea [`foundry init`](/foundry/it/reference/cli/#foundry-init).
Ogni chiave è facoltativa: una chiave mancante assume il valore predefinito della tabella qui sotto.

Le tabelle di questa pagina sono generate da `plugins/foundry-core/lib/foundry.mjs` con
`site/scripts/gen-configuration.mjs`. Esegui `node site/scripts/gen-configuration.mjs --check` per verificare
che coincidano ancora con il codice.

:::caution[Claude Code chiede conferma prima di scrivere questo file]
Una scrittura su `.foundry/config.json`, `overrides.json` o `approvals.json` da una sessione di Claude Code
è sempre confermata da una persona, e la regola `foundry-config-write` di `guard-bash` nega un comando di
shell che li scrive. Modifica il file nel tuo editor o in un commit rivisto.
:::

## Chiavi

<!-- gen:keys -->
| Chiave | Tipo | Predefinito | Valori ammessi | Letta da |
|---|---|---|---|---|
| `indexTokenBudget` | `number` | `4000` | a positive number | hook session-start (dimensione dell'indice); `foundry doctor`, `foundry tokens`; `token_report` |
| `handoffSummaryTokenBudget` | `number` | `300` | a positive number | hook subagent-firewall (limite rigido); testo di risposta di `blackboard_write` |
| `enforcement` | `string` | `"gate"` | one of "gate", "warn", "off" | ogni hook bloccante |
| `protectedPaths` | `string[]` | 42 globs, [elenco sotto](#percorsi-protetti-predefiniti) | an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock") | hook guard-write (gate protected-path) |
| `readBeforeWrite` | `boolean` | `true` | true or false | hook guard-write (gate read-before-write) |
| `secretScan` | `boolean` | `true` | true or false | hook guard-write (scansione dei segreti nel testo scritto). Non letta da guard-bash |
| `verifyOnStop` | `boolean` | `true` | true or false | hook stop-verify |
| `memoryRetrieval` | `object` | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | an object; sub-keys `maxFacts` (a positive number), `minScore` (a number >= 0), `promptMinScore` (a number >= 0) | `maxFacts`: hook prompt-context, `memory_search`. `minScore`: solo `memory_search`. `promptMinScore`: solo hook prompt-context |
| `tokenBudgets` | `object` | `{}` | `{ "<wave or workflow>": { "tokens": <positive number>, "mode": "warn", "scope": "wave"|"workflow" } }` | hook session-end (solo avviso) |
| `scale` | `string` | non impostata (si risolve in `solo`) | a scale id such as "solo", "sme" or "enterprise" | hook connector-gate; `foundry doctor`, `foundry profile --scale` |
| `lateral` | `object` | `{"enabled":false}` | an object of the form { "enabled": true } or { "enabled": false } | hook lateral-inject e strike-check |
| `lateralStrike` | `string` | `"off"` | one of "off", "warn", "block" | hook strike-check |
| `connectors` | `object` | non impostata (gate attivo, nessuna classe di strumenti) | an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] } } | hook connector-gate |
| `runtime` | `object` | `{"unsupported":"warn"}` | an object of the form { "unsupported": "warn" } or { "unsupported": "block" } | hook session-start (il messaggio del preflight); hook guard-bash, guard-write e connector-gate (il blocco); `foundry doctor` |
<!-- /gen:keys -->

`handoffSummaryTokenBudget` limita il testo che un subagente può restituire; `indexTokenBudget` limita
l'indice di memoria sempre caricato. Nessuno dei due è un limite di contesto del modello. Vedi
[Contabilità dei token](/foundry/it/reference/token-accounting/).

### `enforcement`

| Valore | Effetto |
|---|---|
| `"gate"` (predefinito) | Ogni hook bloccante agisce: `guard-bash` nega, `guard-write` nega o chiede, `connector-gate` chiede, `subagent-firewall` e `stop-verify` bloccano. |
| `"warn"` | Cambia solo `guard-bash`: una regola che negherebbe il comando chiede invece conferma. Un comando iniettato da una skill durante il caricamento non può chiedere, quindi viene comunque negato. In `guard-write` il rilevamento dei segreti continua a negare e i gate sui percorsi continuano a chiedere. |
| `"off"` | Ogni hook bloccante non esprime alcun parere. `foundry uninstall --apply` lo richiede (vedi la [CLI](/foundry/it/reference/cli/#foundry-uninstall-e-foundry-repair)). |

### `memoryRetrieval`

`maxFacts` limita i risultati dello strumento `memory_search` (quando la chiamata non passa `limit`) e, come
`min(5, maxFacts)`, i fatti che l'hook `UserPromptSubmit` inietta. `minScore` filtra i risultati di `memory_search`.
`promptMinScore` è il punteggio che un fatto deve raggiungere perché l'hook lo inietti.

:::note[Due soglie, due chiavi]
`minScore` (predefinito `1`) appartiene allo strumento `memory_search` e `promptMinScore`
(predefinito `3`) a `hooks/prompt-context.mjs`: lo strumento risponde a una domanda posta dal
modello, l'hook aggiunge contesto a ogni prompt, quindi richiede una corrispondenza più forte.
L'hook non legge `minScore`. `foundry profile` scrive in `config.json` la configurazione effettiva,
quindi la maggior parte dei file contiene `"minScore": 1` senza che nessuno l'abbia scelto; un hook
che la leggesse richiamerebbe a `1` invece che a `3`. Abbassa `promptMinScore` per far richiamare
all'hook corrispondenze più deboli (`0` inietta qualunque fatto che condivida una parola con il
prompt), alzala per renderlo più silenzioso. Un valore che `foundry doctor` rifiuta (un numero
negativo, una stringa) lascia il valore predefinito.
:::

### `tokenBudgets`

Ogni voce nomina una wave o un workflow e dà un tetto di token. L'hook `SessionEnd` confronta l'uso misurato
(da [`foundry usage ingest`](/foundry/it/reference/token-accounting/#ingestione)) con il tetto e scrive un campo
`budgetWarnings` sul proprio evento di telemetria. Un budget non ferma mai una wave: `"mode": "stop"` viene
rifiutato perché nessun hook è verificato nel fermare una wave in corso.

```json
{ "tokenBudgets": { "audit-2026-12": { "tokens": 400000, "mode": "warn", "scope": "wave" } } }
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

`scale` non ha un valore predefinito: una scala non impostata è segnalata da `foundry doctor` come nota e si
risolve in `solo`. Un id che nessuna scala definisce si risolve nella scala più rigida, mai nel predefinito.
Impostala con `foundry profile <id> --scale solo|sme|enterprise`, che abilita anche i plugin elencati da quella scala.

## Chiavi di proprietà dei plugin

Un plugin che legge le proprie impostazioni da `.foundry/config.json` le dichiara in
`data/config-keys.json` nella propria radice: una chiave di primo livello (il suo namespace) e, per
ogni chiave al suo interno, un tipo tra `boolean`, `string`, `number`, `object`, `array`.
`foundry doctor` carica le dichiarazioni dei plugin abilitati e controlla quelle chiavi insieme a
quelle del kernel. Il kernel si limita a segnalare: il valore resta nel file così com'è, perché è
l'hook del plugin a leggerlo. Una dichiarazione non può appropriarsi di una chiave del kernel né di
un namespace già dichiarato da un altro plugin; in quel caso doctor fallisce con `every enabled
plugin declares its config keys correctly`. Una chiave che nessun plugin abilitato dichiara è
un'impostazione sconosciuta, e lo è anche una chiave dichiarata il cui plugin è disabilitato.

<!-- gen:pluginKeys -->
| Chiave | Tipo | Dichiarata da | Letta da | Messaggio per un tipo sbagliato (valore di prova: `null`) |
|---|---|---|---|---|
| `business.actionLedger` | `boolean` | `foundry-business` | `hooks/action-ledger.mjs` | `config.json: "business.actionLedger" must be true or false, got null — declared by foundry-business` |
| `business.actionClasses` | `object` | `foundry-business` | `hooks/action-ledger.mjs` | `config.json: "business.actionClasses" must be an object, got null — declared by foundry-business` |
| `business.authorisation` | `string or object` | `foundry-business` | `hooks/action-ledger.mjs` | `config.json: "business.authorisation" must be a string or an object, got null — declared by foundry-business` |
| `business.fleetLint` | `object` | `foundry-business` | `scripts/fleet-lint.mjs` | `config.json: "business.fleetLint" must be an object, got null — declared by foundry-business` |
| `growth.claimGuard` | `boolean` | `foundry-growth` | `hooks/guard-claims.mjs` | `config.json: "growth.claimGuard" must be true or false, got null — declared by foundry-growth` |
<!-- /gen:pluginKeys -->

## Percorsi protetti predefiniti

`protectedPaths` sostituisce questo elenco quando lo imposti, quindi copia le voci da mantenere. I quattro file
di configurazione in `.foundry/` richiedono conferma a prescindere dall'elenco. I glob supportano `*` (dentro un segmento),
`**` (attraverso i segmenti) e `?`. Non c'è espansione delle graffe: scrivi un glob per riga. Su macOS e
Windows il confronto ignora le maiuscole.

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

## Cosa scrive `foundry init`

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

`.foundry/config.json` è il livello del team. Altri tre file possono impostare le stesse chiavi:

| Livello | File | Tracciato | Chi lo scrive |
|---|---|---|---|
| gestito | macOS `/Library/Application Support/Foundry/managed-config.json`; Linux e WSL `/etc/foundry/managed-config.json`; Windows `C:\Program Files\Foundry\managed-config.json` | n/a | un amministratore |
| locale | `.foundry/config.local.json` | mai (`foundry init` lo aggiunge a `.gitignore`) | tu, per questo progetto |
| team | `.foundry/config.json` | sì | il team, in un commit rivisto |
| globale | `~/.config/foundry/config.json` (`$XDG_CONFIG_HOME/foundry/config.json` quando la variabile contiene un percorso assoluto); su Windows `%APPDATA%\foundry\config.json` | no | tu, per ogni progetto |

**Precedenza.** Per ogni chiave, fino a una sottochiave come `connectors.gate` o `memoryRetrieval.maxFacts`, il valore in vigore è quello del livello più vicino che la imposta: locale, altrimenti team, altrimenti globale, altrimenti il valore predefinito. Una lista viene presa intera da quel livello, esattamente come una lista del team sostituisce quella predefinita. Il livello globale sta sotto quello del team, quindi un valore globale vale solo per una chiave che nessun file del team imposta. Una chiave impostata dal file gestito ha quel valore, qualunque cosa dicano gli altri livelli o i blocchi.

**Una chiave che il team non blocca è libera.** Un livello personale può allentarla, `enforcement: "off"` compreso: il file locale spegne i gate in un progetto, e un file globale li spegne in ogni progetto il cui file del team non imposta `enforcement`. Ciò che è allentato viene detto a ogni esecuzione di `foundry doctor` e di `foundry config show`, e all'avvio di ogni sessione, con il file e il valore. Un file personale che cambia durante una sessione può irrigidire un gate subito, ma lo allenta solo dal prossimo avvio di sessione ([la registrazione della sessione](/foundry/it/concepts/gates/#i-file-dei-livelli-di-configurazione-sono-sempre-sotto-gate)). Le scritture sui file di configurazione restano sotto gate con l'`off` di qualunque livello.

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
- `{ "min": VALORE }` vale per `enforcement`, `lateralStrike`, `runtime.unsupported`, `handoffSummaryTokenBudget` e `scale`: un livello personale può scendere fino a `VALORE` e non oltre.
- Un blocco nomina una chiave con qualunque combinazione di maiuscole (`Enforcement` blocca `enforcement`, e viene segnalato), e uno spazio dei nomi copre ogni chiave sotto di esso (`connectors` blocca tutte le `connectors.*`). Un blocco su `connectors.gate` tiene anche `connectors.toolClasses.read` e `connectors.toolClasses.local`, le liste che esentano uno strumento da quel gate.
- Un blocco che Foundry non sa leggere (un valore sconosciuto, un `min` su una chiave senza ordine) viene segnalato e vale come `"locked"`. Un blocco su un nome che non è un'impostazione viene segnalato e non blocca nulla. Un `locks` che non è un oggetto, e un file del team che non si riesce a leggere, tengono ogni chiave di gate alla posizione del team. `locks` in un livello personale non blocca nulla e viene segnalato.

**Il file locale.** Con più directory `.foundry/` che governano, viene letto un solo file locale: quello della directory più esterna. Un file locale più in basso potrebbe essere arrivato con un clone o un archivio. Un file locale che è un link simbolico non viene letto. Nemmeno un file locale tracciato da git viene letto: nell'indice o nell'ultimo commit, con qualunque nome che il file system possa prendere per lo stesso (altre maiuscole, una lettera che somiglia, un altro modo di comporre un accento), come stesso file sotto un altro nome, o dentro un submodule che è la cartella `.foundry`. Un file il cui nome su disco non è esattamente `config.local.json` non viene letto, tracciato o no, e l'avvio della sessione lo dice. `foundry doctor` fallisce nominandolo. Leggilo prima di agire, perché i suoi valori sono arrivati con il repository; poi smetti di tracciarlo (`git rm --cached .foundry/config.local.json` e un commit) o cancellalo. Git viene interrogato solo quando il file esiste. Quando git non sa rispondere dentro un repository, o `.foundry` è un link simbolico, il file non viene letto.

**Ciò che non si può leggere tiene il lato severo.** Un file gestito che non si riesce a leggere, o che nomina un'impostazione che Foundry non conosce, tiene ogni chiave di gate al valore più severo, tranne `lateral.enabled` e `lateralStrike`, che accendono un modo di lavorare; un valore gestito del tipo sbagliato tiene quell'impostazione al valore più severo. Un file globale che `XDG_CONFIG_HOME` o `APPDATA` metterebbero dentro il progetto non viene letto; al suo posto si legge la posizione predefinita. Ognuno di questi casi è un fallimento in `foundry doctor` e in `foundry config show`.

**Chiavi dei plugin.** I plugin leggono le loro chiavi (come `growth.claimGuard` o `business.actionLedger`) solo dal file del team, quindi `foundry config show` segnala come rifiutato un valore personale o gestito per una di esse. `overrides.json` e `approvals.json` non hanno una variante personale.

**Chi legge cosa.** I gate, gli altri hook del kernel, il server MCP e la CLI leggono i livelli. `foundry profile` e `foundry uninstall` leggono e scrivono solo il file del team, quindi un valore personale non viene mai copiato nel file tracciato, e nessun comando scrive un livello personale. Gli hook di `foundry-growth` e `foundry-business` prendono `enforcement` dagli stessi livelli, tramite il `foundry-core` installato accanto a loro, e le proprie chiavi dal file del team; quando `foundry-core` non si può caricare, entrambi vengono dal file del team.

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

Una riga per chiave. **loosened**: una chiave che accende una protezione è meno severa della posizione del team perché l'ha impostata un livello personale; permesso per una chiave non bloccata, sempre stampato. **refused**: un valore personale che non viene applicato (sotto un blocco, del tipo sbagliato, una chiave sconosciuta, scavalcato dal file gestito). **shadowed**: un valore che perde per precedenza e non richiede alcuna azione. `--json` stampa lo stesso contenuto con `"format": 1`.

| Codice di uscita | Significato |
|---|---|
| 0 | ogni file dei livelli che esiste è stato letto e nessun valore personale è stato rifiutato |
| 1 | un valore è stato rifiutato, un blocco è sbagliato, un file locale tracciato viene ignorato, qualcosa ha fatto tenere a Foundry il lato severo (una riga `held:`), oppure `--strict` e almeno una chiave è allentata |
| 2 | un file dei livelli esiste e non si è potuto leggere (JSON non valido, non un oggetto, un file locale che è un link, git non ha saputo dire se il file locale è tracciato); 2 prevale su 1 |

`foundry doctor` stampa una nota per ogni chiave allentata, fallisce per ogni valore rifiutato, blocco sbagliato, file locale tracciato e motivo per tenere il lato severo, e segnala un livello illeggibile come could-not-measure. Entrambi rispondono per una sessione che parte adesso: in una sessione già aperta, un valore personale comparso dopo il suo avvio viene trattenuto, e i motivi dei dinieghi di quella sessione lo dicono.

## Quando si applicano più directory `.foundry/`

Un gate non legge un solo file di configurazione. Legge ogni `.foundry/` dalla directory di lavoro fino alla
directory più esterna che contiene un `.git` (senza alcun `.git` sopra, solo il `.foundry/` più vicino). L'unione
non indebolisce mai un gate:

| Impostazione | Valore unito |
|---|---|
| `enforcement` | il voto più rigido (`gate` su `warn` su `off`); un `.foundry/` senza `config.json` vota `gate` |
| `secretScan`, `readBeforeWrite`, `connectors.gate` | attiva a meno che ogni configurazione la spenga |
| `protectedPaths` | l'unione di tutti gli elenchi |
| `connectors.toolClasses.outward` e `.irreversible` | l'unione |
| `connectors.toolClasses.read` e `.local` | solo i pattern che ogni configurazione elenca |
| `scale` | il valore, se tutte le configurazioni concordano; altrimenti un id che nessuna scala definisce, che si risolve nella più rigida |
| override e approvazioni | una voce conta solo se ogni `.foundry/` che governa la ha attiva |

Un `.foundry/` piantato in una sottodirectory non può quindi allentare il progetto sopra di essa.

## Errori che `foundry doctor` segnala

Un valore del tipo sbagliato viene rifiutato e si usa il predefinito, così un errore di battitura non disarma
mai un gate. `foundry doctor` stampa il controllo `every setting in config.json has the right type` e, sotto,
un messaggio per ogni errore. Il valore di prova è quello che il generatore ha scritto per ottenere il messaggio.

<!-- gen:messages -->
| Situazione | Messaggio esatto |
|---|---|
| `.foundry/config.json` non esiste | `config.json missing — running on built-in defaults; run `foundry init`` |
| il file non è JSON valido | `config.json is not valid JSON — every setting in it is being ignored` |
| il file contiene un valore JSON che non è un oggetto | `config.json must contain a JSON object, not array — every setting in it is being ignored` |
| una chiave che Foundry non legge | `config.json: unknown setting "protectedPath" — Foundry reads none of it` |
| `indexTokenBudget` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "indexTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `handoffSummaryTokenBudget` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "handoffSummaryTokenBudget" must be a positive number, got null — using the built-in default instead` |
| `enforcement` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "enforcement" must be one of "gate", "warn", "off", got null — using the built-in default instead` |
| `protectedPaths` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "protectedPaths" must be an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock"), got null — using the built-in default instead` |
| `readBeforeWrite` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "readBeforeWrite" must be true or false, got null — using the built-in default instead` |
| `secretScan` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "secretScan" must be true or false, got null — using the built-in default instead` |
| `verifyOnStop` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "verifyOnStop" must be true or false, got null — using the built-in default instead` |
| `memoryRetrieval` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "memoryRetrieval" must be an object, got null — using the built-in default instead` |
| `scale` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "scale" must be a scale id such as "solo", "sme" or "enterprise", got null — using the built-in default instead` |
| `lateral` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "lateral" must be an object of the form { "enabled": true } or { "enabled": false }, got null — using the built-in default instead` |
| `lateralStrike` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "lateralStrike" must be one of "off", "warn", "block", got null — using the built-in default instead` |
| `connectors` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "connectors" must be an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] } }, got null — using the built-in default instead` |
| `runtime` ha il tipo sbagliato (valore di prova: `null`) | `config.json: "runtime" must be an object of the form { "unsupported": "warn" } or { "unsupported": "block" }, got null — using the built-in default instead` |
| una chiave sconosciuta sotto `memoryRetrieval` | `config.json: unknown setting "memoryRetrieval.maxFact" — Foundry reads none of it` |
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
