---
title: Variabili d'ambiente
description: Ogni variabile d'ambiente che il codice di Emberdoor legge, chi la imposta e quali puoi usare tu.
sidebar:
  order: 3
last_reviewed: "2026-12-08"
---

Emberdoor legge poche variabili d'ambiente. Gli elenchi qui sotto sono derivati dal codice da
`site/scripts/gen-environment.mjs`: il generatore fallisce quando il codice legge una variabile che questa
pagina non descrive, quindi una nuova variabile non può uscire senza documentazione.

Nomi come `EMBERDOOR_CLI`, `EMBERDOOR_HOOK`, `EMBERDOOR_PLUGIN_KEY`, `EMBERDOOR_TOOLS` e `EMBERDOOR_CHECK_CRASH`
compaiono nel sorgente ma sono costanti dentro il codice, non variabili d'ambiente. Nemmeno `CLAUDECODE` viene
letta: la regola `emberdoor-config-write` di `guard-bash` nega un comando che la azzera accanto a una chiamata
`emberdoor profile` o `emberdoor uninstall`, e nulla dipende dal fatto che sia impostata.

## Variabili che puoi impostare

<!-- gen:user -->
| Variabile | Chi la imposta | Dove viene letta | Cosa fa |
|---|---|---|---|
| `EMBERDOOR_PROJECT_DIR` | tu | `scripts/quickstart-timing.mjs` | Fissa la radice del progetto: la CLI e il server MCP usano entrambi il valore così com'è, senza risalita (un solo resolver, `resolveProjectRoot()` in `lib/emberdoor.mjs`). La legge anche `quickstart-timing.mjs`. Gli hook non la leggono. Il file `.mcp.json` del plugin non la imposta: passa al server `CLAUDE_PROJECT_DIR`, quindi imposta questa variabile solo per indicare una directory esatta. |
| `EMBERDOOR_PROFILES_DIR` | tu | `plugins/emberdoor-core/bin/emberdoor.mjs`<br>`plugins/emberdoor-core/hooks/connector-gate.mjs`<br>`plugins/emberdoor-core/hooks/session-start.mjs`<br>`plugins/emberdoor-core/lib/profiles-dir.mjs` | Fissa la directory con i file JSON dei profili e `scales.json`, ma solo in un progetto senza una `.emberdoor/` che lo governa. Una sola regola (`lib/profiles-dir.mjs`) per `emberdoor profile`, `emberdoor doctor`, `emberdoor models audit` e gli hook: in un progetto inizializzato la variabile e la cartella `./profiles/` del progetto vengono ignorate e si usano i profili distribuiti con l'installazione. `emberdoor profile` lo dice su stderr. Gli hook `SessionStart` e `connector-gate` girano solo in un progetto inizializzato, quindi non la leggono mai. La regola `emberdoor-config-write` di `guard-bash` nega un comando `emberdoor profile` o `emberdoor uninstall` che la imposta. |
| `CARGO_HOME` | tu | `plugins/emberdoor-dev/scripts/rust/check.mjs` | La cartella di Cargo. Il pacchetto Rust di `emberdoor stacks check` legge lì `config.toml`, per vedere se un'impostazione nasconde gli avvisi di Clippy. Se manca: `.cargo` nella tua cartella personale. |
| `EMBERDOOR_WAVE` | tu | `plugins/emberdoor-pmo/skills/run-sprint/SKILL.md` | Letta solo da un comando nella skill `run-sprint` (`process.env.EMBERDOOR_WAVE || 'current'`) per nominare la directory della wave. Nessun codice di hook o CLI la legge. |
<!-- /gen:user -->

Esempio, per eseguire la CLI su un progetto diverso dalla directory corrente:

```bash
EMBERDOOR_PROJECT_DIR=/path/to/project node plugins/emberdoor-core/bin/emberdoor.mjs doctor
```

## Variabili impostate da Claude Code

Non le imposti tu per Emberdoor. Claude Code le fornisce a hook, server MCP e skill.

<!-- gen:runtime -->
| Variabile | Chi la imposta | Dove viene letta | Cosa fa |
|---|---|---|---|
| `CLAUDE_PROJECT_DIR` | Claude Code | `plugins/emberdoor-business/hooks/action-ledger.mjs`<br>`plugins/emberdoor-core/.mcp.json`<br>`plugins/emberdoor-core/hooks/connector-gate.mjs`<br>`plugins/emberdoor-core/hooks/permission-outcome.mjs`<br>`plugins/emberdoor-core/hooks/session-start.mjs`<br>`plugins/emberdoor-core/lib/emberdoor.mjs`<br>`plugins/emberdoor-core/lib/hooks-off.mjs`<br>`plugins/emberdoor-core/lib/test-authorization/governing.mjs`<br>`plugins/emberdoor-economics/skills/ai-spend-report/scripts/aggregate-events.mjs`<br>`plugins/emberdoor-growth/hooks/guard-claims.mjs`<br>`plugins/emberdoor-office/hooks/pane.mjs`<br>`plugins/emberdoor-office/hooks/record.mjs` | Impostata da Claude Code a ogni sessione. È da dove CLI, hook e server MCP iniziano a risalire fino al più vicino `.emberdoor/` o `.git/` quando non è data una directory esplicita; il fallback è la directory di lavoro. Il file `.mcp.json` del plugin la passa al server MCP. `scripts/install.mjs` la imposta per la CLI `emberdoor` che avvia. |
| `AI_AGENT` | Claude Code | `plugins/emberdoor-core/lib/runtime-version.mjs` | Impostata da Claude Code per gli hook e gli strumenti che avvia, nella forma `claude-code_2-1-339_harness` (misurato in un hook sulla 2.1.339; uno strumento riceve il suffisso `_agent`, riletto sulla 2.1.352; la variabile non è nella documentazione di Claude Code). Il preflight di compatibilità legge da qui la versione in esecuzione; quando manca o ha un'altra forma, Emberdoor interroga `claude --version`. `scripts/quickstart-timing.mjs` la imposta per il passo `emberdoor doctor`, perché un runner di CI non ha Claude Code. |
| `CLAUDE_PLUGIN_ROOT` | Claude Code | `plugins/emberdoor-business/hooks/hooks.json`<br>`plugins/emberdoor-core/.mcp.json`<br>`plugins/emberdoor-core/hooks/hooks.json`<br>`plugins/emberdoor-core/lib/integrity.mjs`<br>`plugins/emberdoor-core/lib/migrate.mjs`<br>`plugins/emberdoor-core/lib/own-entries.mjs`<br>`plugins/emberdoor-growth/hooks/hooks.json`<br>`plugins/emberdoor-office/hooks/hooks.json`<br>`scripts/install.mjs`<br>`scripts/lib/record-only.mjs`<br>`scripts/lib/self-contained.mjs`<br>`scripts/validate-assets.mjs` | Percorso assoluto del plugin installato. Claude Code espande `${CLAUDE_PLUGIN_ROOT}` in `hooks.json` e `.mcp.json`; l'installer e `emberdoor doctor` (sonda MCP) lo espandono allo stesso modo quando eseguono loro quelle voci. |
| `CLAUDE_PLUGIN_DATA` | Claude Code | `plugins/emberdoor-office/hooks/pane.mjs`<br>`plugins/emberdoor-office/hooks/record.mjs`<br>`plugins/emberdoor-office/lib/cli.mjs`<br>`plugins/emberdoor-office/scripts/office-record.mjs`<br>`plugins/emberdoor-office/scripts/office.mjs`<br>`scripts/install.mjs`<br>`scripts/validate-assets.mjs` | Directory dati per plugin che Claude Code fornisce ai plugin installati. In un'installazione locale `scripts/install.mjs` la risolve in `.emberdoor/plugin-data/<plugin>`. |
| `CLAUDE_CONFIG_DIR` | Claude Code | `plugins/emberdoor-core/lib/connectors.mjs`<br>`plugins/emberdoor-core/lib/corrections-key.mjs`<br>`plugins/emberdoor-core/lib/hooks-off.mjs`<br>`plugins/emberdoor-core/lib/renamed-rules.mjs`<br>`plugins/emberdoor-core/lib/task-team.mjs`<br>`plugins/emberdoor-office/lib/cli.mjs`<br>`plugins/emberdoor-office/lib/still-on.mjs` | Impostazione di Claude Code che sposta la tua cartella di impostazioni personali. Il gate dei connettori, l'hook `SessionStart` e `emberdoor migrate` leggono da lì il tuo `settings.json`, o da `~/.claude` se non è impostata, per trovare le regole di permesso scritte con un nome precedente del plugin. `emberdoor profile` e `scripts/install.mjs` vi trovano, in `plugins/`, il nome con cui è registrato il marketplace. Gli hook vi scrivono solo nella cartella `emberdoor/`: `corrections.key`, che l'apprendimento dalle correzioni usa per riconoscere le sessioni viste da questo computer, e un `.gitignore` accanto. `emberdoor migrate --apply`, quando lo lanci, cambia anche il tuo `settings.json` e può tenerne il contenuto precedente in `before-migrate/`. Usa un percorso completo: uno relativo indica una cartella diversa a seconda di dove parte il comando, quindi la chiave resta in `~/.claude`, `migrate` non vi scrive nulla, e le tue regole di divieto e di conferma vengono cercate in ogni cartella che può indicare. `emberdoor doctor` legge inoltre i nomi dei server, e nient'altro, dal `.claude.json` che vi si trova, o in quello della tua cartella utente. La proposta del team di un'attività non legge le impostazioni da lì: se indica una cartella diversa da `~/.claude`, quali plugin sono attivi vale come non noto e il team non è pronto. |
| `CLAUDE_CODE_PLUGIN_CACHE_DIR` | Claude Code | `plugins/emberdoor-core/lib/marketplace.mjs`<br>`plugins/emberdoor-office/lib/cli.mjs` | Impostazione di Claude Code che sposta la sua cartella dei plugin, `~/.claude/plugins` se non è impostata. `emberdoor profile` e `scripts/install.mjs` vi leggono, senza mai scriverci, il nome con cui è registrato il marketplace. |
| `XDG_CONFIG_HOME` | Claude Code | `plugins/emberdoor-graph/lib/scope.mjs` | La cartella base delle impostazioni personali su Linux e altri sistemi. Il grafo del codice vi legge `git/ignore`, o sotto `~/.config` se non è impostata, per lasciare fuori dal grafo i file che il tuo Git ignora. |
| `HOME` | Claude Code | `plugins/emberdoor-core/lib/shell-writes.mjs` | La cartella che bash considera la tua cartella personale, anche su Windows. Il gate sui comandi di shell la legge per sapere dove portano `cd` da solo, `~` e `$HOME` in un comando di bash. |
| `CLAUDE_SKILL_DIR` | Claude Code | `scripts/lib/self-contained.mjs`<br>`scripts/validate-assets.mjs` | Macro `${CLAUDE_SKILL_DIR}` nella prosa delle skill. `scripts/validate-assets.mjs` verifica che il file indicato esista. Nessun codice Emberdoor la legge come variabile. |
| `CLAUDE_CODE_SUBAGENT_MODEL` | Claude Code | `plugins/emberdoor-core/lib/models.mjs` | Impostazione di Claude Code che `emberdoor models audit` e l'hook `SessionStart` leggono dall'ambiente del processo e dal blocco `env` dei file di impostazioni, per segnalare un override di modello a livello di sessione. Emberdoor non la imposta. |
| `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` | Claude Code | `plugins/emberdoor-core/lib/models.mjs` | Stessi lettori di `CLAUDE_CODE_SUBAGENT_MODEL`. Se impostata insieme a un modello, ogni subagente usa quel modello e il campo `model:` per agente viene ignorato; l'audit stampa una nota in merito. |
| `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS` | Claude Code | `scripts/validate-assets.mjs` | Impostazione di Claude Code per il budget condiviso di `SessionEnd` (1,5 s se non impostata). La cita solo `scripts/validate-assets.mjs`, in un avviso quando un plugin dichiara un timeout `SessionEnd` più lungo. |
<!-- /gen:runtime -->

## Variabili che l’app desktop imposta

<!-- gen:app -->
| Variabile | Chi la imposta | Dove viene letta | Cosa fa |
|---|---|---|---|
| `EMBERDOOR_TASK_ORDER` | l'app desktop | `plugins/emberdoor-core/lib/task-order.mjs` | L'attività, l'esecuzione e la cartella di un'esecuzione avviata dall'app desktop: un oggetto JSON su una riga. Con questa variabile `blackboard_write` conserva ogni `handoff.v3` con la sua attività, e ciò che i gate negano vi resta registrato. Se manca, è vuota o è rimasta come la scrive `.mcp.json`, non c'è un ordine e nulla cambia. Non impostarla da te. Un hook eredita l'ambiente di Claude Code. Il file `.mcp.json` del plugin nomina la variabile per il server, in una forma descritta dalla documentazione di Claude Code; che il valore vi arrivi non è ancora stato provato. |
<!-- /gen:app -->

## Strumenti del repository

Usate dagli script di un checkout di Emberdoor e dalla CI. Non influiscono su un plugin installato.

<!-- gen:internal -->
| Variabile | Chi la imposta | Dove viene letta | Cosa fa |
|---|---|---|---|
| `EMBERDOOR_TODAY` | CI e script del repository | `plugins/emberdoor-core/lib/eol-cli.mjs`<br>`plugins/emberdoor-dev/scripts/go/check.mjs`<br>`plugins/emberdoor-dev/scripts/react-next/check.mjs` | La data che i controlli dei pack `go` e `react-next` confrontano con la scadenza delle loro tabelle datate; se non impostata, è oggi. La impostano le prove. Una data nel passato fa sembrare attuale una tabella scaduta. |
| `EMBERDOOR_LIB_URL` | CI e script del repository | `scripts/quickstart-timing.mjs` | `scripts/quickstart-timing.mjs` passa l'URL del file `lib/emberdoor.mjs` al proprio processo figlio. Strumento del repository; non per gli utenti. |
| `GITHUB_STEP_SUMMARY` | CI e script del repository | `scripts/quickstart-timing.mjs` | File di GitHub Actions a cui `scripts/quickstart-timing.mjs` aggiunge la propria tabella, se impostato. |
| `GITHUB_ACTIONS` | CI e script del repository | `scripts/check-sarif-schema.mjs`<br>`scripts/refresh-lifecycle.mjs` | Impostata da GitHub Actions. `scripts/refresh-lifecycle.mjs` registra `verifiedOn` solo quando vale `true`, salva l'indirizzo dell'esecuzione (da `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` e `GITHUB_RUN_ID`) e stampa gli errori come annotazioni. |
| `GITHUB_EVENT_PATH` | CI e script del repository | `scripts/mac-runner-hook.mjs` | Impostata dal runner di GitHub Actions. `scripts/mac-runner-hook.mjs`, l'hook di avvio job del runner dei maintainer, legge da lì il contenuto dell'evento per confrontare il commit e il repository di origine di una pull request con quelli attesi. |
| `PATH` | CI e script del repository | `scripts/trials/integration-guides.mjs` | Il percorso di ricerca del sistema operativo. `scripts/trials/integration-guides.mjs` lo passa ai comandi delle guide di integrazione, che esegue in una cartella home temporanea. |
| `RUNNER_OS` | CI e script del repository | `scripts/quickstart-timing.mjs` | Nome del runner di GitHub Actions usato da `scripts/quickstart-timing.mjs` per etichettare la tabella; ripiega su `os.type()`. |
<!-- /gen:internal -->

## Ordine di risoluzione della radice

| Lettore | Ordine |
|---|---|
| CLI `emberdoor` | `EMBERDOOR_PROJECT_DIR` così com'è; altrimenti risale da `CLAUDE_PROJECT_DIR`, poi dalla directory di lavoro, fino alla prima directory con `.emberdoor/` o `.git/` |
| Server MCP | risale da `EMBERDOOR_PROJECT_DIR`, poi `CLAUDE_PROJECT_DIR`, poi dalla directory di lavoro |
| Hook | il `cwd` del payload dell'hook; `CLAUDE_PROJECT_DIR` o la directory di lavoro del processo se il payload non ne ha |
