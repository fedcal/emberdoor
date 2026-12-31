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

Output di `node scripts/task-coverage.mjs` (exit 1), generato dai cataloghi in `plugins/*/references/tasks.json`:

```text
Real-task coverage (ROADMAP §2.2)

  emberdoor-accounting      10/13 covered (77%)  R 10/13 · H 0/0
  emberdoor-ai              no catalogue
  emberdoor-assurance       no catalogue
  emberdoor-business        14/19 covered (74%)  R 2/4 · H 12/15
  emberdoor-core            no catalogue
  emberdoor-data            no catalogue
  emberdoor-deals           no catalogue
  emberdoor-delivery        no catalogue
  emberdoor-dev             no catalogue
  emberdoor-economics       no catalogue
  emberdoor-games           no catalogue
  emberdoor-graph           no catalogue
  emberdoor-growth          no catalogue
  emberdoor-infra           4/4 covered (100%)  R 0/0 · H 4/4
  emberdoor-legal           no catalogue
  emberdoor-marketing       no catalogue
  emberdoor-mobile          6/7 covered (86%)  R 0/0 · H 6/7
  emberdoor-office          no catalogue
  emberdoor-ops             no catalogue
  emberdoor-oss             no catalogue
  emberdoor-people          6/6 covered (100%)  R 4/4 · H 2/2
    ✗ emberdoor-people: task "close-access-of-leavers": its tests mention none of its assets, so nothing shows they exercise them
  emberdoor-platforms       no catalogue
  emberdoor-pmo             no catalogue
  emberdoor-procurement     5/5 covered (100%)  R 2/2 · H 3/3
    ✗ emberdoor-procurement: task "see-renewals-in-time": its tests mention none of its assets, so nothing shows they exercise them
    ✗ emberdoor-procurement: task "list-ict-contracts-of-a-financial-entity": its tests mention none of its assets, so nothing shows they exercise them
  emberdoor-quality         no catalogue
  emberdoor-research        no catalogue
  emberdoor-risk            no catalogue
  emberdoor-sales           no catalogue
  emberdoor-security        13/13 covered (100%)  R 5/5 · H 8/8
    ✗ emberdoor-security: task "stop-an-active-test-without-permission": its tests mention none of its assets, so nothing shows they exercise them
  emberdoor-service         no catalogue
  emberdoor-standards       no catalogue
  emberdoor-support         no catalogue
  emberdoor-sustainability  2/2 covered (100%)  R 0/0 · H 2/2
    ✗ emberdoor-sustainability: task "choose-topics-and-targets": its tests mention none of its assets, so nothing shows they exercise them
  emberdoor-tax             no catalogue
  emberdoor-workflow        no catalogue

A catalogue entry is broken. Fix the pointer; never delete a task to raise the ratio.
```

<!-- gen:task-coverage:end -->

`emberdoor-business` è il catalogo di riferimento. Il suo registro delle azioni è un hook con test su fixture, quindi nella lettura rigorosa resta non coperto; anche i task solo-skill restano non coperti finché una fixture non li esercita.

Vedi [Controlli](/it/reference/checks/) per il runner e il contratto `check-result.v1`.
