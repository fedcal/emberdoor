---
title: emberdoor-procurement
description: "Tiene un solo elenco dei fornitori con responsabile, dati, accordo, rinnovo e preavviso, e indica quelli che chiedono una decisione adesso. In incubazione."
sidebar:
  order: 7.4
last_reviewed: "2026-12-31"
---

`emberdoor-procurement` è **in incubazione** e spento di default. Risponde a una domanda prima che costi denaro: quale
fornitore chiede una decisione adesso?

Non disdice, non paga e non reclama nulla, e non dice mai che un fornitore è sicuro o che un accordo è sufficiente.

## Abilitarlo

<!-- gen:enable:start -->
<!-- gen:enable:end -->

## Tenere l'elenco

```text title="Prompt di Claude Code"
/emberdoor-procurement:keep-vendors
```

La skill parte da ciò che paghi, non dalla memoria. Tiene fino a tre registri:

| Registro | Che cosa contiene |
|---|---|
| `vendors` | ogni fornitore: chi ne risponde da voi, categoria, dati personali, accordo, rinnovo, preavviso, decisione. JSON oppure `vendors.csv` |
| `service-terms` | i livelli di servizio promessi da un contratto e il rimborso previsto quando non sono rispettati |
| `ict-arrangements` | solo per un'entità finanziaria secondo il regolamento (UE) 2022/2554 (DORA): i suoi contratti per servizi TIC |

```bash
emberdoor.mjs register check vendors
```

Segnala un rinnovo che cade entro il preavviso di quello stesso contratto quando nessuno ha deciso, un rinnovo già passato e
un fornitore che tratta dati personali senza un accordo. Il risultato è **0** se non ha trovato nulla, **1** se ha trovato
qualcosa, **2** se non ha potuto misurare, per esempio perché l'elenco `vendors` non c'è.

## Altri due controlli

| Script | Che cosa confronta |
|---|---|
| `dpa-check.mjs --document <file>` | i sub-responsabili nominati in un documento sulla privacy, in una tabella o in un elenco, con le righe che hanno un accordo. Un nome in una frase o in HTML dà **2** |
| `vendor-score.mjs --spend <csv> --availability <csv>` | ciò che paghi con l'elenco, e la disponibilità misurata con le condizioni registrate. Stampa il rimborso. Un mese scritto due volte, o `0.999` dove serve una percentuale, non viene indovinato |

La skill li esegue entrambi. Due fornitori nella stessa categoria vengono elencati, non segnalati come problema: uno può essere la riserva dell'altro.

## Confrontare le offerte

```text title="Prompt di Claude Code"
/emberdoor-procurement:run-sourcing-event "i clienti ricevono ogni messaggio che inviamo"
```

I criteri e i loro pesi si scrivono prima che qualcuno legga un'offerta. Quattro registri tengono il bisogno, i criteri, le offerte e i
punteggi. `node scripts/sourcing-lint.mjs` stampa il punteggio pesato di ogni offerta. Esce con **1** per un'offerta arrivata prima dei
criteri, per una sola offerta senza un motivo, per un punteggio che manca, per un fornitore scelto a cui manca una cosa obbligatoria, e per uno che tratterà dati personali senza un
accordo. Il
punteggio più alto non è la scelta: è una persona che sceglie, ordina e paga. L'agente `sourcing-analyst` fa questo lavoro all'interno di uno più ampio.

## Agenti

<!-- gen:agents:start -->
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
<!-- gen:hooks:end -->

## Limiti

- Vede solo i fornitori nell'elenco, nel documento e nei file che gli dai.
- `dpa-check.mjs` confronta nomi. Non legge un accordo e non legge testo discorsivo.
- Un rimborso è un calcolo sulle tue condizioni. Il contratto può chiederti di reclamarlo entro un termine.
- `ict-arrangements` è un elenco di lavoro. Il registro ufficiale ha i suoi modelli, nel regolamento di esecuzione (UE) 2024/2956.
