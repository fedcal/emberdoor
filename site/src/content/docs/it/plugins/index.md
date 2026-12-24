---
title: "Plugin"
description: "Ogni plugin di Foundry presentato come il reparto che è, raggruppato per tipo, con stato, abilitazione predefinita e gli agenti e le skill che include."
sidebar:
  order: 0
last_reviewed: "2026-12-24"
---

Foundry include 15 plugin. Ciascuno è un reparto: un insieme di agenti e skill per un tipo di lavoro. `foundry-core` è il kernel condiviso dagli altri. Questa pagina è generata dal `plugin.json` e dall'albero di directory di ogni plugin.

## Kernel

La base comune su cui girano tutti i reparti.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`foundry-core`](/foundry/it/plugins/core/) | Il kernel: i gate, i contratti tra agenti, la memoria governata e il comando `foundry`. | stabile | sì | 4 | 9 |

## Reparti tecnici

Costruiscono, collaudano, rilasciano e fanno funzionare il software.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`foundry-dev`](/foundry/it/plugins/dev/) | Ingegneria: architettura, progettazione delle API, sicurezza, integrazioni, UX e accessibilità. | stabile | no | 19 | 19 |
| [`foundry-quality`](/foundry/it/plugins/quality/) | Strategia di test, test di contratto ed end-to-end, prestazioni, osservabilità e affidabilità. | stabile | no | 6 | 5 |
| [`foundry-workflow`](/foundry/it/plugins/workflow/) | Abitudini di ingegneria per qualsiasi stack: design, pianificazione, test prima del codice, debug, revisione e chiusura di un branch. | in incubazione | no | 1 | 7 |
| [`foundry-ops`](/foundry/it/plugins/ops/) | Consegna e rilascio: pipeline, container, Kubernetes, Terraform, cloud e rilasci. | stabile | no | 6 | 5 |
| [`foundry-delivery`](/foundry/it/plugins/delivery/) | In incubazione. Un controllo della consegna sulle piattaforme dell'utente: che cosa manca, non è imposto o si paga. | in incubazione | no | 0 | 1 |
| [`foundry-ai`](/foundry/it/plugins/ai/) | Ingegneria dell'AI: pipeline di retrieval, valutazione di LLM, prompt e progettazione di agenti. | stabile | no | 4 | 4 |
| [`foundry-data`](/foundry/it/plugins/data/) | Data science e machine learning classico: analisi, addestramento, valutazione e MLOps. | stabile | no | 4 | 4 |

## Reparti economici e di gestione

Calcolano i costi, pianificano e governano il lavoro.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`foundry-economics`](/foundry/it/plugins/economics/) | Ingegneria dei costi, business case, spesa per l'AI e finanziamenti. | stabile | no | 5 | 5 |
| [`foundry-pmo`](/foundry/it/plugins/pmo/) | Gestione dei progetti: roadmap, backlog, requisiti, rischio, metriche di flusso e reportistica. | stabile | no | 10 | 12 |
| [`foundry-business`](/foundry/it/plugins/business/) | Governance di un'attività gestita come flotta di agenti: progettazione dei ruoli, registro delle azioni, revisione delle decisioni. | stabile | no | 3 | 4 |

## Reparti sociali e di comunità

Posizionano il progetto e lo gestiscono insieme ad altre persone.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`foundry-growth`](/foundry/it/plugins/growth/) | Posizionamento, lancio, pubblico e raccolta fondi per il progetto attorno al codice. | stabile | no | 6 | 6 |
| [`foundry-oss`](/foundry/it/plugins/oss/) | Governance open source: flusso di contribuzione, RFC, triage delle issue, versioning, avvisi di sicurezza. | stabile | no | 4 | 5 |

## Reparti di conoscenza e conformità

Stabiliscono che cosa è vero e che cosa è consentito.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`foundry-research`](/foundry/it/plugins/research/) | Ricerca di dominio, valutazione delle tecnologie e ingegneria della documentazione. | stabile | no | 5 | 5 |
| [`foundry-legal`](/foundry/it/plugins/legal/) | Motore di conformità con pack di giurisdizione. | stabile | no | 5 | 4 |

## Come leggere lo stato

Lo stato è il valore `metadata.foundry.status` nel manifest del plugin. Descrive la maturità dell'interfaccia, non un risultato valutato: nessuna valutazione dei risultati ha misurato che cosa produce un reparto. [Limiti](/foundry/it/start/limits/) elenca che cosa è misurato e che cosa no. All'installazione è abilitato solo `foundry-core`; gli altri plugin si abilitano a mano, come descritto in [Estensioni](/foundry/it/plugins/extensions/).
