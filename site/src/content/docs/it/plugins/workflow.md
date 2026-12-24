---
title: foundry-workflow
description: Abitudini di ingegneria per qualsiasi stack, dall'accordo sul design alla chiusura del branch, in sette skill e un agente revisore.
sidebar:
  order: 3.5
last_reviewed: "2026-12-24"
---

`foundry-workflow` accompagna una modifica dall'idea al branch unito: concordare che cosa costruire, pianificarlo, scrivere prima il test, trovare la causa di un errore, ottenere una revisione e chiudere il branch. Funziona con qualsiasi linguaggio ed è adatto anche a chi sviluppa da solo. Contiene 1 agente e 7 skill ed è in incubazione (`incubating`).

Queste skill sono consigli. Il plugin non registra alcun hook, quindi nessuna di esse blocca una chiamata a uno strumento.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `foundry-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/foundry
/plugin install foundry-workflow@foundry
/plugin enable foundry-workflow@foundry
```
<!-- gen:enable:end -->

## Il percorso di una modifica

| Passo | Skill | Che cosa resta |
|---|---|---|
| Concordare che cosa costruire | `shape-change` | `design.v1` |
| Pianificare | `write-plan` | `plan.v2` |
| Implementare | `test-first` | un test visto fallire e poi passare |
| Quando qualcosa si rompe | `debug-root-cause` | `debug.v1` e un test di regressione |
| Chiedere la revisione | `request-review`, `code-reviewer` | `review.v2` |
| Rispondere | `receive-review` | una disposizione per ogni finding |
| Chiudere il branch | `finish-branch` | `READY` o `NOT READY`, poi la tua scelta |

Con la scala `solo`, quella predefinita, una modifica piccola può saltare il piano scritto e i passi di approvazione umana. «Piccola» è un giudizio: l'intera modifica sta in un messaggio, non aggiunge interfacce chiamate da altro codice, non cambia dati salvati e non tocca autenticazione, denaro o segreti.

Un design registra almeno due approcci, qualunque sia la sua dimensione. Quando esiste una sola strada, il secondo è non fare nulla oppure la soluzione più semplice, con il motivo per cui è stata scartata; lo schema `design.v1` rifiuta un record con un approccio solo.

## Due script

`request-review` esegue `review-package.mjs`. Lo script scrive in un unico file un intervallo di commit, rifiuta un intervallo la cui base non è antenata della testa e indica la directory di questo giro di revisione, così nessun giro ne sovrascrive uno precedente.

`finish-branch` esegue `review-status.mjs` sui file di tutti i giri. Esce con 0 quando non resta nulla, e con 1 finché vale uno di questi casi:

- Un finding è aperto. Una disposizione lo chiude solo con la sua prova, e solo se viene dal giro del finding o da un giro successivo su un commit che lo contiene. Un finding critico o alto può essere accantonato solo da una persona e non può essere rinviato.
- Il commit corrente, o un commit del branch, non rientra in nessun intervallo revisionato. I commit di merge contano. Un merge del branch di base passa senza revisione solo quando il suo contenuto coincide con il merge automatico di Git; un conflitto risolto, una modifica a mano o il merge di un altro branch ne richiedono una.
- Una revisione elenca qualcosa che non ha giudicato, oppure dice `not-ready` senza alcun finding. Il blocco dura finché una revisione successiva sugli stessi commit non elenca nulla, qualunque sia l'esito dei finding.

I commenti di una persona aggiungono finding, ma non valgono come revisione di alcun commit.

Esce con 2 quando non è in grado di stabilirlo: un file che non riesce a leggere, un giro che non gli è stato passato ma porta lo stesso nome di branch o ha revisionato un commit di questo branch, due commit nella directory di uno stesso giro, nessun commit tra base e testa, oppure un Git precedente alla 2.38 quando occorre ricalcolare un merge. Legge ciò che c'è nel repository e nei file di revisione. Non esegue nessuno dei tuoi test. Per ricalcolare un merge, Git scrive oggetti tree ed esegue gli eventuali merge driver configurati nel repository.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `code-reviewer` | `sonnet` | `medium` | 40 | solo `Read`, `Grep`, `Glob`, `Bash`, `WebSearch`, `WebFetch`, `mcp:blackboard_write`; strumenti vietati: `Write`, `Edit`, `NotebookEdit`, `Agent` |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `code-reviewer` | Use when the request-review skill dispatches it with a package. Not for security audits. | `review.v2` → `.foundry/blackboard/<wave>/code-reviewer.json` |
<!-- gen:agents:end -->

## Skill e sottocomandi

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `debug-root-cause` | `/foundry-workflow:debug-root-cause [failing command or symptom]` | `/foundry-workflow:debug-root-cause "npm test -- auth fails with a 500"` |
| `finish-branch` | `/foundry-workflow:finish-branch [base-branch]` | `/foundry-workflow:finish-branch main` |
| `receive-review` | `/foundry-workflow:receive-review [review.v2 file or pull request]` | `/foundry-workflow:receive-review .foundry/blackboard/feat-csv-1a2b3c4/code-reviewer.json` |
| `request-review` | `/foundry-workflow:request-review [base-ref]` | `/foundry-workflow:request-review main` |
| `shape-change` | `/foundry-workflow:shape-change [what you want to change]` | `/foundry-workflow:shape-change "export a report as CSV"` |
| `test-first` | `/foundry-workflow:test-first [behaviour to implement]` | `/foundry-workflow:test-first "quote a field that holds a comma"` |
| `write-plan` | `/foundry-workflow:write-plan [design record or requirement]` | `/foundry-workflow:write-plan .foundry/blackboard/feat-csv/shape-change.json` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `debug-root-cause` | Use when a test, build or running program misbehaves, or when a fix has already failed once. | symptom -> debug.v1 + regression test |
| `finish-branch` | Use when the work on a branch looks complete. | branch + reviews -> verdict |
| `receive-review` | Use when review comments arrive, from an agent or a person, before changing code. | review.v2 -> dispositions |
| `request-review` | Use after finishing a task or feature and before merging it. | commit range -> review.v2 |
| `shape-change` | Use when starting a feature or behaviour change whose design is not yet agreed. | request -> design.v1 |
| `test-first` | Use before writing code that changes behaviour, in any language. | behaviour -> test + code |
| `write-plan` | Use when a change takes more than one task or will be handed to another agent. | design.v1 -> plan.v2 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `debug-root-cause` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `finish-branch` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `receive-review` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `request-review` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `shape-change` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `test-first` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |
| `write-plan` | ereditato | ereditato | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Nessuna di queste skill è stata verificata nel comportamento con un modello. Gli scenari sono in `evals/assets/` e non sono mai stati eseguiti.
- Nessun prompt viene indirizzato a una skill, nessuna scrittura è confrontata con un record di design e nulla conta le correzioni fallite.
- Non esiste un'impostazione di livello per singola disciplina. Per non usare le skill, disabilita il plugin.
- Una disposizione è ciò che il file dichiara. `review-status.mjs` non esegue il test nominato in una voce `fixed`.
- `review-status.mjs` si fida di `base` e `head` come li dichiara ciascun file di revisione.
- Un giro cancellato dal disco non viene rilevato.
- Un giro omesso non viene rilevato se il suo branch è stato sia rinominato sia riscritto.
- Un merge driver configurato nel repository conta come parte del merge automatico di Git: ciò che scrive passa senza revisione.
