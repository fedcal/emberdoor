---
title: git-commit-default-branch
description: "Chiede conferma prima che Claude faccia un commit sul ramo predefinito del repository, e dice come creare un ramo di lavoro."
sidebar:
  order: 18
last_reviewed: "2027-01-01"
---

Chiede conferma prima che Claude faccia un commit sul ramo predefinito del repository, e dice come creare un ramo di lavoro.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | secondo `defaultBranchCommit`: ask (predefinito) o deny (comando iniettato da una skill: deny) |
| Id di override | `git-commit-default-branch` in `.emberdoor/overrides.json`, con motivo e data di scadenza |
| Chiave di configurazione | `defaultBranchCommit: "off"` |

## Quando scatta

Un comando Bash o PowerShell esegue `git commit` in una copia di lavoro il cui ramo è quello predefinito. Lo dice il repository, non il solo nome: la HEAD registrata di un remoto (`refs/remotes/origin/HEAD`) oppure, se non è registrata, un `main` o `master` che il remoto possiede. Vengono seguiti `cd`, `git -C` e un ramo creato o scelto prima nello stesso comando. La domanda nomina il ramo. `git switch -c <nome>` crea un ramo di lavoro e conserva le modifiche.

Il progetto sceglie con `defaultBranchCommit` in `.emberdoor/config.json`: `"ask"` è il valore predefinito, `"deny"` rifiuta anche con `enforcement: "warn"`, `"off"` non dice nulla. Con più progetti che governano vale il valore più severo.

In modalità headless (`claude -p`) nessuno può rispondere, quindi la domanda è un rifiuto: fai il commit su un ramo di lavoro, oppure imposta `"off"` in un progetto dove i commit vanno su quel ramo.

Non viene chiesto per il primo commit di un repository, per ogni altro ramo, per una copia di lavoro senza ramo, per `git commit --dry-run` o il suo aiuto. Quando non si può sapere qual è il ramo predefinito (un repository senza remoto, una cartella tenuta in una variabile) il commit passa, ed Emberdoor lo dice una volta nella sessione. Dove c'è un remoto, `git remote set-head origin --auto` registra il ramo predefinito.

## Esempio

Input:

```text
git commit -m "Add the export"
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `git-commit-default-branch`: This commit goes to `main`, the default branch of this repository, where others start from and nobody has reviewed it yet. To work on a branch of your own, run `git switch -c <name>`, which keeps your changes, and commit there. A project where commits belong on this branch sets `\"defaultBranchCommit\": \"off\"` in its Emberdoor configuration, which a person edits.\nIn a session that nobody watches, this question is a refusal."}}
```

## Cosa non intercetta

I commit fatti in altro modo: `git merge`, `cherry-pick`, `revert`, `rebase`, `am`, `pull`, un alias, uno script, un programma che avvia git, uno strumento grafico, o git chiamato con una variabile. Un cambio di ramo scritto prima nel comando conta anche se non avviene. Un push sul ramo predefinito. Un repository che conserva i riferimenti nel formato `reftable`: il commit passa ed Emberdoor lo dice.
