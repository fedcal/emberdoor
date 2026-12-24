---
title: Profili
description: Che cosa seleziona ciascuno dei cinque profili, che cosa cambia davvero su disco applicarne uno e come scriverne uno tuo.
sidebar:
  order: 3
last_reviewed: "2026-12-24"
---

Un profilo risponde a una sola domanda: per questo tipo di progetto, quali plugin, quali regole di
permesso e quale livello di enforcement? È un singolo file JSON, applicato con un comando.

```bash
emberdoor profile              # elenca
emberdoor profile oss-library  # applica
```

## I cinque profili

`angular-spring-enterprise`, `full`, `oss-library`, `pa-italia` e `startup-mvp`. Insieme di plugin,
livello di `enforcement`, `indexTokenBudget`, percorsi protetti e regole di permesso sono nel
[riferimento dei profili](/it/reference/profiles/), generato da `profiles/*.json` a ogni
build del sito, quindi non può discordare dai file. Scegli in base a ciò che non deve cambiare in
silenzio:

- `angular-spring-enterprise`: CI, migrazioni del database e configurazione di produzione.
- `oss-library`: `LICENSE` e `NOTICE`, perché modificarli ha conseguenze legali a valle.
- `pa-italia`: una traccia di audit; dichiarazioni di accessibilità e ADR sono protette.
- `startup-mvp`: velocità, chiedendo `enforcement: "warn"`; segreti trapelati e storia distrutta fermano comunque.
- `full`: ogni plugin stabile e `emberdoor-workflow`, per esplorare Emberdoor; gli altri in incubazione si abilitano uno alla volta. Un profilo più stretto rende l'instradamento più economico.

I `protectedPaths` non negano una scrittura: la passano a te per conferma. La lista predefinita
integrata ha circa 40 glob: workflow, lockfile, `db/migrations/**`, i file
`.emberdoor/{config,overrides,approvals}.json` di Emberdoor e le configurazioni di lint, formatter e
soglie di copertura (`DEFAULT_PROTECTED_PATHS`, `lib/emberdoor.mjs`).

:::note[Che cosa addolcisce davvero warn]
`warn` addolcisce le regole Bash da un diniego a una richiesta di conferma, e nient'altro. Con
`warn`, `startup-mvp` continua a negare in modo netto le scritture di segreti, continua a far
risalire i percorsi protetti, continua a verificare le dichiarazioni di completamento e continua a
imporre il context firewall dei subagenti — questi ultimi due sono governati da `verifyOnStop` e
`handoffSummaryTokenBudget`, non dal livello di enforcement. La matrice esatta è in
[Gate](/it/concepts/gates/).
:::

## Scala: solo, PMI, enterprise

I cinque profili qui sopra rispondono a *che tipo di progetto*. Un secondo asse, indipendente,
risponde a *quanto è grande l'organizzazione che c'è dietro*. Si sceglie con `--scale`:

```bash
emberdoor profile startup-mvp --scale solo
emberdoor profile angular-spring-enterprise --scale enterprise
```

La scala è salvata come `scale` in `.emberdoor/config.json`. La matrice è un dato, non codice:
`profiles/scales.json`, resa nel [riferimento dei profili](/it/reference/profiles/#scale).
L'asse della scala non è un profilo di contesto, quindi `emberdoor profile` non lo elenca e non lo
applica mai. Id ammessi: `solo`, `sme`, `enterprise`.

Che cosa fa oggi una scala, e che cosa non fa:

- **Scrive `scale` e nient'altro** in `config.json`. Non cambia mai `enforcement`, `verifyOnStop` né
  l'impostazione propria di un altro gate. `startup-mvp --scale enterprise` mantiene
  `enforcement: "warn"`.
- **`sme` ed `enterprise` abilitano anche `emberdoor-business`**, perché è quel plugin a scrivere il
  registro delle azioni che queste scale rendono obbligatorio. `emberdoor doctor` fallisce quando una
  di queste scale è impostata e il registro è spento (`business.actionLedger: false`,
  `enforcement: "off"` o il plugin disabilitato).
- **La regola dei quattro occhi vale per le chiamate dei connettori MCP.** Con `enterprise` il
  [gate dei connettori](/it/reference/gates/connector/) nega una chiamata `outward` o
  `irreversible` se nessuna approvazione registra un approvatore diverso da chi l'ha preparata. La
  registrazione è un'attestazione nel file delle approvazioni sotto `.emberdoor/`: l'hook non riceve
  l'identità dell'utente, quindi non può provare chi l'abbia scritta.
- Le altre sei dimensioni sono risolte dalla chiave e mostrate da `emberdoor doctor`. Le verticali
  nominate nell'ultima colonna le leggeranno quando usciranno.
- **Una scala non impostata** vale `solo`, cioè ciò che Emberdoor faceva prima che le scale esistessero,
  e `doctor` lo dice in una `note`. **Una scala sconosciuta** (un refuso) è trattata come
  `enterprise`, la più severa, e `doctor` fallisce finché non viene corretta.
- `scales.json` può contenere, per ogni scala, un blocco `models` che sostituisce modello ed effort di
  una classe di lavoro. Nessuno viene distribuito. Nessuna voce può toccare la classe di verifica
  avversariale: se succede, `emberdoor models audit` esce con `1` e `doctor` fallisce. Vedi
  [Modelli e routing](/it/reference/models/).

## Che cosa cambia davvero applicare un profilo

`emberdoor profile <id>` tocca esattamente due file.

**`.claude/settings.json`** — unito, mai sostituito:

- `extraKnownMarketplaces.emberdoor` viene impostato alla sorgente GitHub `fedcal/emberdoor`, a meno che
  il progetto abbia già una voce con quel nome.
- `enabledPlugins` acquisisce `<plugin>@emberdoor` per ogni plugin del profilo, come unione insiemistica.
  Un plugin disattivato dal progetto resta disattivato e viene indicato. Uno che hai disattivato tu in
  `.claude/settings.local.json` viene comunque scritto per gli altri, e l'output lo dice. Uno
  disattivato nelle tue impostazioni utente è attivo in questo progetto, perché prevale il file del progetto:
  l'output lo indica, con le righe da aggiungere a `.claude/settings.local.json` se qui lo vuoi spento. Su un
  computer che ha il marketplace registrato con il nome precedente, gli id e il marketplace vengono scritti con entrambi i nomi, così il progetto funziona anche sugli altri computer.
  Dalla 2.1.349 di Claude Code questo abilita un plugin ma non lo installa: vedi
  [Installazione](/it/start/installation/).
- `permissions.ask` e `.deny` acquisiscono le voci del profilo, come unioni insiemistiche.
- `permissions.allow` non viene mai modificato, e `permissions.defaultMode` viene impostato solo
  quando quello del profilo è strettamente più severo di quello già presente. Il resto viene stampato
  perché lo aggiunga tu.

**`.emberdoor/config.json`** — riscritto come la configurazione effettiva corrente fusa con le parti
del `emberdoorConfig` del profilo che rendono più severo o sono neutre, più `scale` quando si passa
`--scale` e non è più bassa. Un `enforcement` più basso (per esempio il `warn` di `startup-mvp`)
viene stampato, mai scritto: un progetto nuovo parte da `gate`. Le chiavi che il profilo non nomina
mantengono il valore attuale, compresa una `scale` già presente. Vedi
[il riferimento della CLI](/it/reference/cli/#emberdoor-profile-nome) per la regola completa.

Poi stampa l'elenco dei plugin e ricorda di riavviare o di eseguire `/reload-plugins`.

### Che cosa un profilo non fa mai a un progetto più rigido

`emberdoor profile` non abbassa mai un gate né allarga i permessi, in nessun progetto. Applicare `startup-mvp`
(`enforcement: "warn"`) a un progetto nuovo ha stampato questo, catturato da un'esecuzione reale (testo in inglese, come stampato):

```text
Applied profile "startup-mvp".
  plugins:  emberdoor-core, emberdoor-dev, emberdoor-economics, emberdoor-research
  settings: .claude/settings.json
  + ask: Bash(git push:*)
  + deny: Read(./.env)
  + deny: Read(./.env.*)
  config:   .emberdoor/config.json (enforcement: gate)
  Not applied: `emberdoor profile` never lowers a gate or widens permissions, in any project,
  whoever runs it:
    - enforcement "gate" kept (the profile asks for "warn")
    - protectedPaths kept ... (the profile's list leaves them out)
    - allow rules not added: Bash(npm:*), Bash(npx:*), Bash(git:*), Read(**), Glob(**), Grep(**), Write(**), Edit(**)
    - defaultMode not set (the profile suggests "acceptEdits")
```

(La riga `protectedPaths kept` nell'output reale elenca circa 40 glob; qui è abbreviata.) Il comando
stampa poi il JSON esatto da incollare tu stesso in `.emberdoor/config.json` e `.claude/settings.json`.
Le colonne `enforcement` e `defaultMode` del [riferimento dei profili](/it/reference/profiles/)
indicano quindi ciò che un profilo chiede, non sempre ciò che scrive. I `protectedPaths` di un profilo
non possono rimuovere un default integrato.

### Che cosa non fa

- Non installa e non scarica plugin. Registra quali plugin vanno abilitati; il marketplace deve
  comunque essere raggiungibile.
- Non rimuove mai nulla. Permessi e plugin abilitati vengono uniti, quindi passare da `full` a
  `startup-mvp` lascia abilitati gli altri nove plugin. Per restringere, modifica <!-- count-exempt -->
  `.claude/settings.json` a mano.
- `emberdoor profile <id>` applica `plugins`, `permissions` e `emberdoorConfig`, poi stampa `notes`,
  `recommendedMcpServers` e `jurisdictionPacks` perché tu vi dia seguito. Quei tre campi sono
  consigli, non automazione: nessun server MCP viene installato e nessun pack giurisdizionale viene
  abilitato al posto tuo.

## Scriverne uno tuo

I profili sono file JSON in una directory `profiles/`. `emberdoor profile` usa la prima di queste che
esiste (`profilesDir()` in `bin/emberdoor.mjs`):

1. `$EMBERDOOR_PROFILES_DIR`, se impostata. Fissa la directory.
2. `profiles/` dentro il plugin.
3. `profiles/` nella radice di un checkout di Emberdoor.
4. `./profiles` nel progetto corrente.

In un progetto che ha già una directory `.emberdoor/` le opzioni 1 e 4 sono ignorate e il comando
stampa `EMBERDOOR_PROFILES_DIR is ignored in an initialised project; using the profiles shipped with
Emberdoor.` In un progetto inizializzato nessun chiamante decide che cosa sia un profilo. Applica un
profilo personalizzato prima di `emberdoor init`, oppure aggiungilo a `profiles/` del plugin o di un
checkout. Se nessuna directory esiste il comando stampa `No profiles directory found next to this
installation.`, esce con `1`, e la correzione è impostare `EMBERDOOR_PROFILES_DIR` o creare
`./profiles/` in un progetto che non ha eseguito `emberdoor init`.

Crea `profiles/data-platform.json`:

```json
{
  "id": "data-platform",
  "name": "Data platform",
  "description": "Batch and streaming pipelines: schema changes are the risk, not the UI.",
  "plugins": ["emberdoor-core", "emberdoor-dev", "emberdoor-quality", "emberdoor-ops"],
  "emberdoorConfig": {
    "enforcement": "gate",
    "indexTokenBudget": 3500,
    "protectedPaths": [
      ".github/workflows/**",
      "**/*.lock",
      "dbt/models/**/schema.yml",
      "airflow/dags/**"
    ]
  },
  "permissions": {
    "allow": ["Bash(dbt:*)", "Bash(python -m pytest:*)", "Read(**)", "Glob(**)", "Grep(**)"],
    "ask": ["Bash(dbt run:*)", "Bash(airflow dags trigger:*)", "Bash(git push:*)"],
    "deny": ["Read(./.env)", "Read(./.env.*)"],
    "defaultMode": "default"
  }
}
```

`id`, `description` e `plugins` sono i tre campi che la CLI richiede: `id` e `description` vengono
stampati da `emberdoor profile` senza argomenti, e su `plugins` il codice itera senza controlli,
quindi un profilo che lo omette solleva un'eccezione invece di fallire in modo pulito.
`emberdoorConfig` e `permissions` sono facoltativi.

Applica e verifica:

```bash
emberdoor profile data-platform
emberdoor doctor
```

Due regole da tenere presenti quando ne progetti uno. Metti un percorso in `protectedPaths` quando
una modifica sbagliata è costosa ma a volte corretta: il gate chiede, non rifiuta. Metti un comando
in `permissions.ask` quando l'azione è irreversibile fuori dal repository: pubblicare, taggare,
fare deploy, applicare infrastruttura.
