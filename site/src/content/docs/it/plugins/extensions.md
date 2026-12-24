---
title: Estensioni
description: I plugin oltre foundry-core, foundry-dev e foundry-quality, con la pagina di ciascuno. Sono facoltativi e indipendenti dai gate.
sidebar:
  order: 20
last_reviewed: "2026-12-08"
---

Le estensioni sono i plugin Foundry fuori dalla vetrina di [`foundry-core`](/foundry/it/plugins/core/),
[`foundry-dev`](/foundry/it/plugins/dev/) e [`foundry-quality`](/foundry/it/plugins/quality/).
Non è stato rimosso nulla. I gate e i contratti stanno in `foundry-core`; un'estensione aggiunge
agenti e skill per un solo dominio.

## Installare e abilitarne una

<!-- count-exempt -->
Installa e abilita ogni estensione separatamente. Ogni estensione è distribuita disabilitata,
quindi installarla non basta:

```text title="Prompt di Claude Code"
/plugin install foundry-ops@foundry
/plugin enable  foundry-ops@foundry
```

Sostituisci `foundry-ops` con il plugin che ti serve. Ogni estensione dichiara
`dependencies: [foundry-core]`, quindi installandone una arriva anche il kernel.

## Cosa copre ogni estensione

Ogni pagina di plugin elenca i suoi agenti (modello, effort, limite di turni, restrizioni sugli strumenti, contratto di output e percorso sulla blackboard), le sue skill (comando slash esatto e un esempio) e i suoi hook. Gli stessi dati per tutti i plugin sono nei riferimenti [agenti](/foundry/it/reference/agents/) e [skill](/foundry/it/reference/skills/).

| Plugin | Copre |
|---|---|
| [`foundry-research`](/foundry/it/plugins/research/) | ricerca di dominio, valutazione tecnologica, documentazione |
| [`foundry-ai`](/foundry/it/plugins/ai/) | pipeline RAG, valutazione LLM, architettura di agenti, prompt engineering |
| [`foundry-data`](/foundry/it/plugins/data/) | analisi esplorativa, addestramento e valutazione di modelli, MLOps |
| [`foundry-workflow`](/foundry/it/plugins/workflow/) | design, pianificazione, test-first, debug, revisione, chiusura del branch (in incubazione) |
| [`foundry-ops`](/foundry/it/plugins/ops/) | GitHub Actions, container, Kubernetes, Terraform, cloud e PaaS, rilasci |
| [`foundry-pmo`](/foundry/it/plugins/pmo/) | roadmap, backlog, requisiti, rischi, operazioni GitHub, reportistica |
| [`foundry-business`](/foundry/it/plugins/business/) | governance della flotta di agenti: progetto dei ruoli, registro delle azioni, riesame delle decisioni, gradazione delle evidenze |
| [`foundry-economics`](/foundry/it/plugins/economics/) | cost engineering, FinOps, spesa AI, business case, finanziamenti |
| [`foundry-legal`](/foundry/it/plugins/legal/) | motore di compliance e jurisdiction pack |
| [`foundry-growth`](/foundry/it/plugins/growth/) | posizionamento, lancio, pubblico, narrativa per i finanziatori |
| [`foundry-oss`](/foundry/it/plugins/oss/) | governance, processo RFC, triage, versionamento semantico, advisory di sicurezza |
| [`foundry-delivery`](/foundry/it/plugins/delivery/) | in incubazione: un controllo della consegna che le tue piattaforme eseguono |

`node scripts/validate-assets.mjs` controlla la struttura di agenti e skill delle estensioni, non come si comportano. Vedi i [Limiti](/foundry/it/start/limits/).
