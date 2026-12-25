---
title: Segui una modifica nei reparti
description: Elenca i file che una modifica di prezzo, politica o mercato deve toccare in ogni reparto, e controlla con git che ognuno sia cambiato o abbia una deroga.
sidebar:
  order: 5
last_reviewed: "2026-12-25"
---

Usa questa pagina quando una decisione deve arrivare in più posti: un prezzo nuovo nel listino, nel catalogo delle vendite, nella
pagina dei prezzi, nelle condizioni e nelle risposte pronte dell'assistenza. Servono git, Node.js 22 o successivo e la modifica su un
ramo suo. Il controllo non fa richieste di rete e non chiama modelli.

Gli esempi scrivono `emberdoor`; il comando completo è nel [riferimento della CLI](/it/reference/cli/).

## 1. Guarda quali reparti tocca

```bash
emberdoor impact links pricing-change
```

Mostra i reparti che devono agire e quelli a cui chiedere. Senza un nome elenca le modifiche che conosce. La matrice è una
proposta: il tuo progetto può non avere tutti i reparti.

## 2. Scrivi il manifesto

Un file JSON, in qualsiasi punto del progetto. Elenca i file veri, a partire dalla cartella del progetto:

```json title="changes/refund-30-days.json"
{
  "schema": "change-impact.v1",
  "producedBy": "Jane Doe",
  "id": "CHG-7",
  "change": { "event": "refund-policy-change", "summary": "Rimborsi entro 30 giorni, non 14.", "files": ["policies/refunds.md"] },
  "departments": [
    { "department": "support", "artefacts": [{ "path": "support/macros/refunds.md" }] },
    { "department": "legal", "artefacts": [{ "path": "legal/terms.md" }] }
  ]
}
```

`change.files` è facoltativo. Indica i file in cui si fa la modifica stessa. Quando uno è cambiato, il controllo chiede anche ogni
file che lo cita con una riga come `policy: policies/refunds.md@3`, che sia elencato o no.

## 3. Esegui il controllo

```bash
emberdoor impact check changes/refund-30-days.json
```

| Uscita | Significato |
|---|---|
| 0 | Ogni file elencato è cambiato su questo ramo, o ha una deroga ancora valida |
| 1 | Almeno uno non è cambiato. Ognuno è indicato |
| 2 | Non misurabile: il manifesto non è valido, oppure git non ha nulla da confrontare |

Confronta l'ultimo commit con il punto in cui il ramo si è staccato da `main` o `master`, qui o su `origin`: vale il più recente. Per un'altra base aggiungi
`--base <ramo>`. Prima fai il commit: una modifica che non è in un commit non conta. In CI scarica tutta la storia.

## 4. Metti in deroga ciò che deve aspettare

Un file che non può ancora cambiare riceve una deroga, con un responsabile, un motivo e l'ultimo giorno in cui vale:

```json
{ "path": "legal/terms.md", "waiver": { "owner": "Jane Doe", "reason": "Le nuove condizioni sono dall'avvocato.", "until": "2027-01-31" } }
```

Dal giorno dopo quella data il controllo fallisce di nuovo.

## Che cosa non ti dice

- Che il testo è giusto. Dice che un file è cambiato; che cosa c'è scritto adesso lo legge una persona.
- Che l'elenco è completo. Un reparto proposto dalla matrice e tralasciato dal manifesto è indicato in una riga `note`, e l'uscita resta 0.
