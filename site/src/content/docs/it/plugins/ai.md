---
title: emberdoor-ai
description: "Sistemi LLM e generazione aumentata da retrieval: agenti, pipeline RAG, suite di valutazione della qualità e hardening dei prompt per la produzione."
sidebar:
  order: 2.1
last_reviewed: "2026-12-08"
---

`emberdoor-ai` serve a chi costruisce funzionalità LLM e deve dimostrare che funzionano: una pipeline RAG misurata su un insieme di query etichettate, un agente la cui topologia e i cui permessi sugli strumenti sono progettati prima che il modello veda un prompt, una suite di valutazione che blocca la CI, prompt conservati e versionati come codice sorgente. Contiene 4 agenti e 4 skill.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-ai@emberdoor
/plugin enable emberdoor-ai@emberdoor
```
<!-- gen:enable:end -->

## Quando installarlo

- Un sistema RAG restituisce risposte sbagliate o mancanti e devi capire se è rotto il retrieval o la generazione.
- Stai progettando un agente LLM e vuoi fissare prima topologia, budget, strumenti e condizioni di terminazione.
- Una modifica a un prompt o a un modello sta per essere rilasciata e serve un prima/dopo misurato, non un'impressione.
- Un incidente in produzione deve diventare un test di regressione permanente.

## Scegliere l'agente

| Se la domanda è… | Usa | Non |
|---|---|---|
| serve davvero un agente; cicli, esecuzioni bloccate, costi fuori controllo | `agent-architect` (`adr.v1`) | `prompt-engineer` (un secondo agente non ripara il primo) |
| risposte sbagliate o mancanti dal retrieval; chunking, embedding, reranking | `rag-engineer` | `prompt-engineer` (modificare il prompt non ripara il retrieval) |
| un prompt di produzione: struttura, output strutturato, resistenza all'injection, versioni | `prompt-engineer` | `llm-evaluator` |
| la modifica è un miglioramento; un punteggio del giudice sta per bloccare un rilascio | `llm-evaluator` (`finding.v1`) | `prompt-engineer` |

`prompt-engineer`, `agent-architect` e `harden-prompt` seguono l'API attuale di Claude: non suggeriscono chiamate forzate a uno strumento, un campo di ragionamento nella risposta o una `temperature` fissa, e dicono quando i turni precedenti non vanno riscritti. Nessuna eval confronta queste indicazioni con le precedenti.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `agent-architect` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `llm-evaluator` | `opus` | `high` | 80 | tutti gli strumenti | memory: project |
| `prompt-engineer` | `sonnet` | `medium` | 60 | tutti gli strumenti | memory: project |
| `rag-engineer` | `sonnet` | `medium` | 80 | tutti gli strumenti | memory: project |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `agent-architect` | Use before building an agent, when an agent loops, stalls, burns budget or corrupts state, or when someone proposes adding a second agent to fix the first. | `adr.v1` → `.emberdoor/blackboard/<wave>/agent-architect.json` |
| `llm-evaluator` | Use before claiming a model, prompt or pipeline change is an improvement, when quality is discussed anecdotally, when a judge score is about to be trusted, or when a release needs a quality gate. | `finding.v1` → `.emberdoor/blackboard/<wave>/llm-evaluator.json` |
| `prompt-engineer` | Use when writing or changing a production prompt, when output parsing fails intermittently, when a prompt is embedded as a string literal in application code, or before A/B testing a prompt change. | `review.v1` → `.emberdoor/blackboard/<wave>/prompt-engineer.json` |
| `rag-engineer` | Use when answers are wrong or missing from a RAG system, when designing an index, when choosing or changing an embedding model, or when someone proposes fixing retrieval quality by editing the prompt. | `review.v1` → `.emberdoor/blackboard/<wave>/rag-engineer.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `build-eval-suite` | `/emberdoor-ai:build-eval-suite [suite-name] [--from-traces path]` | `/emberdoor-ai:build-eval-suite support-bot --from-traces .emberdoor/traces/support-2026-11.jsonl` |
| `build-rag-pipeline` | `/emberdoor-ai:build-rag-pipeline [corpus-path] [--diagnose]` | `/emberdoor-ai:build-rag-pipeline docs/handbook --diagnose` |
| `design-agent-tools` | `/emberdoor-ai:design-agent-tools [agent-or-module-path]` | `/emberdoor-ai:design-agent-tools src/agents/billing` |
| `harden-prompt` | `/emberdoor-ai:harden-prompt [prompt-path-or-name]` | `/emberdoor-ai:harden-prompt prompts/summarise-ticket.md` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `build-eval-suite` | Use before claiming a prompt, model or pipeline change is an improvement, when quality is argued anecdotally, before a first release of an AI feature, or when a judge score is about to be trusted as a gate. Produces evals/<suite>/ and a CI job. | requirement.v1 -> plan.v1 + evals/<suite>/ |
| `build-rag-pipeline` | Use when starting a RAG feature, when a RAG system returns wrong or empty answers, before changing an embedding model or chunker, or when someone proposes fixing retrieval by editing the prompt. Produces docs/rag/<index>.md, a versioned query set and a CI retrieval gate. | requirement.v1 -> plan.v1 + docs/rag/<index>.md |
| `design-agent-tools` | Use before giving an agent its first tool, when an agent loops, retries, misuses arguments or takes an action nobody authorised, or when adding a write capability to an existing agent. | requirement.v1 -> plan.v1 + docs/agents/<agent>-tools.md |
| `harden-prompt` | Use before changing a live prompt, when output parsing fails intermittently, when a prompt lives inline in application code, or when a model upgrade is planned. | requirement.v1 -> review.v1 + prompts/<name>/v<N>.md |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `build-eval-suite` | `opus` | `high` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `build-rag-pipeline` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `design-agent-tools` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `harden-prompt` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Esempio 1: diagnosticare un sistema RAG sul manuale interno

```text title="Prompt di Claude Code"
/emberdoor-ai:build-rag-pipeline docs/handbook --diagnose
```

La skill usa gli strumenti `Read Grep Glob Bash Write Edit` con il modello `sonnet`. `--diagnose` segue il percorso per un sistema esistente che dà risposte sbagliate. Passi:

1. Verificare il corpus prima di progettare qualsiasi cosa.
2. Scrivere l'insieme di query etichettate prima dell'indice: almeno 50 query formulate come le formulano gli utenti, stratificate (fatto singolo, multi-documento, confronto, temporale, ricerca per identificatore, senza risposta), con almeno il 15% senza risposta. La verità di riferimento sono gli id dei documenti, quindi l'insieme sopravvive a un nuovo chunking.
3. Costruire una baseline lessicale BM25 sui documenti grezzi e misurare l'insieme di query.
4. Suddividere in chunk, poi fare embedding e indicizzare. La procedura di reindicizzazione si scrive a questo passo, in `.emberdoor/runbooks/<index>-reindex.md`.
5. Aggiungere fusione ibrida e reranking, misurando ogni configurazione sullo stesso insieme.
6. Definire il contratto di generazione: ogni affermazione cita un id di chunk e gli id citati sono validati contro quelli effettivamente recuperati.
7. Aggiungere un job CI che fallisce se `recall@10` scende sotto la baseline registrata meno la tolleranza dichiarata, se uno strato regredisce oltre la tolleranza anche quando l'aggregato migliora, se l'indice contiene più di un `embedding_model`, o se un test di leak tra tenant restituisce una riga.

Output: `docs/rag/<index>.md` (verifica del corpus con date, versione dell'insieme di query, baseline, ogni configurazione provata con le sue metriche, hash della configurazione rilasciata, data di revisione entro 90 giorni) e un `plan.v1` in `.emberdoor/blackboard/<wave>/build-rag-pipeline.json` con `outOfScope` non vuoto. Il percorso `--diagnose` applica la disciplina di debugging di Emberdoor.

## Esempio 2: una suite di valutazione dalle tracce del supporto

```text title="Prompt di Claude Code"
/emberdoor-ai:build-eval-suite support-bot --from-traces .emberdoor/traces/support-2026-11.jsonl
```

La skill usa il modello `opus`. Passi:

1. Leggere di persona da 30 a 50 interazioni reali, prima che un modello le riassuma, e contare i fallimenti per classe.
2. Costruire il dataset da quelle classi.
3. Scrivere prima i controlli deterministici (il JSON si legge, gli enum sono membri, i numeri sono nell'intervallo).
4. Scrivere rubriche per ciò che resta.
5. Calibrare il giudice: due persone etichettano almeno 100 elementi; prima l'accordo tra le persone; poi il kappa di Cohen giudice-contro-persone. Un kappa di 0,8 o più blocca un rilascio, da 0,6 a 0,8 è indicativo e va dichiarato tale in ogni report, sotto 0,6 il giudice non può essere citato come misura. Id del modello giudice, hash del prompt, versione del set di calibrazione, kappa e data vanno nell'intestazione della suite; riconvalidare almeno ogni 90 giorni.
6. Eseguire ogni caso k volte.
7. Collegare la CI su tre livelli: veloce a ogni pull request che tocca prompt, strumenti, retrieval o configurazione del modello; completo ogni notte e sulle release candidate; red team prima del rilascio e dopo ogni modifica a strumenti o permessi. Una regressione per strato blocca anche quando l'aggregato migliora.
8. Riportare con l'incertezza.

Output: `evals/support-bot/README.md` (che cosa la suite misura e che cosa no, tassonomia con conteggi e date, registro di calibrazione del giudice, responsabile, data di revisione) e un `plan.v1` in `.emberdoor/blackboard/<wave>/build-eval-suite.json`.

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Hook e gate che toccano il lavoro di questo plugin

Questo plugin non registra hook. `emberdoor-core` agisce così ([riferimento hook](/it/reference/hooks/)): `validate-contract` controlla ogni `plan.v1` scritto in `.emberdoor/blackboard/`; `subagent-firewall` rifiuta una risposta oltre 3 volte `handoffSummaryTokenBudget` (900 token con il default 300); `guard-write` chiede conferma prima di scrivere su un percorso di `protectedPaths`, per esempio un workflow CI.

## Configurazione

Nessuna chiave è specifica di questo plugin. Segue le chiavi di core `enforcement`, `protectedPaths` e `handoffSummaryTokenBudget` ([riferimento configurazione](/it/reference/configuration/)).

## Che cos'altro contiene

Ogni skill include `references/`: strategie di chunking per famiglia di documenti (contratti, documentazione API, ticket di supporto, tabelle, trascrizioni), modelli di rubrica per fondatezza e aderenza alle istruzioni, controlli dei bias del giudice (posizione, lunghezza, auto-preferenza) e casi di test per l'injection.

## Limiti

- Non genera predizioni né fa fine-tuning di un modello; progetta, misura e blocca.
- Se il corpus sta nella finestra di contesto, mettilo nel prompt; `build-rag-pipeline` esiste per il caso in cui non ci sta.
- Le metriche di retrieval valgono quanto l'insieme di query etichettate. 20 query scritte a mano su un corpus da 10 GB sono un'ipotesi; la skill ne richiede almeno 50, con formulazione reale degli utenti.
- Una valutazione costruita solo con elementi inventati misura la tua immaginazione, non il rischio del sistema.
- Una modifica al prompt non ripara un fallimento del retrieval; `rag-engineer` lo dice.
- Budget di latenza e di costo appartengono a `emberdoor-quality:performance-engineer`.
- Non insegna a scrivere prompt per esempi e non classifica gli stili di istruzione.
