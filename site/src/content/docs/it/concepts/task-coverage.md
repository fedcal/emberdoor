---
title: Come si misura la copertura dei task
description: Perché Foundry conta la quota di task reali e ricorrenti coperti da un reparto invece di contare gli asset, cosa significa "coperto" e le cifre attuali.
last_reviewed: "2026-12-24"
---

Foundry misura il progresso come la quota di task reali e ricorrenti di un reparto che sono coperti, non come numero di agenti e skill (ROADMAP §2.2). Un plugin con quaranta asset e nessun controllo testato per i task che le persone ripetono davvero non ha coperto nulla.

## Il catalogo

Ogni plugin tiene un catalogo in `plugins/<plugin>/references/tasks.json`. Una voce:

```json
{
  "id": "find-overdue-parked-work",
  "title": "Find parked work whose promised review date has passed",
  "driver": "R",
  "source": "references/evidence.md",
  "covered": true,
  "assets": [{ "type": "check", "path": "scripts/review-due.mjs" }],
  "tests": ["test/review-due.test.mjs"]
}
```

- `driver` è `R` (guidato da regole) o `H` (guidato da abitudine). `source` dice da dove viene il task.
- Un task è **coperto** solo se ha un asset di tipo `check` o `skill` e un test elencato che esiste e cita quell'asset per nome di file (una skill per nome di cartella).
- Un `hook` o un `agent` può essere elencato, ma da solo non copre mai un task.
- Un task non coperto resta nel catalogo con `"covered": false` e un `reason`.
- Ogni percorso in `assets[]` e `tests[]` deve esistere, coperto o no. Un puntatore pendente è un errore.

## Il compromesso accettato

"Un test cita l'asset per nome" approssima "un test lo esercita su una fixture". Può sovrastimare la copertura: un test che nomina il file e non verifica nulla conta. La regola è stata scelta perché la lettura rigorosa (eseguire l'asset su una fixture e confrontare) richiede un harness per ogni task che oggi non esiste. Leggi la percentuale come un limite superiore.

## Eseguirlo

```bash
node scripts/task-coverage.mjs [<plugin>]
```

Exit `0` quando ogni catalogo è corretto, `1` quando una voce punta a qualcosa che non esiste o viola una regola, `2` quando un plugin indicato o il suo catalogo manca o non è leggibile, o non esiste alcun catalogo. Un plugin senza catalogo stampa `no catalogue`, mai `0/0`. La CI lo esegue nel job `assets` di `validate.yml`.

<!-- gen:task-coverage:start -->

Output di `node scripts/task-coverage.mjs` (exit 0), generato dai cataloghi in `plugins/*/references/tasks.json`:

```text
Real-task coverage (ROADMAP §2.2)

  foundry-accounting  6/13 covered (46%)  R 6/13 · H 0/0
  foundry-ai          no catalogue
  foundry-assurance   no catalogue
  foundry-business    4/9 covered (44%)  R 2/4 · H 2/5
  foundry-core        no catalogue
  foundry-data        no catalogue
  foundry-deals       no catalogue
  foundry-dev         no catalogue
  foundry-economics   no catalogue
  foundry-games       no catalogue
  foundry-growth      no catalogue
  foundry-legal       no catalogue
  foundry-marketing   no catalogue
  foundry-ops         no catalogue
  foundry-oss         no catalogue
  foundry-people      1/3 covered (33%)  R 0/1 · H 1/2
  foundry-platforms   no catalogue
  foundry-pmo         no catalogue
  foundry-quality     no catalogue
  foundry-research    no catalogue
  foundry-risk        no catalogue
  foundry-sales       no catalogue
  foundry-security    no catalogue
  foundry-service     no catalogue
  foundry-support     no catalogue
  foundry-tax         no catalogue
```

<!-- gen:task-coverage:end -->

`foundry-business` è il catalogo di riferimento. Il suo registro delle azioni è un hook con test su fixture, quindi nella lettura rigorosa resta non coperto; anche i task solo-skill restano non coperti finché una fixture non li esercita.

Vedi [Controlli](/foundry/it/reference/checks/) per il runner e il contratto `check-result.v1`.
