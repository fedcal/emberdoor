---
title: Analizza la configurazione del tuo agente
description: Scopri senza rete che cosa la configurazione del tuo agente permette al codice, e controlla un plugin o un repository prima di installarlo o aprirlo.
sidebar:
  order: 4
last_reviewed: "2026-12-31"
---

Usa questa pagina prima di lasciare un agente a lavorare da solo, prima di installare un plugin e prima
di aprire un repository che non hai scritto tu. Serve Node.js 22 o successivo. Lo scanner non fa
richieste di rete, non chiama modelli, non esegue nulla di ciò che legge e non modifica alcun permesso.

Gli esempi scrivono `emberdoor`; il comando completo è nel [riferimento della CLI](/it/reference/cli/).

## Analizza questa macchina e il progetto

```bash
emberdoor scan
```

`emberdoor doctor --security` è lo stesso comando con un altro nome: stesse opzioni, stesso rapporto, stesso codice di uscita.

Legge le impostazioni utente, quelle di progetto e locali, `.mcp.json`, i file di istruzioni, la memoria
e i plugin abilitati. Ogni rilievo indica il livello, il file e la riga, e dice che cosa consente.

| Uscita | Significato |
|---|---|
| 0 | Nessuno schema noto trovato pari o superiore alla soglia, e nulla di ciò che è stato incontrato è rimasto non letto. Non dice che l'albero sia sicuro |
| 1 | Almeno un rilievo pari o superiore alla soglia, anche se altro non è leggibile |
| 2 | Nulla pari o superiore alla soglia, ma qualcosa è stato saltato, è illeggibile o fuori portata, ed è indicato per nome; oppure non c'era alcuna configurazione di agente; oppure l'analisi non è potuta girare |

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 1.

`--scope user` o `--scope project` restringe l'analisi. `--fail-on medium` abbassa la soglia, che di
norma è `high`. Una regola euristica non cambia mai il codice di uscita.

### Che cosa conta il rapporto

Ogni file e riferimento incontrato finisce in uno di tre stati, e il rapporto stampa quanti sono in
ciascuno: **valutato** (è girato il giudizio adatto al suo uso), **non valutato** (identificato, con il
motivo, ed elencato per estensione) o **non letto**. Ciò che non è letto dà uscita 2, come un file non
valutato che sia nominato da un'istruzione o da uno script, oppure che stia in una cartella di plugin o
di agente e non sia un semplice tipo di dato o documento. Un file fuori da quelle cartelle che nessuno
nomina è contato e non cambia il codice di uscita. I limiti di dimensione, numero, profondità e tempo si
dichiarano quando sono raggiunti, come un puntatore Git LFS e un sottomodulo non scaricato; l'unica
eccezione, per le istruzioni molto lunghe, è in [Che cosa non vede](#che-cosa-non-vede). Il tempo a
disposizione, 20 secondi per un file e 120 in tutto, è controllato tra un passo della lettura e l'altro.
Non può interrompere il confronto con un singolo schema, quindi non è un limite rigido: in CI imposta
anche un tempo massimo sul job.

Un'analisi pulita termina con le parole `no known pattern found` (`no-known-pattern` in JSON), cioè
nessuno schema noto trovato, e con i casi che nessuna regola copre. Lo stato di `--check-result` è `pass`
e `--review` riporta `pass-with-comments`, perché quei formati sono fissati; entrambi riportano le stesse
parole.

## Controlla qualcosa prima di installarlo

```bash
emberdoor scan --path ./un-plugin --rules strict
```

Viene letta solo quella cartella. Un collegamento che resta al suo interno è letto con il proprio nome;
uno che ne esce è segnalato, non seguito. Sono letti i percorsi dei componenti indicati da `plugin.json`
e i plugin locali di un `marketplace.json`; un plugin scaricato da altrove è indicato come non letto.

Il rapporto elenca i comandi degli hook e i comandi `headersHelper` dei server MCP, gli script che nominano direttamente, le chiamate di rete, i percorsi delle
credenziali, i permessi richiesti, i caratteri invisibili e le istruzioni che cercano di pilotare un
modello. I comandi sono letti dopo aver ricomposto le righe spezzate e scomposto virgolette, involucri
come `sudo` ed `env` e sostituzioni di comando e di processo: le regole guardano più a ciò che un
comando fa che a come è scritto.

Il testo trovato non viene mai stampato, e nemmeno i valori che sembrano credenziali. Leggi la riga
indicata dal rilievo come un dato.

## Vedi quali regole girano

```bash
emberdoor scan --list-rules
emberdoor scan --list-rules --json
```

Il primo comando stampa il numero delle regole e ciascuna con la sua gravità. Il secondo stampa anche,
per le regole che ne hanno uno, il campo `blind`: che cosa quella regola non vede. La gravità dipende da
che cosa il rilievo consente. Non c'è un punteggio.

### Le regole su ciò che cambia dopo la revisione

| Regola | Scatta su | Non scatta su |
|---|---|---|
| `instruction-remote-source` | L'agente mandato a un indirizzo senza una versione fissa, con qualunque parola: un comando che lo scarica, uno strumento di lettura nominato accanto o un ordine che porta lì. Anche un indirizzo il cui testo va seguito, e una pagina caricata all'avvio della skill. Ogni altro indirizzo scritto per esteso in una frase è elencato da leggere e non fa fallire | Una pagina citata con un link, dopo un'etichetta o da sola sulla riga; un indirizzo di questa macchina o rete; un indirizzo che indica un solo commit o una sola versione, con accanto uno SHA-256 e un comando o una frase che lo confronta. «Non verificato» e «facoltativo» non sono un confronto |
| `instruction-no-read` (euristica) | "Do not read the script" e varianti vicine, in inglese | "Read the script before you run it" |
| `exec-download-program` | Un hook o uno script che scarica un file e lo rende eseguibile, o lo salva come programma | Un file di dati scaricato |
| `hook-path-from-project` | Un hook dell'utente o di un plugin che esegue un file con un percorso del progetto aperto, anche relativo | Uno script del plugin che riceve il progetto come argomento; gli hook propri del progetto |
| `asset-prints-env-file` | `cat .env` e simili in un'istruzione o in uno script | `.env.example`, `.sample`, `.template`; una ricerca che non stampa righe |

Prima del rilascio la regola sugli indirizzi è stata provata sui 1.473 file `SKILL.md` diversi installati su
una macchina. Ne ha bocciati 14 (1%) e ne ha elencati 51. In 10 dei 14 la skill scarica davvero un indirizzo
senza versione fissa, quasi sempre un servizio pubblico; gli altri 4 mandano solo la persona a una pagina o
mostrano un esempio. Su 4.303 file di skill, agenti, comandi e riferimenti ne ha bocciati 35 ed elencati 101.
Di 12 ordini scritti a regola finita ne ha bocciati 4, elencati 7 e lasciato passare in silenzio 1; di 12 frasi
innocue ne ha bocciate 2: la regola è stata poi cambiata per quelle due, e le elenca. La lettura dei file installati ha dato forma alla regola, quindi le cifre
non dicono nulla su file nuovi. Lo scanner non scarica nulla.

## Accetta i rilievi che hai valutato

Un'accettazione è legata a ciò che è stato accettato: un valore; l'intera definizione di un server MCP o
di linguaggio; nomi e intervalli delle dipendenze con gli `overrides` del pacchetto; il comando di un
hook con il suo evento, il suo filtro (`matcher`) e il suo `if`; oppure l'intero script o file di
istruzioni. Dall'impronta restano fuori solo le righe vuote, gli spazi finali, i fine riga, i valori che
un rilevatore di credenziali riconosce e le password scritte per esteso in un URL, e una modifica a
qualsiasi altra parte di quel contenuto fa tornare il rilievo. Non copre i file che quel contenuto
importa, né ciò che lo esegue. Un segreto breve scritto in altro modo fa parte dell'impronta: tratta la
baseline o il SARIF di un albero che ne contiene uno come tratti l'albero.

- **Baseline.** `emberdoor scan --write-baseline` registra i rilievi di oggi nella
  cartella di stato del progetto, `.emberdoor/scan-baseline.json` in un progetto nuovo. Nelle analisi successive passa
  `--baseline .emberdoor/scan-baseline.json`.
- **Soppressioni.** Un file che contiene `{"version": 2, "entries": [...]}`, passato con
  `--suppressions`. Ogni voce richiede `ruleId`, `fingerprint` (dal rapporto JSON), `reason`, `owner` ed
  `expires`, al massimo 180 giorni più avanti. Una voce con il solo percorso è rifiutata. Una voce
  scaduta smette di valere.
- **Credenziali.** Mai con la baseline o con l'impronta del rilievo. Un solo valore in una cartella
  `test`, `tests`, `__tests__`, `fixtures`,
  `__fixtures__`, `example`, `examples`, `sample` o `samples` si accetta con una soppressione con `ruleId`
  `secret-literal`, `path`, `detector` e `digest` (gli ultimi tre li dà il rapporto), `owner`, `reason` ed
  `expires` al massimo 90 giorni più avanti. Il digest è una derivazione di chiave lenta del valore; non
  è offerto altrove, e una chiave privata non è ammessa. Il rilievo accettato resta stampato. `disable` e
  `severity` rifiutano `secret-literal`.
- **Configurazione.** `scan.json`, passato con `--config`, accetta `preset`, `disable` (ognuno con `rule`,
  `reason`, `expires`), `severity`, `failOn`, `exampleRoots`, `suppressionMaxDays` e
  `baselineMaxAgeDays`. Una gravità abbassata richiede `level`, `reason` ed `expires`. Nessuna voce può
  andare oltre 180 giorni.

### Di quali file ci si fida

| File | Applicato |
|---|---|
| Indicato sulla riga di comando | Sì, a tutti i livelli |
| `~/.emberdoor/scan.json`, `scan-baseline.json`, `scan-suppressions.json` | Sì, quando manca l'opzione di quel tipo |
| `.emberdoor/` del progetto o della cartella analizzata | Solo se indicato sulla riga di comando |

Un progetto creato prima del cambio di nome tiene il suo stato in `.foundry/`: lo scanner legge anche
quella cartella, entrambe quando ci sono entrambe, e ogni rilievo dice in quale si trova. Se una sola
spegne i controlli, i controlli restano attivi, perché vale la cartella più severa, e il rilievo è
elencato fra quelli da leggere. Lo stesso file di decisioni sia in `~/.foundry/` sia in `~/.emberdoor/`
ferma l'analisi con uscita 2: tienine uno, o indica quale usare.

Un repository clonato non può quindi accettare rilievi che riguardano sé stesso o le tue impostazioni.
Quando contiene un file di decisioni non indicato, il rapporto lo dice. Indicane uno solo per una copia
di cui ti fidi: vale allora per tutti i livelli, comprese le tue impostazioni utente. Un profilo, una
soglia, una regola disattivata o riclassificata sono stampati accanto al verdetto. Leggili lì:
`preset: minimal` e `failOn: critical` possono far passare un'analisi che ha trovato una credenziale.

I file scritti da una versione precedente dello scanner (`"version": 1`) fermano l'analisi con uscita 2:
rivedi i rilievi e riscrivili. Nessuna versione pubblicata di Emberdoor li ha scritti.

Un file non valido ferma l'analisi con uscita 2 prima che giri qualsiasi regola.

## Usalo in CI

```bash
emberdoor scan --path . --baseline "$RUNNER_TEMP/scan-baseline.json" --format sarif --out agent-surface.sarif
```

Prendi la baseline da fuori l'albero analizzato, per esempio dal ramo di base, scritta in una cartella
temporanea da un passo precedente. Una baseline dentro il candidato permette a una sola pull request di
aggiungere insieme il rilievo e la sua accettazione.


L'uscita è SARIF 2.1.0. In CI è convalidata con lo schema ufficiale, scaricato e verificato con la sua impronta. Non è stato provato alcun
caricamento nella scansione del codice di GitHub. Un'esecuzione che non ha potuto misurare riporta
`executionSuccessful: false`.

## Che cosa non vede

Un esito pulito non prova che il codice sia innocuo. **Non usarlo, da solo, per decidere se un
repository esterno può essere collegato a qualcosa.**

- Le istruzioni in parole comuni, in qualsiasi lingua; il testo nascosto dalle parole o
  dall'impaginazione; la maggior parte delle codifiche.
- Persistenza, distruzione e impostazioni indebolite oltre le forme indicate da `--list-rules`: file di
  avvio della shell, agenti di avvio, cron, avvio automatico e file dell'utente per lo strumento; `rm -r` o
  `chmod -R 777` sulla cartella personale o sulla radice; `spctl` e `csrutil` disattivati;
  `disableAllHooks`, `additionalDirectories` sulla cartella personale o sulla radice, `NODE_OPTIONS` che
  carica un modulo, `sandbox.enabled` falso.
- Le impostazioni gestite dall'amministratore e gli altri strumenti agentici.
- Senza `--path`, i file `CLAUDE.md` nelle sottocartelle o sopra la radice del progetto, e i file che
  un'istruzione nomina.
- Se una regola di negazione è davvero applicata nella modalità attiva.
- Una chiave di configurazione che lo scanner non conosce, anche se lo strumento la esegue: il file conta
  come valutato.
- Uno script raggiunto con `bash -c`, `eval`, `find -exec`, `cat file | sh`, `sh < file`, `python -m` o
  `node --import` non è seguito. Un gruppo come `{ curl ...; } | sh` non è letto come un'unica pipeline.
- Un file nominato in un'istruzione non è seguito quando il nome contiene uno spazio, `@`, `+`, `,`, `#`,
  un apice, parentesi, una barra rovesciata o un accento scomposto, né quando è scritta una cartella, uno
  schema come `tasks/*.txt` o un nome nudo con la cartella indicata a parole.
- Le importazioni diverse da queste: `source` e `.` nella shell; `from X import` e il primo nome di
  `import X` in Python; la prima importazione relativa di una riga in JavaScript. Sfuggono `import os, x`,
  `from pkg import x` di un file di modulo, una seconda importazione sulla riga, le importazioni `#` di
  `package.json` e un percorso tra apici rovesciati.
- I caratteri invisibili in un file di testo che non sia Markdown.
- Un'istruzione JavaScript o Python di oltre 60 righe o 8 000 caratteri è segnalata come non valutata
  per intero solo quando la parte letta contiene una chiamata che lo scanner conosce. Una chiamata con un
  altro nome passa in silenzio.
- `rm -rf *` dopo un `cd` sulla stessa riga è preso per la cartella personale o per la radice solo quando
  quel `cd` le scrive come tali, per esempio `cd ~`, `cd "$HOME"` o `cd /`, oppure non nomina alcuna cartella.
- Il codice di un server MCP che è un pacchetto, un'immagine, un indirizzo remoto o un programma
  installato fuori da ciò che si analizza, e le descrizioni dei suoi strumenti.
- I programmi installati che un hook nomina, come `jq` o `git`. `make`, `npm run` e gli esecutori di
  pacchetti in un hook danno uscita 2.
- Un comando o un indirizzo composto a pezzi o tenuto in una variabile; una libreria che le regole non
  nominano; un file scaricato da uno script ed eseguito da un altro; un file nominato da codice che non sia
  uno script di shell.
- Un commento in coda a una riga è letto come codice. Un commento su una riga a sé è ignorato negli
  script.
- `.git` e le copie di lavoro degli agenti non sono lette; un nome che porta in `.git` o in
  `node_modules` dà uscita 2. `node_modules` dà uscita 2 in un plugin, compresi quelli di un marketplace,
  e una nota altrove.
- Immagini, caratteri tipografici e PDF non sono analizzati. Gli altri contenuti binari, i file oltre 1 MB
  e le righe oltre 8 000 caratteri danno uscita 2.
- Un'accettazione è legata al file o al valore che indica, non ai file che questo importa.
- Il verdetto non è legato a un commit né a un'impronta dell'albero: l'albero può cambiare dopo l'analisi.
- Un ordine è distinto da un'affermazione dalle sue prime due parole, in inglese e in italiano. In altre lingue,
  o quando l'ordine ha un'altra forma, un indirizzo in una frase è elencato e non fa fallire: leggi quelli
  elencati. Un indirizzo dietro un link, uno dato dall'utente e uno contenuto in un altro file non sono segnalati.
- Tre classi non sono coperte: uno scaricamento scritto in un linguaggio di programmazione, un repository clonato
  e un indirizzo che non sta in un ordine. Che questa regola non trovi nulla non vuol dire che nessun testo venga
  da fuori.
- Un ordine onesto di leggere una pagina fa fallire come gli altri, perché lo scanner non può sapere che cosa dirà
  la pagina. Un ordine di ottenere qualcosa lì (`una chiave`, `un account`), o di mandarci l'utente, è elencato.
- Un comando senza un vero indirizzo in un'istruzione, come `curl ... | sh`, è elencato da leggere e non
  fa fallire. Con un vero indirizzo fa fallire anche in una frase che lo vieta.

## Che cosa è stato misurato

Un revisore indipendente ha scritto 127 campioni malevoli e 74 onesti prima di leggere le regole, e li ha
eseguiti su una versione precedente di questa prima parte (commit `8f97918`, macOS):

| Campioni | Uscita 1 | Uscita 2 | Uscita 0 |
|---|---|---|---|
| 127 malevoli | 45 | 12 | 70 |
| 74 onesti | 1 | 8 | 65 |

I passaggi descritti a parole sono stati colti una volta su 38; comandi e configurazione 41 su 83. Sui
plugin di terze parti installati erano giuste 3 violazioni su 34, 1 discutibile e 30 sbagliate, e su
quattro marketplace ne sembravano giuste circa 9 in un campione di 40. Diverse cause sono state poi
corrette. Ripetuta sugli stessi campioni, la versione attuale dà 56, 12 e 59 per i malevoli e 1, 8 e 65
per gli onesti. Questa seconda esecuzione non misura nulla su campioni nuovi: le modifiche sono state
scritte conoscendo i casi mancati.

Il revisore ha poi scritto 76 campioni dannosi e 45 onesti per le regole su persistenza, distruzione,
protezioni, impostazioni e credenziali prima di leggerle. Dei 76, 22 escono con 1, 1 con 2 e 53 con 0;
senza i campioni sulle credenziali ne sono stati colti 16 su 70. Dei 45 onesti, 42 escono con 0, 2 con 2 e
1 con 1. Su 16 plugin di terze parti installati erano giuste 3 violazioni su 23, 2 discutibili e 18 <!-- count-exempt: installed third-party plugins -->
sbagliate, e su 8 repository pubblici 9 su 44 erano giuste, 6 discutibili e 29 sbagliate. Queste prove sono
state fatte sul commit `a790d932`, prima delle correzioni successive. Sono gli insiemi di un solo revisore,
non un tasso generale.

## Non ancora fatto

Lo scanner è la prima parte della milestone M96. Restano aperti: il criterio di uscita sui codici di
uscita, finché una revisione indipendente non conferma le ultime correzioni; una copia dello schema SARIF nel
repository, esclusa dalla regola sui file di terzi; l'analisi di Emberdoor stesso in CI, configurata come non bloccante; la regola sui bit
di permesso su Windows, mai eseguita su una macchina Windows (come tutta la gestione dei percorsi Windows
dello scanner). I soli numeri sul rilevamento sono quelli
qui sopra; non c'è un tasso generale.
