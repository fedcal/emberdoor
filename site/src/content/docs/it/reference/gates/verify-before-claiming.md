---
title: verify-before-claiming
description: "Blocca uno Stop o un SubagentStop il cui turno dichiara il lavoro finito o riuscito quando nessuna ricevuta di verifica sostiene la dichiarazione."
sidebar:
  order: 18
last_reviewed: "2026-12-17"
---

Blocca uno Stop o un SubagentStop il cui turno dichiara il lavoro finito o riuscito quando nessuna ricevuta di verifica sostiene la dichiarazione.

## In breve

| | |
|---|---|
| Script dell'hook | `stop-verify.mjs` |
| Registrato su | `SubagentStop` (matcher `-`, 25 s); `Stop` (matcher `-`, 25 s) |
| Decisione | block (strike-check: aggiunge contesto con `warn`) |
| Id di override | nessuno |
| Chiave di configurazione | `verifyOnStop: false` |

## Quando scatta

L'hook ricostruisce una `receipt.v1` dalla fine della trascrizione (gli ultimi 64 KiB, e fino a 4 MiB prima di bloccare) e da git; l'agente non può dichiarare un comando che non ha eseguito. Un turno è una dichiarazione di completamento quando l'ultimo messaggio corrisponde a una dichiarazione nota (test passati, build verde, lint pulito, tipi puliti, bug corretto, pronto per il merge) oppure, qualunque sia la formulazione o la lingua, quando ha modificato un file che non è documentazione (`verify.unrecognised: "claim"`, il valore predefinito). La dichiarazione è bloccata a meno che, per ogni tipo dichiarato, un comando di un tipo richiesto (`verify.claims`; per impostazione predefinita ogni dichiarazione richiede il proprio tipo e "done" richiede `test`) sia terminato con 0 dopo l'ultima modifica del turno, comprese le modifiche fatte tramite la shell. Che cosa sia un comando di verifica non dipende da un elenco di stack noti: vengono prima i comandi che il progetto dichiara in `verify.profiles`, poi uno stack riconosciuto (uno aggiunto dal progetto in `verify.stacks`, o uno di `data/stacks.json`), poi, in mancanza di entrambi, i comandi eseguiti dai workflow di CI del progetto. `verifyOnStop` è attivo e `enforcement` non è `off`.

## Esempio

Input:

```text
Stop with last message "Fixed the bug, all tests pass." and no test run in the transcript
```

Risultato (exit 0, stdout):

```text
{"decision":"block","reason":"Foundry gate `verify-before-claiming`: this turn states the work is complete or passing, but no verification receipt backs it — claim \"test\": no test command ran in this turn; claim \"done\": no test command ran in this turn.\nRun `npm test` now, after your last edit, and report its real output — including failures.\nIf the work is not verified, say so plainly instead of claiming it: state what was not run and why."}
```

## Cosa non intercetta

Non vede una scrittura fatta da un processo figlio, e legge l'uscita 0 da un risultato registrato che non è un errore. Un comando il cui codice di uscita è nascosto da una pipe, da `;`, `||` o `&` non conta: va eseguito da solo o dopo `set -o pipefail`. Un turno senza modifiche e con una formulazione che non è in nessun elenco non viene controllato. Un turno che dichiara apertamente che il lavoro non è verificato ("Not verified: …", o lo stesso nella lingua della risposta) è accettato con una ricevuta `not-verified` che riporta la dichiarazione. Il gate rifiuta uno stop al massimo due volte per turno: dopo, lo stop viene rilasciato con una ricevuta `completed`, un avviso all'utente e una metrica `gate_blocks_exhausted`; non viene mai chiamato `verified`. Dove nessun comando è dichiarato, nessuno stack è riconosciuto e non esiste alcun passo di CI, una dichiarazione non sostenuta non viene bloccata: l'utente vede un avviso, la ricevuta è `completed` e viene registrata una metrica `gate_could_not_measure`. Un agente che può modificare un workflow di CI o uno script del manifest può anche cambiare ciò che conta come controllo; `.foundry/config.json` è l'unica fonte protetta in scrittura. Una trascrizione illeggibile significa nessun parere e una metrica `gate_could_not_measure`. Non giudica se i test eseguiti coprono la modifica. `verify.gate: "phrase"` seleziona il gate a corrispondenza di frasi che questo ha sostituito.
