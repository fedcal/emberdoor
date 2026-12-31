---
title: Che cosa Emberdoor registra e contatta
description: Ogni connessione di rete dei plugin, ogni programma che avviano e ogni file che conservano.
last_reviewed: 2026-12-31
---

Questa pagina elenca ciò che il codice dei plugin fa sul tuo computer. Un test la confronta con il sorgente. Claude Code, il modello e i comandi che esegui usano la rete per conto proprio, e non sono elencati qui.

## Rete

Non c'è telemetria. Tre script aprono una connessione, ciascuno solo quando lo esegui, verso un indirizzo che indichi tu:

| Script | Quando | Verso |
|---|---|---|
| `perf-probe.mjs` | misuri la latenza | l'indirizzo che gli dai |
| `lib/http.mjs` di emberdoor-delivery | `emberdoor delivery check --online` | GitHub |
| `jira-read.mjs` | leggi un progetto Jira | il sito Jira che indichi |

L'applicazione per computer è l'unico altro programma di Emberdoor che usa la rete. Una versione con le sue chiavi
di firma cerca gli aggiornamenti: legge l'elenco su `emberdoor.federicocalo.dev` e scarica la nuova versione dalle
pubblicazioni su GitHub (`transport.mjs`). Una versione senza chiavi non chiede nulla a nessuno. Avvia inoltre il tuo
`git` e il tuo Claude Code, e apre un collegamento nel browser quando lo selezioni; ciò che questi fanno in rete è loro.

## Programmi avviati

Alcuni di questi possono usare la rete per conto proprio:

| Programma | Quando | Rete |
|---|---|---|
| il tuo browser, senza finestra | il controllo di una pagina | carica l'indirizzo che gli dai e ciò che la pagina richiede |
| `claude` | `fanout` e un controllo di versione | `fanout` invia il tuo prompt al modello; il controllo legge la versione |
| i server MCP che hai configurato | un controllo di salute | ciò che fa ciascun server |
| gli strumenti del tuo progetto | un controllo dello stack | ciò che fa ciascuno strumento, per esempio una verifica delle dipendenze |
| un motore di gioco | un'esecuzione che hai permesso | ciò che fa il gioco |
| `git`, `ffmpeg`, `node` | leggere il repository, misurare il volume, eseguire i controlli | Emberdoor non chiede a nessuno di connettersi |

## File conservati

| Dove | Che cosa |
|---|---|
| `.emberdoor/config.json, overrides.json, .gitignore` | `emberdoor init` scrive le impostazioni del progetto e aggiunge righe a `.gitignore` |
| `.claude/settings.json` | regole dei permessi e voci dei plugin, aggiunte quando esegui `emberdoor profile` |
| `.emberdoor/install-state.json` | che cosa ha scritto `emberdoor profile`, per poterlo annullare |
| `.emberdoor/memory/` | i fatti salvati, il loro indice e ciò che è stato appreso dalle correzioni (`learned.jsonl`) |
| `.emberdoor/metrics/` | eventi dei gate, conteggi dei token e tempi degli hook (`events.jsonl`, `timings.jsonl`): nomi e conteggi, nessun testo dei prompt; `replies.jsonl` conserva in hash gli identificativi delle risposte contate |
| `.emberdoor/audit/actions.jsonl` | una riga per ogni azione verso l'esterno o irreversibile eseguita |
| `.emberdoor/audit/chain.jsonl` | la catena di hash sulle registrazioni di azioni e decisioni |
| `.emberdoor/decisions.jsonl` | le decisioni che una persona prende con `emberdoor decide` |
| `.emberdoor/blackboard/` | gli esiti dei controlli e i documenti che gli agenti si passano |
| `.emberdoor/scratch/` | file di sessione: quali file sono stati letti (nomi in hash), ricevute di completamento, avvisi già mostrati, correzioni candidate |
| `.emberdoor/scratch/ (copies)` | copie tenute prima che `emberdoor migrate` riscriva un file |
| `.emberdoor/inventory/` | l'elenco dei file del progetto fatto da `emberdoor inventory` |
| `.emberdoor/registers/` | registri che un comando compila per te: conti sigillati, indice di una data room |
| `~/.claude/emberdoor/corrections.key` | una chiave casuale, nella tua cartella personale, che firma le correzioni candidate |
| `~/.emberdoor/games-consent.json` | per quale progetto e motore hai permesso di eseguire il motore |
| `CLAUDE_PLUGIN_DATA/events.jsonl` | la registrazione del plugin office, nella cartella dati che Claude Code assegna al plugin |

Oltre a questi, un comando scrive il file di uscita che indichi e usa cartelle temporanee che crea da sé.
