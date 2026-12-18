---
title: verify-before-claiming
description: "Blocca uno Stop il cui messaggio finale dichiara il lavoro finito o riuscito quando nel turno nessun comando di verifica è andato a buon fine."
sidebar:
  order: 18
last_reviewed: "2026-12-18"
---

Blocca uno Stop il cui messaggio finale dichiara il lavoro finito o riuscito quando nel turno nessun comando di verifica è andato a buon fine.

## In breve

| | |
|---|---|
| Script dell'hook | `stop-verify.mjs` |
| Registrato su | `Stop` (matcher `-`, 25 s) |
| Decisione | block (strike-check: aggiunge contesto con `warn`) |
| Id di override | nessuno |
| Chiave di configurazione | `verifyOnStop: false` |

## Quando scatta

L'ultimo messaggio contiene una dichiarazione ("all tests pass", "fixed the bug", "build is green", "ready to merge", "done and tested" e simili), `verifyOnStop` è attivo, `enforcement` non è `off`, `stop_hook_active` non è impostato, e le ultime 400 righe di trascrizione dal messaggio utente che ha aperto il turno non contengono una chiamata Bash riuscita con un runner (`npm|pnpm|yarn|mvn|gradle|cargo|make` con `test|verify|check|build|lint|e2e|ci`, oppure `pytest`, `go test`, `dotnet test`, `ng test`, `bun test`, `node --test`, `./gradlew`, `./mvnw`, `npx jest|vitest|playwright`).

## Esempio

Input:

```text
Stop with last message "Fixed the bug, all tests pass." and no test run in the transcript
```

Risultato (exit 0, stdout):

```text
{"decision":"block","reason":"Foundry gate `verify-before-claiming`: this turn states the work is complete or passing, but no test, build or lint command completed successfully in it.\nRun the project verification command and report its real output — including failures — or restate the claim as unverified."}
```

## Cosa non intercetta

Un runner che non conosce (bazel, tox, rspec, `swift test`) non conta mai: usa uno script wrapper con una delle parole elencate. Blocca una volta per turno (`stop_hook_active` lo interrompe). Una trascrizione illeggibile significa nessun parere. Un comando che stampa o cerca solo il nome del runner non è una prova.
