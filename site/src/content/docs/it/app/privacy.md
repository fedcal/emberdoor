---
title: "Privacy: che cosa resta sul computer e che cosa esce"
description: "Che cosa conserva Emberdoor, quali programmi avvia, quali richieste possono uscire dal computer e che cosa non è stato misurato."
sidebar:
  order: 8
last_reviewed: "2026-12-24"
---

Emberdoor non ha un account, statistiche o segnalazioni di errori proprie. Questa pagina descrive che cosa fa il suo codice. Il suo traffico di rete non è stato registrato dall'esterno.

## Che cosa resta sul tuo computer

L'app conserva i dati in `~/.config/dev.federicocalo.foundry`, o sotto `XDG_CONFIG_HOME` se lo hai impostato. I file che vi scrive sono leggibili solo dal tuo account.

| Che cosa | Contenuto |
|---|---|
| Impostazioni | lingua e tema |
| Configurazioni dei progetti | ciò che salvi in Configurazione, e il percorso della cartella del progetto |
| Che cosa ha fatto l'app | ora, operazione ed esito delle ultime 200 voci |
| File degli aggiornamenti | le tue due scelte, la data delle ultime informazioni viste e un nome casuale |

Il nome casuale decide quale parte delle installazioni riceve per prima una versione nuova. Non viene mai inviato.

La finestra dell'app, basata su Chromium, può tenere file propri nella stessa cartella.

La finestra non può raggiungere la rete. Carica solo i file interni all'app e le è negato ogni permesso, come fotocamera o posizione. Il controllo ortografico è spento, quindi non scarica dizionari.

## Che cosa legge e avvia l'app

L'app guarda il computer quando apri un progetto, premi **Controlla di nuovo** o esegui i controlli.

- Avvia la tua shell di login per sapere il `PATH` e dove Claude Code tiene i suoi file. Vengono eseguiti i file di avvio della shell, come in un nuovo terminale.
- Chiede a `node` e `claude` la versione.
- Chiede a Claude Code l'elenco dei plugin installati.
- Esegue `foundry doctor` quando premi **Esegui i controlli**.
- Apre Claude Code quando premi il pulsante, con la cartella e senza messaggi.

I controlli avviano a loro volta altri programmi. `foundry doctor` chiede a `claude` la versione e avvia il server MCP del plugin Foundry. Non è stato misurato se `claude --version` e `claude plugin list` usano la rete.

I programmi che l'app avvia direttamente ricevono un elenco ristretto di variabili d'ambiente. Chiavi e token presenti nell'ambiente dell'app non vengono passati. Claude Code aperto con il pulsante viene avviato dal sistema, da un collegamento, quindi questo elenco non lo riguarda. L'app non apre nessun file che contiene una credenziale.

## Che cosa esce dal tuo computer

### Il controllo degli aggiornamenti dell'app

Un rilascio senza chiavi di aggiornamento non fa richieste per gli aggiornamenti.

Un rilascio con le chiavi chiede a `fedcal.github.io` un elenco firmato delle versioni. Lo chiede poco dopo l'avvio, ogni quattro ore e quando premi **Controlla ora**. Una versione beta legge sia l'elenco stabile sia quello beta. L'anteprima non scarica pacchetti.

GitHub vede il tuo indirizzo internet, l'ora, che la richiesta viene da Emberdoor e quale file viene chiesto. [GitHub Pages registra l'indirizzo del visitatore](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). L'app non invia identificativi né dati su di te o sui tuoi progetti, e toglie l'intestazione con la lingua.

In un rilascio con le chiavi, per spegnerlo scegli **No, solo quando lo chiedo** in Informazioni, oppure [spegnilo per tutto il computer](/foundry/it/app/install/#spegnere-gli-aggiornamenti-per-tutto-il-computer). La prima scelta controlla ancora quando premi il pulsante.

### I collegamenti che premi

Un collegamento si apre nel tuo browser. Il sito che apri vede ciò che vede in ogni visita.

### Claude Code e gli altri programmi

L'app avvia Claude Code, che è un programma di Anthropic e usa la rete per conto suo. Claude Code invia i tuoi messaggi e le risposte del modello al servizio che esegue il modello. Può anche inviare metriche d'uso e segnalazioni di errore, e ha impostazioni proprie per spegnerle. Questa app non le imposta e non le cambia.

Leggi la [pagina di Claude Code sull'uso dei dati](https://code.claude.com/docs/en/data-usage) (letta il 24/12/2026). Dice che cosa viene inviato, per quanto tempo è conservato e come rifiutare.

I comandi delle guide di collegamento li esegui tu. Le loro richieste vanno dal tuo computer alla piattaforma, secondo le sue regole. Vedi [Integrazioni](/foundry/it/integrations/).

## Cancellare i tuoi dati

Cancella l'elenco delle operazioni nella [pagina Informazioni](/foundry/it/app/about/#vedere-ed-eliminare-ciò-che-ha-fatto-lapp). Per cancellare tutto, [elimina la cartella dei dati](/foundry/it/app/install/#rimuovere).
