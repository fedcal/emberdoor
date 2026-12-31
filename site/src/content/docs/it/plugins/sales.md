---
title: emberdoor-sales
description: "Controlla un listino, le sue promozioni e l'esportazione prodotti di un negozio rispetto al prezzo minimo che scegli tu. In incubazione."
sidebar:
  order: 7.7
last_reviewed: "2026-12-31"
---

`emberdoor-sales` è **in incubazione** e disattivato per impostazione predefinita. La prima parte fa
una cosa sola: prima che uno sconto venga pubblicato, dice se una combinazione di offerte porta un
prodotto sotto il prezzo più basso che accetti.

Non decide mai un prezzo, non dice mai che un'offerta è lecita da qualche parte e non contatta mai
un cliente.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-sales@emberdoor
/plugin enable emberdoor-sales@emberdoor
```
<!-- gen:enable:end -->

## Che cosa tieni

| Registro | Una riga è | Il controllo segnala |
|---|---|---|
| `price-book` | un prodotto in una valuta | due prezzi per lo stesso prodotto, un minimo superiore al prezzo, nessuno che lo abbia deciso |
| `promotions` | un'offerta | condizioni o date mancanti, un'offerta finita ancora segnata come attiva, un'offerta attiva senza approvazione |

Sono due file JSON in `.emberdoor/registers/`, controllati da `emberdoor.mjs register check`.

## Gli altri due controlli

```bash
node plugins/emberdoor-sales/scripts/check-price-floor.mjs --root .
node plugins/emberdoor-sales/scripts/check-catalogue.mjs --root . --export products.csv
```

Il primo somma le offerte cumulabili negli stessi giorni, prima le percentuali e poi gli importi. Se il
negozio somma due percentuali o le applica una dopo l'altra viene chiesto
(`sales.promotions.percentCombination`: `added` o `one-after-another`); senza risposta l'esito è 2. Poi e confronta il risultato con il minimo scritto sulla riga del
listino, oppure con `sales.promotions.priceFloor.percentOfPrice`. Contano anche le bozze, quindi la
segnalazione arriva prima della pubblicazione.

Il secondo confronta con il listino un'esportazione CSV o JSON del negozio (`product`, `price`,
`currency`, `availability`, più le colonne in `sales.catalogue.requiredAttributes`). I valori di
disponibilità ammessi stanno in `sales.catalogue.availability`. Un prodotto del listino che manca
dall'esportazione è una segnalazione.

Nessuna impostazione ha un valore predefinito. Uscita 0: nessuna segnalazione; 1: c'è una
segnalazione; 2: non è stato possibile misurare.

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 1 e dice che cosa non ha misurato. In quel caso `check-catalogue.mjs` e `check-price-floor.mjs` escono ancora con 2, e stampano le segnalazioni.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `pricing-analyst` | `opus` | `high` | 40 | tutti gli strumenti tranne `NotebookEdit` |  |
| `revenue-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `pricing-analyst` | Use when a project is about to charge for the first time or to change how it charges, to compare charging models on the same assumptions and record the choice. Do not use to model a price already chosen (business-case-analyst), to check a price list or discount (revenue-analyst) or to position the product (positioning-strategist). | `adr.v1` → `.emberdoor/blackboard/<wave>/pricing-analyst.json` |
| `revenue-analyst` | Use when a price list, promotion or product export must be read before a discount or price change, saying which findings matter and what else the change touches. Do not use to choose a price or a way of charging (pricing-analyst, business-case-analyst) or write the announcement. | `handoff.v2` → `.emberdoor/blackboard/<wave>/revenue-analyst.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `check-promotions` | `/emberdoor-sales:check-promotions [shop export file]` | `/emberdoor-sales:check-promotions exports/products.csv` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `check-promotions` | Use before publishing a discount or a coupon, when two offers can be combined, or after exporting a product catalogue. It sets no price, publishes nothing and contacts no customer. Not for what to charge (emberdoor-economics business-plan) or the wording of the announcement. | price list and offers -> registers, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `check-promotions` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Il confronto avviene prima di arrotondamenti, imposte e spedizione.
- Un'offerta assente dal registro non viene vista e il negozio online non viene mai letto.
- Il controllo del prezzo minimo legge i registri JSON, non la loro forma a foglio di calcolo.
- Il listino contiene il prezzo di oggi. Le versioni del listino e la scheda d'impatto di una
  promozione modificata non sono state realizzate.
- Non realizzati: la scheda di strategia dei prezzi, quella delle opzioni di monetizzazione e
  l'analista dei prezzi.

## Altri controlli

Ogni script sta nella cartella `scripts/` del plugin, si esegue con `node`, non scrive alcun file e risponde 0, 1 o 2. L’intestazione dice quali file e colonne legge.

| Script | Che cosa controlla |
|---|---|
| `check-pipeline.mjs --export <csv>` | fase, responsabile e data di chiusura, importo e valuta, contratto, permanenza nella fase |
| `won-to-intent.mjs --export <csv> --quote <json>` | una trattativa vinta come riga di `invoice-intents` |
| `forecast.mjs --deals <csv> --history <csv> --subscriptions <csv>` | ricavi ricorrenti, previsione per categoria e il suo errore passato |
| `deal-check.mjs --deals <csv> --policy <json>` | sconti entro l’autorità di chi li concede |
| `proposal-trace.mjs --proposal <file>` | ogni importo viene da una stima o da una versione del listino |
| `check-price-versions.mjs` | un cambio di prezzo è registrato con il suo manifesto di impatto |
| `wtp.mjs --responses <csv> --plan <json>` | disponibilità a pagare, solo da risposte grezze |
| `monetisation-lint.mjs <folder>` | opzioni su ipotesi comuni, nessun prezzo basato su opinioni |
| `answers-lint.mjs --answers <csv>` | le risposte ai questionari poggiano su evidenze recenti |

## Che cosa il reparto non fa mai

Non decide un prezzo, non approva uno sconto, non contatta un cliente e non invia una risposta.
Sono istruzioni e limiti degli script, non un blocco: una persona controlla comunque il risultato.
