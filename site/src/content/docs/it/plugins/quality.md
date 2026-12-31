---
title: emberdoor-quality
description: Strategia di test, contract testing ed end-to-end, ingegneria delle prestazioni, osservabilità e pratica SRE.
sidebar:
  order: 4
last_reviewed: "2026-12-08"
---

`emberdoor-quality` serve a chi possiede una suite di test, una pipeline o un turno di reperibilità e deve decidere che cosa testare e che cosa lasciare non testato, mantenere le suite verdi per motivi reali, far fallire la build su una regressione di prestazioni e trasformare i percorsi utente in SLO con una policy di error budget che ha conseguenze. Contiene 6 agenti e 5 skill.

La disciplina di test-first, debug e verifica è propria di Emberdoor: ogni agente e ogni skill scrive nel proprio testo la regola che applica. Non serve nessun altro plugin.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-quality@emberdoor
/plugin enable emberdoor-quality@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Nessuno sa dire a che cosa serve la suite, o la coverage è inseguita come numero.
- La CI è rossa per motivi estranei alla modifica e si rilanciano le build per ottenere il verde.
- Una regressione di latenza o di dimensione del bundle è stata rilasciata perché nulla la misurava.
- L'affidabilità si discute con aggettivi invece che con un obiettivo, una finestra e un error budget.

## Scegliere l'agente

| Se la domanda è… | Usa | Non |
|---|---|---|
| che cosa testare, a quale livello, che cosa lasciare non testato | `test-strategist` | `e2e-engineer` |
| suite E2E lente, instabili o screditate; un nuovo percorso critico | `e2e-engineer` | `test-strategist` (strategia, non suite) |
| due componenti rilasciati in modo indipendente si scambiano dati; sta per uscire una modifica API | `contract-tester` | `e2e-engineer` |
| latenza del backend, throughput, capacità, un gate CI sui percentili | `performance-engineer` | `emberdoor-dev:frontend-performance-engineer` (Core Web Vitals) |
| un incidente non diagnosticabile dalla telemetria; trace, log, cardinalità | `observability-engineer` | `sre-planner` (obiettivi, non strumentazione) |
| SLI, SLO, error budget, alert di burn rate, postmortem, toil | `sre-planner` | `observability-engineer` |

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `contract-tester` | `sonnet` | `medium` | 70 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `e2e-engineer` | `sonnet` | `medium` | 70 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `observability-engineer` | `sonnet` | `medium` | 70 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch` | memory: project |
| `performance-engineer` | `opus` | `high` | 80 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch`, `Skill` | memory: project |
| `sre-planner` | `opus` | `high` | 80 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebSearch`, `WebFetch`, `Skill` | memory: project |
| `test-strategist` | `opus` | `high` | 80 | solo `Read`, `Grep`, `Glob`, `Bash`, `Write`, `WebSearch`, `WebFetch`, `Skill`, `mcp:blackboard_write`; strumenti vietati: `Edit` | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `contract-tester` | Use when two independently deployed components exchange data, when an API change is about to ship, when integration environments are the only place bugs surface, or when E2E tests are being used as a de-facto integration check. Not for end-to-end journeys and not for load testing. | `review.v1` → `.emberdoor/blackboard/<wave>/contract-tester.json` |
| `e2e-engineer` | Use when E2E tests are slow, flaky or distrusted, when adding a critical journey, or when a release is gated on browser tests. Not for unit or contract testing and not for load testing. | `review.v1` → `.emberdoor/blackboard/<wave>/e2e-engineer.json` |
| `observability-engineer` | Use when an incident could not be diagnosed from telemetry, when adding a service, when logs are unsearchable, when metric cardinality is exploding, or when alerts are being ignored. Not for SLO targets and not for load testing. | `review.v1` → `.emberdoor/blackboard/<wave>/observability-engineer.json` |
| `performance-engineer` | Use before a launch, when latency regressed, when capacity planning, or when someone proposes an optimisation. Not for frontend Core Web Vitals and not for functional testing. | `finding.v1` → `.emberdoor/blackboard/<wave>/performance-engineer.json` |
| `sre-planner` | Use when reliability is discussed without numbers, when alerts are noisy or ignored, when on-call is unsustainable, after an incident, or before committing to an availability figure. Not for instrumentation mechanics and not for load testing. | `plan.v1` → `.emberdoor/blackboard/<wave>/sre-planner.json` |
| `test-strategist` | Use before writing a test suite, when a suite is slow or distrusted, when coverage is being argued about, or when a bug class keeps escaping. Not for writing the tests themselves and not for TDD discipline. | `plan.v1` → `.emberdoor/blackboard/<wave>/test-strategist.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `define-slo` | `/emberdoor-quality:define-slo [journey-name] [--window 28]` | `/emberdoor-quality:define-slo checkout --window 28` |
| `perf-budget` | `/emberdoor-quality:perf-budget [--baseline] [--gate] [--service <name>]` | `/emberdoor-quality:perf-budget --baseline --service orders-service` |
| `postmortem` | `/emberdoor-quality:postmortem [incident-id] [--sev 1]` | `/emberdoor-quality:postmortem INC-142 --sev 1` |
| `quarantine-flaky` | `/emberdoor-quality:quarantine-flaky [--detect] [--quarantine <spec>] [--audit]` | `/emberdoor-quality:quarantine-flaky --detect` |
| `test-plan` | `/emberdoor-quality:test-plan [requirements-path] [--area src/billing]` | `/emberdoor-quality:test-plan docs/requirements.md --area src/billing` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `define-slo` | Use when reliability is discussed without numbers, before promising an availability figure, when alerts are noisy or ignored, or when an SLA is being drafted. Produces docs/slo/<journey>.md plus alert definitions and runbook stubs. Do not use for component-level SLOs nobody's journey depends on. | requirement.v1 -> plan.v1 + docs/slo/<journey>.md |
| `perf-budget` | Use before a launch, after a latency regression, when performance work keeps being given back, or when someone asks "is this fast enough" without a number to answer it. Produces budgets.json, a measured noise floor, and a failing gate you can demonstrate. Do not use to profile or to design a load test. | measurements -> budgets.json + CI gate + finding.v1 |
| `postmortem` | Use after any SEV1, any SEV2 that ran long, any incident consuming more than 20% of an error budget, or any near miss worth learning from. Do not use to assign responsibility for an outage. | incident record -> docs/postmortems/<id>.md + .emberdoor/runbooks/<slug>.md + finding.v1 |
| `quarantine-flaky` | Use when CI is red for no reason, when people re-run builds to get them green, when retries are hiding instability, or before adding tests to a suite nobody trusts. Every quarantine entry gets a named owner, a 14-day deadline and one of exactly three exits. Do not use to make a build green by disabling tests. | ci history -> quarantine.json + finding.v1 |
| `test-plan` | Use when starting a test suite, when a release needs a defensible test scope, when coverage is being argued about without data, or when the suite is large but bugs still escape. Produces the not-tested list with a compensating control for every entry. Do not use for writing individual tests or for TDD discipline. | requirement.v1 -> plan.v1 |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `define-slo` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `perf-budget` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `postmortem` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `quarantine-flaky` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `test-plan` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Esempio 1: un SLO per il percorso di checkout

```text title="Prompt di Claude Code"
/emberdoor-quality:define-slo checkout --window 28
```

La skill usa il modello `opus`. Richiede telemetria reale e lo dice quando manca. Passi:

1. Enunciare il percorso come lo direbbe un utente ("posso fare un ordine e vederlo confermato").
2. Specificare l'SLI come rapporto e scrivere tutte e quattro le decisioni; la query viene eseguita prima di pubblicare e il risultato registrato.
3. Giustificare l'obiettivo con tre elementi, tutti obbligatori: una baseline misurata su almeno 28 giorni, il punto in cui gli utenti si lamentano o se ne vanno, e il costo del "nove successivo" in denaro o mesi di ingegneria.
4. Scrivere la policy dell'error budget prima che il budget sia speso: sotto il 50% consumato, funzionamento normale; dal 50 al 75%, lavoro di affidabilità nel ciclo successivo; dal 75 al 100%, si fermano i rilasci non essenziali e una persona con nome guida il ripristino; esaurito, blocco salvo affidabilità e sicurezza finché la finestra mobile non rientra nel budget; esaurito due volte in un trimestre, rinegoziare l'obiettivo. Servono un percorso di esenzione e le firme di un responsabile tecnico e di un responsabile di prodotto con nome.
5. Definire alert di burn rate con `burn_rate = observed_error_ratio / (1 - target)`. Ogni alert rimanda a `.emberdoor/runbooks/<slug>.md` e nomina un responsabile; non si aggiunge un alert a soglia fissa sullo stesso sintomo; le chiamate di reperibilità sono limitate a 2 per turno di 12 ore. `node ${CLAUDE_SKILL_DIR}/scripts/slo-calc.mjs --target 99.9 --window 28` verifica l'aritmetica.
6. Scrivere il documento.

Output: `docs/slo/checkout.md` (data di revisione entro 90 giorni) e un `plan.v1` in `.emberdoor/blackboard/<wave>/define-slo.json` il cui `outOfScope` nomina ogni percorso lasciato senza SLO.

## Esempio 2: rilevare e mettere in quarantena i test instabili

```text title="Prompt di Claude Code"
/emberdoor-quality:quarantine-flaky --detect
```

Flag: `--detect`, `--quarantine <spec>`, `--audit`. L'unica regola: mai riparare un flake con uno sleep, un timeout globale più alto o un retry. Passi:

1. Rilevare in modo meccanico: eseguire la suite ripetutamente e contare i fallimenti per test; i log vanno in `.emberdoor/scratch/flake/`.
2. Quantificare il tasso di fallimento prima di agire (fallimenti solo con alto parallelismo indicano stato condiviso; fallimenti dopo un altro test indicano dipendenza dall'ordine).
3. Classificare la causa.
4. Mettere in quarantena con responsabile e scadenza: etichettare il test, escluderlo dall'esecuzione che blocca il merge, tenerlo in esecuzione pianificata e aggiungere una voce a `test/quarantine.json`.
5. Far rispettare il budget in CI con uno script che esce con 1 quando il file contiene più di 3 test, una voce non ha responsabile o scadenza, è scaduta o manca `failureRatePercent`.
6. Uscire in uno solo di tre modi: `fixed` (causa radice nel messaggio di commit, poi 20 esecuzioni pianificate consecutive senza retry), `deleted` (con l'id del test sostitutivo) o `escalated` (un id `finding.v1`, responsabile e scadenza; la scadenza si sposta una sola volta).

Le voci restano 90 giorni come storico, poi vengono archiviate.

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Hook e gate che toccano il lavoro di questo plugin

Questo plugin non registra hook. `emberdoor-core` agisce così ([riferimento hook](/it/reference/hooks/)): `validate-contract` controlla gli artefatti `plan.v1` e `finding.v1` in `.emberdoor/blackboard/`; `subagent-firewall` rifiuta una risposta oltre 3 volte `handoffSummaryTokenBudget` (900 token con il default 300); `guard-write` chiede conferma prima di scrivere su un percorso di `protectedPaths`. L'elenco predefinito comprende workflow CI e configurazioni delle soglie di coverage, quindi un gate CI aggiunto da queste skill è una modifica deliberata e confermata.

## Configurazione

Nessuna chiave è specifica di questo plugin. Segue `enforcement`, `protectedPaths` e `handoffSummaryTokenBudget` ([riferimento configurazione](/it/reference/configuration/)).

## Che cos'altro contiene

I due controlli qui sotto. La checklist condivisa che questo plugin conteneva non c'è più: le sue regole sono scritte dentro gli asset che le usano.

## Due controlli che puoi avviare tu

```bash
node <plugin>/scripts/check-alert-rules.mjs alerts/*.yml --root .
node <plugin>/scripts/check-pact.mjs pacts/web-api.json --consumer src
```

Il primo legge le regole di allarme di Prometheus e nomina ogni allarme senza `owner`, senza runbook, o con un runbook che non c'è. Non apre indirizzi.
Il secondo nomina i campi che un contratto chiede e che il consumatore non usa mai, e le interazioni senza stato del fornitore. Non esegue il fornitore.
Tutti e due finiscono con `0` quando non manca nulla, `1` quando manca qualcosa, `2` quando non hanno potuto leggere, per esempio etichette scritte su una riga sola, il modello di un chart Helm (prima genera il file finale, poi controlla quello) o un contratto il cui corpo non è JSON.

## Limiti

- Non scrive codice di funzionalità; scrive test, budget, strumentazione e policy.
- Il rilevamento dei flake richiede lo storico delle esecuzioni; senza, non c'è nulla da quantificare.
- Un budget di prestazioni vale quanto la sua baseline. Esegui `perf-budget --baseline` su hardware rappresentativo o il gate scatta per rumore.
- Il contract testing richiede entrambe le parti. Un provider che non esegue la verifica nella propria CI trasforma le attese del consumer in documentazione.
- `define-slo` senza telemetria di produzione è un'ipotesi, e la skill lo dice.
- I Core Web Vitals del frontend appartengono a `emberdoor-dev:frontend-performance-engineer`; il rilascio a `emberdoor-ops`.
