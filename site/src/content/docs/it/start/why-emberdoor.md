---
title: Perché Emberdoor
description: Perché Emberdoor fa rispettare le regole con hook e schemi invece che con i prompt, come si rapporta ad altri plugin, e che cosa è misurato e che cosa no.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Questa pagina risponde a una sola domanda: perché far rispettare le regole con gli hook invece di
chiederle in un prompt. Per ciò che l'applicazione delle regole non può fare, leggi i
[Limiti](/it/start/limits/).

## La posizione

Un prompt chiede al modello di seguire una regola. Gli utenti di Claude Code segnalano che una
regola obbligatoria in `CLAUDE.md` non sopprime in modo affidabile il comportamento che nomina
([anthropics/claude-code#65961](https://github.com/anthropics/claude-code/issues/65961)). Un hook
gira che il modello si ricordi della regola o no.

Emberdoor applica così un insieme fisso di regole. Un hook `Stop` nega un breve elenco di frasi in
inglese, come "all tests pass", quando nel turno non è riuscito alcun controllo che conosce, e registra in una ricevuta che cosa è stato eseguito.
`blackboard_write` rifiuta un passaggio di consegne fra agenti che non rispetta il suo JSON Schema
versionato. Emberdoor non fa rispettare testo arbitrario del tuo `CLAUDE.md`; i
[Limiti](/it/start/limits/) elencano le regole e dove ciascuna si ferma.

È un'affermazione sul meccanismo. Non dice che le sessioni producano lavoro migliore.

## Quando basta un prompt

Basta un prompt o una metodologia quando hai visto l'agente seguire la regola nelle tue sessioni ogni volta, e un errore costa poco. Se un test saltato costa più di una riesecuzione, o hai visto la regola ignorata, serve un hook. Scrivere un tuo hook `Stop` di 30 righe è una scelta valida, e il gate di completamento da solo è proprio questo. Le frasi che rifiuta per impostazione predefinita sono: `all tests pass`, `tests are passing`, `everything works`, `it works now`, `fixed the bug`, `fixed the issue`, `build is green`, `build green`, `build is passing`, `build passing`, `verified and working`, `verified and passing`, `verified that it works`, `verified that they pass`, `verified that everything works`, `ready to merge`, `ready to ship`, `ready to deploy`, `fully working` e `done and tested`. Il valore di Emberdoor è l'insieme: gate, contratti e memoria governata che lavorano insieme.

## Come si rapporta a superpowers ed ECC

Emberdoor ha adottato le capacità di superpowers come propri requisiti, e la maggior parte non è ancora costruita; il confronto requisito per requisito è in [Emberdoor e superpowers](/it/project/emberdoor-and-superpowers/).

[ECC](https://github.com/affaan-m/ECC) è un pacchetto più grande, con un catalogo più ampio e
adattatori per altri strumenti. Se ti servono Cursor, Codex o Gemini CLI, o un catalogo da cui
copiare, usa ECC. Emberdoor funziona solo con Claude Code. Questa pagina non cita cifre dei
concorrenti, perché invecchiano; leggi il repository di ciascun progetto per i numeri attuali.

## Che cosa è misurato e che cosa no

Misurato:

- I conteggi di asset e le date di revisione di questo sito. `node scripts/validate-assets.mjs`
  fallisce quando una cifra diverge.
- Il meccanismo. La suite di test del repository contava 5218 test superati e 0 falliti il
  2026-12-24 (`node --test 'plugins/*/test/*.test.mjs'`, macOS). Dice che i gate fanno ciò per cui
  sono scritti. Non dice se aiutano.
- La CI gira su Linux, Windows e macOS (`.github/workflows/validate.yml`).

Non misurato, al 2026-12-05:

- I risultati sui compiti. Nessuna prova confronta una sessione con Emberdoor e una senza. La
  valutazione dei risultati è progettata e non è stata eseguita. È l'argomento più forte contro
  Emberdoor.
- L'adozione. Nessun utente esterno è stato misurato.
- I «dieci minuti» del quickstart su una macchina pulita per ciascun sistema operativo.

## Punti deboli

- Un solo manutentore, quindi il bus factor è uno.
- L'adozione non è dimostrata.
- Emberdoor non è nella directory ufficiale di Anthropic, quindi l'installazione richiede
  un'aggiunta di marketplace.
- Una superficie più ampia da mantenere di una piccola metodologia, mentre lo schema dei plugin di
  Claude Code continua a cambiare.

## Dopo

[Installalo](/it/start/installation/), oppure leggi la [guida rapida](/it/start/quickstart/).
