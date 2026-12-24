---
title: second-state-folder
description: "Rifiuta una scrittura che creerebbe una seconda cartella di stato in un progetto che ne ha già una, e indica la cartella da usare."
sidebar:
  order: 18
last_reviewed: "2026-12-24"
---

Rifiuta una scrittura che creerebbe una seconda cartella di stato in un progetto che ne ha già una, e indica la cartella da usare.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-write.mjs`, `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | deny |
| Id di override | nessuno |

## Quando scatta

Il progetto è nato quando il plugin aveva un altro nome, quindi la sua cartella di stato ha quel nome, e uno strumento file o un comando shell creerebbe accanto la cartella con il nome attuale. I nomi sono elencati in `lib/names.mjs`. Quando le cartelle sono già due questo gate tace: vengono lette entrambe e vale il valore più severo di ogni impostazione.

## Esempio

Input:

```text
Write <the other name>/scratch/notes.md, in a project whose folder is <its folder>
```

Risultato (exit 2, stderr):

```text
This project keeps its state in `<its folder>/`, and this write would create a second folder, `<the other name>/`, beside it. Use the same path under `<its folder>/` instead. The two names stand for the same folder: `<its folder>/` is the one this project was started with.
```

## Cosa non intercetta

Un percorso shell contenuto in una variabile o scritto dopo un `cd` che non si può seguire, una scrittura fatta da un processo figlio, un comando git che porta l'altra cartella e una cartella che crei tu. Una seconda cartella può solo rendere più severo un progetto, mai allentarlo. `enforcement: "off"` spegne questo gate insieme agli altri.
