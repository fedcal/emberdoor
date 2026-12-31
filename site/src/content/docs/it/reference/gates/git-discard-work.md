---
title: git-discard-work
description: "Chiede conferma prima di un comando git che può buttare via del lavoro, o toglierlo da una cartella usata da altri."
sidebar:
  order: 17
last_reviewed: "2026-12-31"
---

Chiede conferma prima di un comando git che può buttare via del lavoro, o toglierlo da una cartella usata da altri.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | ask con `gate` e con `warn` (comando iniettato da una skill: deny) |
| Id di override | `git-discard-work` in `.emberdoor/overrides.json`, con motivo e data di scadenza |

## Quando scatta

Un comando Bash o PowerShell esegue uno di questi. `git worktree remove` con `--force` o `-f`: senza, git rifiuta quando un file è stato cambiato o aggiunto, quindi con questa opzione quelle modifiche si perdono. `git branch -D`, o `--delete` con `--force`: i commit che non stanno su nessun altro ramo restano noti solo al reflog, per un certo tempo. `git checkout` o `git restore` di un'intera cartella (`.`, `:/`, `*`): le modifiche che non sono in un commit spariscono. `git stash` con `-u` o `-a`: non si perde nulla, ma i file non tracciati di chiunque lavori lì escono dalla cartella. È una domanda e non un rifiuto, perché ognuno di questi è anche normale pulizia. Il messaggio indica la forma prudente.

In modalità headless (`claude -p`) nessuno può rispondere, quindi la domanda è un rifiuto. Si prosegue con la forma prudente: `git worktree remove` senza `--force`, `git branch -d`, i nomi dei file, un commit su un ramo di lavoro.

## Esempio

Input:

```text
git branch -D old-feature
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `git-discard-work`: It deletes a branch even when its commits are on no other branch. Use `git branch -d`, which deletes a merged branch only, or give the commits another name first.\nIn a session that nobody watches, this question is a refusal."}}
```

## Cosa non intercetta

I file che git ignora, come un `.env` locale: `git worktree remove` li cancella senza dirlo, con o senza `--force`. Inoltre `git checkout -f`, `git switch --discard-changes`, `git reset --hard` senza un altro commit, `git branch -f`, `git update-ref -d`, `git stash drop` e `clear`, una cartella indicata con il suo percorso (`git checkout -- src`), un alias, e uno script che esegue uno di questi. Non guarda se qualcosa si perderebbe davvero.
