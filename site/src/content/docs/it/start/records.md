---
title: Che cosa Emberdoor registra e contatta
description: Ogni connessione di rete dei plugin e dell'applicazione per computer, ogni programma che avviano e ogni file che conservano.
last_reviewed: "2026-12-31"
---

Questa pagina elenca ciò che il codice dei plugin e dell'applicazione per computer fa sul tuo computer. Un test la confronta con il sorgente. Il test conosce per nome, da un solo elenco, i modi di aprire una connessione, quindi una chiamata nascosta apposta gli sfuggirebbe. Claude Code, il modello e i comandi che esegui usano la rete per conto proprio, e non sono elencati qui.

## Rete

Non c'è telemetria. Quattro script si collegano a un altro computer, ciascuno solo quando lo esegui:

| Script | Quando | Verso |
|---|---|---|
| `perf-probe.mjs` | misuri la latenza | l'indirizzo che gli dai |
| `lib/http.mjs` di emberdoor-delivery | `emberdoor delivery check --online` | GitHub |
| `jira-read.mjs` | leggi un progetto Jira | il sito Jira che indichi |
| `edition-watch.mjs` di emberdoor-standards | chiedi con `--online` se ci sono edizioni nuove | il file di dati aperti dell'ISO, su spazio Microsoft, e le etichette di versione di repository pubblici su `api.github.com`; non usa nessun account e non invia nulla del tuo progetto |

La pagina di emberdoor-office resta su questo computer. Quando la apri, `server.mjs` ascolta su 127.0.0.1 e si rifiuta di
partire su un altro indirizzo; la pagina nel tuo browser (`page.mjs`, `companion.mjs`) chiede solo a quel server.

L'applicazione per computer è l'unico altro programma di Emberdoor che usa la rete. Una versione con le sue chiavi
di firma cerca gli aggiornamenti: legge l'elenco su `emberdoor.federicocalo.dev` e scarica la nuova versione dalle
pubblicazioni su GitHub (`transport.mjs`), con una sessione che raggiunge quegli indirizzi e nessun altro
(`assemble.mjs`). Una versione senza chiavi non chiede nulla a nessuno. Apre un collegamento nel browser
quando lo selezioni, e avvia i programmi elencati [più sotto](#programmi-avviati-dallapplicazione-per-computer).

## Programmi avviati

Alcuni di questi possono usare la rete per conto proprio:

| Programma | Quando | Rete |
|---|---|---|
| il tuo browser, senza finestra | il controllo di una pagina | carica l'indirizzo che gli dai e ciò che la pagina richiede |
| `claude` | `fanout` e un controllo di versione | `fanout` invia il tuo prompt al modello; il controllo legge la versione |
| i server MCP che hai configurato | un controllo di salute, ed `emberdoor tokens`, che chiede a ciascuno i suoi strumenti | ciò che fa ciascun server |
| `gh` | `emberdoor doctor --verify-release` | GitHub, con il tuo accesso |
| gli strumenti del tuo progetto | un controllo dello stack | ciò che fa ciascuno strumento, per esempio una verifica delle dipendenze |
| un motore di gioco | un'esecuzione che hai permesso | ciò che fa il gioco |
| `git`, `ffmpeg`, `node` | leggere il repository, misurare il volume, eseguire i controlli | Emberdoor non chiede a nessuno di connettersi |
| `claude`, `node`, `npm`, `python3`, `go`, `java`, `rustc`, `ruby`, `php`, `dotnet`, `swift`, `docker` | `emberdoor platform`, per una piattaforma che hai configurato: chiede al programma la sua versione | Emberdoor non chiede a nessuno di connettersi |
| `osascript`, `powershell.exe` o `notify-send` | esegui `emberdoor notify`, o apri la pagina dell'ufficio con le notifiche attivate | nessuna |

### Programmi avviati dall'applicazione per computer

Avvia i tuoi programmi, con l'accesso che hanno già: non dà loro nessun token e non te ne chiede.

Le attività e Jira arrivano con la versione dell'applicazione che le ha. Ciò che una riga ne dice non accade in una
versione precedente, che non avvia `git`, `ps` né `taskkill` e nessun programma per Jira.

| Programma | Quando | Rete |
|---|---|---|
| `claude` | Claude Code: la versione, l'elenco dei plugin, se hai fatto l'accesso; e il lavoro di un'attività che avvii | un'attività invia il suo testo al modello; Claude Code può rinnovare l'accesso a ogni avvio |
| `node` | i controlli dell'Emberdoor che hai installato, ciò che si conserva di un'attività, e la lettura e scrittura su Jira | il programma per Jira si collega al sito Jira che hai indicato |
| `gh` | chiedi come sta un progetto su GitHub, controlli l'accesso, oppure un'attività vi legge o scrive | GitHub, con il tuo accesso |
| `glab` | controlli l'accesso a GitLab | GitLab, con il tuo accesso |
| `git` | un'attività legge il progetto, ne prende gli ultimi rami o invia il proprio | il posto in cui è conservato il progetto |
| la tua shell di accesso | su macOS e Linux, per leggere dove sono i tuoi programmi e la cartella di Claude Code | ciò che fa il tuo profilo della shell |
| `ps` | su macOS e Linux, per trovare ciò che un'attività ha avviato e chiuderlo con lei | nessuna |
| `taskkill` | su Windows, per chiudere un'attività e ciò che ha avviato | nessuna |

## File conservati dai plugin

| Dove | Che cosa |
|---|---|
| `.emberdoor/config.json, overrides.json, .gitignore` | `emberdoor init` scrive le impostazioni del progetto e aggiunge righe a `.gitignore` |
| `.claude/settings.json` | regole dei permessi e voci dei plugin, aggiunte quando esegui `emberdoor profile`; la riga di stato, solo con `--statusline` |
| `.emberdoor/install-state.json` | che cosa ha scritto `emberdoor profile`, per poterlo annullare |
| `.emberdoor/memory/` | i fatti salvati, il loro indice e ciò che è stato appreso dalle correzioni (`learned.jsonl`) |
| `.emberdoor/metrics/` | eventi dei gate, conteggi dei token e tempi degli hook (`events.jsonl`, `timings.jsonl`): nomi e conteggi, nessun testo dei prompt; `replies.jsonl` conserva in hash gli identificativi delle risposte contate; che un grafo del codice è stato fatto, interrogato o trovato vecchio, mai la domanda |
| `.emberdoor/audit/actions.jsonl` | una riga per ogni azione verso l'esterno o irreversibile eseguita |
| `.emberdoor/audit/chain.jsonl` | la catena di hash sulle registrazioni di azioni e decisioni |
| `.emberdoor/decisions.jsonl` | le decisioni che una persona prende con `emberdoor decide` |
| `.emberdoor/blackboard/` | gli esiti dei controlli e i documenti che gli agenti si passano |
| `.emberdoor/scratch/` | file di sessione: quali file sono stati letti (nomi in hash), ricevute di completamento, avvisi già mostrati, correzioni candidate |
| `.emberdoor/scratch/ (copies)` | copie tenute prima che `emberdoor migrate` riscriva un file |
| `.emberdoor/inventory/` | l'elenco dei file del progetto fatto da `emberdoor inventory`, e l'ultimo piano di `doc-normalise.mjs` (`doc-plan.json`) |
| `.emberdoor/registers/` | registri che un comando compila per te: conti sigillati, indice di una data room, che cosa hanno risposto i comandi di un piano |
| `.emberdoor/graph/` | il grafo del codice fatto da emberdoor-graph (`graph.json`), il suo manifesto e un `.gitignore` |
| `.emberdoor/platform/` | che cosa è cambiato in una piattaforma tra due versioni, copiato da `emberdoor platform delta` dal file delle novità che hai configurato |
| `.emberdoor/ims/, runbooks/ims.md` | le registrazioni vuote di un sistema di gestione e il suo runbook, fatti da `ims-start.mjs`; un file già presente non viene toccato |
| `~/.claude/emberdoor/corrections.key` | una chiave casuale, nella tua cartella di Claude Code, che firma le correzioni candidate; un `.gitignore` accanto la tiene fuori da git |
| `~/.emberdoor/games-consent.json` | per quale progetto e motore hai permesso di eseguire il motore |
| `CLAUDE_PLUGIN_DATA/events.jsonl` | la registrazione del plugin office, nella cartella dati che Claude Code assegna al plugin |

Oltre a questi, un comando scrive il file o la cartella di uscita che indichi e usa cartelle temporanee che crea da sé.
`prove-rule.mjs` lascia la sua cartella temporanea, con due copie del repository, finché non esegui il suo `record` o `drop`.
`run-game.mjs` lascia in una cartella temporanea l'elenco dei file cambiati quando un avvio ne ha cambiati più di dieci dello stesso tipo, e dice dove.
Confronta anche nomi, dimensioni e orari dei tuoi salvataggi di quel gioco, e non ne legge mai il contenuto. Due comandi
cambiano file tuoi: `doc-normalise.mjs apply` riscrive i documenti del piano che hai letto, e la pagina dei bozzetti di
emberdoor-office scrive l'approccio che scegli nel documento di design che hai aperto. Uno script,
`collect-host.sh`, è fatto per essere copiato su un server: lo esegue lì una persona, e scrive una sola cartella nuova.

## File conservati dall'applicazione per computer

Sono in una sola cartella del tuo account. Il suo nome è l'identificativo dell'applicazione:

| Sistema | Cartella |
|---|---|
| macOS | `~/Library/Application Support/dev.federicocalo.emberdoor` |
| Windows | `%APPDATA%\dev.federicocalo.emberdoor` |
| Linux | `~/.config/dev.federicocalo.emberdoor`, o lo stesso nome sotto `$XDG_CONFIG_HOME` |

| File | Che cosa |
|---|---|
| `settings.json` | le tue scelte sull'applicazione, come la lingua e l'aspetto |
| `window.json` | dimensione, posizione e zoom della finestra |
| `log.json` | le ultime 200 operazioni: quando, quale, come è finita; nessun nome, cartella o valore |
| `updates.json, update-name.json` | la tua scelta sugli aggiornamenti, e un nome casuale che decide quando a questa copia si propone una nuova versione; non viene mai inviato |
| `updates/` | l'ultima versione scaricata, una alla volta; la crea solo una versione che cerca gli aggiornamenti |
| `*.kept` | la copia di uno dei file qui sopra com'era prima che l'applicazione lo riscrivesse: quando non si riusciva a leggere, quando una nuova versione ne ha cambiato la forma, o quando un altro programma lo aveva cambiato |
| `.emberdoor/delivery.json` | in un progetto, non in questa cartella: come il progetto arriva in produzione. L'applicazione chiede prima di scriverlo, e in un progetto non scrive altro |

Chromium, su cui l'applicazione è costruita, tiene file propri nella stessa cartella, per esempio le cache. Quando
l'applicazione installa da sola un aggiornamento su macOS, anche l'installatore del sistema tiene un registro sotto
`~/Library/Caches`, in una cartella il cui nome comincia con lo stesso identificativo.

### Per cancellarli

- L'elenco delle operazioni: apri "Informazioni su Emberdoor" nell'applicazione e scegli "Elimina questo elenco".
- Tutto: chiudi l'applicazione ed elimina la cartella qui sopra. Al prossimo avvio riparte dalle impostazioni iniziali.
- Rimuovere l'applicazione lascia la cartella dov'è. Fa eccezione il pacchetto MSIX per Windows: Windows
  [tiene in un posto privato ciò che un pacchetto di questo tipo scrive, e lo elimina con il pacchetto](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes).
- Un `delivery.json` appartiene al suo progetto. Se non lo vuoi, eliminalo lì.
