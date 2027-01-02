---
title: project-folder-removal
description: "Chiede conferma prima che un comando di shell cancelli o sposti la cartella che contiene il progetto e le sue impostazioni di Emberdoor."
sidebar:
  order: 19
last_reviewed: "2027-01-02"
---

Chiede conferma prima che un comando di shell cancelli o sposti la cartella che contiene il progetto e le sue impostazioni di Emberdoor.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | ask con `gate` e con `warn` (comando iniettato da una skill: deny) |
| Id di override | nessuno |

## Quando scatta

Un comando Bash o PowerShell esegue `rm -r`, `mv`, `Remove-Item -Recurse`, `Move-Item` o `Rename-Item` su una cartella che contiene la `.emberdoor/` di questo progetto, o su una cartella che le sta sopra. Vengono seguiti `cd`, `~` e le variabili che il comando stesso imposta. `rm -rf` viene rifiutato da [`rm-recursive-force`](/it/reference/gates/rm-recursive-force/) prima di questa domanda.

In modalità headless (`claude -p`) la domanda è un rifiuto: indica che cosa rimuovere dentro la cartella. Non esiste un override, perché la cartella contiene i file che decidono quali regole si possono derogare.

## Esempio

Input:

```text
mv ../my-project /tmp/old
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `project-folder-removal`: It deletes or moves the folder that holds this project, with its Emberdoor settings and memory. Name what is to be removed inside the folder instead, or let the person do it.\nIn a session that nobody watches, this question is a refusal."}}
```

## Cosa non intercetta

Un pattern (`rm -r ../*`), una variabile che il comando non imposta, `find … -delete` da una cartella superiore, un programma o uno script che cancella file, e la cartella di un altro progetto.
