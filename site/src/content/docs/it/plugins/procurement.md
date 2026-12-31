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
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-procurement@emberdoor
/plugin enable emberdoor-procurement@emberdoor
```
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
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `sourcing-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `sourcing-analyst` | Use when several suppliers' offers must be compared by criteria and weights a person fixed first, or a supplier is to be replaced. Do not use to choose a technology (tech-scout), price one option (cost-engineer), read the contract (contract-reviewer) or keep the supplier list (keep-vendors). | `adr.v1` → `.emberdoor/blackboard/<wave>/sourcing-analyst.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `keep-vendors` | `/emberdoor-procurement:keep-vendors [--check] [--spend file.csv] [--availability file.csv]` | `/emberdoor-procurement:keep-vendors --check --spend exports/spend.csv` |
| `run-sourcing-event` | `/emberdoor-procurement:run-sourcing-event "<what you need>" [--check]` | `/emberdoor-procurement:run-sourcing-event "customers get every message we send"` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `keep-vendors` | Use when someone asks "what renews soon", "who has our customers' data", "what do we pay for twice", before publishing a list of sub-processors, or once a month. It cancels, pays and claims nothing. Not for reading a contract against your positions (emberdoor-legal review-contract), or for choosing a technology (emberdoor-research evaluate-technology). | contracts, invoices and exports -> vendors and service-terms registers, checked |
| `run-sourcing-event` | Use before buying a service or changing supplier, when one offer is on the table and nobody asked for another, or when somebody must explain a choice later. Never orders, pays, or writes to a supplier. Not for choosing a technology (emberdoor-research evaluate-technology), for reading the contract (emberdoor-legal review-contract), or for the supplier list (keep-vendors). | a need + offers -> four sourcing registers, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `keep-vendors` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/dpa-check.mjs *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/vendor-score.mjs *)`; Strumenti vietati: `mcp__*` |  | no |
| `run-sourcing-event` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Vede solo i fornitori nell'elenco, nel documento e nei file che gli dai.
- `dpa-check.mjs` confronta nomi. Non legge un accordo e non legge testo discorsivo.
- Un rimborso è un calcolo sulle tue condizioni. Il contratto può chiederti di reclamarlo entro un termine.
- `ict-arrangements` è un elenco di lavoro. Il registro ufficiale ha i suoi modelli, nel regolamento di esecuzione (UE) 2024/2956.
