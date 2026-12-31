---
title: emberdoor-data
description: "Data science e machine learning classico: analisi esplorativa, baseline prima dei modelli, valutazione oltre l'accuratezza, notebook portati in produzione."
sidebar:
  order: 2.2
last_reviewed: "2026-12-08"
---

`emberdoor-data` serve a data scientist e ML engineer che devono dire se un dataset può rispondere a una domanda prima di addestrare un modello, e che cosa deve esistere prima che un notebook diventi un servizio. Rileva lo stack (pandas, codice Java di data mining con Weka o Smile, R, SQL o dbt) prima di scegliere strumenti o vocabolario. Contiene 4 agenti e 5 skill.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-data@emberdoor
/plugin enable emberdoor-data@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Arriva un dataset senza documentazione e qualcuno vuole un modello questa settimana.
- Un notebook riporta un'accuratezza che nessuno riesce a riprodurre, o così alta da essere sospetta.
- È stata riportata solo l'accuratezza su un problema sbilanciato, senza baseline e senza scomposizione per sottogruppo.
- Un modello sta per passare da un portatile a un job pianificato o a un endpoint e nulla versiona i dati di addestramento.

## Scegliere l'agente

| Se la domanda è… | Usa | Non |
|---|---|---|
| che cosa mostrano i dati; sono sufficienti; leakage; dimensione dell'effetto e intervallo di confidenza | `data-analyst` | `ml-engineer` |
| un modello sta per essere addestrato: baseline, strategia di split, pipeline senza leakage | `ml-engineer` | `data-analyst` |
| il modello addestrato è adatto al rilascio: scelta della metrica, errore per sottogruppo, calibrazione, drift | `model-evaluator` | `ml-engineer` |
| un notebook o uno script diventa un servizio o un job; versionamento, monitoraggio, rollback | `mlops-engineer` | `ml-engineer` |

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `data-analyst` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `ml-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `mlops-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |
| `model-evaluator` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `data-analyst` | Use before any feature engineering or model is proposed, when a dataset is new or has changed, when a stakeholder asks "what does the data show", or when a result is about to be reported as significant. | `review.v1` → `.emberdoor/blackboard/<wave>/data-analyst.json` |
| `ml-engineer` | Use when a model is about to be trained, when a notebook trains a model with no baseline or no held-out set, or when a reported accuracy cannot be reproduced. | `review.v1` → `.emberdoor/blackboard/<wave>/ml-engineer.json` |
| `mlops-engineer` | Use when a notebook or a one-off training script is about to become a service, when nobody can say which model version is currently serving, when a production model has no monitoring, or when a bad deployment has no way back. | `review.v1` → `.emberdoor/blackboard/<wave>/mlops-engineer.json` |
| `model-evaluator` | Use before a model is approved for deployment, when only accuracy has been reported, when a model's error rate might differ by subgroup, or when a live model's inputs may have shifted since training. | `review.v1` → `.emberdoor/blackboard/<wave>/model-evaluator.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `evaluate-model` | `/emberdoor-data:evaluate-model [model-card] [--subgroup column]` | `/emberdoor-data:evaluate-model models/churn-v3.md --subgroup region` |
| `explore-dataset` | `/emberdoor-data:explore-dataset [dataset-path] [--question "..."]` | `/emberdoor-data:explore-dataset data/orders.csv --question "does the refund rate differ by channel?"` |
| `productionise-notebook` | `/emberdoor-data:productionise-notebook [notebook-or-script-path] [--target batch\|service\|scheduled\|jar]` | `/emberdoor-data:productionise-notebook notebooks/churn.ipynb --target batch` |
| `run-experiment` | `/emberdoor-data:run-experiment <registration.json> [--size \| --export <file.csv>]` | `/emberdoor-data:run-experiment experiments/signup.json --export exports/signup.csv` |
| `train-model` | `/emberdoor-data:train-model [dataset-profile] [--task classification\|regression\|forecasting\|ranking]` | `/emberdoor-data:train-model data/orders.profile.md --task classification` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `evaluate-model` | Use before a model is approved for production, before a stakeholder repeats an accuracy or R² number in a meeting, when a metric was picked before the problem was understood, or when subgroup or fairness performance has never been checked. Produces docs/models/<model>.evaluation.md. | plan.v1 (from train-model) -> review.v1 + docs/models/<model>.evaluation.md |
| `explore-dataset` | Use when starting a new analysis or ML project, when someone hands over a dataset with no documentation, before any modelling pipeline is built on top of it, or when a model's suspiciously high accuracy needs an explanation. Produces docs/data/<dataset>.profile.md and a leakage checklist. | requirement.v1 -> plan.v1 + docs/data/<dataset>.profile.md |
| `productionise-notebook` | Use when a notebook produces a result someone wants to rely on repeatedly, before a model or analysis moves from "someone's laptop" to a shared or scheduled environment, when a notebook cannot be re-run top-to-bottom and reproduce its own output, or when there is no plan for noticing when a shipped model goes stale. Produces src/<module>/, tests, a pinned environment manifest, and a monitoring checklist. | docs/models/<model>.card.md -> src/<module>/ + .emberdoor/runbooks/<model>-monitoring.md |
| `run-experiment` | Use when someone plans an A/B test, asks how many users it needs, wants to stop one early, or shares a winning variant. Never gives a verdict before the registered size, and never a bare p-value. Not for exploring past data (explore-dataset), for training or judging a model (evaluate-model), or for more than two variants. | a hypothesis -> a committed registration, then an effect with its interval |
| `train-model` | Use when a dataset has already been explored and judged sufficient, before writing "the model achieves X%" anywhere, when someone proposes adding model complexity without a baseline comparison, or when a Java data-mining pipeline (regression trees, pattern mining) needs the same rigour as a Python one. Produces docs/models/<model>.card.md and a versioned training run. | plan.v1 (from explore-dataset) -> plan.v1 + docs/models/<model>.card.md |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `evaluate-model` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `mcp:blackboard_read` | `emberdoor-data:model-evaluator` | sì |
| `explore-dataset` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `emberdoor-data:data-analyst` | sì |
| `productionise-notebook` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `emberdoor-data:mlops-engineer` | no |
| `run-experiment` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |
| `train-model` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` | `emberdoor-data:ml-engineer` | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Esempio 1: questo estratto basta per rispondere a una domanda

```text title="Prompt di Claude Code"
/emberdoor-data:explore-dataset data/orders.csv --question "does the refund rate differ by channel?"
```

La skill viene eseguita in un fork da `data-analyst` (`context: fork`, modello `sonnet`). Passi:

1. Rilevare l'ecosistema dai file marcatori (Python, file di build JVM ed estratti ARFF, R, SQL o dbt) prima di scegliere gli strumenti.
2. Stabilire forma e provenienza: data dell'estratto, hash, numero di righe.
3. Profilare ogni colonna.
4. Quantificare i valori mancanti e giudicarne il meccanismo.
5. Quantificare gli outlier con un metodo dichiarato.
6. Controllare correlazioni e ridondanza.
7. Rilevare il leakage contro un catalogo di dodici schemi. Gate: per ogni feature la cui correlazione con il target supera la soglia dichiarata nel profilo, scrivere una frase che spieghi perché quella feature è disponibile al momento della predizione. Una feature che non la supera viene scartata, oppure segnalata ed esclusa dal verdetto. <!-- count-exempt -->
8. Scrivere il verdetto, uno tra `SUFFICIENT`, `INSUFFICIENT` o `SUFFICIENT WITH CAVEATS`, rispetto alla domanda dichiarata. Senza `--question` scrive "cannot be judged without a stated question" e si ferma.

Output: `docs/data/orders.profile.md` (ecosistema, provenienza, tabella per colonna, mancanti, outlier, verdetti sul leakage, verdetto finale, data di revisione entro 90 giorni) e un `plan.v1` in `.emberdoor/blackboard/<wave>/explore-dataset.json` il cui `outOfScope` nomina ogni colonna, segmento o intervallo di tempo escluso. Se il profilo esiste e hash e numero di righe dell'estratto non sono cambiati, si rieseguono solo i passi interessati.

## Esempio 2: trasformare un notebook sul churn in un job batch

```text title="Prompt di Claude Code"
/emberdoor-data:productionise-notebook notebooks/churn.ipynb --target batch
```

`--target` è uno tra `batch`, `service`, `scheduled` o `jar`; la skill viene eseguita da `mlops-engineer`. Passi:

1. Rilevare l'ecosistema e confermare la destinazione di rilascio.
2. Eseguire il notebook dall'inizio alla fine in un kernel pulito (oppure `jupyter nbconvert --to notebook --execute`) e confrontare con l'output salvato. Se non si riproduce, capire perché prima di estrarre qualsiasi cosa. Se non si riproduce, si applica la disciplina di debugging di Emberdoor: isolare una variabile alla volta e misurare.
3. Estrarre in moduli, non in un unico script.
4. Aggiungere test, seed fissi e versioni bloccate.
5. Impacchettare per la destinazione scelta; un servizio valida l'input al confine.
6. Collegare il monitoraggio minimo: drift degli input, drift delle predizioni, decadimento delle prestazioni quando arriva la verità di riferimento, salute operativa incluso il volume di richieste.
7. Scrivere il runbook e il documento di produzione.

Output: `.emberdoor/runbooks/churn-monitoring.md` (che cosa si monitora, soglie e metodo, chi viene avvisato, quale riaddestramento o rollback innesca ogni allarme), `docs/models/churn.production.md` (destinazione, packaging, posizione del lockfile, test di riproducibilità, link al runbook) e un `plan.v1` in `.emberdoor/blackboard/<wave>/productionise-notebook.json`. La model card in ingresso è `docs/models/<model>.card.md`.

## I dati su cui altri costruiscono

`/emberdoor-data:keep-data-products` tiene il registro `data-products`: responsabile, schema, chi li legge, quanto devono essere recenti.

```bash
emberdoor.mjs register check data-products
node <plugin>/scripts/check-data-quality.mjs --rules rules.json --data snapshot.csv
node <plugin>/scripts/check-data-loads.mjs --products .emberdoor/registers/data-products.json --loads loads.json
```

Il secondo conta le righe che violano una regola scritta da te (`notNull`, `unique`, `range`, `enum`) e indica la prima, mai il suo
valore. Il terzo confronta l'ultimo caricamento con l'obiettivo del responsabile e trova le righe lette e mai scritte. Una colonna
che manca, un file vuoto e un prodotto senza caricamenti rispondono 2. Nessuno dei tre dice che i dati sono giusti.

## Esperimenti

`run-experiment` scrive un test A/B prima che cominci, e lo legge solo quando è finito.

```bash
node scripts/readout.mjs experiments/signup.json --size
node scripts/readout.mjs experiments/signup.json --export exports/signup.csv
```

| Uscita | Significato |
|---|---|
| 0 | L'effetto e il suo intervallo |
| 1 | La registrazione è stata salvata in git il primo giorno o dopo, è cambiata dopo, o prevede troppe poche unità per il suo effetto |
| 2 | Nessun verdetto: meno unità di quelle registrate, test ancora in corso, o un file che non ha una riga per ogni unità |

Significatività e potenza le scegli tu: nessuna delle due ha un valore predefinito. Lo script confronta due varianti, su una quota o su una
media. Non stampa mai un effetto prima della dimensione registrata, e non sa se le unità sono state assegnate a caso.

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Hook e gate che toccano il lavoro di questo plugin

Questo plugin non registra hook. `emberdoor-core` agisce così ([riferimento hook](/it/reference/hooks/)): `validate-contract` controlla ogni `plan.v1` in `.emberdoor/blackboard/`; `subagent-firewall` rifiuta una risposta oltre 3 volte `handoffSummaryTokenBudget` (900 token con il default 300); `guard-write` chiede conferma prima di scrivere su un percorso di `protectedPaths`, e `secretScan` blocca un pattern di credenziale scritto in un file tracciato.

## Configurazione

Nessuna chiave è specifica di questo plugin. Segue le chiavi di core `enforcement`, `protectedPaths`, `secretScan` e `handoffSummaryTokenBudget` ([riferimento configurazione](/it/reference/configuration/)).

## Cos'altro contiene

Ogni skill porta con sé una cartella `references/` con ricette concrete: file marker per il
riconoscimento dell'ecosistema e una tabella di equivalenza fra strumenti pandas/Weka/Smile/R, un
catalogo di dodici pattern di leakage con sintomo, verifica e correzione, ricette per valori
mancanti e outlier per famiglia di colonne, strategie di validazione per i tre casi di split,
ricette di baseline per tipo di task (con i corrispettivi `ZeroR` e `Dummy*` nominati), famiglie
di metriche con una tabella «quando ingannano», procedure di calibrazione e per sottogruppo, un
playbook di error analysis, una checklist da notebook a moduli, riproducibilità e packaging per
ecosistema (pip, Maven, Gradle, renv), e i controlli minimi di monitoraggio.

## Limiti

- Non costruisce sistemi LLM o di retrieval (`emberdoor-ai`) né la piattaforma dati sottostante: modellazione del warehouse, ingestione, prestazioni delle query (`emberdoor-dev`).
- Se una metrica di business è una query SQL, un modello non è la risposta; gli agenti lo dicono.
- Baseline e split si possono imporre; la conoscenza del dominio no. Gli agenti possono mostrare che una feature fa leakage del target in senso statistico; solo tu sai che una colonna non è disponibile al momento della predizione.
- La misura di equità richiede etichette di sottogruppo. Senza un attributo protetto registrato, la valutazione dichiara la scomposizione impossibile.
- Il rilevamento del drift confronta distribuzioni e non le spiega.
- Nel plugin non è affermata alcuna versione di libreria, dataset o benchmark; le ricette rilevano le versioni a runtime da lockfile, `dependency:tree` o file marcatori.
