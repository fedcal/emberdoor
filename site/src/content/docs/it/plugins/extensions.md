---
title: Estensioni
description: I plugin oltre emberdoor-core, emberdoor-dev e emberdoor-quality, con la pagina di ciascuno. Sono facoltativi e indipendenti dai gate.
sidebar:
  order: 20
last_reviewed: "2026-12-08"
---

Le estensioni sono i plugin Emberdoor fuori dalla vetrina di [`emberdoor-core`](/it/plugins/core/),
[`emberdoor-dev`](/it/plugins/dev/) e [`emberdoor-quality`](/it/plugins/quality/).
Non è stato rimosso nulla. I gate e i contratti stanno in `emberdoor-core`; un'estensione aggiunge
agenti e skill per un solo dominio.

## Installare e abilitarne una

<!-- count-exempt -->
Installa e abilita ogni estensione separatamente. Ogni estensione è distribuita disabilitata,
quindi installarla non basta:

```text title="Prompt di Claude Code"
/plugin install emberdoor-ops@emberdoor
/plugin enable  emberdoor-ops@emberdoor
```

Sostituisci `emberdoor-ops` con il plugin che ti serve. Ogni estensione dichiara
`dependencies: [emberdoor-core]`, quindi installandone una arriva anche il kernel.

## Cosa copre ogni estensione

Ogni pagina di plugin elenca i suoi agenti (modello, effort, limite di turni, restrizioni sugli strumenti, contratto di output e percorso sulla blackboard), le sue skill (comando slash esatto e un esempio) e i suoi hook. Gli stessi dati per tutti i plugin sono nei riferimenti [agenti](/it/reference/agents/) e [skill](/it/reference/skills/).

| Plugin | Copre |
|---|---|
| [`emberdoor-research`](/it/plugins/research/) | ricerca di dominio, valutazione tecnologica, documentazione |
| [`emberdoor-ai`](/it/plugins/ai/) | pipeline RAG, valutazione LLM, architettura di agenti, prompt engineering |
| [`emberdoor-data`](/it/plugins/data/) | analisi esplorativa, addestramento e valutazione di modelli, MLOps |
| [`emberdoor-workflow`](/it/plugins/workflow/) | design, pianificazione, test-first, debug, revisione, chiusura del branch (in incubazione) |
| [`emberdoor-ops`](/it/plugins/ops/) | GitHub Actions, container, Kubernetes, Terraform, cloud e PaaS, rilasci |
| [`emberdoor-pmo`](/it/plugins/pmo/) | roadmap, backlog, requisiti, rischi, operazioni GitHub, reportistica |
| [`emberdoor-business`](/it/plugins/business/) | governance della flotta di agenti: progetto dei ruoli, registro delle azioni, riesame delle decisioni, gradazione delle evidenze |
| [`emberdoor-economics`](/it/plugins/economics/) | cost engineering, FinOps, spesa AI, business case, finanziamenti |
| [`emberdoor-legal`](/it/plugins/legal/) | motore di compliance e jurisdiction pack |
| [`emberdoor-growth`](/it/plugins/growth/) | posizionamento, lancio, pubblico, narrativa per i finanziatori |
| [`emberdoor-oss`](/it/plugins/oss/) | governance, processo RFC, triage, versionamento semantico, advisory di sicurezza |
| [`emberdoor-delivery`](/it/plugins/delivery/) | in incubazione: un controllo della consegna che le tue piattaforme eseguono |

`node scripts/validate-assets.mjs` controlla la struttura di agenti e skill delle estensioni, non come si comportano. Vedi i [Limiti](/it/start/limits/).
