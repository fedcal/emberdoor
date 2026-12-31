---
title: Come si misura la copertura dei task
description: Perché Emberdoor conta la quota di task reali e ricorrenti coperti da un reparto invece di contare gli asset, cosa significa "coperto" e le cifre attuali.
last_reviewed: "2026-12-24"
---

Emberdoor misura il progresso come la quota di task reali e ricorrenti di un reparto che sono coperti, non come numero di agenti e skill (ROADMAP §2.2). Un plugin con quaranta asset e nessun controllo testato per i task che le persone ripetono davvero non ha coperto nulla.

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
- Un task è **coperto** solo se ha un asset di tipo `check` o `skill` e un test elencato che esiste e cita quell'asset per nome di file (una skill per nome di cartella, un controllo anche per nome senza estensione, tra virgolette). Un commento, il titolo di un test e un test saltato non contano.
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

  emberdoor-accounting  6/13 covered (46%)  R 6/13 · H 0/0
  emberdoor-ai          no catalogue
  emberdoor-assurance   no catalogue
  emberdoor-business    4/9 covered (44%)  R 2/4 · H 2/5
  emberdoor-core        no catalogue
  emberdoor-data        no catalogue
  emberdoor-deals       no catalogue
  emberdoor-delivery    no catalogue
  emberdoor-dev         no catalogue
  emberdoor-economics   no catalogue
  emberdoor-games       no catalogue
  emberdoor-growth      no catalogue
  emberdoor-infra       2/4 covered (50%)  R 0/0 · H 2/4
  emberdoor-legal       no catalogue
  emberdoor-marketing   no catalogue
  emberdoor-office      no catalogue
  emberdoor-ops         no catalogue
  emberdoor-oss         no catalogue
  emberdoor-people      1/3 covered (33%)  R 0/1 · H 1/2
  emberdoor-platforms   no catalogue
  emberdoor-pmo         no catalogue
  emberdoor-quality     no catalogue
  emberdoor-research    no catalogue
  emberdoor-risk        no catalogue
  emberdoor-sales       no catalogue
  emberdoor-security    5/7 covered (71%)  R 2/3 · H 3/4
  emberdoor-service     no catalogue
  emberdoor-standards   no catalogue
  emberdoor-support     no catalogue
  emberdoor-tax         no catalogue
  emberdoor-workflow    no catalogue
```

<!-- gen:task-coverage:end -->

`emberdoor-business` è il catalogo di riferimento. Il suo registro delle azioni è un hook con test su fixture, quindi nella lettura rigorosa resta non coperto; anche i task solo-skill restano non coperti finché una fixture non li esercita.

Vedi [Controlli](/it/reference/checks/) per il runner e il contratto `check-result.v1`.
