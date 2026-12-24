---
title: Missione e visione
description: Perché Foundry esiste, come lavorano insieme i suoi dipartimenti, lo scopo, che cosa mostrerebbe che funziona e che cosa non è. Nessun risultato è misurato.
sidebar:
  order: 2
last_reviewed: "2026-12-08"
---

## Missione

Foundry è nato come un framework che riproduce tutti i dipartimenti di una grande società di consulenza informatica, quelli tecnici, economici, sociali e altri, e li fa comunicare tra loro per sviluppare e rafforzare progetti personali. È costruito su Claude e integra idee di altri plugin.

## Che cosa significa in concreto

Ogni dipartimento è un plugin con i propri agenti e le proprie skill. Oggi ne esistono quattordici, elencati in [Il progetto Foundry](/foundry/it/project/). Quattro meccanismi li fanno lavorare come un'unica organizzazione invece che come quattordici insiemi di strumenti scollegati:

- **Contratti.** Un agente passa il lavoro a un altro come artefatto verificato contro uno schema JSON versionato. Un artefatto che non rispetta lo schema non viene scritto. Vedi [Contratti](/foundry/it/concepts/contracts/).
- **Passaggi di consegne e blackboard.** Gli agenti si scambiano riassunti brevi e mettono l'artefatto completo su una blackboard condivisa, una directory per ondata di lavoro. Vedi [Orchestrazione](/foundry/it/concepts/orchestration/).
- **Memoria governata.** Decisioni, convenzioni e fatti sono salvati con un tipo, una fonte e una scadenza, e in ogni sessione si carica solo un indice. Vedi [Memoria](/foundry/it/concepts/memory/).
- **Gate.** Gli hook negano un'affermazione di completamento non verificata, un comando distruttivo e un segreto scritto in un file. Il lavoro di un dipartimento conta solo dopo che i gate l'hanno lasciato passare. Vedi [Gate](/foundry/it/concepts/gates/).

La roadmap fissa un perimetro di lungo periodo più ampio di ciò che esiste: ogni stack, i server, la sicurezza offensiva e difensiva, ogni dipartimento aziendale e gli enti di standardizzazione. Dieci dipartimenti di quel perimetro sono pianificati e non costruiti, e aspettano la traccia di validazione descritta sotto.

## Visione

Lo scopo è il framework che rende ogni progetto più forte.

È uno scopo, non un risultato. Nessun esito è stato misurato: la valutazione dei risultati, milestone M84, non è stata eseguita e finché non lo sarà Foundry dichiara solo meccanismi (decisione D22). Un'affermazione di meccanismo dice che cosa fa un hook. Non dice che il lavoro sia migliore.

## Che cosa mostrerebbe che funziona

La roadmap pre-registra i test prima che esistano dati. Ognuno ha una fascia di conferma, una di eliminazione e una di inconcludenza, e può cambiare solo prima del suo primo dato.

| Test | Che cosa chiede |
|---|---|
| V1 | Dieci utenti di Claude Code citano, senza essere sollecitati, una regola ignorata dall'agente o un «fatto» senza un test superato? |
| V2 | Riformulano il titolo come «fa rispettare le mie regole» quando lo vedono a freddo? |
| V3 | Cinque persone esterne vedono scattare un gate, o `foundry doctor` passare, entro 30 minuti dall'installazione con il solo README? |
| V4 | Tre di quei cinque hanno ancora Foundry attivo dopo 14 giorni, con un gate scattato in uso reale? |
| V5 | Meno di due prodotti, ufficiali o di terzi possono firmare lo stesso titolo, voce per voce? |
| V6 | L'esecuzione dei risultati (M84) produce un verdetto pubblicato, e Foundry non è peggiore di Claude Code semplice in nessuno strato? |
| V7 | I gate negano almeno l'80% di 30 formulazioni realistiche di affermazioni di completamento? |
| V8 | Le regole Bash bloccano almeno il 90% di un corpus di 50 comandi di aggiramento? |
| V9 | Foundry impedisce almeno il 90% delle regole di CLAUDE.md meccanizzabili che Claude Code semplice ignora? |
| V10 | Almeno il 95% delle forme di scrittura da shell è giudicato come Write e Edit? |
| V11 | L'attenzione raggiunge 5 stelle e 2 issue o discussioni esterne entro 14 giorni da un evento di diffusione? |
| V12 | L'insieme in vetrina resta entro il budget di token pubblicato? |

La Track E è la seconda fonte: nove voci di evidenza dal mondo reale, come le revisioni di professionisti, che il maintainer non può produrre da solo. Una delle nove è soddisfatta.

Al 2026-12-08 nessuno dei dodici test ha prodotto un risultato. Il 2026-12-05 la roadmap registrava nessun utente osservato, quindi V1–V4 non hanno dati da leggere. Le fonti sono `ROADMAP.md` sezione 5.13.1 per V1–V12 e sezione 5.9 per la Track E.

## Che cosa Foundry non è

- Non è uno strumento per Cursor, Codex, Gemini CLI o Copilot. Punta solo a Claude Code, e il supporto multi-harness è rinviato a dopo il rilascio di `1.0.0` e a richieste esterne.
- Non è una sandbox né un controllo certificato. Gli hook sono una cintura di sicurezza.
- Non è un progetto con più di un maintainer.
- Non è la prova che le sessioni producano un lavoro migliore.
- Non è una fonte di pareri legali, certificati di conformità o calcolo delle buste paga. La roadmap rinvia buste paga, penetration test fisici e una dashboard ospitata, ciascuno con la sua ragione.
- Non è un sistema che trasforma il testo del tuo `CLAUDE.md` in regole. Fa rispettare i propri gate.

Le prime quattro voci vengono dall'elenco «non per» del README. Le altre vengono dalla tabella «Non ora» della roadmap, sezione 9, riprodotta nella [pagina della roadmap](/foundry/it/project/roadmap/#non-ora).
