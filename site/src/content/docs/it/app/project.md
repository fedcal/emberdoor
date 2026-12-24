---
title: "Aprire un progetto ed eseguire i controlli di Foundry"
description: "Vedere che cosa è installato, aprire Claude Code nella cartella e leggere il risultato di foundry doctor."
sidebar:
  order: 3
last_reviewed: "2026-12-24"
---

Usa la pagina **Progetto** per sapere se un progetto è pronto. Ti serve la cartella di un progetto.

## Aprire o cambiare progetto

1. Premi **Apri la cartella di un progetto**, o **Apri un'altra cartella**.
2. Scegli la cartella.

L'app mostra nome e percorso completo. Se in Configurazione ci sono modifiche non salvate, l'app ti avvisa prima. Premi di nuovo il pulsante per uscire senza salvarle.

## Vedere che cosa c'è sul computer

Sotto **Su questo computer** ci sono tre schede, per Claude Code, il plugin Foundry e Node.js.

| Stato | Significato |
|---|---|
| Trovato | Il programma ha risposto. Accanto c'è la versione. |
| Non trovato | L'app non lo ha trovato. La scheda dice che cosa fare. |
| Troppo vecchio | Node.js è precedente alla versione 22. |
| Non si sa | C'è o potrebbe esserci, ma l'app non è riuscita a interrogarlo. |

Premi **Controlla di nuovo** dopo aver installato qualcosa.

La scheda del plugin indica il marketplace di provenienza. Compare un avviso se il nome non è `foundry`. Verifica di fidarti della provenienza del plugin. Un nome uguale è un indizio, non una prova.

## Aprire Claude Code nel progetto

1. Nella scheda di Claude Code premi **Apri Claude Code in questa cartella**.
2. Il sistema apre Claude Code in un terminale, nella cartella del progetto.

L'app non invia alcun messaggio. Se il sistema non sa ancora aprire Claude Code, avvialo una volta in un terminale, mandagli un messaggio qualsiasi e riprova.

## Eseguire i controlli

1. Sotto **Controlli di Foundry** premi **Esegui i controlli**.
2. Aspetta. L'app ferma i controlli dopo un minuto.

L'app esegue `foundry doctor` dal plugin installato, non da una copia dentro il progetto. Guarda la tua cartella, o la più vicina sopra di essa che contiene Foundry o Git.

## Leggere il risultato

| L'app dice | Significato |
|---|---|
| Tutti i controlli sono superati | Ogni controllo è stato eseguito ed è superato. |
| Alcuni controlli sono falliti | Almeno uno è fallito. Le righe fallite sono in testa. |
| Nessun controllo è fallito, ma alcuni non hanno potuto misurare | Non è un esito positivo. Leggi le righe **Non misurato**. |
| Il risultato non si legge | Non vale come superato. Il Foundry installato potrebbe essere più recente dell'app. |
| I controlli non sono partiti | Il messaggio dice perché. Vedi [problemi e risposte](/foundry/it/app/problems/#i-controlli-non-partono). |

Le righe dei controlli sono scritte da Foundry, in inglese.
