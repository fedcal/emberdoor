---
title: foundry-config
description: "Chiede sempre conferma prima che una Write, Edit o NotebookEdit tocchi un file di configurazione di Foundry, in .foundry/ o fuori dal progetto."
sidebar:
  order: 17
last_reviewed: "2026-12-24"
---

Chiede sempre conferma prima che una Write, Edit o NotebookEdit tocchi un file di configurazione di Foundry, in `.foundry/` o fuori dal progetto.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-write.mjs` |
| Registrato su | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s) |
| Decisione | ask con `gate` e con `warn` |
| Id di override | nessuno |

## Quando scatta

Il percorso è `.foundry/config.json`, il file del livello locale accanto, `overrides.json` o `approvals.json` in una qualunque cartella `.foundry/`, oppure è il file di configurazione globale o quello gestito, riconosciuto come scritto, attraverso i link simbolici e per device e inode (un hard link). È verificato a parte: un `protectedPaths` personalizzato non può toglierlo e un override di `protected-path` non può silenziarlo. Resta attivo con `enforcement: "off"`, qualunque livello lo imposti, e una scrittura sul file locale, globale o gestito riceve la richiesta in ogni sessione, anche in un progetto che non ha mai eseguito `foundry init`. Vedi [i livelli di configurazione e il loro gate](/foundry/it/concepts/gates/#i-file-dei-livelli-di-configurazione-sono-sempre-sotto-gate).

## Esempio

Input:

```text
Write .foundry/config.json
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`.foundry/config.json` is part of Foundry's own configuration, which decides whether every Foundry gate is on and what it lets through, so a change to it is always confirmed by a person.\nConfirm only if you asked for this change."}}
```

## Cosa non intercetta

Chiede, non nega. In modalità headless (`claude -p`) la richiesta non può essere confermata. Le scritture Bash sugli stessi file sono negate da `foundry-config-write`. Nessun override né chiave di configurazione lo spegne, nemmeno `enforcement: "off"`. Non vede una scrittura fatta fuori da una sessione di Claude Code (un altro terminale, un editor, un altro programma). Una chiamata a un connettore che nomina uno di questi file riceve la richiesta di conferma dal gate dei connettori, con lo stesso motivo. In un progetto che non ha mai eseguito `foundry init` non viene registrato nulla per la domanda che pone: registrarla creerebbe `.foundry/`.
