---
title: strike-check
description: "Rileva un subagente pilota la cui risposta non ha la riga di traccia STRIKE: del protocollo laterale."
sidebar:
  order: 22
last_reviewed: "2026-12-25"
---

Rileva un subagente pilota la cui risposta non ha la riga di traccia `STRIKE:` del protocollo laterale.

## In breve

| | |
|---|---|
| Script dell'hook | `strike-check.mjs` |
| Registrato su | `SubagentStop` (matcher `-`, 10 s) |
| Decisione | secondo `lateralStrike`: `block` blocca, `warn` aggiunge contesto |
| Id di override | nessuno |
| Chiave di configurazione | `lateralStrike: "off"` (default) |

## Quando scatta

Solo se valgono tutte: `emberdoor init` eseguito, `lateral.enabled` è `true`, `lateralStrike` è `warn` o `block`, l'agente è in `data/lateral-pilot.json`, `stop_hook_active` non è impostato, e la risposta non ha né `STRIKE: skip (clear) - <perché>` né `STRIKE: scan - <percorso>`. Con `warn` aggiunge contesto per il subagente; con `block` nega lo stop. Registra `strike_trace`.

## Esempio

Input:

```text
SubagentStop for emberdoor-dev:solution-architect, reply "Done. I recommend option B.", lateralStrike "warn"
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"SubagentStop","additionalContext":"Emberdoor lateral protocol: this reply has no `STRIKE:` line. End it with `STRIKE: skip (clear) - <why, 15 words or fewer>` if the task was clear, or `STRIKE: scan - <path>` after writing the strike.v1 record with blackboard_write under the agent name \"solution-architect.strike\". See emberdoor-core references/lateral-strike.md."}}
```

## Cosa non intercetta

Esce con `lateralStrike: "off"` e non fa nulla. Controlla che la riga esista, non che la scansione sia valida (lo fa `strikeProblems` in `lib/strike.mjs` sui record). Gli agenti fuori dall'elenco pilota non sono mai controllati. La modalità `block` non è attiva in nessun posto per impostazione predefinita.
