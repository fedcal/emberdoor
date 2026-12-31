---
title: protected-data-path
description: "Tiene fuori dalla conversazione i file dichiarati come dati personali reali."
sidebar:
  order: 21
last_reviewed: "2026-12-31"
---

Tiene fuori dalla conversazione i file dichiarati come dati personali reali.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-read.mjs`, `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Read\|Grep`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | deny |
| Id di override | nessuno |
| Chiave di configurazione | `industry.protectedDataPaths` unset (default) |

## Quando scatta

Una persona ha elencato cartelle o glob in `industry.protectedDataPaths`, e una Read, una Grep che mostra le righe o un comando di shell ne aprirebbe uno: per nome, attraverso un link, con un glob, come cartella attraversata da una ricerca o da una copia ricorsiva, o in quello che un comando git mostrerebbe (`git show`, `git diff`, `git log -p`). Un nome con una variabile sconosciuta o un modello (`data/$F/list.csv`, `[a].csv`) è rifiutato quando una parte scritta per esteso corrisponde a un nome dichiarato, e il rifiuto chiede di scrivere il nome per intero. Elencare nomi, dimensioni o impronte è consentito. Conta l'elenco di ogni cartella di stato sopra la cartella di lavoro, `enforcement: "warn"` non lo attenua, e un errore in un'altra parte del blocco `industry` non lo spegne. Quando `config.json` nel suo insieme non si può leggere, le cartelle vengono prese dal suo testo, e l'inizio della sessione lo dice. Senza elenco il gate tace.

## Esempio

Input:

```text
cat data/patients/list.csv
```

Risultato (exit 2, stderr):

```text
Emberdoor gate `protected-data-path` kept what this shell command reads out of the conversation: `data/patients` is declared as real personal data in `industry.protectedDataPaths`.
Work on synthetic or de-identified records instead: a fixture with the same fields and made-up values, or the structure only (column names, counts), which the person can paste.
To search the rest of the project, leave the folder out, for example `rg --glob '!<folder>/**'`. Only a person changes the list; this rule has no override.
```

## Cosa non intercetta

Un programma che apre il file da solo, uno script, un confronto tra cartelle intere (`diff -r data altro`), un file che citi con `@` nel prompt, un server MCP, e i dati che non hai dichiarato. `enforcement: "off"` lo spegne insieme agli altri gate. Non esiste un override. Più variabili dello stesso comando che insieme hanno oltre 400 combinazioni di valori vengono lette con ogni valore una volta, non in ogni combinazione.
