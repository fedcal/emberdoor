---
title: emberdoor-graph
description: "In incubazione. Che cosa dipende da un file e che cosa tocca una modifica, con la riga dietro ogni relazione, e nessuna risposta quando il grafo è vecchio."
sidebar:
  order: 14
last_reviewed: "2026-12-31"
---

`emberdoor-graph` risponde a due domande su un repository: che cosa dipende da questo file, e che cosa tocca questa modifica.
Ogni riga della risposta porta il file e la riga da cui è stata letta, e le note sotto dicono che cosa non è stato possibile leggere.

Appena installato non usa modelli, non esegue codice del progetto e non invia nulla. [Che cosa può inviare qualcosa](#invio-di-dati-fuori-dal-computer) è spento finché non lo accendi. Gli bastano Node e git.

:::caution[In incubazione]
Questo plugin è spento per impostazione predefinita. Prima di fidarti di una risposta leggi [che cosa non vede](#limiti).
:::

## Attivarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-graph@emberdoor
/plugin enable emberdoor-graph@emberdoor
```
<!-- gen:enable:end -->

Attivarlo non accende il [registro delle domande](#registro-delle-domande) né nulla che invii.

## Chiedere che cosa tocca una modifica

```bash
emberdoor graph impact src/orders.ts --live
git -c core.quotePath=false diff --name-only main...HEAD | emberdoor graph impact - --live
```

```text title="Una risposta"
3 file(s) reached from src/orders.ts
1  .github/workflows/ci.yml:12  references  src/orders.ts  [matched]
1  src/checkout.ts:4  imports  src/orders.ts  [matched]
2  src/app.ts:2  imports  src/checkout.ts  [matched]
note: an impact list is a place to look, not proof that nothing else breaks
```

Il primo numero è la distanza dalla modifica. Gli import vengono seguiti passo dopo passo. Un documento o un workflow che
nomina un file viene elencato e non seguito. Se la modifica cancella un file, gli import che puntano ancora lì compaiono come
`target missing`.

Lo script del plugin dà le stesse risposte senza il kernel: `node scripts/graph.mjs --help`.

### Certo e possibile

Una riga finisce con `[matched]` solo quando il file è certo. È un elenco breve e chiuso: un percorso relativo, o un prefisso
indicato in `graph.aliases`, a cui corrisponde un solo file; `paths` e `baseUrl` di un tsconfig che non estende e non richiama
altri; un pacchetto che il `package.json` di chi importa dichiara come cartella o come `workspace:`, o indica in `imports`; un
import relativo di Python, oppure un package o un modulo accanto al package più esterno di chi importa, quando quella cartella è la
cima dell'albero, una cartella con `pyproject.toml`, `setup.py` o `setup.cfg`, o la sua `src`; una classe Java nella stessa radice, o in
`src/main/java` se chiesta dai test.

Tutto il resto che trova un file finisce con `[possible: <motivo>]`: un tsconfig che ne estende un altro, `$lib` di SvelteKit, un
pacchetto che chi importa non dichiara, due file che corrispondono entrambi, `require` con un altro nome, un nome Python della
libreria standard, un modulo Python in ogni altra cartella, un componente con un file per una piattaforma (`Button.ios.tsx`), una classe Java in un'altra radice. `impact` prosegue anche attraverso un collegamento possibile, elenca
per ultimo ciò che sta dietro e non lo conta mai come raggiunto. Su una riga `references`, `[matched]` significa solo che un testo nomina il file. Con sole righe possibili il codice di uscita è 2.

| Comando | Risposta |
|---|---|
| `impact <file>...` | i file che la modifica raggiunge, dal più vicino; `-` legge i nomi dallo standard input |
| `importers <file>`, `imports <file>` | gli import che entrano in un file o ne escono |
| `path <a> <b>` | una catena di relazioni, la più corta, da un file a un altro |
| `neighbours <file>` | che cosa sta a un passo, in entrambe le direzioni; `--depth` va più lontano |
| `show <file>` | ogni relazione di un file, con i riferimenti di workflow, manifest e documenti |
| `outline <file>` | i titoli di un file Markdown con le loro righe |
| `find <testo>` | file, cartelle, pacchetti e titoli per nome |
| `stats` | i conteggi per tipo, e i file importati da più altri |
| `status` | aggiornato o vecchio, che cosa è rimasto fuori e perché, che cosa ogni estrattore non vede |
| `build` | salva il grafo; `--check` non scrive nulla ed esce con 1 e il primo percorso diverso |

`--budget <token>` limita la risposta e dice quante righe ha lasciato fuori. La cifra è una stima: caratteri diviso quattro.
`--json` dà le stesse relazioni con le loro prove, tutte: `--budget` non lo accorcia.

| Uscita | Significato |
|---|---|
| 0 | risposta data; `status`: aggiornato |
| 1 | nessun file con quel nome, o più di uno; un file modificato che non è nel grafo; `status`: vecchio |
| 2 | non misurabile: nessun grafo, albero cambiato, un linguaggio di cui non si leggono gli import, una parte che non è stato possibile leggere, oppure nessun risultato mentre un punto che può contenere un uso non è stato letto o seguito |

## Quando non si trova nulla

Il grafo non dice mai che nessuno usa un file. Una risposta vuota è di due tipi:

- **Uscita 0**, "no import was found in what was read": nessun import in ciò che è stato letto. Un caricamento con un nome
  calcolato, dalla configurazione o da uno strumento non si può escludere.
- **Uscita 2**, quando un punto che può contenere un uso proprio di quel file non è stato letto o seguito: una riga che nomina
  il file e non ha dato relazioni, un import non seguito che potrebbe essere questo, un file o una cartella non aperti. Ne
  vengono elencati al massimo cinque, con la riga. Una lacuna che non riguarda il file non conta.

`impact` segue la stessa regola quando solo un documento o un manifest nomina il file, e guarda anche i file di
configurazione che lo nominano con il suo percorso. Entrambe le risposte finiscono con il comando che cerca il nome nel testo,
qualunque sia `--budget`. Eseguilo prima di cancellare o spostare un file, qualunque sia
il codice di uscita.

```text title="Una risposta vuota"
could not measure: no import of src/worker.ts was found, and 1 place(s) that may hold one were not read or not followed:
  src/pool.ts:7  names it, and nothing was followed there
next: search the text: git -C "/work/shop" grep --untracked -nF -e "worker"
```

## Salvare il grafo, oppure no

Con `--live` l'albero viene letto, la risposta viene data e nulla viene salvato. Funziona in qualsiasi repository.

`emberdoor graph build` salva il grafo in `.emberdoor/graph/graph.json`. In un progetto che non ha mai eseguito
`emberdoor init` si rifiuta, perché creare quella cartella accenderebbe i gate. Dopo una modifica, una costruzione estrae solo
ciò che serve e dà gli stessi byte di una completa; un file aggiunto o tolto ne richiede una completa.

Un grafo salvato viene controllato prima di ogni risposta: l'albero viene riletto, e un grafo che non è byte per byte ciò che
l'albero produce non risponde e nomina i file cambiati. `--allow-stale` risponde lo stesso, sotto una prima riga con scritto
`STALE`.

Il grafo si può includere nel repository. Non contiene orari né percorsi del tuo computer, e i file ignorati da git non lo
cambiano: `emberdoor graph build --check` nella CI trova un grafo non aggiornato. Un file nuovo che non hai ancora aggiunto a git
è nel tuo grafo e in nessun clone, quindi lì il controllo fallirebbe: `build` nomina questi file. Per tenere il grafo fuori da
git imposta `graph.artifact` su `ignored`.

`emberdoor doctor` non legge nessun file dell'albero. Confronta dimensione e data dei file elencati nel grafo con quelle
dell'ultima costruzione, e le impostazioni, quindi non vede i file aggiunti dopo; `emberdoor graph status` sì.

## Impostazioni

In `.emberdoor/config.json`, sotto `graph`:

| Chiave | Effetto |
|---|---|
| `include`, `exclude` | i glob di ciò che entra nel grafo e di ciò che resta fuori |
| `aliases` | dal prefisso di un import a una cartella, per esempio `{ "@/": "src/" }`, per JavaScript e TypeScript. Rende certo un import che un tsconfig rende solo possibile |
| `artifact` | `tracked` (predefinito) oppure `ignored` |
| `queryBudget`, `queryDepth` | il valore predefinito di `--budget` e `--depth` |
| `queryLog` | `true` o `"text"` tiene il [registro delle domande](#registro-delle-domande). Non dalle impostazioni del progetto |
| `sources` | `"tracked"` lascia entrare in git e nel grafo i [documenti che vengono da fuori](#documenti-che-vengono-da-fuori). Non dalle impostazioni del progetto |
| `outward` | [che cosa può inviare qualcosa](#invio-di-dati-fuori-dal-computer) |
| `tools`, `transcriptionModel` | i percorsi interi dei tuoi programmi, e il modello per `transcribe`. Un percorso nelle impostazioni del progetto viene rifiutato |
| `maxFileBytes`, `maxFiles`, `deadlineSeconds` | i limiti: 1000000 byte per file, 20000 file, 60 secondi. Un progetto può abbassarli, non alzarli |

## Che cosa non viene mai letto

I file ignorati da git, i collegamenti simbolici, i repository annidati, `node_modules`, i file oltre il limite di dimensione
e i nomi che di solito contengono segreti (`.env`, chiavi, file di password e di credenziali, una cartella `secret` o `secrets`). Un file con un nome
sensibile non viene aperto e il suo nome non viene stampato.

Il grafo contiene nomi, non contenuti: percorsi, titoli e nomi di pacchetti. Un titolo o un nome di pacchetto con la forma di
una credenziale viene sostituito da `[redacted]` e contato.

Un checkout è trattato come non fidato. Le sue impostazioni git non possono far eseguire un programma durante l'elenco dei
file, una cartella del grafo che è un collegamento non viene né scritta né letta, e un albero oltre un limite risulta non
misurato invece che tagliato.

## Invio di dati fuori dal computer

Nulla lascia la macchina, a meno che tu non abbia acceso una funzione con un nome che invia, elencata qui:

| Nome | Comando | Che cosa invia | Te lo chiede |
|---|---|---|---|
| `fetch` | `add` | una richiesta GET per l'indirizzo che indichi, e il tuo indirizzo IP | al primo uso |
| `model` | `read` | tutto il testo dei file che nomini, e la tua chiave | a ogni uso |
| `neo4j` | `push neo4j` | ogni nodo e relazione del grafo: percorsi, titoli, nomi di pacchetti, gli indirizzi web e i nomi di tabelle che hai lasciato entrare, e la tua credenziale del database | a ogni uso |
| `falkordb` | `push falkordb` | ogni nodo e relazione del grafo: percorsi, titoli, nomi di pacchetti, gli indirizzi web e i nomi di tabelle che hai lasciato entrare, e la tua credenziale del database | a ogni uso |
| `workspace` | `export-shortcut` | l'id del documento, attraverso lo strumento a riga di comando che hai configurato e con il suo accesso | a ogni uso |
| `database` | `schema` | una domanda sui nomi di tabelle, colonne e chiavi e sui tipi di dato, attraverso psql, e la tua credenziale del database | a ogni uso |
| `updates` | `check-update` | una richiesta GET che non dice nulla del tuo progetto, e il tuo indirizzo IP | al primo uso |
| `clone` | `clone` | l'indirizzo del repository e il branch, attraverso git e senza alcun accesso | al primo uso |
| `install` | `tools install` | il nome del pacchetto, attraverso pip, che per i file può contattare altri host | a ogni uso |

**Nessuna è stata provata sul servizio reale.** Sono state collaudate con server e programmi sostitutivi su una sola macchina. Considera il primo uso una prova, su qualcosa che puoi perdere.

Sono tutte spente. Per accenderne una, scrivila con una sola destinazione in `.emberdoor/config.local.json`:

```json
{ "graph": { "outward": { "fetch": { "on": true, "to": "https://docs.example.org" } } } }
```

- **L'impostazione non basta.** Il comando mostra la destinazione e che cosa invia, e aspetta la parola intera `yes` in un terminale. Con un no non parte nulla. La destinazione viene mostrata a ogni uso.
- **Quando te lo chiede.** A ogni uso per un modello, un invio a un database a grafo, un documento di lavoro, un database e un'installazione: per ora è una nostra scelta. Per `fetch`, `updates` e `clone` un sì vale anche per gli usi successivi nello stesso progetto, e la domanda lo dice. Se l'impostazione cambia, lo chiede di nuovo.
- **Senza un terminale non parte nulla**, nemmeno dopo un sì precedente. La shell di un agente non ne ha uno. Non è una sandbox: un programma eseguito con il tuo utente può aprire un terminale proprio e scrivere quella parola.
- **Ritirare un sì.** Esegui `emberdoor graph revoke`, o `revoke fetch` per uno solo. Spegnere una funzione la ferma, ma il sì resta se riaccendi la stessa impostazione. Le risposte stanno in `.local/state/emberdoor/layer-records/graph/` nella tua cartella personale (`AppData\Local\emberdoor` su Windows). Un programma eseguito con il tuo utente può scrivere quel file.
- **Nulla lascia questa macchina in chiaro.** `http://` e `redis://` sono rifiutati verso ogni altro host, e a psql viene detto di pretendere la cifratura.
- **Ciò che è stato inviato non si può richiamare.** Il fornitore di un modello o un sito conserva il testo o la richiesta secondo le proprie condizioni, e questo plugin non può cancellarli da lì. Nomi e indirizzi e-mail in un file partono con lui: solo una riga con la forma di una credenziale ferma l'invio.
- **Una chiave non sceglie nulla.** Una chiave o una password nell'ambiente non viene guardata finché non indichi la sua variabile nell'impostazione (`keyEnv`, `passwordEnv`) e non dici sì.
- **Un team può bloccarle** in `.emberdoor/config.json`: `{ "locks": { "graph.outward": "locked" } }`, oppure `graph.outward.fetch` per una sola. Il blocco vince sulle impostazioni locali e globali.
- **Due persone.** Un invio a un database a grafo, un documento di lavoro, un database e un'installazione seguono le [regole dei connettori](/it/integrations/). Dove la scala del progetto richiede due persone serve anche un'approvazione in `.emberdoor/approvals.json`.

| Nome | Altre impostazioni | Che cosa sapere |
|---|---|---|
| `fetch` | | solo https e solo indirizzi pubblici, controllati sull'indirizzo raggiunto davvero e di nuovo a ogni redirect; 20 MB e 30 secondi; una risposta che non dice quanto è lunga non viene conservata. La parte dell'indirizzo dopo `?` non viene registrata |
| `model` | `provider` (`anthropic`, `gemini`, `openai-chat`), `model`, `keyEnv`, `cachePrompt` | il costo lo paghi al tuo fornitore. La domanda nomina ogni file, la sua lunghezza e l'inizio della sua impronta. Un file con una riga che ha la forma di una credenziale viene rifiutato. I concetti finiscono in `.emberdoor/scratch/graph-concepts.json`, non nel grafo, e nessuna risposta li usa |
| `neo4j`, `falkordb` | `project` (necessario), `userEnv`, `passwordEnv`, `database` o `graph` | un invio aggiunge e aggiorna, non cancella mai. Dopo un errore dice quanti blocchi sono arrivati, e si può ripetere senza danni. Leggilo prima con `cypher`. Per cancellarlo dall'altra parte: `MATCH (n:Emberdoor {project: '<nome>'}) DETACH DELETE n`; copie di sicurezza e registri di quel database tengono ciò che hanno |
| `workspace` | `program`, `args` con `{id}` e `{out}`, `as`, `env` (nomi delle variabili che servono al tuo programma) | il programma è tuo, quindi questa non viene accettata dalle impostazioni del progetto |
| `database` | `userEnv`, `passwordEnv` | solo PostgreSQL: nomi di tabelle, colonne e chiavi, e tipi di dato; nessuna riga, nessun valore predefinito |
| `clone` | | solo repository pubblici: le tue impostazioni git non vengono lette, quindi non c'è alcun accesso. Un redirect verso un altro posto viene rifiutato. Uno privato clonalo tu |
| `updates` | | dice se esiste una release più nuova, in quel caso esce con 1, e non aggiorna mai |
| `install` | | conosce solo `whisper`. `--break-system-packages` ha una seconda domanda tutta sua |

`transcribe <file> --model <nome>` avvia il programma di trascrizione che hai indicato in `graph.tools.whisper`, dopo un sì a ogni uso. Lì questo plugin non invia nulla; che cosa fa il tuo programma dipende da lui, e può scaricare il suo modello.

Un programma viene avviato in una cartella tua, nuova e vuota, con un elenco breve e fisso di variabili come `PATH` e `HOME`. Le altre non passano, quindi un proxy, `PGHOSTADDR` o `PIP_EXTRA_INDEX_URL` nel tuo ambiente non cambiano nulla.

### Documenti che vengono da fuori

Pagine web, documenti di lavoro, trascrizioni e schemi di database restano in `.emberdoor/sources/` finché non li cancelli.

- **Git non li prende**: la cartella ha un suo `.gitignore`. È tracciato solo `sources.json`, l'elenco dei nomi dei file.
- **Il grafo contiene un nodo con il nome e il tipo.** Nessun titolo o testo vi entra, e un invio non li manda. Il nome di una pagina web è fatto con l'host e il percorso del suo indirizzo, quindi git, il grafo e un invio li mostrano; una trascrizione o un documento di lavoro ha il nome del suo file.
- **Per lasciarli entrare**, imposta `"sources": "tracked"` sotto `graph` nelle tue impostazioni locali o globali, e cancella `.emberdoor/sources/.gitignore`. Da quel momento git e il grafo vedono ogni documento di quella cartella, con i titoli e l'indirizzo da cui viene. Le impostazioni di un progetto non possono farlo per te.
- **Per cancellarne uno**, cancella il file e la sua riga in `sources.json` e `addresses.json`, poi costruisci di nuovo. Se era in un commit, è ancora nella storia di git.

Non esiste un servizio ospitato. Non ancora costruiti: la guardia in lettura (un hook che suggerisce il grafo prima di leggere molti file) e gli installatori per altri assistenti.

## Comandi che restano su questa macchina

| Comando | Che cosa fa |
|---|---|
| `cypher`, `vault <cartella nuova>` | il grafo come istruzioni Cypher, oppure come una nota collegata per ogni nodo |
| `together <cartella> <cartella>...` | un grafo su più cartelle, in `.emberdoor/scratch/`; `--watch` lo tiene aggiornato finché è in esecuzione |
| `save --question <testo> --answer <testo>`, `lessons` | una risposta da conservare, e che cosa mostrano più risposte salvate, come candidati della memoria. Nessun fatto cambia finché il `memory-curator` non ne accetta uno |
| `instructions` | mostra una sezione per `CLAUDE.md` e la scrive dopo un sì; `--remove` la toglie |
| `merge-driver` | mostra una modifica alle impostazioni git di questo clone e a `.gitattributes`, e la esegue dopo un sì. Git unisce poi due grafi, e il risultato non risponde finché non esegui `build --full` |
| `tools find` | cerca `git`, `psql`, `python3` e `whisper`, e ne conserva i percorsi nelle impostazioni locali dopo un sì. Aggiunge anche quel file a `.gitignore`, perché contiene percorsi del tuo computer |
| `revoke` | ritira un sì che avevi dato per un invio |
| `hook-check`, e l'opzione `--html` | nulla. Sono accettati perché uno script scritto per un altro strumento non fallisca |

`--confidence` mette un numero accanto alla base di una relazione, mai al suo posto: uno diviso il numero di file che corrispondono, "assigned by the program". Nel file dei concetti di `read` il numero è "assigned by a model".

`find` divide le parole di ogni scrittura come fa il tuo Node, quindi `登录` trova un titolo che lo contiene.

### Registro delle domande

Il registro delle domande è spento, e lo accendono solo le tue impostazioni locali o globali, mai quelle di un progetto. Con `"queryLog": true` sotto `graph`, ogni domanda viene scritta in `.emberdoor/metrics/graph-queries.jsonl`: il giorno, il comando, i file del grafo che nominava, il codice di uscita e il numero di risultati. Le altre parole diventano `(text)`, un percorso altrove `(outside the project)`. `"queryLog": "text"` tiene anche le parole.

A 5 MB il file viene rinominato `graph-queries.1.jsonl`, al posto del precedente. Non c'è un limite di tempo: cancella entrambi i file quando vuoi. `emberdoor doctor` dice se il registro è acceso e dove si trova.

## Limiti

Ogni limite è mostrato da un test con quel nome in [`limits.test.mjs`](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-graph/test/limits.test.mjs).

| Limite | Test |
|---|---|
| Le relazioni vengono da uno scanner e da espressioni, non da un albero sintattico, e possono sbagliare in entrambi i sensi: un import attraverso un oggetto che contiene `require` sfugge, e una frase che nomina un file diventa una relazione. | `edges can be wrong in both directions` |
| Gli import vengono letti per JavaScript, TypeScript, Python e Java. Chi importa un file Go o C# risulta non misurabile. Un file `.vue`, `.svelte`, `.astro` o HTML può importare e non viene letto: la risposta li conta, e una vuota elenca quelli che nominano il file. | `imports are read for JavaScript, TypeScript, Python and Java only` |
| Non esistono relazioni di simboli, chiamate o ereditarietà. | `there is no symbol, call or inheritance edge` |
| La ricerca per nome non capisce il significato: `find authentication` non trova `login.mjs`. | `a name search has no notion of meaning` |
| Un elenco di impatto dice dove guardare, non prova che il resto funzioni ancora. Il codice che apre un file con un nome calcolato non c'è, e un elenco vuoto lo dice. | `an impact list is a place to look, not proof that nothing else breaks` |
| Un import calcolato, un alias che non hai indicato, un carattere jolly, un nome di classe che può indicare due cose viene contato in una nota, non seguito. Se potrebbe essere il file di cui chiedi, una risposta vuota risulta non misurabile e lo elenca. | `an import that cannot be proven is counted, not followed` |
| Le classi Java dello stesso package si usano senza import, e quell'uso non è una relazione: una risposta vuota elenca i file del package che nominano la classe. | `Java classes of one package use each other without an import` |
| Due percorsi diversi solo per maiuscole e minuscole sono due file, e un import con le maiuscole sbagliate viene contato come `similar-name`. Un sistema che non le distingue ne tiene uno solo, quindi il suo grafo è diverso da quello di Linux. | `two paths that differ only by case are two files, and a system that ignores case keeps one` |
| I fine riga fanno parte del file. Un checkout che li riscrive dà un altro grafo: se il grafo è nel repository, fissali in `.gitattributes`. | `line endings are part of a file, so a checkout that rewrites them gives another graph` |
| Fuori da un repository git non si applicano regole di esclusione. | `outside a git repository no ignore rules apply` |

[Sostieni il progetto](https://github.com/fedcal/emberdoor) dalla sua pagina. Questo collegamento è anche nell'aiuto, mai in una risposta.

Non affermiamo nulla su quanto spende una sessione con il grafo: nessuna esecuzione con un modello lo ha misurato.

## Agenti

<!-- gen:agents:start -->
Questo plugin non ha agenti.
<!-- gen:agents:end -->

Il `context-broker` del kernel interroga questo grafo quando il plugin è acceso, e il suo riepilogo dice quale strada ha
seguito. È un'istruzione data a un agente, non un gate.

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `query-project-graph` | `/emberdoor-graph:query-project-graph impact <file>... \| importers\|imports\|show\|outline <file> \| path <a> <b> \| find <text> \| stats \| status \| build` | `/emberdoor-graph:query-project-graph impact src/orders.ts` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `query-project-graph` | Use before moving, deleting or changing a file others may import, before reading many files to orient, or to list what a branch reaches. Imports are read for JavaScript, TypeScript, Python and Java. Not for symbol or call analysis; an empty answer is not proof that nothing depends on a file. | project tree -> graph.v1 -> lines with path:line |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `query-project-graph` | `sonnet` | `low` | tu o Claude | Strumenti consentiti: `Read`, `Bash` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->
