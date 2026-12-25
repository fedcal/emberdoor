---
title: read-before-write
description: "Chiede conferma per la prima scrittura su un file esistente che la sessione non ha letto."
sidebar:
  order: 16
last_reviewed: "2026-12-25"
---

Chiede conferma per la prima scrittura su un file esistente che la sessione non ha letto.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-write.mjs (ledger: track-read.mjs)` |
| Registrato su | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s) |
| Decisione | ask con `gate` e con `warn` |
| Id di override | `read-before-write` in `.emberdoor/overrides.json`, con motivo e data di scadenza |
| Chiave di configurazione | `readBeforeWrite: false` |

## Quando scatta

Il file esiste, `readBeforeWrite` non è `false`, il payload ha un `session_id` e il registro della sessione non contiene il file. `track-read.mjs` riempie il registro su PostToolUse: una Read del file, una Grep il cui `path` è quel file, o una Write, Edit o NotebookEdit riuscita. Il registro conserva solo uno sha256 del percorso normalizzato, in `.emberdoor/scratch/<sessione>/read-ledger.txt`.

## Esempio

Input:

```text
Write src/app.js (file exists, session demo-session never read it)
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"`src/app.js` already exists and has not been read in this session, so this write would replace content that was never seen.\nRead the file first, or confirm the overwrite. To switch this check off for a while, add an expiring override for the gate `read-before-write` in .emberdoor/overrides.json."}}
```

## Cosa non intercetta

Un file nuovo non è mai gestito dal gate, e senza session id il gate resta in silenzio. Una Grep su una cartella non segna i suoi file come letti. Un file letto con Bash (`cat`) non viene registrato.
