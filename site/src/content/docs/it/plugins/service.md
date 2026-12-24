---
title: foundry-service
description: "Gestione dei servizi: cosa promette ogni servizio in funzione e una revisione di prontezza prima di dichiararlo in esercizio."
sidebar:
  order: 12
last_reviewed: "2026-12-24"
---

`foundry-service` è `incubating` e spento di default. Usa il registro `landscape` di `foundry-dev`, che installa
come dipendenza.

```text
/plugin install foundry-service@foundry
/plugin enable foundry-service@foundry
```

## Portare un sistema in esercizio

Esegui `/foundry-service:transition-to-run`. Tiene due registri.

| Registro | Una riga è |
|---|---|
| `services` | un servizio: sistema, responsabile, orari, obiettivi, canale di supporto, runbook di ripristino, dipendenze |
| `readiness` | una delle sette cose che servono: obiettivi, percorso degli allarmi, ripristino provato, rollback provato, runbook, responsabile raggiungibile, errori noti |

```bash
foundry register check services
foundry register check readiness
```

Un sistema segnato `run` nel landscape senza una voce di servizio è un rilievo. Nella revisione di prontezza una
riga è `evidence-present`, con un file o l'output di un comando, oppure `gap`. Una lacuna resta un rilievo finché
una persona non la accetta con un motivo e una data di scadenza. Anche un servizio dichiarato `in-service` senza
revisione è un rilievo.

I controlli escono con 0 se sono puliti, 1 con rilievi e 2 quando non possono misurare.

## Mai

Non dichiara mai un valore di disponibilità che non abbia calcolato dai tuoi dati, e non gestisce nulla mentre non
ci sei. Un controllo pulito non dice che l'evidenza è sufficiente.

Non ci sono ancora: il report sui livelli di servizio, il blocco sulla scheda di cambiamento, la verifica sul
sistema vivo e la scheda dei problemi.
