---
title: "Provare la demo delle approvazioni"
description: "Leggere una promozione, annotare una decisione e vedere le attività. Tutti i dati di questa pagina sono inventati."
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

:::caution[Dati inventati]
In questa anteprima tutto ciò che vedi in Approvazioni è inventato: versioni, attività, persone e risultati dei test. Una decisione qui non pubblica e non ferma nulla.
:::

Usa questa pagina per vedere come viene chiesta e mostrata una decisione.

## Leggere una promozione in attesa

Una promozione porta una versione da un ambiente al successivo. La scheda mostra:

- la versione e i due ambienti;
- l'etichetta **Demo** e se una piattaforma fa rispettare la decisione;
- le attività, chi ha chiesto e gli approvatori indicati;
- le prove dei test: unitari, end-to-end e funzionali, ognuna Superati, Falliti o Mancanti.

L'app non verifica chi sono gli approvatori indicati.

## Annotare una decisione

1. In una scheda sotto **In attesa di una decisione** premi **Approva…** o **Rifiuta…**.
2. Leggi la finestra del sistema.
3. Premi **Annulla**, oppure il pulsante che annota la decisione. Annulla è la scelta predefinita.

Non puoi approvare se alcune prove dei test sono fallite o mancano. Puoi comunque rifiutare.

La decisione compare sotto **Decise**, con il nome del tuo account su questo computer. L'app non può verificare chi la sta usando. L'indicazione **Non vincolante** significa che nessuna piattaforma trattiene il rilascio.

La decisione annotata non viene conservata. Riavviando l'app la demo ricomincia.

## Un rilascio trattenuto da una piattaforma

Una scheda **Fatta rispettare da** una piattaforma ha un solo pulsante, **Decidi su** quella piattaforma. Apre una pagina nel browser. L'app non può decidere al suo posto. Nella demo la pagina è un indirizzo di esempio su `example.com`.

## Vedere le attività del ciclo

Sotto le promozioni, **Attività nel ciclo** elenca ogni attività, chi l'ha in carico e la fase: Sviluppo, Revisione o Collaudo. Da qui non si modificano.
