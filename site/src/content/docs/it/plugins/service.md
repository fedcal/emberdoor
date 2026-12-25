---
title: emberdoor-service
description: "Gestione dei servizi: cosa promette ogni servizio in funzione e una revisione di prontezza prima di dichiararlo in esercizio."
sidebar:
  order: 12
last_reviewed: "2026-12-24"
---

`emberdoor-service` è `incubating` e spento di default. Usa il registro `landscape` di `emberdoor-dev`, che installa
come dipendenza.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core, emberdoor-dev`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-service@emberdoor
/plugin enable emberdoor-service@emberdoor
```
<!-- gen:enable:end -->

## Portare un sistema in esercizio

Esegui `/emberdoor-service:transition-to-run`. Tiene due registri.

| Registro | Una riga è |
|---|---|
| `services` | un servizio: sistema, responsabile, orari, obiettivi, canale di supporto, runbook di ripristino, dipendenze |
| `readiness` | una delle sette cose che servono: obiettivi, percorso degli allarmi, ripristino provato, rollback provato, runbook, responsabile raggiungibile, errori noti |

```bash
emberdoor.mjs register check services
emberdoor.mjs register check readiness
```

Un sistema segnato `run` nel landscape senza una voce di servizio è un rilievo. Nella revisione di prontezza una
riga è `evidence-present`, con un file o l'output di un comando, oppure `gap`. Una lacuna resta un rilievo finché
una persona non la accetta con un motivo e una data di scadenza. Anche un servizio dichiarato `in-service` senza
revisione è un rilievo.

I controlli escono con 0 se sono puliti, 1 con rilievi e 2 quando non possono misurare.

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 2 e le segnalazioni vengono comunque stampate.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `service-manager` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `service-manager` | Use when a system is about to be, or already is, relied on by someone other than its author: its service definition, readiness review and periodic review. Do not use to set objectives (sre-planner), deploy, run an incident, or write a change record. | `handoff.v2` → `.emberdoor/blackboard/<wave>/service-manager.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `transition-to-run` | `/emberdoor-service:transition-to-run` (nessun argomento) | `/emberdoor-service:transition-to-run` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `transition-to-run` | Use before declaring a system in service, or when a system others use has no written contract. Not for writing the objectives (use define-slo), deploying, or running an incident. | landscape, runbooks and SLO files -> services and readiness registers |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `transition-to-run` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Mai

Non dichiara mai un valore di disponibilità che non abbia calcolato dai tuoi dati, e non gestisce nulla mentre non
ci sei. Un controllo pulito non dice che l'evidenza è sufficiente.

Non ci sono ancora: il report sui livelli di servizio, il blocco sulla scheda di cambiamento, la verifica sul
sistema vivo e la scheda dei problemi.
