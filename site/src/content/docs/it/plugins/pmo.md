---
title: emberdoor-pmo
description: "Governo di roadmap e milestone, salute del backlog, requisiti, rischi, eventi Scrum, metriche di flusso, operazioni sui tracker e reportistica di stato."
sidebar:
  order: 6
last_reviewed: "2026-12-08"
---

`emberdoor-pmo` serve a responsabili tecnici e project manager che hanno bisogno di requisiti, roadmap, backlog, registro dei rischi e stato verificabili contro il repository e il tracker. Ogni output è un artefatto di contratto (`requirement.v1`, `plan.v1`, `risk.v1`, `tracker-item.v1`), quindi una roadmap o un registro dei rischi si controllano a macchina invece di essere una slide. Contiene 10 agenti e 12 skill.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-pmo@emberdoor
/plugin enable emberdoor-pmo@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- I requisiti esistono solo come conversazione e "fatto" si decide a posteriori.
- La roadmap ha date ma nessun criterio di uscita, nessuna analisi delle dipendenze e nessuna capacità dichiarata.
- Il backlog contiene voci che nessuno prenderà in carico e duplicati che nessuno ha notato.
- I rischi si discutono ma non hanno responsabile, probabilità per impatto in denaro o tempo, né data di revisione.
- Qualcuno sta per impegnarsi su una sola data di consegna senza throughput misurato.
- Il lavoro vive in Jira, Linear o GitLab e ogni report va ricostruito a mano per ciascuno strumento.

## Scegliere l'agente

| Se la domanda è… | Usa | Non |
|---|---|---|
| che cosa deve fare il sistema, con criteri verificabili | `requirements-analyst` (`requirement.v1`) | `roadmap-planner` (sequenza), `backlog-manager` (meccanica del grooming) |
| in che ordine, con quali criteri di uscita e capacità | `roadmap-planner` (`plan.v1`) | `backlog-manager` (la scomposizione a livello di sprint non è del planner) |
| il backlog è sano: splitting, definition of ready, limiti WIP | `backlog-manager` | `requirements-analyst` |
| quando sarà finito | `flow-analyst` (una distribuzione, mai una data) | `delivery-reporter` (riporta, non prevede) |
| che cosa dire agli stakeholder questa settimana | `delivery-reporter` | `flow-analyst` |
| che cosa può andare storto, con responsabile e costo | `risk-manager` (`risk.v1`) | `security-architect` in `emberdoor-dev` (threat model di sicurezza) |
| come condurre Planning, Daily, Review, Retrospective | `scrum-facilitator` | `flow-analyst` |
| leggere o modificare issue su GitHub, Jira, Linear o GitLab | `tracker-operator` (`tracker-item.v1`) | `github-operator` (meccanica del repository: label, ruleset, Projects v2, branch protection) |
| quale canale Slack, quali eventi, quali scope | `slack-operator` | `delivery-reporter` |

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `backlog-manager` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `delivery-reporter` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `flow-analyst` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `github-operator` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `requirements-analyst` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `risk-manager` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `roadmap-planner` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `scrum-facilitator` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `slack-operator` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `tracker-operator` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `backlog-manager` | Use to keep a backlog healthy — splitting oversized items with SPIDR, enforcing definition of ready and definition of done, applying WIP limits, retiring ageing items, detecting duplicates, and rejecting anything without acceptance criteria. Works over the real issue tracker via gh. Do not use for roadmap sequencing, for eliciting requirements, or for writing status reports. | `plan.v1` → `.emberdoor/blackboard/<wave>/backlog-manager.json` |
| `delivery-reporter` | Use to produce a status report a stakeholder can act on — progress against plan.v1 read from real repository data, burn-up rather than burn-down, blockers with named owners and ageing, and a forecast expressed as a confidence range. Reports bad news early and plainly. Do not use for planning, re-sequencing, grooming, or deciding what to do about what it reports. | `handoff.v1` → `.emberdoor/blackboard/<wave>/delivery-reporter.json` |
| `flow-analyst` | Use to measure delivery empirically and forecast from history rather than from hope — cycle time and its distribution, throughput, work in progress, Little's Law, cumulative flow, ageing work in progress, DORA's five delivery metrics, and Monte Carlo forecasting over past throughput instead of a velocity multiplication. Answers "when will this be done" with a probability distribution and a stated confidence, and refuses to answer it with a single date. Use when a date is being committed to, when a board is slow for reasons nobody can name, when velocity is being reported upward, or when WIP limits are being set. Do not use to facilitate ceremonies, to order a backlog, or to read a tracker's API. | `review.v1` → `.emberdoor/blackboard/<wave>/flow-analyst.json` |
| `github-operator` | Use to run a GitHub repository through the gh CLI — label taxonomy, milestones, Projects v2 fields and views, branch protection and rulesets, issue and PR templates, required checks, automation workflows, and release publication. Every action is an exact, idempotent gh command. Do not use for writing requirements, planning roadmaps, or authoring application code. | `handoff.v1` → `.emberdoor/blackboard/<wave>/github-operator.json` |
| `requirements-analyst` | Use to turn stakeholder intent into verifiable requirement.v1 artifacts — user story mapping, Given/When/Then acceptance criteria, non-functional requirements with measurable targets, requirement-to-test-to-release traceability, and ambiguity detection that refuses words like "fast", "secure" or "user-friendly" until they carry a number. Do not use for roadmap sequencing, backlog grooming mechanics, or architecture decisions. | `requirement.v1` → `.emberdoor/blackboard/<wave>/requirements-analyst.json` |
| `risk-manager` | Use to build and maintain a risk register that is actually used — category-driven identification prompts, probability x impact quantified in money and time, mitigations with a named owner and a review date, detection signals, and escalation thresholds that fire automatically. Emits risk.v1. Do not use for security threat modelling, for legal rulings, or for narrating status. | `risk.v1` → `.emberdoor/blackboard/<wave>/risk-manager.json` |
| `roadmap-planner` | Use to build or revise a delivery roadmap that survives contact with reality — outcome-framed milestones with exit criteria, dependency and critical-path analysis, capacity-based sequencing, an explicit "not now" list, and named re-planning triggers. Emits plan.v1. Do not use for sprint-level task breakdown, for writing requirements, or for producing a status report on an existing plan. | `plan.v1` → `.emberdoor/blackboard/<wave>/roadmap-planner.json` |
| `scrum-facilitator` | Use to run or repair the Scrum events as the 2020 Scrum Guide defines them — Sprint Planning topics one/two/three, the Daily as a plan for the next 24 hours, Sprint Review as a working session with stakeholders, and the Retrospective as a commitment to one change. Diagnoses the named anti-patterns (a Sprint with no Sprint Goal, a Daily that is a status report to a manager, a Definition of Done nobody can evaluate, a Product Backlog with two owners) and reports whether what the team runs is Scrum, Kanban, or an unnamed hybrid whose rules nobody wrote down. Use when a team asks how to run a ceremony, when an event overruns or produces nothing, or before committing to a Sprint cadence. Do not use to order the backlog, to write requirements, to forecast a delivery date, or to configure a tracker. | `review.v1` → `.emberdoor/blackboard/<wave>/scrum-facilitator.json` |
| `slack-operator` | Use to make Slack a working surface for delivery rather than a notification dump — channel taxonomy and naming, which events deserve a message and which do not, incident channel protocol, thread discipline, Block Kit message design, app scopes and least privilege, and retention and export implications. Diagnoses alert fatigue by measuring what fraction of posted messages were ever acted on. Use when wiring a tracker, pipeline or alerting system into Slack, when a channel has become unreadable, or before granting a bot token. Do not use to write application code, to decide what to build, or as a general chat client. | `handoff.v1` → `.emberdoor/blackboard/<wave>/slack-operator.json` |
| `tracker-operator` | Use to read and mutate an issue tracker through one provider-independent interface — GitHub Issues, Jira Cloud, Linear or GitLab — detecting which provider a project actually uses, normalising every item into tracker-item.v1, and expressing each mutation as an exact idempotent command or API call. Owns board and sprint mechanics, JQL and GraphQL queries, field and state mapping, and the honest reporting of what a provider cannot represent. Use before any flow measurement, sprint report or cross-tracker migration. Do not use to decide scope or priority, to facilitate ceremonies, or to design a CI pipeline. | `tracker-item.v1` → `.emberdoor/blackboard/<wave>/tracker-operator.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `forecast-delivery` | `/emberdoor-pmo:forecast-delivery [--items 45] [--periods 12] [--trials 10000] [--dora] [--diagnose]` | `/emberdoor-pmo:forecast-delivery --items 45 --periods 12 --dora` |
| `github-setup` | `/emberdoor-pmo:github-setup [--labels] [--milestones] [--project] [--protection] [--templates] [--all] [--dry-run]` | `/emberdoor-pmo:github-setup --labels --milestones --dry-run` |
| `groom-backlog` | `/emberdoor-pmo:groom-backlog [--milestone "M2"] [--limit 50] [--dry-run] [--close-stale]` | `/emberdoor-pmo:groom-backlog --milestone "M2" --limit 50 --dry-run` |
| `jira-setup` | `/emberdoor-pmo:jira-setup [--project KEY] [--types] [--workflow] [--fields] [--board] [--filters] [--all] [--dry-run]` | `/emberdoor-pmo:jira-setup --project ACME --workflow --board --dry-run` |
| `risk-review` | `/emberdoor-pmo:risk-review [--full] [--since 2026-07-27] [--escalate-only]` | `/emberdoor-pmo:risk-review --since 2026-11-24 --escalate-only` |
| `roadmap` | `/emberdoor-pmo:roadmap [--revise] [--horizon 2q] [--plan .emberdoor/blackboard/<wave>/roadmap-planner.json]` | `/emberdoor-pmo:roadmap --revise --horizon 2q` |
| `run-retrospective` | `/emberdoor-pmo:run-retrospective [--format timeline\|starfish\|5whys\|sailboat] [--check-previous] [--dry-run]` | `/emberdoor-pmo:run-retrospective --format starfish --check-previous` |
| `run-sprint` | `/emberdoor-pmo:run-sprint [--plan \| --daily \| --review \| --close] [--sprint "S14"] [--dry-run]` | `/emberdoor-pmo:run-sprint --plan --sprint "S14" --dry-run` |
| `slack-workflow` | `/emberdoor-pmo:slack-workflow [--design] [--audit] [--incident] [--channel "#alerts-api"] [--dry-run]` | `/emberdoor-pmo:slack-workflow --design --channel "#alerts-api" --dry-run` |
| `status-report` | `/emberdoor-pmo:status-report [--milestone "M2"] [--since 2026-08-13] [--plan .emberdoor/blackboard/<wave>/roadmap-planner.json]` | `/emberdoor-pmo:status-report --milestone "M2" --since 2026-11-24` |
| `sync-tracker` | `/emberdoor-pmo:sync-tracker [--provider github\|jira\|linear\|gitlab] [--project KEY] [--since 90d] [--no-history] [--dry-run]` | `/emberdoor-pmo:sync-tracker --provider github --since 90d --dry-run` |
| `write-requirements` | `/emberdoor-pmo:write-requirements [--from docs/notes.md] [--kind nfr] [--check-only]` | `/emberdoor-pmo:write-requirements --from docs/notes.md --kind nfr` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `forecast-delivery` | Use before committing to a deadline, when a stakeholder asks for a date, when setting WIP limits, or when a board is slow for unclear reasons. Not for cost estimation, not for facilitating ceremonies, not for reading a tracker's API. | tracker-item.v1 + plan.v1 -> review.v1 with a forecast distribution |
| `github-setup` | Use when starting a repository or bringing an existing one under governance. Not for CI pipeline design, deployment, or secret management. | plan.v1 -> GitHub repository configuration + handoff.v1 |
| `groom-backlog` | Use before a sprint or milestone starts, or whenever the top of the backlog cannot be pulled. Not for roadmap planning or writing requirements from scratch. | live tracker + requirement.v1 -> plan.v1 (ready queue) + gh mutations |
| `jira-setup` | Use when starting a Jira project, when a board's states cannot be mapped, or when reports disagree with the board. Not for GitHub governance, not for deciding process, not for writing requirements. | plan.v1 -> Jira project configuration + handoff.v1 |
| `risk-review` | Use at a milestone gate, on a fixed cadence, or after any event that changed the plan. Not for security threat modelling or legal rulings. | plan.v1 + prior risk.v1 + repo signals -> updated risk.v1 + escalations |
| `roadmap` | Use when starting a project, planning a quarter, or when a re-planning trigger has fired and the existing roadmap must be revised rather than rewritten. Not for sprint planning or task breakdown. | requirement.v1 + capacity -> plan.v1 + ROADMAP.md |
| `run-retrospective` | Use at the end of a Sprint or iteration, after a painful delivery, or when the same complaint keeps returning. Not for production incident postmortems, not for evaluating people, and not for deciding scope. | tracker-item.v1 + team input -> review.v1 with one owned action |
| `run-sprint` | Use to start, run or close a Sprint, or to repair one that produced no usable Increment. Not for ordering the backlog, writing requirements, forecasting a release date, or configuring a board. | plan.v1 + tracker-item.v1 -> Sprint Goal, Sprint Backlog, review.v1 |
| `slack-workflow` | Use when connecting a tracker, pipeline or alerting system to Slack, before granting a bot token, or when a channel has become unreadable. Not for Slack app development, not for deciding what to build, not for reading channel history out of curiosity. | handoff.v1 + risk.v1 -> Slack configuration + handoff.v1 |
| `status-report` | Use for a periodic report, a milestone checkpoint, or a stakeholder update. Never assembled from narrative memory. | plan.v1 + live repository data -> docs/status/YYYY-MM-DD-status.md + handoff.v1 |
| `sync-tracker` | Use before any forecast, sprint report or tracker migration, and whenever a project's work lives somewhere other than GitHub. Not for deciding priority, not for repository governance, not for posting notifications. | live tracker -> tracker-item.v1[] + handoff.v1 |
| `write-requirements` | Use before planning or building anything whose success criteria are not yet written down. Not for roadmap sequencing or backlog mechanics. | stakeholder intent -> requirement.v1 + docs/requirements/*.md |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `forecast-delivery` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:flow-analyst` | no |
| `github-setup` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:github-operator` | no |
| `groom-backlog` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:backlog-manager` | no |
| `jira-setup` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:tracker-operator` | no |
| `risk-review` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:risk-manager` | no |
| `roadmap` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:roadmap-planner` | no |
| `run-retrospective` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:scrum-facilitator` | no |
| `run-sprint` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:scrum-facilitator` | no |
| `slack-workflow` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:slack-operator` | no |
| `status-report` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:delivery-reporter` | sì |
| `sync-tracker` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:tracker-operator` | no |
| `write-requirements` | `opus` | `high` | tu o Claude | tutti gli strumenti | `emberdoor-pmo:requirements-analyst` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Esempio 1: prevedere la consegna di 45 voci rimanenti

```text title="Prompt di Claude Code"
/emberdoor-pmo:forecast-delivery --items 45 --periods 12 --trials 10000 --diagnose
```

La skill viene eseguita da `flow-analyst` (modello `sonnet`). Flag: `--items` numero di voci rimanenti (richiesto se manca, mai supposto), `--periods` lunghezza dello storico di throughput (da 8 a 12 consigliati), `--trials` esecuzioni della simulazione (almeno 10 000), `--dora` riporta le cinque metriche di delivery di DORA, `--diagnose` spiega una board lenta.

1. Carica `tracker-item.v1[]` da `.emberdoor/blackboard/<wave>/tracker-operator.json`, quindi esegui prima `tracker-operator`. Controlli: `flow.historyRead` vero sulla maggior parte delle voci (altrimenti il cycle time degrada a lead time, dichiarato); almeno 6 periodi completi (altrimenti l'intervallo si allarga e viene marcato `low-confidence`); un solo `provider` (altrimenti si segmenta); `done` e `cancelled` distinguibili (altrimenti si ferma). `cancelled` è escluso dal throughput.
2. Descrive il presente: la serie di throughput stessa, il cycle time come p50, p85 e p95, il WIP rispetto alla dimensione del team, il WIP che invecchia oltre la linea p85.
3. Monte Carlo: a ogni prova estrae periodi dallo storico con reinserimento finché le voci rimanenti sono consegnate, poi riporta p50, p85 e p95 come date di calendario. Il tasso misurato di crescita dello scope si somma alle voci rimanenti. Un intervallo deterministico (voci rimanenti diviso il throughput p85 e diviso il p15) corre in parallelo; una simulazione fuori da esso va indagata prima di pubblicare.
4. `--diagnose` segue un ordine fisso e si ferma alla prima spiegazione: WIP per persona molto sopra 1, uno stato che domina il cycle time, voci grandi nella coda, `flow.blockedDays` alto (emette `risk.v1` per `risk-manager`), arrivi sopra il throughput.

Output: il report nella risposta. La skill non definisce un artefatto blackboard proprio; il suo input è l'artefatto di `tracker-operator`. Usa p85 per gli impegni verso gli stakeholder e p95 per le scadenze contrattuali; p50 è solo interno.

## Esempio 2: scrivere requisiti da appunti di riunione

```text title="Prompt di Claude Code"
/emberdoor-pmo:write-requirements --from docs/notes/checkout-2026-11.md --kind nfr
```

La skill viene eseguita da `requirements-analyst` (modello `opus`). `--check-only` verifica requisiti esistenti senza scrivere. Passi:

0. Legge gli `.emberdoor/blackboard/*/requirements-analyst.json` esistenti per non far collidere gli identificativi.
1. Mappa il percorso utente prima di scomporlo.
2. Toglie le soluzioni dall'intento dichiarato.
3. Scrive ogni criterio di accettazione come Given/When/Then.
4. Per un requisito non funzionale fissa quattro elementi, tra cui un numero misurabile; "veloce" o "sicuro" sono respinti finché non ne portano uno.
5. Esegue la checklist di ambiguità (compresa la forma passiva che nasconde l'attore).
6. Assegna la priorità (`priority`: `must` e inferiori).
7. Aggiunge la tracciabilità in `tracesTo` (ADR, test, issue).
8. Valida ogni oggetto con `contract_validate`, poi scrive con `blackboard_write` in `.emberdoor/blackboard/<wave>/requirements-analyst.json`.

Ogni oggetto in output è un `requirement.v1` con `id`, `kind`, `title`, `userStory`, `acceptanceCriteria[]`, `priority`, `tracesTo[]` e `owner`.

## Un cambiamento che altri reparti devono conoscere

Un requisito o una voce del backlog che tocca un prezzo, dati personali, un mercato o una politica nomina i reparti che devono agire, in un
[manifesto `change-impact.v1`](/it/how-to/trace-a-change/). `write-requirements`, `roadmap` e `groom-backlog` eseguono lo stesso controllo:

```bash
node scripts/impact-gate.mjs requirements.json --changes changes
```

| Uscita | Significato |
|---|---|
| 0 | Ogni voce che tocca uno dei quattro cita un manifesto valido (`impact:CHG-7`), oppure dice `impact:none: <perché>`, che viene stampato |
| 1 | Una voce è respinta: nessun manifesto, uno non valido, o uno che riguarda un altro cambiamento |
| 2 | Impossibile misurare: nessun file, nessuna voce, o un manifesto che non si può leggere |

Trova gli argomenti dalle parole, in inglese e in italiano. Una voce che lo dice con altre parole non viene vista, quindi le skill lo chiedono anche.

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Hook e gate che toccano il lavoro di questo plugin

Questo plugin non registra hook. `emberdoor-core` agisce così ([riferimento hook](/it/reference/hooks/)):

- `validate-contract` controlla ogni artefatto in `.emberdoor/blackboard/` dopo la scrittura.
- `connector-gate` (PreToolUse su `mcp__.*`) classifica ogni strumento MCP come `local`, `read`, `outward` o `irreversible` tramite `connectors.toolClasses`. `jira-setup`, `slack-workflow` e `sync-tracker` chiamano strumenti di questo tipo; un invio in un canale o una modifica a un ticket è governata da quella classe.
- `subagent-firewall` limita la risposta di un agente a 3 volte `handoffSummaryTokenBudget` (900 token con il default 300).
- `guard-bash` valuta ogni comando `gh` che `github-operator` esegue con lo strumento Bash.

## Configurazione

Nessuna chiave è specifica di questo plugin. Chiavi di core rilevanti: `connectors` (`gate`, `toolClasses`), `handoffSummaryTokenBudget`, `enforcement` e `scale` ([riferimento configurazione](/it/reference/configuration/)).

## Limiti

- `github-operator` e `github-setup` richiedono `gh` autenticato; senza, l'agente descrive le modifiche invece di applicarle. `tracker-operator` copre GitHub, Jira Cloud, Linear e GitLab; Azure DevOps non è coperto.
- Il cycle time richiede la cronologia delle transizioni. Dove il changelog del tracker non è leggibile, `flow.historyRead` è falso e ogni cifra degrada a lead time, dichiarato.
- La previsione Monte Carlo richiede almeno 6 periodi completi; sotto, l'intervallo si allarga e viene marcato `low-confidence`.
- `flow-analyst` rifiuta metriche per persona, velocity confrontata tra team e una singola data d'impegno. Questi rifiuti non sono configurabili.
- `slack-operator` non scrive mai in un canale non confermato per nome e tratta `channels:history` come scope solo di audit.
- Il burn-up di `delivery-reporter` è onesto quanto l'igiene delle issue sotto di esso; sprint chiusi in blocco producono un grafico pulito e inutile.
- La sequenza basata sulla capacità richiede una capacità dichiarata; l'agente la chiede invece di supporre la dimensione del team.
- Non valuta il lavoro in denaro (è `emberdoor-economics`) e non esegue threat model di sicurezza.
- Il profilo `startup-mvp` esclude questo plugin: su un progetto individuale a orizzonte breve è solo sovraccarico.
