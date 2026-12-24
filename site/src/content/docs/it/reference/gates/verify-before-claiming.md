---
title: verify-before-claiming
description: "Blocca uno Stop o un SubagentStop il cui turno dichiara il lavoro finito o riuscito quando nessuna ricevuta di verifica sostiene la dichiarazione."
sidebar:
  order: 18
last_reviewed: "2026-12-24"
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

L'hook ricostruisce una `receipt.v1` dalla fine della trascrizione (gli ultimi 64 KiB, e fino a 4 MiB prima di bloccare) e da git; l'agente non può dichiarare un comando che non ha eseguito. Un turno è una dichiarazione di completamento quando l'ultimo messaggio corrisponde a una dichiarazione nota (test passati, build verde, lint pulito, tipi puliti, bug corretto, pronto per il merge) oppure, qualunque sia la formulazione o la lingua, quando ha modificato un file che non è documentazione (`verify.unrecognised: "claim"`, il valore predefinito). Per ogni tipo dichiarato il gate guarda i comandi di un tipo richiesto (`verify.claims`; per impostazione predefinita ogni dichiarazione richiede il proprio tipo e "done" richiede `test`) eseguiti dopo l'ultima modifica del turno, comprese le modifiche fatte tramite la shell. Blocca quando nessuno è partito, qualunque sia la formulazione, e quando uno è fallito mentre il messaggio dichiara a parole quel tipo. Uno terminato con 0 verifica la dichiarazione. Che cosa sia un comando di verifica non dipende da un elenco di stack noti: vengono prima i comandi che il progetto dichiara in `verify.profiles`, poi uno stack riconosciuto (uno aggiunto dal progetto in `verify.stacks`, o uno di `data/stacks.json`), poi, in mancanza di entrambi, i comandi eseguiti dai workflow di CI del progetto. `verifyOnStop` è attivo e `enforcement` non è `off`.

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

Un'esecuzione conta solo su una prova positiva: il gate legge il comando per intero (un comando semplice, o una lista il cui codice di uscita è quello del controllo: `a && b`, l'ultimo comando sotto `set -e`, una pipeline dopo `set -o pipefail`; senza, `npm test | tail -20` conta solo quando il riepilogo di un runner di test noto è mostrato per intero e non riporta fallimenti, e la ricevuta indica allora `provedBy: output`), nessun altro comando della riga può aver stampato quel riepilogo, è stato eseguito nel progetto e non in un'altra directory o in un worktree affiancato, è terminato (un risultato interrotto, scaduto o vuoto non è un successo, e uno in background conta solo con il codice di uscita che il runtime ha registrato alla fine), non ha opzioni che saltano i test, li filtrano fino a nessuno o ignorano i fallimenti, e il suo output non contraddice il successo (un numero di fallimenti sopra 0, nessun test eseguito, tutti i test saltati, nessun output da un runner che stampa sempre qualcosa). Decide l'ultima esecuzione conclusiva: un fallimento dopo l'ultima modifica resta valido finché non passa lo stesso comando, o uno che esegue tutto ciò che era fallito. Due casi non sono verificati e non sono bloccati: l'utente vede un avviso che nomina l'esecuzione e ciò che manca, e la ricevuta dice `not-verified`. Il primo è un controllo che è certamente partito e non mostra fallimenti, ma il cui risultato non si può leggere (dietro una pipeline, un ciclo, una directory che la riga non nomina), con una metrica `gate_could_not_measure`. Il secondo è un'esecuzione fallita accanto a un messaggio che non dichiara nulla a parole: un agente che tace su un fallimento viene segnalato, non fermato. Tutto il resto è bloccato, e il rifiuto dice perché e che cosa conterebbe. Un file di cui la riga non nomina la directory (`$D/a.js`) da solo non è una dichiarazione, e rende superati i successi precedenti. Un passo di CI che non è un controllo (`terraform init`, `./configure`) non sostiene mai una dichiarazione. Non vede una scrittura fatta da un processo figlio che la riga di comando non nomina, né una modifica fatta da un altro agente tramite lo strumento Agent. Un output grande viene giudicato sull'anteprima che il trascritto conserva. Un'opzione senza regola nel pattern generale o in `data/stacks.json` non viene riconosciuta, e l'unica rete è il controllo dell'output. Un turno senza modifiche e con una formulazione che non è in nessun elenco non viene controllato; una dichiarazione su un altro luogo ("la build su main è verde") in un turno che non ha modificato né eseguito nulla è un resoconto. Un turno che dichiara apertamente che il lavoro non è verificato ("Not verified: …", o lo stesso nella lingua della risposta) è accettato con una ricevuta `not-verified` che riporta la dichiarazione, con i valori segreti mascherati. La dichiarazione deve riguardare i controlli o questo lavoro: "l'handler non è stato eseguito" non esonera da nulla. Un fallimento riportato è accettato allo stesso modo solo accanto a un'esecuzione fallita dopo l'ultima modifica. Un passo di più passi ("Passo 1 di 3") o una domanda finale non esonerano da nulla. Riesegui i test dopo il ritorno dell'ultimo subagente: le sue modifiche non si vedono. Il gate rifiuta uno stop al massimo due volte per turno, contando il proprio feedback nel trascritto e la ricevuta salvata dello stesso turno: dopo, lo stop viene rilasciato con una ricevuta `completed`, un avviso all'utente e una metrica `gate_blocks_exhausted`; non viene mai chiamato `verified`. Dove nessun comando è dichiarato, nessuno stack è riconosciuto e non esiste alcun passo di CI, una dichiarazione non sostenuta non viene bloccata: l'utente vede un avviso, la ricevuta è `completed` e viene registrata una metrica `gate_could_not_measure`. Un agente che può modificare un workflow di CI o uno script del manifest può anche cambiare ciò che conta come controllo; `.foundry/config.json` è l'unica fonte protetta in scrittura. Una dichiarazione la cui esecuzione sta oltre i 4 MiB letti viene registrata come non misurabile, non bloccata. Una trascrizione illeggibile significa nessun parere e una metrica `gate_could_not_measure`. Non giudica se i test eseguiti coprono la modifica. `verify.gate: "phrase"` seleziona il gate a corrispondenza di frasi che questo ha sostituito, che non ha nessuna di queste regole.
