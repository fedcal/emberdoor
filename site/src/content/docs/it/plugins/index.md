---
title: "Plugin"
description: "Ogni plugin di Emberdoor presentato come il reparto che è, raggruppato per tipo, con stato, abilitazione predefinita e gli agenti e le skill che include."
sidebar:
  order: 0
last_reviewed: "2026-12-31"
---

Emberdoor include 37 plugin. Ciascuno è un reparto: un insieme di agenti e skill per un tipo di lavoro. `emberdoor-core` è il kernel condiviso dagli altri. Questa pagina è generata dal `plugin.json` e dall'albero di directory di ogni plugin.

## Kernel

La base comune su cui girano tutti i reparti.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`emberdoor-core`](/it/plugins/core/) | Il kernel: i gate, i contratti tra agenti, la memoria governata e il comando `emberdoor`. | stabile | sì | 4 | 10 |

## Reparti tecnici

Costruiscono, collaudano, rilasciano e fanno funzionare il software.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`emberdoor-dev`](/it/plugins/dev/) | Ingegneria: architettura, progettazione delle API, sicurezza, integrazioni, UX e accessibilità. | stabile | no | 22 | 27 |
| [`emberdoor-quality`](/it/plugins/quality/) | Strategia di test, test di contratto ed end-to-end, prestazioni, osservabilità e affidabilità. | stabile | no | 6 | 5 |
| [`emberdoor-workflow`](/it/plugins/workflow/) | Abitudini di ingegneria per qualsiasi stack: design, pianificazione, test prima del codice, debug, revisione e chiusura di un branch. | in incubazione | no | 1 | 7 |
| [`emberdoor-ops`](/it/plugins/ops/) | Consegna e rilascio: pipeline, container, Kubernetes, Terraform, cloud e rilasci. | stabile | no | 6 | 5 |
| [`emberdoor-delivery`](/it/plugins/delivery/) | In incubazione. Un controllo della consegna sulle piattaforme dell'utente: che cosa manca, non è imposto o si paga. | in incubazione | no | 0 | 1 |
| [`emberdoor-ai`](/it/plugins/ai/) | Ingegneria dell'AI: pipeline di retrieval, valutazione di LLM, prompt e progettazione di agenti. | stabile | no | 4 | 4 |
| [`emberdoor-data`](/it/plugins/data/) | Data science e machine learning classico: analisi, addestramento, valutazione e MLOps. | stabile | no | 4 | 5 |
| [`emberdoor-security`](/it/plugins/security/) | Sicurezza operativa difensiva: la coda degli allarmi, il triage delle vulnerabilità, il registro di un incidente e il controllo del permesso scritto per un test attivo. | in incubazione | no | 1 | 4 |
| [`emberdoor-infra`](/it/plugins/infra/) | Server: backup dimostrati da un ripristino provato, e cosa manca su un server Linux. | in incubazione | no | 0 | 2 |
| [`emberdoor-service`](/it/plugins/service/) | Gestione dei servizi: definizioni di servizio e revisione di prontezza. | in incubazione | no | 1 | 1 |
| [`emberdoor-platforms`](/it/plugins/platforms/) | Piattaforme dei fornitori: profilo della piattaforma e registro delle personalizzazioni. | in incubazione | no | 2 | 1 |
| [`emberdoor-games`](/it/plugins/games/) | Controlli per un gioco Godot: un avvio a cui si può credere e una licenza per ogni risorsa. | in incubazione | no | 0 | 1 |
| [`emberdoor-mobile`](/it/plugins/mobile/) | In incubazione. Controlli per Android, iOS, React Native, Flutter, schede degli store e piani di rilascio. | in incubazione | no | 1 | 1 |
| [`emberdoor-office`](/it/plugins/office/) | Mostra quali agenti lavorano, con quale strumento e chi aspetta. Guarda e basta. | in incubazione | no | 0 | 1 |
| [`emberdoor-graph`](/it/plugins/graph/) | In incubazione. Che cosa dipende da un file e che cosa tocca una modifica, con la riga che prova ogni collegamento. | in incubazione | no | 0 | 1 |
| [`emberdoor-robotics`](/it/plugins/robotics/) | Software per robot e firmware: controlli sui pacchetti, un gate di simulazione, un caso d'uso in quattro passi. Non ha comandi per muovere una macchina. | in incubazione | no | 2 | 4 |

## Reparti economici e di gestione

Calcolano i costi, pianificano e governano il lavoro.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`emberdoor-economics`](/it/plugins/economics/) | Previsione di cassa, ingegneria dei costi, business case, spesa per l'AI e finanziamenti. | stabile | no | 6 | 7 |
| [`emberdoor-accounting`](/it/plugins/accounting/) | Contabilità controllata al centesimo prima che la veda il commercialista. Non presenta nulla. | in incubazione | no | 2 | 2 |
| [`emberdoor-tax`](/it/plugins/tax/) | Fisco: i fatti, i testi datati, le scadenze e le domande da portare al consulente. Non dà pareri fiscali. | in incubazione | no | 1 | 1 |
| [`emberdoor-procurement`](/it/plugins/procurement/) | Fornitori: responsabile, dati, accordo, rinnovo e preavviso, e quanto vale un livello di servizio mancato. | in incubazione | no | 1 | 2 |
| [`emberdoor-deals`](/it/plugins/deals/) | Prepara una vendita, un acquisto o una raccolta: la data room, con una risposta per ogni documento. | in incubazione | no | 1 | 1 |
| [`emberdoor-pmo`](/it/plugins/pmo/) | Gestione dei progetti: roadmap, backlog, requisiti, rischio, metriche di flusso e reportistica. | stabile | no | 10 | 12 |
| [`emberdoor-business`](/it/plugins/business/) | Governance di un'attività gestita come flotta di agenti: progettazione dei ruoli, registro delle azioni, revisione delle decisioni. | stabile | no | 7 | 15 |
| [`emberdoor-people`](/it/plugins/people/) | Competenze mancanti, piani di apprendimento, retribuzione negli annunci e revisione degli accessi. Non valuta mai una persona. | in incubazione | no | 1 | 4 |
| [`emberdoor-sustainability`](/it/plugins/sustainability/) | Temi ambientali, obiettivi a partire da un valore misurato e un inventario delle emissioni dai tuoi dati. | in incubazione | no | 1 | 2 |

## Reparti sociali e di comunità

Posizionano il progetto e lo gestiscono insieme ad altre persone.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`emberdoor-growth`](/it/plugins/growth/) | Posizionamento, lancio, pubblico e raccolta fondi per il progetto attorno al codice. | stabile | no | 6 | 7 |
| [`emberdoor-sales`](/it/plugins/sales/) | Controlla prezzi e offerte rispetto al minimo che scegli. In incubazione: non decide nessun prezzo. | in incubazione | no | 2 | 1 |
| [`emberdoor-support`](/it/plugins/support/) | Indicatori di soddisfazione dalle risposte grezze, con la loro base. In incubazione: non parla con nessun cliente. | in incubazione | no | 2 | 1 |
| [`emberdoor-marketing`](/it/plugins/marketing/) | Controlli su post, immagini e video prima che una persona li pubblichi. | in incubazione | no | 7 | 3 |
| [`emberdoor-oss`](/it/plugins/oss/) | Governance open source: flusso di contribuzione, RFC, triage delle issue, versioning, avvisi di sicurezza. | stabile | no | 4 | 5 |

## Reparti di conoscenza e conformità

Stabiliscono che cosa è vero e che cosa è consentito.

| Plugin | Che cosa copre | Stato | Abilitato all'installazione | Agenti | Skill |
|---|---|---|---|---|---|
| [`emberdoor-research`](/it/plugins/research/) | Ricerca di dominio, valutazione delle tecnologie e ingegneria della documentazione. | stabile | no | 6 | 9 |
| [`emberdoor-legal`](/it/plugins/legal/) | Motore di conformità con pack di giurisdizione. | stabile | no | 7 | 7 |
| [`emberdoor-assurance`](/it/plugins/assurance/) | Il fascicolo per una verifica: richieste, prove sui controlli, piano di audit. | in incubazione | no | 3 | 3 |
| [`emberdoor-risk`](/it/plugins/risk/) | Rischi, obblighi e continuità dell'intera attività. | in incubazione | no | 2 | 3 |
| [`emberdoor-standards`](/it/plugins/standards/) | Quali file citano ancora un'edizione ritirata di una norma, con un elenco datato con cui confrontarli. | in incubazione | no | 0 | 1 |
| [`emberdoor-industry`](/it/plugins/industry/) | Che cosa si aspetta un settore: le domande, i documenti, i controlli su di essi. | in incubazione | no | 3 | 6 |

## Come leggere lo stato

Lo stato è il valore `metadata.emberdoor.status` nel manifest del plugin. Descrive la maturità dell'interfaccia, non un risultato valutato: nessuna valutazione dei risultati ha misurato che cosa produce un reparto. [Limiti](/it/start/limits/) elenca che cosa è misurato e che cosa no. All'installazione è abilitato solo `emberdoor-core`; gli altri plugin si abilitano a mano, come descritto in [Estensioni](/it/plugins/extensions/).
