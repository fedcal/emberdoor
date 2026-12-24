---
title: person-decision
description: "Chiede conferma prima che un comando di shell esegua emberdoor decide, che registra una tua decisione, e mostra la domanda e la risposta scelta."
sidebar:
  order: 16
last_reviewed: "2026-12-24"
---

Chiede conferma prima che un comando di shell esegua `emberdoor decide`, che registra una tua decisione, e mostra la domanda e la risposta scelta.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | ask con `gate` e con `warn` |
| Id di override | nessuno |
| Chiave di configurazione | `enforcement: "off"` |

## Quando scatta

Un comando Bash o PowerShell contiene la parola `decide` subito dopo il comando `emberdoor`, oppure insieme all'id di una voce (`d-…`) o a `--choose`; oppure `--choose` con il comando o un id; oppure una chiamata a `decide` di `lib/decisions.mjs`. Le parole sono cercate ovunque: dentro `bash -c`, dietro `npx` o `script`, in un heredoc passato a Python. La conferma non viene chiesta quando ogni comando della riga si limita a leggere, stampare, cercare o salvare testo (`cd`, `ls`, `grep`, `rg`, `cat`, `sed -n 1,80p`, `sort`, `uniq`, `wc`, `echo`, `find … -exec grep`, `git add`, `git commit` e pochi altri), oppure è `emberdoor decide --help`; nel dubbio, viene chiesta. La domanda viene da `emberdoor decisions --json`, fermato dopo 3 secondi; se non si riesce a leggerla, la conferma viene chiesta senza. Se lo stesso comando scrive anche un percorso protetto, una sola richiesta contiene entrambe le domande. Un comando che una skill inietta mentre si carica non può chiedere conferma, quindi lì è un diniego.

## Esempio

Input:

```text
emberdoor decide d-3f9a1c20be --choose sign --by "Ada Example"
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `person-decision`: `emberdoor decide` records the decision of a person, and here a program would answer in their place.\nquestion: May we publish these terms?\nabout: docs/terms.md\nprepared by: compliance-engine\nanswer: sign\nSay no, and run the command yourself in a terminal of your own if this is your decision."}}
```

## Cosa non intercetta

Un comando le cui parole vengono composte mentre è in esecuzione, e uno script che fa la chiamata da un file. La seconda barriera è il comando stesso: rifiuta una shell aperta da Claude Code e qualunque input o output che non sia un terminale. Nessuna delle due è una serratura: un programma che gira con il tuo account può superarle entrambe, e a posteriori `decisions.jsonl` non lo mostra. Una richiesta inutile può ancora capitare: una riga che contiene quelle parole insieme a un programma fuori da quell'elenco, a un commento o a un'espansione insolita la fa scattare. In modalità headless (`claude -p`) la richiesta è un diniego. Non esiste un override.
