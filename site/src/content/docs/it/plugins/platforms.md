---
title: foundry-platforms
description: "Piattaforme dei fornitori: quali tocca un progetto, di chi sono i tenant e ogni personalizzazione con l'impatto sugli aggiornamenti."
sidebar:
  order: 13
last_reviewed: "2026-12-24"
---

`foundry-platforms` è `incubating` e spento di default.

```text
/plugin install foundry-platforms@foundry
/plugin enable foundry-platforms@foundry
```

## Registrare una piattaforma

Esegui `/foundry-platforms:record-platform`. Tiene due registri.

| Registro | Una riga è |
|---|---|
| `platform-profile` | un ambiente di una piattaforma: prodotto, edizione, scopo, di chi è il tenant, strumento di esportazione |
| `customisations` | uno scostamento dal prodotto standard: motivo, decisione, responsabile, impatto sugli aggiornamenti |

Le famiglie note sono `sap`, `oracle`, `salesforce`, `servicenow`, `workday` e `microsoft-business`. Una piattaforma
che non riesci a identificare si scrive `not-known` e viene segnalata; non viene mai indovinata. Un tenant di
produzione non tuo richiede un documento di autorizzazione.

```bash
foundry register check platform-profile
foundry register check customisations
```

I controlli escono con 0 se sono puliti, 1 con rilievi e 2 quando non possono misurare.

## Mai

Non afferma mai quali siano le licenze, la roadmap o le condizioni di supporto di un fornitore senza una fonte
datata che puoi aprire. Non accede a un tenant, e il registro non viene confrontato con il tenant.

Non ci sono ancora: il controllo degli accessi da un elenco esportato, il piano di rilascio e la raccolta dei test
di regressione.
