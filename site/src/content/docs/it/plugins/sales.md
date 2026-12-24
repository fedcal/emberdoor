---
title: foundry-sales
description: "Controlla un listino, le sue promozioni e l'esportazione prodotti di un negozio rispetto al prezzo minimo che scegli tu. In incubazione."
sidebar:
  order: 7.7
last_reviewed: "2026-12-24"
---

`foundry-sales` è **in incubazione** e disattivato per impostazione predefinita. La prima parte fa
una cosa sola: prima che uno sconto venga pubblicato, dice se una combinazione di offerte porta un
prodotto sotto il prezzo più basso che accetti.

Non decide mai un prezzo, non dice mai che un'offerta è lecita da qualche parte e non contatta mai
un cliente.

## Che cosa tieni

| Registro | Una riga è | Il controllo segnala |
|---|---|---|
| `price-book` | un prodotto in una valuta | due prezzi per lo stesso prodotto, un minimo superiore al prezzo, nessuno che lo abbia deciso |
| `promotions` | un'offerta | condizioni o date mancanti, un'offerta finita ancora segnata come attiva, un'offerta attiva senza approvazione |

Sono due file JSON in `.foundry/registers/`, controllati da `foundry.mjs register check`.

## Gli altri due controlli

```bash
node plugins/foundry-sales/scripts/check-price-floor.mjs --root .
node plugins/foundry-sales/scripts/check-catalogue.mjs --root . --export products.csv
```

Il primo somma le offerte cumulabili negli stessi giorni, nell'ordine peggiore per chi vende (prima
le percentuali, poi gli importi), e confronta il risultato con il minimo scritto sulla riga del
listino, oppure con `sales.promotions.priceFloor.percentOfPrice`. Contano anche le bozze, quindi la
segnalazione arriva prima della pubblicazione.

Il secondo confronta con il listino un'esportazione CSV o JSON del negozio (`product`, `price`,
`currency`, `availability`, più le colonne in `sales.catalogue.requiredAttributes`). I valori di
disponibilità ammessi stanno in `sales.catalogue.availability`.

Nessuna impostazione ha un valore predefinito. Uscita 0: nessuna segnalazione; 1: c'è una
segnalazione; 2: non è stato possibile misurare.

## Limiti

- Il confronto avviene prima di arrotondamenti, imposte e spedizione.
- Un'offerta assente dal registro non viene vista e il negozio online non viene mai letto.
- Il controllo del prezzo minimo legge i registri JSON, non la loro forma a foglio di calcolo.
- Il listino contiene il prezzo di oggi. Le versioni del listino e la scheda d'impatto di una
  promozione modificata non sono state realizzate.
- Non realizzati: la scheda di strategia dei prezzi, quella delle opzioni di monetizzazione e
  l'analista dei prezzi.
