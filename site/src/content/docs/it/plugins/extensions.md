---
title: Estensioni
description: I plugin oltre emberdoor-core, emberdoor-dev e emberdoor-quality, con la pagina di ciascuno. Sono facoltativi e indipendenti dai gate.
sidebar:
  order: 20
last_reviewed: "2026-12-24"
---

Le estensioni sono i plugin Emberdoor diversi da [`emberdoor-core`](/it/plugins/core/),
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
| [`emberdoor-mobile`](/it/plugins/mobile/) | controlli per Android, iOS, React Native, Flutter, schede degli store e piani di rilascio (in incubazione) |
| [`emberdoor-pmo`](/it/plugins/pmo/) | roadmap, backlog, requisiti, rischi, operazioni GitHub, reportistica |
| [`emberdoor-business`](/it/plugins/business/) | governance della flotta di agenti: progetto dei ruoli, registro delle azioni, riesame delle decisioni, gradazione delle evidenze |
| [`emberdoor-economics`](/it/plugins/economics/) | cost engineering, FinOps, spesa AI, business case, finanziamenti |
| [`emberdoor-legal`](/it/plugins/legal/) | motore di compliance e jurisdiction pack |
| [`emberdoor-growth`](/it/plugins/growth/) | posizionamento, lancio, pubblico, narrativa per i finanziatori |
| [`emberdoor-oss`](/it/plugins/oss/) | governance, processo RFC, triage, versionamento semantico, advisory di sicurezza |
| [`emberdoor-delivery`](/it/plugins/delivery/) | in incubazione: un controllo della consegna che le tue piattaforme eseguono |
| [`emberdoor-security`](/it/plugins/security/) | Sicurezza operativa difensiva: la coda degli allarmi, il triage delle vulnerabilità, il registro di un incidente e il controllo del permesso scritto per un test attivo. |
| [`emberdoor-infra`](/it/plugins/infra/) | Server: backup dimostrati da un ripristino provato, e cosa manca su un server Linux. |
| [`emberdoor-standards`](/it/plugins/standards/) | Quali file citano ancora un'edizione ritirata di una norma, con un elenco datato con cui confrontarli. |
| [`emberdoor-service`](/it/plugins/service/) | Gestione dei servizi: definizioni di servizio e revisione di prontezza. |
| [`emberdoor-platforms`](/it/plugins/platforms/) | Piattaforme dei fornitori: profilo della piattaforma e registro delle personalizzazioni. |
| [`emberdoor-people`](/it/plugins/people/) | Competenze e ore: che cosa serve a un piano, chi può mostrarlo, che cosa manca. Non valuta mai una persona. |
| [`emberdoor-tax`](/it/plugins/tax/) | Fisco: i fatti, i testi datati, le scadenze e le domande da portare al consulente. Non dà pareri fiscali. |
| [`emberdoor-deals`](/it/plugins/deals/) | Prepara una vendita, un acquisto o una raccolta: la data room, con una risposta per ogni documento. |
| [`emberdoor-accounting`](/it/plugins/accounting/) | Contabilità controllata al centesimo prima che la veda il commercialista. Non presenta nulla. |
| [`emberdoor-assurance`](/it/plugins/assurance/) | Il fascicolo per una verifica: richieste, prove sui controlli, piano di audit. |
| [`emberdoor-risk`](/it/plugins/risk/) | Rischi, obblighi e continuità dell'intera attività. |
| [`emberdoor-sales`](/it/plugins/sales/) | Controlla prezzi e offerte rispetto al minimo che scegli. In incubazione: non decide nessun prezzo. |
| [`emberdoor-support`](/it/plugins/support/) | Indicatori di soddisfazione dalle risposte grezze, con la loro base. In incubazione: non parla con nessun cliente. |
| [`emberdoor-marketing`](/it/plugins/marketing/) | Controlli su post, immagini e video prima che una persona li pubblichi. |
| [`emberdoor-games`](/it/plugins/games/) | Controlli per un gioco Godot: un avvio a cui si può credere e una licenza per ogni risorsa. |
| [`emberdoor-office`](/it/plugins/office/) | Mostra quali agenti lavorano, con quale strumento e chi aspetta. Guarda e basta. |

`node scripts/validate-assets.mjs` controlla la struttura di agenti e skill delle estensioni, non come si comportano. Vedi i [Limiti](/it/start/limits/).
