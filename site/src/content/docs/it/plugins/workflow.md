---
title: emberdoor-workflow
description: Abitudini di ingegneria per qualsiasi stack, dall'accordo sul design alla chiusura del branch, in sette skill e un agente revisore.
sidebar:
  order: 3.5
last_reviewed: "2026-12-24"
---

`emberdoor-workflow` accompagna una modifica dall'idea al branch unito: concordare che cosa costruire, pianificarlo, scrivere prima il test, trovare la causa di un errore, ottenere una revisione e chiudere il branch. Funziona con qualsiasi linguaggio ed è adatto anche a chi sviluppa da solo. Contiene 1 agente e 7 skill ed è in incubazione (`incubating`).

Queste skill sono consigli. Il plugin non registra alcun hook, quindi nessuna di esse blocca una chiamata a uno strumento.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-workflow@emberdoor
/plugin enable emberdoor-workflow@emberdoor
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

## Quattro script

`request-review` esegue `review-package.mjs`. Lo script scrive in un unico file un intervallo di commit, rifiuta un intervallo la cui base non è antenata della testa e indica la directory di questo giro di revisione, così nessun giro ne sovrascrive uno precedente. Il file dice anche quanti percorsi non ancora in un commit sono rimasti fuori. Se le impostazioni Git del progetto indicano un programma filtro, dice che non li ha contati, perché contarli lo avvierebbe.

`finish-branch` esegue `review-status.mjs` sui file di tutti i giri. Esce con 0 quando non resta nulla, e con 1 finché vale uno di questi casi:

- Un finding è aperto. Una disposizione lo chiude solo con la sua prova, e solo se viene dal giro del finding o da un giro successivo su un commit che lo contiene. Un finding critico o alto può essere accantonato solo da una persona e non può essere rinviato.
- Il commit corrente, o un commit del branch, non rientra in nessun intervallo revisionato. I commit di merge contano. Un merge del branch di base passa senza revisione solo quando il suo contenuto coincide con il merge automatico di Git; un conflitto risolto, una modifica a mano o il merge di un altro branch ne richiedono una.
- Una revisione elenca qualcosa che non ha giudicato. Ogni voce ha un id. Un agente può chiuderla solo giudicandola: `held` con la prova che il requisito regge, oppure `fixed` con un test. Respingerla o accantonarla richiede una persona, e non si può mai rinviare. Resta finché una di queste disposizioni non la nomina oppure una revisione successiva sugli stessi commit non elenca nulla. Le disposizioni dei finding non la toccano.
- Una revisione dice `not-ready` senza alcun finding e senza elencare nulla. La supera solo una revisione successiva sugli stessi commit.

Ogni revisione indica il suo autore: `reviewer`, `person` o `self`, con il nome di un agente o di un ruolo e mai un indirizzo privato. Lo script legge questo campo, non i nomi dei file. Solo un `reviewer` revisiona i commit. Un'autorevisione conta solo se sullo stesso commit esiste il record di una persona che non ha chiesto modifiche. Il record di una persona, da solo, aggiunge finding e non revisiona nulla.

Esce con 2 quando non è in grado di stabilirlo: un file che non riesce a leggere, un giro che non gli è stato passato ma porta lo stesso nome di branch o ha revisionato un commit di questo branch, due commit o due tipi di autore nella directory di uno stesso giro, nessun commit tra base e testa, un Git precedente alla 2.38 quando occorre ricalcolare un merge, oppure un merge da ricalcolare in un progetto le cui impostazioni Git indicano un programma di merge. Legge ciò che c'è nel repository e nei file di revisione. Non esegue nessuno dei tuoi test. Per ricalcolare un merge, Git scrive oggetti tree. Non avvia nessun programma di merge indicato dal progetto.

### Controlli che lo schema non può esprimere

`record-check.mjs` legge un `design.v1`, un `plan.v2` o un `debug.v1` ed esce con 0 se il record regge, con 1 se non regge e con 2 se non è in grado di stabilirlo. Gli schemi accettano più di quanto accetti lo script, e le loro descrizioni lo dicono.

- Un design non segnato `draft` ha esattamente un approccio scelto e marca ogni comportamento osservato come `keep`, `change` o `drop`.
- Un passo `run` o `verify` di un piano ha un comando e l'output atteso. Un'attività può avere uno `status` (`todo`, `doing`, `done`, `blocked`) e un `modelTier` (`light`, `standard`, `deep`), che è un ruolo e mai il nome di un modello.
- Un record di debug è `fixed` solo con una causa radice e un controllo che falliva prima della correzione. Altrimenti è `mitigated` o `not-reproduced`.

### Dimensione delle attività

`write-plan` esegue anche `size-check.mjs` sul `plan.v2`. È un consiglio: non blocca nulla. Esce con 0 quando le regole reggono, con 1 con una riga per ogni rilievo e con 2 quando non è in grado di stabilirlo, che non vale mai come esito positivo. Due attività sono concorrenti quando nessuna catena di `dependsOn` le collega.

- Ogni attività ha esattamente un file di test, e un passo `run` o `verify` lo nomina nel comando.
- Ogni percorso è un file relativo scritto per intero: niente `*`, `?` o parentesi graffe, niente directory, niente percorsi assoluti, niente `..`. Le parentesi quadre valgono come caratteri.
- Un'attività crea e modifica al massimo 5 file in al massimo 10 passi. I due limiti sono proposti, non misurati.
- Ogni dipendenza esiste e non forma cicli, e ogni interfaccia consumata è prodotta, con la stessa firma, da un'attività della catena di dipendenze.
- Due attività concorrenti non condividono alcun file. I percorsi sono confrontati senza distinguere maiuscole e minuscole.
- Solo un'attività di unione, cioè una che dipende da tutte le altre, esegue un controllo di chiusura.

Legge soltanto il piano, quindi non vede i file che un'attività tocca senza dichiararli, le risorse condivise che non sono file (una porta, un database, la macchina) né se un risultato è davvero uno solo.

### Che cosa copre un'approvazione

Un'approvazione registra chi, quando, il branch o il commit se noti, e `contentHash`. L'hash è lo SHA-256, scritto `sha256:<hex>`, del design senza i campi di primo livello `approval` e `producedBy`, serializzato come JSON UTF-8 senza spazi, con le chiavi degli oggetti ordinate per unità di codice UTF-16 a ogni livello, gli array nel loro ordine e le stringhe e i numeri scritti come li scrive `JSON.stringify` di ECMAScript. Prima di questo, in ogni stringa CRLF e CR diventano LF e il testo viene portato in forma Unicode NFC, così le stesse parole scritte su un altro sistema conservano l'hash. `record-check.mjs --hash` lo stampa. `record-check.mjs --approved` passa solo finché il contenuto ha ancora quell'hash, il design non è una bozza e, con `--branch`, il branch coincide. Un design modificato dopo l'approvazione non è approvato. Nessuno esegue il controllo al posto tuo: nessun hook legge il record.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `code-reviewer` | `sonnet` | `medium` | 40 | solo `Read`, `Grep`, `Glob`, `Bash`, `WebSearch`, `WebFetch`, `mcp:blackboard_write`; strumenti vietati: `Write`, `Edit`, `NotebookEdit`, `Agent` |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `code-reviewer` | Use when the request-review skill dispatches it with a package. Not for security audits. | `review.v2` → `.emberdoor/blackboard/<wave>/code-reviewer.json` |
<!-- gen:agents:end -->

## Skill e sottocomandi

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `debug-root-cause` | `/emberdoor-workflow:debug-root-cause [failing command or symptom]` | `/emberdoor-workflow:debug-root-cause "npm test -- auth fails with a 500"` |
| `finish-branch` | `/emberdoor-workflow:finish-branch [base-branch]` | `/emberdoor-workflow:finish-branch main` |
| `receive-review` | `/emberdoor-workflow:receive-review [review.v2 file or pull request]` | `/emberdoor-workflow:receive-review .emberdoor/blackboard/feat-csv-1a2b3c4/code-reviewer.json` |
| `request-review` | `/emberdoor-workflow:request-review [base-ref]` | `/emberdoor-workflow:request-review main` |
| `shape-change` | `/emberdoor-workflow:shape-change [what you want to change]` | `/emberdoor-workflow:shape-change "export a report as CSV"` |
| `test-first` | `/emberdoor-workflow:test-first [behaviour to implement]` | `/emberdoor-workflow:test-first "quote a field that holds a comma"` |
| `write-plan` | `/emberdoor-workflow:write-plan [design record or requirement]` | `/emberdoor-workflow:write-plan .emberdoor/blackboard/feat-csv/shape-change.json` |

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
- `author.kind`, `decidedBy`, il `by` di un'approvazione e `failedBeforeFix` sono ciò che ha scritto chi ha compilato il record. Un agente può scrivere ciascuno di questi, `human` compreso, e nulla controlla chi ha scritto un record. Dichiarano, non dimostrano.
- `review-status.mjs` si fida di `base` e `head` come li dichiara ciascun file di revisione.
- Un giro cancellato dal disco non viene rilevato.
- Un giro omesso non viene rilevato se il suo branch è stato sia rinominato sia riscritto.
- Un merge driver nelle impostazioni Git del tuo account conta come parte del merge automatico di Git: ciò che scrive passa senza revisione.
