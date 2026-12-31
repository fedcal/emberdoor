---
title: emberdoor-research
description: Ricerca di dominio, valutazione tecnologica, verifica delle affermazioni e ingegneria della documentazione.
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

`emberdoor-research` serve a tech lead, architetti e responsabili della documentazione che hanno bisogno di una risposta difendibile prima che inizi il design: chi sono gli utenti e come il dominio chiama le cose, quale tecnologia scegliere, se una singola affermazione portante è vera, e se un sito di documentazione ha responsabili e gate. Contiene 6 agenti e 9 skill. Quattro dei sei agenti (`docs-architect`, `domain-researcher`, `evidence-verifier`, `tech-scout`) non hanno gli strumenti `Write` ed `Edit` e consegnano i risultati tramite la blackboard.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-research@emberdoor
/plugin enable emberdoor-research@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Il team non sa nominare gli utenti, il flusso di lavoro da sostituire o il vocabolario del dominio.
- Va scelto un framework, un database, una coda, un provider di autenticazione o un vendor di osservabilità e tornare indietro costerebbe caro.
- Un numero, un obbligo normativo o una garanzia di compatibilità sta per entrare in un ADR senza che nessuno l'abbia seguito fino alla fonte.
- Un README che nessuno riesce a seguire, o un sito di documentazione senza architettura dell'informazione, responsabile o gate di build.

## Scegliere l'agente

| Se la domanda è… | Usa | Non |
|---|---|---|
| chi sono gli utenti, il flusso di lavoro attuale, i termini del dominio, come il software qui è già fallito | `domain-researcher` (`fact.v1` di tipo `domain` e `glossary`) | `tech-scout` (non analizza i prezzi dei concorrenti) |
| quale tecnologia, con licenza, segnali di manutenzione, costo di uscita | `tech-scout` (`adr.v1`) | `domain-researcher`; non usarlo per un formatter o per qualsiasi scelta reversibile in un pomeriggio |
| questa singola affermazione è vera | `evidence-verifier` (restituisce `refuted` quando l'affermazione non si può stabilire) | qualunque agente su un intero documento |
| come organizzare, assegnare e proteggere con gate la documentazione | `docs-architect` (`review.v1` per un audit, `plan.v1` per un bootstrap) | `technical-writer` |
| scrivere o rivedere una pagina con quadrante e pubblico assegnati | `technical-writer` | `docs-architect`; mai scrivere a mano un reference che un generatore può produrre |

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `docs-architect` | `opus` | `high` | 80 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `domain-researcher` | `opus` | `high` | 90 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `evidence-verifier` | `opus` | `xhigh` | 80 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `tech-scout` | `opus` | `high` | 90 | tutti gli strumenti tranne `Write`, `Edit`, `NotebookEdit` | memory: project |
| `technical-writer` | `sonnet` | `medium` | 60 | tutti gli strumenti | isolation: worktree, memory: project |
| `technology-strategist` | `opus` | `high` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `docs-architect` | Use when documentation must become a system rather than a folder of markdown — designing the information architecture, mapping audiences to Diátaxis quadrants, choosing and wiring the docs-as-code toolchain, defining versioning and translation strategy, and assigning a named owner and review cadence to every page. Also use to audit an existing docs site against those criteria. Do not use to write or edit page prose; that is technical-writer. | `plan.v1` → `.emberdoor/blackboard/<wave>/docs-architect.json` |
| `domain-researcher` | Use before any code, schema or UI exists, when the team does not yet speak the language of the business it is automating. Establishes who the users actually are, the manual or incumbent workflow being replaced, the domain vocabulary with its real definitions, the regulatory frame, what practitioners themselves call good work, and the documented ways software in this domain has failed before. Emits a domain brief plus fact.v1 entries of type domain and glossary. Do not use for competitor pricing analysis, technology selection, or user-interface research on an existing product. | `fact.v1` → `.emberdoor/blackboard/<wave>/domain-researcher.json` |
| `evidence-verifier` | Use when a single claim is about to become load-bearing — a benchmark number in an ADR, a regulatory obligation, a compatibility guarantee, a vendor SLA, a "framework X supports Y" assertion, or any statistic quoted into a decision. Attempts to refute the claim rather than confirm it, chases every citation to its origin, and returns refuted whenever the claim cannot be established. Do not use to review whole documents, audit code, or check style; it verifies one claim at a time. | `finding.v1` → `.emberdoor/blackboard/<wave>/evidence-verifier.json` |
| `tech-scout` | Use when a technology must be chosen and living with the wrong choice would be expensive — a framework, database, queue, auth provider, observability vendor, or a dependency that will end up in every module. Scores candidates against maintenance signals, licence compatibility, operational burden and exit cost, then emits an adr.v1 recommendation that names the strongest argument against itself. Do not use for picking a formatter, a one-file utility library, or anything reversible in an afternoon. | `adr.v1` → `.emberdoor/blackboard/<wave>/tech-scout.json` |
| `technical-writer` | Use to write or revise a documentation page to a stated house style — task-oriented titles, one idea per paragraph, examples that actually run, no marketing language, terminology drawn from the project glossary. Works on a page whose Diátaxis quadrant and audience are already assigned. Do not use to decide site structure, navigation or ownership, and never to hand-write reference documentation that should be generated. | `review.v1` → `.emberdoor/blackboard/<wave>/technical-writer.json` |
| `technology-strategist` | Use when a project needs a dated view of which technologies it adopts, holds or retires, each pointing at a decision and a dated source. Do not use to compare candidates (tech-scout), decide an architecture (solution-architect) or plan delivery. | `handoff.v2` → `.emberdoor/blackboard/<wave>/technology-strategist.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `api-reference` | `/emberdoor-research:api-reference [--audit \| --generate] [--source openapi\|javadoc\|typedoc\|cli]` | `/emberdoor-research:api-reference --audit --source openapi` |
| `docs-site` | `/emberdoor-research:docs-site [--audit \| --bootstrap] [--path docs/]` | `/emberdoor-research:docs-site --audit --path docs/` |
| `evaluate-technology` | `/emberdoor-research:evaluate-technology <decision to make> [--candidates a,b,c] [--budget-searches N]` | `/emberdoor-research:evaluate-technology "message queue for order events" --candidates kafka,rabbitmq,sqs` |
| `report-survey` | `/emberdoor-research:report-survey [study file]` | `/emberdoor-research:report-survey study.json` |
| `research-domain` | `/emberdoor-research:research-domain <domain or research question> [--jurisdiction XX] [--budget-searches N]` | `/emberdoor-research:research-domain "freight invoicing" --jurisdiction IT` |
| `synthesise-interviews` | `/emberdoor-research:synthesise-interviews <study.json> [--check]` | `/emberdoor-research:synthesise-interviews study/checkout.json --check` |
| `technology-roadmap` | `/emberdoor-research:technology-roadmap` (nessun argomento) | `/emberdoor-research:technology-roadmap` |
| `write-policy-brief` | `/emberdoor-research:write-policy-brief <consultation document or question> [--check <brief.md>]` | `/emberdoor-research:write-policy-brief consultations/data-access.md` |
| `write-readme` | `/emberdoor-research:write-readme [path/to/README.md] [--audit]` | `/emberdoor-research:write-readme README.md --audit` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `api-reference` | Use when reference material is hand-written, drifting, incomplete, or when a public API has no machine-readable contract. Enforces the rule that reference is generated and never hand-maintained. Not for tutorials, how-to guides or explanation pages. | source of truth -> generated reference + review.v1 |
| `docs-site` | Use when a project has scattered markdown, a wiki nobody trusts, or a docs site with no owner and no build gates. Produces a plan.v1 with machine-checkable gates, or a review.v1 when auditing. Not for writing page prose and not for generating API reference. | repository -> plan.v1 \| review.v1 |
| `evaluate-technology` | Use when choosing a framework, database, queue, auth provider, observability vendor or any dependency that will be expensive to remove. Fixes weights before scoring, measures maintenance signals instead of citing popularity, resolves licence compatibility from the repository LICENSE, prices operational burden and exit cost in days, then attacks its own result. Not for reversible choices like a formatter or a one-file utility. | requirement.v1 -> adr.v1 + fact.v1[constraint] |
| `report-survey` | Use when reporting a user survey, a questionnaire or a poll, or before quoting "x% of users" anywhere. It sends no survey and contacts nobody. Not for satisfaction scores tracked over time (emberdoor-support report-experience). | raw responses and study -> figures with n and base |
| `research-domain` | Use when the team cannot name the users, the workflow being replaced, or the domain vocabulary. Fixes the questions first, searches several distinct angles, records every claim with a source tier and two dates, resolves contradictions by rule, and synthesises a domain brief plus fact.v1 entries of type domain and glossary. Not for competitor analysis, pricing, or usability research on an existing product. | research question -> domain brief + fact.v1[] |
| `synthesise-interviews` | Use before interviews or usability sessions, when notes must become findings, or when an insight has no quote behind it. Personal data stays in the project, and participants are codes. Never invents a quote or a participant. Not for survey percentages (report-survey), for grading a business claim (emberdoor-business grade-evidence), or for learning a business domain (research-domain). | a question + transcripts -> plan and located insights, checked |
| `technology-roadmap` | Use when a project has accepted decisions and no single plan of them, or a dependency is reaching end of life. Not for comparing candidates (use evaluate-technology) or for a delivery plan. | accepted ADRs -> technology-roadmap register |
| `write-policy-brief` | Use when a public body asks for comments, when a team must take a public position, or when a decision maker needs two pages. The position is the user's. Never says what a law requires except as a quotation. Not for learning a domain (research-domain), for a tender answer (emberdoor-sales), or for legal advice (emberdoor-legal). | a consultation document + sources -> a brief in four parts, checked |
| `write-readme` | Use when a project has no README, a README that is a wall of badges and marketing, or one where a newcomer cannot get a working result. Includes an anti-pattern list and a measurable first-success gate. Not for full documentation sites and not for API reference. | repository -> README.md + review.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `api-reference` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `docs-site` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `evaluate-technology` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` |  | no |
| `report-survey` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Strumenti vietati: `mcp__*` |  | no |
| `research-domain` | `opus` | `high` | tu o Claude | Strumenti vietati: `Write`, `Edit`, `NotebookEdit` | `emberdoor-research:domain-researcher` | sì |
| `synthesise-interviews` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `technology-roadmap` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `write-policy-brief` | `opus` | `high` | tu o Claude | tutti gli strumenti |  | no |
| `write-readme` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Esempio 1: audit di un sito di documentazione

```text title="Prompt di Claude Code"
/emberdoor-research:docs-site --audit --path docs/
```

`--audit` e `--bootstrap` sono alternative; `--path` indica la radice della documentazione. La skill usa il modello `sonnet`. Il passo 0 fa l'inventario dell'albero prima di formarsi un'opinione. Poi valuta dodici controlli, ciascuno con una gravità: copertura del pubblico (`high`), purezza dei quadranti (`medium`), profondità di navigazione (`medium`), reference generato (`critical`), rigore della build (`high`, superato significa exit 0 senza avvisi e senza rete), integrità dei link (`high`), esempi eseguibili (`high`), gate sulla prosa (`medium`), accessibilità (`high`), ricerca (`medium`), versionamento (`high`) e responsabili e freschezza (`critical`, incluse le pagine presenti nell'albero ma assenti da CODEOWNERS).

Output: un `review.v1` con `dimension: documentation-system` in `.emberdoor/blackboard/<wave>/docs-architect.json`, un `finding.v1` per ogni controllo fallito, ciascuno con un `failureScenario` che descrive un lettore reale davanti alla lacuna. `verdict` è `block` se fallisce un controllo `critical`. La skill valida con `contract_validate` e risponde in al massimo 300 token. `--bootstrap` invece emette un `plan.v1` ordinato con responsabili e gate CI per primi, struttura per seconda, contenuto per ultimo, con ogni `gate` che è un comando con un exit code atteso.

Per controllare soltanto i sorgenti Markdown, esegui lo script incluso nella skill, `skills/docs-site/scripts/doc-consistency.mjs` nella directory del plugin, con la cartella della documentazione come argomento (`node <percorso dello script> docs`). Lo script segnala link relativi e ancore interrotti, file che nessun indice raggiunge, ID definiti due volte, intervalli di ID che un indice non copre più e termini ritirati da una decisione. Gli ultimi tre controlli richiedono `.emberdoor/doc-consistency.json`. Esce con 0 se è tutto pulito, 1 se trova un errore e 2 se non ha potuto misurare.

## Esempio 2: scegliere una coda di messaggi

```text title="Prompt di Claude Code"
/emberdoor-research:evaluate-technology "message queue for order events" --candidates kafka,rabbitmq,sqs
```

`--budget-searches N` limita le ricerche web. La skill usa il modello `opus`. Passi:

1. Fissare dimensioni e pesi prima di nominare i candidati, registrati con data e ora in `.emberdoor/scratch/<session>/weights.md`.
2. Reperire i candidati, compreso quello noioso.
3. Misurare i segnali di manutenzione invece di citare la popolarità.
4. Risolvere la compatibilità di licenza dal LICENSE del repository.
5. Valutare in giorni il carico operativo e il costo di uscita.
6. Assegnare i punteggi, poi attaccare il risultato.
7. Emettere un `adr.v1` con `blackboard_write` (agente `tech-scout`) in `.emberdoor/blackboard/<wave>/tech-scout.json`. Gate 7: l'artefatto valida, le opzioni perdenti sono presenti ed esiste una riga `Strongest argument against:`.

Rifiuta di raccomandare quando l'unico argomento a favore del primo è la diffusione o la familiarità, quando la licenza del progetto è ignota, quando esistono meno di due candidati strutturalmente diversi, quando ogni punteggio sopra 3 è privo di prove, o quando il requisito non ha un criterio di accettazione misurabile. Riporta il blocco invece di raccomandare.

## Resoconto di un sondaggio (prima parte, in incubazione)

```bash
node plugins/emberdoor-research/scripts/report-survey.mjs --study study.json [--check report.md]
```

Lo studio indica un CSV di risposte con una colonna `origin` (`human` o `synthetic`) e le domande
chiuse. Ogni percentuale è stampata con il suo n e la sua base; le righe sintetiche non entrano mai
in un valore; una base inferiore a `research.survey.minBase` (senza valore predefinito) viene
oscurata e l'esito è 2; un campione non probabilistico è descritto come le persone che hanno risposto, non come
la popolazione. Con `--check`, una percentuale nel tuo testo che nessun calcolo produce dà uscita 1.

Limiti: nessuna ponderazione, nessun margine di errore, nessuna domanda a scelta multipla. Un gruppo
oscurato a volte si può ricavare dal totale e dagli altri gruppi. Una percentuale scritta a mano
che coincide per caso con un altro valore passa.

## Un verdetto su un'affermazione

`node <plugin>/scripts/check-verdict.mjs <file finding.v1>` legge il verdetto consegnato da `evidence-verifier`. Rifiuta una fonte dal web
senza indirizzo o senza il giorno di lettura, un'affermazione confermata con una sola prova, e un verdetto che non dice quando
l'affermazione è falsa. Non dice se il verdetto è giusto.

## Prima di fare domande alle persone

`/emberdoor-research:plan-study` tiene due registri: `studies` (la decisione, gli obiettivi, il testo del consenso, dove stanno le
risposte e quando si cancellano) e `study-questions` (ogni domanda con l'obiettivo a cui serve e chi ne ha letto il testo).

```bash
emberdoor.mjs register check studies
emberdoor.mjs register check study-questions
node <plugin>/scripts/check-study.mjs --study st-1 --answers raw.csv --report report.md
```

L'ultimo trova la domanda che non serve a nessun obiettivo e le risposte grezze tenute da git. Nel rapporto cerca indirizzi e-mail,
numeri di telefono, i nomi scritti in una colonna del file delle risposte, le risposte di almeno tre parole e le parti di una risposta
tra virgolette. Indica la riga e non mostra mai che cosa ha trovato. Una colonna che non conosce dà 2, non misurato: dalle il nome della sua domanda,
oppure guardala e aggiungi `--no-names-in "<colonna>"` se non nomina nessuno. Un file di testo non ha colonne, quindi dà 2 anch'esso. Dice che cosa ha cercato, mai che nessuno è riconoscibile: un nome
che non sta in quella colonna, un mestiere, un luogo o una risposta raccontata con altre parole li deve notare una persona, come una domanda che suggerisce la risposta.

## Interviste

`synthesise-interviews` prepara un piccolo studio e scrive osservazioni che citano ciò che le persone hanno detto. `insight-lint.mjs` apre
ogni trascrizione e cerca le parole alla riga o al minuto indicati.

```bash
node scripts/insight-lint.mjs study/checkout.json
```

Esce con `1` quando una citazione non è lì, quando dietro un'osservazione ci sono troppe poche persone, quando il piano è venuto dopo una
sessione, o quando un partecipante è scritto con il nome. Esce con `2` quando non può leggere una trascrizione, o finché
`research.insights` non è impostato, per esempio `{ "minExcerpts": 3, "minParticipants": 2 }`. Non stampa mai una citazione.

## Note di posizione

`write-policy-brief` scrive la risposta a una consultazione pubblica in quattro parti: la domanda, le prove, la posizione, che cosa non si
sa. `node scripts/brief-lint.mjs brief.md` esce con `1` quando manca una parte, quando la posizione afferma una cifra che nelle prove non c'è, quando una prova non ha livello della fonte, link o date, o
quando una frase dice che cosa richiede una legge fuori da una citazione. Non apre le fonti.

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Hook e gate che toccano il lavoro di questo plugin

Questo plugin non registra hook. `emberdoor-core` agisce così ([riferimento hook](/it/reference/hooks/)): `validate-contract` controlla ogni file `adr.v1`, `review.v1` e `fact.v1` in `.emberdoor/blackboard/`; `subagent-firewall` rifiuta una risposta oltre 3 volte `handoffSummaryTokenBudget` (900 token con il default 300), ed è per questo che queste skill limitano da sole le risposte a 300 token; `guard-write` chiede conferma prima di scrivere su un percorso di `protectedPaths`, come un workflow CI.

## Configurazione

Nessuna chiave è specifica di questo plugin. Segue `enforcement`, `protectedPaths` e `handoffSummaryTokenBudget` ([riferimento configurazione](/it/reference/configuration/)); `memory_search` legge `memoryRetrieval`.

## Limiti

- Ogni agente di questo plugin ha `WebSearch` e `WebFetch` e cita ciò che usa; che funzionino dipende dalla sessione. Senza accesso al web gli agenti lavorano dal repository e lo dichiarano invece di inventare fonti.
- `evidence-verifier` verifica un'affermazione alla volta; non è un revisore di documenti, un auditor di codice o un controllo di stile. Restituisce `refuted` per un'affermazione non verificabile, quindi a volte respinge qualcosa di vero.
- `docs-architect` non scrive prosa e `technical-writer` non decide struttura, navigazione o responsabili.
- `tech-scout` non sceglie un formatter né una utility di un solo file.
- `domain-researcher` non fa analisi dei prezzi dei concorrenti, selezione tecnologica o ricerca di usabilità su un prodotto esistente.
- Il reference generabile da OpenAPI, protobuf, Javadoc o TypeDoc lo genera `api-reference`, non si scrive a mano.
- Non scrive codice (`emberdoor-dev`).
