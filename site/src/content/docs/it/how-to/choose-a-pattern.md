---
title: Scegliere un pattern software, o nessuno
description: Parti dal problema e da un numero, confronta ogni pattern con una semplice funzione e registra la scelta in una forma che un controllo può rifiutare.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Usa questa pagina quando il codice dentro un programma è difficile da cambiare e qualcuno propone un
pattern, un'interfaccia o un nuovo strato.

Prerequisiti: il plugin `emberdoor-dev` e Node.js 22 o successivo.

## Descrivi il problema, non il pattern

```text title="Prompt di Claude Code"
/emberdoor-dev:choose-pattern ogni nuovo corriere costringe a modificare una funzione di 300 righe
```

La skill chiede ciò che manca: che cosa cambia e quanto spesso, chi ne subisce le conseguenze, e da uno a
tre obiettivi con un numero, come «un nuovo corriere in un giorno». Senza, non propone nessun pattern.

## Leggi prima il prezzo

Ogni voce del catalogo comincia dalla cosa più semplice da provare:

```text
Strategy (object; easy to undo)
  Try first:   A function passed as an argument, or a map from a name to a function.
  Resolves:    The same step has to be done in several ways, and which way is known only at run time.
  Costs:       One more name to follow between the call and the code that runs; callers must know how the ways differ.
  Not when:    There are two ways that rarely change, or only one exists.
  Wrong if:    Classes with one method and no state; a second way that never came.
```

Riporta anche la forma usuale in Python, Go e TypeScript, e la pagina su cui si basa la voce, con il giorno
in cui è stata letta. Le famiglie sono: a oggetti, funzionali, concorrenza, architetturali, distribuiti,
dati, stato del front-end e agenti AI. Outbox, saga, retry e circuit breaker appartengono a
`integration-architect`, e la voce ti manda lì.

## Lascia che la scelta possa essere rifiutata

La skill scrive la scelta in un piccolo file e la controlla. Il controllo la rifiuta quando:

- non c'è nessuna forza in gioco, oppure un obiettivo non ha un numero;
- «nessun pattern» non è stato confrontato, oppure nessun numero lo esclude;
- una strategy, un observer, ports and adapters o un repository ha una sola implementazione e nessuno ha
  indicato la seconda.

Una scelta facile da annullare richiede una riga nella modifica. Una difficile da annullare richiede una
decisione scritta e un comando che fallisce quando il codice smette di seguirla.

## Che cosa non fa

- Il controllo vede se il ragionamento è completo. Non può vedere se è vero.
- Non riconosce i pattern che il tuo codice usa già. Per questo la skill legge il codice.
- Riguarda il disegno dentro un solo programma. Per sistemi che si scambiano dati chiedi a
  `integration-architect`.
