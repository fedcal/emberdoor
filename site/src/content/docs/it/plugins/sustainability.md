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
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-sustainability@emberdoor
/plugin enable emberdoor-sustainability@emberdoor
```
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
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `sustainability-analyst` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `sustainability-analyst` | Use when a funder, a tender or a site needs a project's footprint or an environmental target: turn activity data into an inventory with its boundary and missing rows. Do not use for cloud cost (finops-analyst), a control or a law (compliance-engine), or to word the claim (content-editor). | `handoff.v2` → `.emberdoor/blackboard/<wave>/sustainability-analyst.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `inventory-emissions` | `/emberdoor-sustainability:inventory-emissions <activity.csv> [--factors <factors.json>]` | `/emberdoor-sustainability:inventory-emissions data/activity-2026.csv` |
| `set-sustainability-targets` | `/emberdoor-sustainability:set-sustainability-targets [--check]` | `/emberdoor-sustainability:set-sustainability-targets --check` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `inventory-emissions` | Use when somebody asks for the footprint of a project, a service or a year, or before a climate claim goes into public copy. Ships no factor, converts no unit and fills no gap. Not for cloud cost (emberdoor-economics finops-analyst), for targets (set-sustainability-targets), or for the claim itself (emberdoor-growth). | activity CSV + dated factors -> an inventory with its missing rows named |
| `set-sustainability-targets` | Use when a funder, a tender or a customer asks what you do for the environment, or before anybody writes a public target. Never says that a project follows a framework or a law. Not for the emissions figures (inventory-emissions), for a management system standard (emberdoor-standards), or for public copy (emberdoor-growth). | what the project does + evidence -> materiality-topics and reduction-targets registers, checked |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `inventory-emissions` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `set-sustainability-targets` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Moltiplica i tuoi dati per i tuoi fattori. Non sa se sono quelli giusti, né quali attività hai lasciato fuori.
- Non converte unità e non stima un mese che manca.
- Se una frase si può pubblicare è una domanda legale. Risponde una persona.
