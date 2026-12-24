---
title: "Problemi e risposte"
description: "Che cosa fare quando Emberdoor non si installa, non parte, non trova un programma o non esegue i controlli."
sidebar:
  order: 9
last_reviewed: "2026-12-24"
---

Cerca il tuo problema qui sotto. Se non c'è, [apri una segnalazione](https://github.com/fedcal/foundry/issues). Vedi tutto il testo prima di inviarlo, quindi togli ciò che non vuoi condividere. Per un problema di sicurezza segui la [pagina sulla sicurezza](/foundry/it/project/security/).

## Il pacchetto non si installa

Controlla che il computer sia x86 a 64 bit: `dpkg --print-architecture` deve stampare `amd64`. Installa con `sudo apt install ./<file>`, con `./` davanti, così `apt` installa anche le librerie.

## L'app non parte

Esegui `emberdoor` in un terminale e leggi che cosa scrive. Una riga come `refused: --no-sandbox` significa che l'hai avviata con un'opzione. L'app installata non ne accetta. Avviala senza opzioni.

## L'app non parte più dopo un aggiornamento

Scarica l'ultimo rilascio, verificalo e installalo sopra il vecchio. Le impostazioni restano. Controlla nei rilasci se una versione è stata ritirata.

## Claude Code, Node.js o il plugin risultano "Non trovato"

L'app legge il `PATH` della tua shell di login. Apri un nuovo terminale ed esegui `claude --version` e `node --version`. Se lì rispondono, premi **Controlla di nuovo**. Altrimenti installa prima il programma.

## Il plugin Foundry risulta "Non si sa"

Claude Code manca, si è fermato con un errore o non ha elencato i plugin. Esegui `claude plugin list` nella cartella del progetto e leggi che cosa dice. Aggiorna Claude Code e premi **Controlla di nuovo**.

## I controlli non partono

| L'app dice | Che cosa fare |
|---|---|
| il plugin Foundry non è stato trovato | [Installa foundry-core](/foundry/it/start/installation/). |
| questa versione del plugin è troppo vecchia | Aggiorna il plugin in Claude Code a una versione successiva alla 0.3.4. |
| Node.js è troppo vecchio, o non è stato trovato | Installa Node.js 22 o successivo. |
| non sono finiti entro un minuto | Esegui `foundry doctor` da Claude Code per vedere dove si ferma. |
| scrivevano troppo | Esegui `foundry doctor` da Claude Code e leggi tutto il risultato. |

## Claude Code non si apre

Se l'app dice che il sistema non sa come aprirlo, avvia Claude Code una volta in un terminale, mandagli un messaggio e riprova. Se la cartella non si può aprire da un collegamento, esegui `claude` lì da un terminale.

## L'app non legge la mia configurazione

Un file danneggiato viene conservato. Salvando se ne scrive uno nuovo accanto. Una configurazione salvata da una versione più recente dell'app non viene letta né cambiata: aggiorna l'app.

## "Non ci sono ancora informazioni sugli aggiornamenti"

L'app non ha trovato un elenco pubblicato delle versioni. Controlla i [rilasci](https://github.com/fedcal/foundry/releases?q=desktop-v). Gli altri messaggi sugli aggiornamenti dicono che non è stato installato nulla. La versione installata resta com'è.
