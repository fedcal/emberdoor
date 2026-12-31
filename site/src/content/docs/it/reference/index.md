---
title: "Riferimento"
description: "Ogni pagina di riferimento del sito di Emberdoor con ciò che copre: gate, hook, contratti, configurazione, riga di comando, agenti e skill."
sidebar:
  order: 0
last_reviewed: "2026-12-31"
---

Le pagine di riferimento descrivono che cosa fa Emberdoor e nient'altro. La maggior parte è generata dal codice, quindi non può divergere da esso; i tutorial e le guide operative sono sotto [Documentazione](/it/start/).

| Pagina | Che cosa copre |
|---|---|
| [CLI](/it/reference/cli/) | Ogni sottocomando di emberdoor, con i suoi flag e argomenti reali e la forma esatta di ciò che stampa. |
| [Riferimento dei gate](/it/reference/gates/) | Una pagina per ogni gate di Emberdoor: quando scatta, cosa decide, come configurarlo o aggirarlo e cosa non intercetta. |
| [Configurazione](/it/reference/configuration/) | Ogni chiave di .emberdoor/config.json con tipo, default, valori ammessi e hook che la legge, più il messaggio che emberdoor doctor stampa per ogni errore. |
| [Strumenti MCP](/it/reference/mcp/) | I nove strumenti e le risorse del server MCP di Emberdoor, con schemi di input letti dal server in esecuzione, output e forma esatta degli errori. |
| [Variabili d'ambiente](/it/reference/environment/) | Ogni variabile d'ambiente che il codice di Emberdoor legge, chi la imposta e quali puoi usare tu. |
| [Hook e gate](/it/reference/hooks/) | Ogni hook di Emberdoor — evento, matcher, che cosa blocca, il messaggio esatto che restituisce e il percorso di override documentato. |
| [Riferimento dei profili](/it/reference/profiles/) | Ogni profilo e scala di Emberdoor, generato da profiles/*.json: insieme di plugin, enforcement, budget dell'indice, percorsi protetti e permessi. |
| [Schemi dei contratti](/it/reference/contracts/) | I ventisette schemi JSON versionati con cui gli agenti si passano il lavoro, con i campi obbligatori e un esempio valido per ciascuno. |
| [Scrivere gli asset](/it/reference/authoring/) | Il contratto di authoring per intero, generato da AUTHORING.md, con i controlli che scripts/validate-assets.mjs applica e le regole che non applica. |
| [Compatibilità](/it/reference/compatibility/) | Quale versione di Claude Code prende di mira Emberdoor, quali campi dello schema dei plugin usa e come verificare la propria installazione. |
| [Parser condivisi](/it/reference/parsers/) | I parser della libreria standard in emberdoor-core/lib/parse condivisi dai controlli di dominio, la convenzione sui risultati e ciò che rifiutano di indovinare. |
| [Controlli e copertura dei task](/it/reference/checks/) | Il runner dei controlli del kernel, il contratto check-result.v1, la copertura dei task reali per plugin e lo stato stable o incubating di ogni plugin. |
| [Modelli e routing](/it/reference/models/) | Il registro dei modelli, le regole di routing per ogni alias, i livelli di effort accettati da ciascun modello e l'audit che verifica ogni agente. |
| [Registri](/it/reference/registers/) | Tieni un elenco che conta, come debiti, diritti o scadenze, e controllalo con un comando. Il formato, i tipi di campo, le regole e i risultati. |
| [Catalogo dei connettori](/it/reference/connectors/) | I connettori di piattaforma che Emberdoor conosce, cosa può leggere e modificare ciascuno, che cosa non è accertato e come funzionano i controlli senza. |
| [Catalogo degli standard](/it/reference/standards-catalogue/) | Ogni standard, modello e legge che Emberdoor conosce, per ambito. Per ognuno, l’edizione, chi può certificare e che cosa fa Emberdoor. |
| [Contabilità dei token e budget](/it/reference/token-accounting/) | Come Emberdoor registra l'uso misurato dei token, etichetta ogni cifra stimata o misurata, riporta il rapporto di cache-read e avvisa se si supera il budget. |
| [Agenti](/it/reference/agents/) | Ogni agente Emberdoor: modello, effort, limite di turni, strumenti, contratto di output e percorso sulla blackboard, generati dai file degli agenti. |
| [Skill](/it/reference/skills/) | Ogni skill Emberdoor: il comando slash con il suo argument hint, un esempio, impostazioni di esecuzione e input/output, generati dai file delle skill. |
| [Pack di conformità](/it/reference/packs/) | Ogni pack di conformità letto dal loader del kernel: ambito, fonti e ogni controllo con tema, severità e applicabilità, generati dal JSON dei pack. |
| [Dove funziona Emberdoor](/it/reference/surfaces/) | Per ogni superficie di Claude, se Emberdoor può bloccare un'azione o soltanto consigliare, con la fonte e la data di ogni affermazione. |
