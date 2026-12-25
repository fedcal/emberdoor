---
title: emberdoor-config
description: "Chiede sempre conferma prima che una Write, Edit o NotebookEdit tocchi .emberdoor/config.json, overrides.json, approvals.json o decisions.jsonl."
sidebar:
  order: 19
last_reviewed: "2026-12-25"
---

Chiede sempre conferma prima che una Write, Edit o NotebookEdit tocchi `.emberdoor/config.json`, `overrides.json`, `approvals.json` o `decisions.jsonl`.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-write.mjs` |
| Registrato su | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s) |
| Decisione | ask con `gate` e con `warn` |
| Id di override | nessuno |
| Chiave di configurazione | `enforcement: "off"` |

## Quando scatta

Il percorso corrisponde a `**/.emberdoor/(config|overrides|approvals).json` o a `**/.emberdoor/decisions.jsonl`, verificato a parte: un `protectedPaths` personalizzato non può toglierlo e un override di `protected-path` non può silenziarlo.

## Esempio

Input:

```text
Write .emberdoor/config.json
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`.emberdoor/config.json` is part of Emberdoor's own configuration, which decides whether every Emberdoor gate is on and what it lets through, so a change to it is always confirmed by a person.\nConfirm only if you asked for this change."}}
```

## Cosa non intercetta

Chiede, non nega. In modalità headless (`claude -p`) la richiesta non può essere confermata. Le scritture Bash sugli stessi file sono negate da `emberdoor-config-write`. Nessun override né chiave di configurazione lo spegne, tranne `enforcement: "off"`.
