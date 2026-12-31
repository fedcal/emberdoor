---
title: emberdoor-sustainability
description: "Registra quali temi ambientali contano, fissa obiettivi a partire da un valore misurato e calcola un inventario delle emissioni dai tuoi dati. In incubazione."
sidebar:
  order: 10.2
last_reviewed: "2026-12-31"
---

`emberdoor-sustainability` è **in incubazione** e spento di default. Lega una cifra ambientale ai dati che le stanno dietro.

Non dice mai che rispetti una norma o una legge, non definisce mai un progetto a impatto zero e non contiene fattori di emissione.

## Abilitarlo

<!-- gen:enable:start -->
<!-- gen:enable:end -->

## Temi e obiettivi

`set-sustainability-targets` tiene due registri. `materiality-topics` dice quali temi contano, per chi, e che cosa lo mostra.
`reduction-targets` contiene i numeri da cambiare. Un obiettivo senza un valore di partenza viene rifiutato, e uno il cui giorno è
passato senza raggiungere il valore viene segnalato.

## L'inventario

```text title="Prompt di Claude Code"
/emberdoor-sustainability:inventory-emissions data/activity-2026.csv
```

```bash
node scripts/emissions-inventory.mjs data/activity-2026.csv --factors data/factors.json
```

I tuoi dati sono un CSV con `activity`, `quantity`, `unit`, `period` e `source`. I fattori li scegli tu. Ognuno ha una fonte, il giorno in cui è
stato letto e il giorno in cui scade.

| Risultato | Significato |
|---|---|
| 0 | ogni riga è stata calcolata |
| 1 | una riga non si può calcolare, è scritta due volte, è sotto zero o si può leggere in due modi (`1.200`), oppure un fattore è scaduto o non ha una fonte datata. Il totale dice "partial: n of m rows" |
| 2 | manca il file dei fattori, manca quello delle attività o non ha righe, quindi non c'è un totale |

Con `--json` la risposta è un file di inventario. Quando un testo pubblico dice "carbon neutral" o qualcosa di simile, il gate di
[`emberdoor-growth`](/it/plugins/growth/) chiede conferma, a meno che il testo rimandi a un inventario che non è parziale.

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

- Moltiplica i tuoi dati per i tuoi fattori. Non sa se sono quelli giusti, né quali attività hai lasciato fuori.
- Non converte unità e non stima un mese che manca.
- Se una frase si può pubblicare è una domanda legale. Risponde una persona.
