---
title: Variabili d'ambiente
description: Ogni variabile d'ambiente che il codice di Foundry legge, chi la imposta e quali puoi usare tu.
sidebar:
  order: 3
last_reviewed: "2026-12-08"
---

Foundry legge poche variabili d'ambiente. Gli elenchi qui sotto sono derivati dal codice da
`site/scripts/gen-environment.mjs`: il generatore fallisce quando il codice legge una variabile che questa
pagina non descrive, quindi una nuova variabile non può uscire senza documentazione.

Nomi come `FOUNDRY_CLI`, `FOUNDRY_HOOK`, `FOUNDRY_PLUGIN_KEY`, `FOUNDRY_TOOLS` e `FOUNDRY_CHECK_CRASH`
compaiono nel sorgente ma sono costanti dentro il codice, non variabili d'ambiente. Nemmeno `CLAUDECODE` viene
letta: la regola `foundry-config-write` di `guard-bash` nega un comando che la azzera accanto a una chiamata
`foundry profile` o `foundry uninstall`, e nulla dipende dal fatto che sia impostata.

## Variabili che puoi impostare

<!-- gen:user -->
| Variabile | Chi la imposta | Dove viene letta | Cosa fa |
|---|---|---|---|
| `FOUNDRY_PROJECT_DIR` | tu | `scripts/quickstart-timing.mjs` | Fissa la radice del progetto: la CLI e il server MCP usano entrambi il valore così com'è, senza risalita (un solo resolver, `resolveProjectRoot()` in `lib/foundry.mjs`). La legge anche `quickstart-timing.mjs`. Gli hook non la leggono. Il file `.mcp.json` del plugin non la imposta: passa al server `CLAUDE_PROJECT_DIR`, quindi imposta questa variabile solo per indicare una directory esatta. |
| `FOUNDRY_PROFILES_DIR` | tu | `plugins/foundry-core/bin/foundry.mjs`<br>`plugins/foundry-core/hooks/connector-gate.mjs`<br>`plugins/foundry-core/hooks/session-start.mjs`<br>`plugins/foundry-core/lib/profiles-dir.mjs`<br>`plugins/foundry-core/lib/switchboard-write.mjs` | Fissa la directory con i file JSON dei profili e `scales.json`, ma solo in un progetto senza una `.foundry/` che lo governa. Una sola regola (`lib/profiles-dir.mjs`) per `foundry profile`, `foundry doctor`, `foundry models audit` e gli hook: in un progetto inizializzato la variabile e la cartella `./profiles/` del progetto vengono ignorate e si usano i profili distribuiti con l'installazione. `foundry profile` lo dice su stderr. Gli hook `SessionStart` e `connector-gate` girano solo in un progetto inizializzato, quindi non la leggono mai. La regola `foundry-config-write` di `guard-bash` nega un comando `foundry profile` o `foundry uninstall` che la imposta. |
| `FOUNDRY_WAVE` | tu | `plugins/foundry-pmo/skills/run-sprint/SKILL.md` | Letta solo da un comando nella skill `run-sprint` (`process.env.FOUNDRY_WAVE || 'current'`) per nominare la directory della wave. Nessun codice di hook o CLI la legge. |
<!-- /gen:user -->

Esempio, per eseguire la CLI su un progetto diverso dalla directory corrente:

```bash
FOUNDRY_PROJECT_DIR=/path/to/project node plugins/foundry-core/bin/foundry.mjs doctor
```

## Variabili impostate da Claude Code

Non le imposti tu per Foundry. Claude Code le fornisce a hook, server MCP e skill.

<!-- gen:runtime -->
| Variabile | Chi la imposta | Dove viene letta | Cosa fa |
|---|---|---|---|
| `CLAUDE_PROJECT_DIR` | Claude Code | `plugins/foundry-business/hooks/action-ledger.mjs`<br>`plugins/foundry-core/.mcp.json`<br>`plugins/foundry-core/hooks/connector-gate.mjs`<br>`plugins/foundry-core/hooks/session-start.mjs`<br>`plugins/foundry-core/lib/foundry.mjs`<br>`plugins/foundry-economics/skills/ai-spend-report/scripts/aggregate-events.mjs`<br>`plugins/foundry-growth/hooks/guard-claims.mjs` | Impostata da Claude Code a ogni sessione. È da dove CLI, hook e server MCP iniziano a risalire fino al più vicino `.foundry/` o `.git/` quando non è data una directory esplicita; il fallback è la directory di lavoro. Il file `.mcp.json` del plugin la passa al server MCP. `scripts/install.mjs` la imposta per la CLI `foundry` che avvia. |
| `AI_AGENT` | Claude Code | `plugins/foundry-core/lib/runtime-version.mjs` | Impostata da Claude Code per gli hook e gli strumenti che avvia, nella forma `claude-code_2-1-339_harness` (misurato in un hook sulla 2.1.339; uno strumento riceve il suffisso `_agent`, riletto sulla 2.1.352; la variabile non è nella documentazione di Claude Code). Il preflight di compatibilità legge da qui la versione in esecuzione; quando manca o ha un'altra forma, Foundry interroga `claude --version`. `scripts/quickstart-timing.mjs` la imposta per il passo `foundry doctor`, perché un runner di CI non ha Claude Code. |
| `CLAUDE_PLUGIN_ROOT` | Claude Code | `plugins/foundry-business/hooks/hooks.json`<br>`plugins/foundry-core/.mcp.json`<br>`plugins/foundry-core/hooks/hooks.json`<br>`plugins/foundry-core/lib/integrity.mjs`<br>`plugins/foundry-core/lib/migrate.mjs`<br>`plugins/foundry-growth/hooks/hooks.json`<br>`scripts/install.mjs`<br>`scripts/validate-assets.mjs` | Percorso assoluto del plugin installato. Claude Code espande `${CLAUDE_PLUGIN_ROOT}` in `hooks.json` e `.mcp.json`; l'installer e `foundry doctor` (sonda MCP) lo espandono allo stesso modo quando eseguono loro quelle voci. |
| `CLAUDE_PLUGIN_DATA` | Claude Code | `scripts/install.mjs`<br>`scripts/validate-assets.mjs` | Directory dati per plugin che Claude Code fornisce ai plugin installati. In un'installazione locale `scripts/install.mjs` la risolve in `.foundry/plugin-data/<plugin>`. |
| `CLAUDECODE` | Claude Code | `plugins/foundry-core/lib/migrate.mjs` | Impostata da Claude Code nei comandi che avvia. `foundry migrate --apply` la legge perché i permessi vengano aggiunti solo dal tuo terminale, mai da un agente. La regola `foundry-config-write` nega un comando che la azzera prima di `foundry profile`, `foundry uninstall` o `foundry migrate`. |
| `CLAUDE_CONFIG_DIR` | Claude Code | `plugins/foundry-core/lib/renamed-rules.mjs` | Impostazione di Claude Code che sposta la tua cartella di impostazioni personali. Il gate dei connettori, l'hook `SessionStart` e `foundry migrate` leggono da lì il tuo `settings.json`, o da `~/.claude` se non è impostata, per trovare le regole di permesso scritte con un nome precedente del plugin. Gli hook non ci scrivono mai. |
| `CLAUDE_SKILL_DIR` | Claude Code | `scripts/validate-assets.mjs` | Macro `${CLAUDE_SKILL_DIR}` nella prosa delle skill. `scripts/validate-assets.mjs` verifica che il file indicato esista. Nessun codice Foundry la legge come variabile. |
| `CLAUDE_CODE_SUBAGENT_MODEL` | Claude Code | `plugins/foundry-core/lib/models.mjs` | Impostazione di Claude Code che `foundry models audit` e l'hook `SessionStart` leggono dall'ambiente del processo e dal blocco `env` dei file di impostazioni, per segnalare un override di modello a livello di sessione. Foundry non la imposta. |
| `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` | Claude Code | `plugins/foundry-core/lib/models.mjs` | Stessi lettori di `CLAUDE_CODE_SUBAGENT_MODEL`. Se impostata insieme a un modello, ogni subagente usa quel modello e il campo `model:` per agente viene ignorato; l'audit stampa una nota in merito. |
| `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS` | Claude Code | `scripts/validate-assets.mjs` | Impostazione di Claude Code per il budget condiviso di `SessionEnd` (1,5 s se non impostata). La cita solo `scripts/validate-assets.mjs`, in un avviso quando un plugin dichiara un timeout `SessionEnd` più lungo. |
<!-- /gen:runtime -->

## Strumenti del repository

Usate dagli script di un checkout di Foundry e dalla CI. Non influiscono su un plugin installato.

<!-- gen:internal -->
| Variabile | Chi la imposta | Dove viene letta | Cosa fa |
|---|---|---|---|
| `FOUNDRY_LIB_URL` | CI e script del repository | `scripts/quickstart-timing.mjs` | `scripts/quickstart-timing.mjs` passa l'URL del file `lib/foundry.mjs` al proprio processo figlio. Strumento del repository; non per gli utenti. |
| `GITHUB_STEP_SUMMARY` | CI e script del repository | `scripts/quickstart-timing.mjs` | File di GitHub Actions a cui `scripts/quickstart-timing.mjs` aggiunge la propria tabella, se impostato. |
| `GITHUB_ACTIONS` | CI e script del repository | `scripts/refresh-lifecycle.mjs` | Impostata da GitHub Actions. `scripts/refresh-lifecycle.mjs` registra `verifiedOn` solo quando vale `true`, salva l'indirizzo dell'esecuzione (da `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` e `GITHUB_RUN_ID`) e stampa gli errori come annotazioni. |
| `RUNNER_OS` | CI e script del repository | `scripts/quickstart-timing.mjs` | Nome del runner di GitHub Actions usato da `scripts/quickstart-timing.mjs` per etichettare la tabella; ripiega su `os.type()`. |
<!-- /gen:internal -->

## Ordine di risoluzione della radice

| Lettore | Ordine |
|---|---|
| CLI `foundry` | `FOUNDRY_PROJECT_DIR` così com'è; altrimenti risale da `CLAUDE_PROJECT_DIR`, poi dalla directory di lavoro, fino alla prima directory con `.foundry/` o `.git/` |
| Server MCP | risale da `FOUNDRY_PROJECT_DIR`, poi `CLAUDE_PROJECT_DIR`, poi dalla directory di lavoro |
| Hook | il `cwd` del payload dell'hook; `CLAUDE_PROJECT_DIR` o la directory di lavoro del processo se il payload non ne ha |
