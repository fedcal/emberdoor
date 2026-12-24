---
title: Analizza la configurazione del tuo agente
description: Scopri senza rete che cosa la configurazione del tuo agente permette al codice, e controlla un plugin o un repository prima di installarlo o aprirlo.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina prima di lasciare un agente a lavorare da solo, prima di installare un plugin e prima
di aprire un repository che non hai scritto tu. Serve Node.js 22 o successivo. Lo scanner non fa
richieste di rete, non chiama modelli, non esegue nulla di ciò che legge e non modifica alcun permesso.

Gli esempi scrivono `foundry`; il comando completo è nel [riferimento della CLI](/foundry/it/reference/cli/).

## Analizza questa macchina e il progetto

```bash
foundry scan
```

Legge le impostazioni utente, quelle di progetto e locali, `.mcp.json`, i file di istruzioni, la memoria
e i plugin abilitati. Ogni rilievo indica il livello, il file e la riga, e dice che cosa consente.

| Uscita | Significato |
|---|---|
| 0 | Nessuno schema noto trovato pari o superiore alla soglia, e nulla di ciò che è stato incontrato è rimasto non letto. Non dice che l'albero sia sicuro |
| 1 | Almeno un rilievo pari o superiore alla soglia, anche se altro non è leggibile |
| 2 | Nulla pari o superiore alla soglia, ma qualcosa è stato saltato, è illeggibile o fuori portata, ed è indicato per nome; oppure non c'era alcuna configurazione di agente; oppure l'analisi non è potuta girare |

`--scope user` o `--scope project` restringe l'analisi. `--fail-on medium` abbassa la soglia, che di
norma è `high`. Una regola euristica non cambia mai il codice di uscita.

### Che cosa conta il rapporto

Ogni file e riferimento incontrato finisce in uno di tre stati, e il rapporto stampa quanti sono in
ciascuno: **valutato** (è girato il giudizio adatto al suo uso), **non valutato** (identificato, con il
motivo, ed elencato per estensione) o **non letto**. Ciò che non è letto dà uscita 2, come un file non
valutato che sia nominato da un'istruzione o da uno script, oppure che stia in una cartella di plugin o
di agente e non sia un semplice tipo di dato o documento. Un file fuori da quelle cartelle che nessuno
nomina è contato e non cambia il codice di uscita. Ogni limite dello scanner si dichiara quando è
raggiunto, come un puntatore Git LFS, un sottomodulo non scaricato e il limite di tempo (20 secondi per
un file, 120 in tutto).

Un'analisi pulita termina con le parole `no known pattern found` (`no-known-pattern` in JSON), cioè
nessuno schema noto trovato, e con i casi che nessuna regola copre. Lo stato di `--check-result` è `pass`
e `--review` riporta `pass-with-comments`, perché quei formati sono fissati; entrambi riportano le stesse
parole.

## Controlla qualcosa prima di installarlo

```bash
foundry scan --path ./un-plugin --rules strict
```

Viene letta solo quella cartella. Un collegamento che resta al suo interno è letto con il proprio nome;
uno che ne esce è segnalato, non seguito. Sono letti i percorsi dei componenti indicati da `plugin.json`
e i plugin locali di un `marketplace.json`; un plugin scaricato da altrove è indicato come non letto.

Il rapporto elenca i comandi degli hook, gli script che eseguono, le chiamate di rete, i percorsi delle
credenziali, i permessi richiesti, i caratteri invisibili e le istruzioni che cercano di pilotare un
modello. I comandi sono letti dopo aver ricomposto le righe spezzate e scomposto virgolette, involucri
come `sudo` ed `env` e sostituzioni di comando e di processo: le regole guardano più a ciò che un
comando fa che a come è scritto.

Il testo trovato non viene mai stampato, e nemmeno i valori che sembrano credenziali. Leggi la riga
indicata dal rilievo come un dato.

## Vedi quali regole girano

```bash
foundry scan --list-rules
foundry scan --list-rules --json
```

Il primo comando stampa il numero delle regole e ciascuna con la sua gravità. Il secondo stampa anche,
per le regole che ne hanno uno, il campo `blind`: che cosa quella regola non vede. La gravità dipende da
che cosa il rilievo consente. Non c'è un punteggio.

## Accetta i rilievi che hai valutato

Un'accettazione è legata al contenuto accettato: un valore, la definizione di un server, oppure l'intero
script o file di istruzioni. Dall'impronta restano fuori solo le righe vuote, gli spazi finali, i fine
riga, i valori che un rilevatore di credenziali riconosce e le password scritte per esteso in un URL. Se
cambia qualsiasi altra cosa, il rilievo torna. Un segreto breve scritto in altro modo fa quindi parte
dell'impronta: tratta la baseline o il SARIF di un albero che ne contiene uno come tratti l'albero.

- **Baseline.** `foundry scan --write-baseline` registra i rilievi di oggi in
  `.foundry/scan-baseline.json`. Nelle analisi successive passa
  `--baseline .foundry/scan-baseline.json`.
- **Soppressioni.** Un file che contiene `{"version": 2, "entries": [...]}`, passato con
  `--suppressions`. Ogni voce richiede `ruleId`, `fingerprint` (dal rapporto JSON), `reason`, `owner` ed
  `expires`, al massimo 180 giorni più avanti. Una voce con il solo percorso è rifiutata. Una voce
  scaduta smette di valere.
- **Credenziali.** Mai con la baseline o con l'impronta del rilievo. Un solo valore in una cartella
  `test`, `tests`, `fixtures`, `example` o `sample` si accetta con una soppressione con `ruleId`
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
| `~/.foundry/scan.json`, `scan-baseline.json`, `scan-suppressions.json` | Sì, quando manca l'opzione di quel tipo |
| `.foundry/` del progetto o della cartella analizzata | Solo se indicato sulla riga di comando |

Un repository clonato non può quindi accettare rilievi che riguardano sé stesso o le tue impostazioni.
Quando contiene un file di decisioni non indicato, il rapporto lo dice. Indicane uno solo per una copia
di cui ti fidi: vale allora per tutti i livelli, comprese le tue impostazioni utente. Un profilo, una
soglia, una regola disattivata o riclassificata sono stampati accanto al verdetto.

I file scritti da una versione precedente dello scanner (`"version": 1`) fermano l'analisi con uscita 2:
rivedi i rilievi e riscrivili. Nessuna versione pubblicata di Foundry li ha scritti.

Un file non valido ferma l'analisi con uscita 2 prima che giri qualsiasi regola.

## Usalo in CI

```bash
foundry scan --path . --baseline "$RUNNER_TEMP/scan-baseline.json" --format sarif --out agent-surface.sarif
```

Prendi la baseline da fuori l'albero analizzato, per esempio dal ramo di base, scritta in una cartella
temporanea da un passo precedente. Una baseline dentro il candidato permette a una sola pull request di
aggiungere insieme il rilievo e la sua accettazione.


L'uscita è SARIF 2.1.0. Nei test non è convalidata con lo schema ufficiale, e non è stato provato alcun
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
- Il codice di un server MCP che è un pacchetto, un'immagine, un indirizzo remoto o un programma
  installato fuori da ciò che si analizza, e le descrizioni dei suoi strumenti.
- I programmi installati che un hook nomina, come `jq` o `git`. `make`, `npm run` e gli esecutori di
  pacchetti in un hook danno uscita 2.
- Un comando o un indirizzo composto a pezzi o tenuto in una variabile; una libreria che le regole non
  nominano; un file scaricato da uno script ed eseguito da un altro; un'importazione non scritta per
  esteso; un file nominato da codice che non sia uno script di shell.
- Un commento in coda a una riga è letto come codice. Un commento su una riga a sé è ignorato negli
  script.
- `.git` e le copie di lavoro degli agenti non sono lette; un nome che porta in `.git` o in
  `node_modules` dà uscita 2. `node_modules` dà uscita 2 in un plugin, compresi quelli di un marketplace,
  e una nota altrove.
- Immagini, caratteri tipografici e PDF non sono analizzati. Gli altri contenuti binari, i file oltre 1 MB
  e le righe oltre 8 000 caratteri danno uscita 2.
- Un'accettazione è legata al file o al valore che indica, non ai file che questo importa.
- Il verdetto non è legato a un commit né a un'impronta dell'albero: l'albero può cambiare dopo l'analisi.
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
scritte conoscendo i casi mancati. Sono i numeri di un solo insieme, non un tasso di rilevamento.

## Non ancora fatto

Lo scanner è la prima parte della milestone M96. Restano aperti: il criterio di uscita sui codici di
uscita, finché una revisione indipendente non conferma le ultime correzioni; la convalida del SARIF con uno
schema versionato; l'analisi di Foundry stesso in CI, configurata come non bloccante; la regola sui bit
di permesso su Windows, mai eseguita su una macchina Windows (come tutta la gestione dei percorsi Windows
dello scanner); e `foundry doctor --security`, che non esiste. I soli numeri sul rilevamento sono quelli
qui sopra.
