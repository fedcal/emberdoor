---
title: Fai l'inventario di un repository esistente
description: Registra file, moduli, punti di ingresso e nomi delle variabili d'ambiente di un repository, ed elenca che cosa un agente dovrebbe leggere per primo.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Usa questa pagina quando porti Emberdoor in un repository che esiste già. Servono Node.js 22 o successivo e
un progetto in cui è già stato eseguito `emberdoor init`. Il comando non fa richieste di rete, non chiama
modelli e non esegue nulla di ciò che legge.

Gli esempi scrivono `emberdoor`; il comando completo è nel [riferimento della CLI](/it/reference/cli/).

## Crea l'inventario

```bash
emberdoor inventory build
```

Scrive `.emberdoor/inventory/inventory.json`, in una cartella che git ignora. Ogni percorso tracciato da
git, e ogni percorso non tracciato che git non ignora, ha una voce. Ne ha una anche ogni file ignorato il cui
nome dice che è un file d'ambiente, come `.env`, `.env-prod`, `app.env.old`, `.envrc` o `env.txt`. Una voce è
`scanned` (letta) oppure `skipped` (saltata), con il motivo. Gli altri percorsi ignorati sono in un elenco a
parte, con una riga per un'intera cartella. I collegamenti e i sottomoduli sono elencati e non vengono seguiti.
Con git vale lo stesso per i repository contenuti in questo.

| Uscita | Significato |
|---|---|
| 0 | Ogni file è stato letto, oppure lasciato chiuso di proposito, con il motivo |
| 2 | L'inventario non è completo, e ogni causa è indicata; oppure non è stato possibile crearlo |

L'inventario non è completo quando non è stato possibile aprire un file o una cartella, un file supera
4.000.000 di byte, il nome di un file non è utilizzabile, oppure un solo file contiene più nomi del limite di
5.000. Il resto viene scritto lo stesso, e ogni vista comincia con "Not complete", oppure con "Partial" e il numero dei
file lasciati fuori quando la causa è un limite. Le cifre contano i file letti. Per leggere file più grandi
aumenta [`inventory.maxFileBytes`](/it/reference/configuration/). La creazione si ferma dopo 300 secondi e in
quel caso non scrive nulla.

In un repository molto grande, [`inventory.maxFiles`](/it/reference/configuration/) limita quanti file vengono aperti.
Anche in questo caso l'inventario è **parziale**: termina con uscita 2 ed elenca ogni file lasciato fuori. Per sapere quanto costa una
creazione sul tuo computer, esegui `emberdoor bench inventory --files 1000,10000`. Il comando crea repository di quelle
dimensioni in una cartella temporanea e stampa il tempo, il picco di memoria e la dimensione dell'inventario. I loro file
sono piccoli, quindi un progetto reale con lo stesso numero di file può costare di più.

Immagini, audio, video, caratteri tipografici e archivi sono fuori dall'ambito. Sono indicati per nome a qualsiasi
dimensione e non rendono l'inventario incompleto. Un file conta come uno di questi quando il suo nome e i suoi primi
byte concordano. Il contenuto di un archivio non viene esaminato. Ogni altro file oltre il limite, per esempio un PDF
grande, dà uscita 2.

Senza git il comando percorre le cartelle, e dichiara di non sapere che cosa git ignora.

## Guarda che cosa ha trovato

```bash
emberdoor inventory show modules
emberdoor inventory show env
emberdoor inventory show files
```

- `modules` elenca ogni cartella con il manifesto di uno stack noto, i suoi punti di ingresso, gli script
  di test, build ed esecuzione e i file di test. Ogni dato ha un file e una riga, e dice se è dichiarato
  in un file (`declared`) o riconosciuto dal nome (`matched`).
- `env` elenca i nomi delle variabili d'ambiente: quali file dichiarano ciascuna, se un valore è presente
  e ogni riga che la legge. Poi elenca i nomi letti e non dichiarati, e quelli dichiarati e non letti.
- `files` e `ignored` elencano le voci e i percorsi ignorati. Aggiungi `--json` a qualsiasi vista.

## Che cosa conserva di un file

L'inventario conserva percorsi, dati come i punti di ingresso, e nomi di variabili con le loro righe. Non conserva il
testo dei file e non calcola alcun hash:

- un file che può stare nell'elenco di lettura, ed è uguale all'ultimo commit, ha l'identificativo che git gli ha già
  dato;
- un file che non può stare nell'elenco non ha identificativo, dimensione o stima dei token, che git lo tracci o no.
  Quell'identificativo è un hash del contenuto, e da lì si può risalire a una password breve. Sono in questo gruppo i
  file d'ambiente, quelli con un nome dell'elenco fisso descritto sotto e quelli in cui lo scanner di segreti trova
  qualcosa;
- un file tracciato che differisce dall'ultimo commit è segnato `changed` (cambiato) o `staged` (pronto per il
  commit), senza identificativo. Se può stare nell'elenco di lettura ha comunque una stima dei token, che ne dice
  all'incirca la dimensione;
- senza git, nessun file ha un identificativo, una dimensione o una stima dei token.

Per trovare i nomi delle variabili il comando apre i file sul tuo computer, compresi i file `.env`. Conserva, mostra
e registra i nomi, le loro righe e se un valore è presente, non il valore. I file il cui nome è nell'elenco
fisso dei file di credenziali, come `id_rsa`, `.npmrc` o `.pgpass`, non vengono aperti.

Un nome è conservato solo se il lettore capisce la riga. Ogni altra riga dà il suo numero e nient'altro, e il file è
segnato come capito solo in parte. C'è un limite: un pezzo di valore scritto esattamente come una dichiarazione, per
esempio in una chiave incollata senza virgolette su più righe, può ancora essere preso per un nome. I nomi dei file,
dei pacchetti e degli script sono mostrati così come sono.

## Crea un elenco di lettura

Un modello non può leggere un intero repository in una volta. Indica un budget in token stimati:

```bash
emberdoor inventory build --budget 60000
```

L'elenco prende prima le istruzioni per gli agenti, poi il README, i registri delle decisioni, le regole
di contribuzione, i manifesti, i punti di ingresso e infine il resto. Si ferma al budget.
`emberdoor inventory show reading` indica ogni file che non è nell'elenco, con il motivo, compresi quelli saltati.

Nell'elenco possono esserci solo file tracciati da git: senza git l'elenco non c'è. Tre tipi di file tracciati
restano fuori per quello che possono contenere:

- i file d'ambiente, come `.env` o `.env.example`;
- i file il cui nome è in un elenco fisso di nomi di file di credenziali;
- i file in cui lo scanner di segreti di [`emberdoor scan`](/it/how-to/scan-agent-surface/) trova qualcosa.

L'elenco fisso di nomi comprende file come `id_rsa`, `.npmrc`, `.pgpass`, `.docker/config.json` e `auth.json`, e i file
di dati con la parola `credentials`, `secret` o `password` nel nome, come `credentials.prod.json` o `secret.yml`. Ogni
altro nome non viene riconosciuto. I file sorgente, come `credentials.ts`, restano nell'elenco di lettura.

Restano fuori anche i file che non sono testo e quelli oltre il limite di dimensione, perché non si possono leggere.

**Una password scritta in un file sorgente tracciato non viene riconosciuta quando lo scanner non ne conosce la
forma.** Per esempio `DB_PASSWORD ?= …` in un makefile, il valore predefinito di un'opzione da riga di comando o una
frase in un README. Un file così può essere nell'elenco, e ogni agente che lo apre legge la password. L'elenco è un
ordine di lettura, non un controllo dei segreti. Tieni le password fuori dai file tracciati da git.

Non esiste un budget predefinito. Se manca, il comando mostra una stima e non crea l'elenco. Per
conservarne uno, imposta [`inventory.readingBudget`](/it/reference/configuration/) in
`.emberdoor/config.json`.

## Controlla che sia ancora vero

```bash
emberdoor inventory status
```

| Uscita | Significato |
|---|---|
| 0 | Nessun file che git può confrontare è cambiato dalla creazione |
| 1 | Un file è stato modificato, aggiunto o rimosso, ed è indicato per nome. È indicato anche ciò che non si è potuto leggere |
| 2 | Non risulta alcuna modifica, e manca un repository git o un inventario utilizzabile, oppure l'inventario non è completo |

Il confronto usa git. Un file senza identificativo, perché non è nel commit così com'è o perché non può stare
nell'elenco di lettura, non è confrontato per intero: una modifica al suo interno può non essere vista. Con uscita 0,
`status` ne dà il numero e indica i primi 20; `emberdoor inventory status --all` li indica tutti. Un `.env` è uno di
loro, ignorato o no.

Senza git non si misura se l'inventario è aggiornato. `status` indica i percorsi comparsi e spariti ed esce con 1,
o con 2 se non ce ne sono.

Un file o una cartella che non si è potuto leggere, alla creazione o adesso, non è una modifica: è indicato come non
misurato e da solo dà uscita 2. Se git c'era solo alla creazione o c'è solo adesso, oppure se l'inventario è stato
creato con altre regole di scansione, `status` stampa comunque i percorsi che differiscono ed esce con 2, perché una
differenza può non essere una modifica del file.

Un sottomodulo è confrontato con il commit che git ha registrato, quando questo fa parte dell'ultimo commit del
repository. Se si è spostato su un altro commit, non ancora nell'area di staging, non risulta cambiato. Una
modifica dentro un altro repository contenuto in questo non viene vista. Non sono viste nemmeno alcune modifiche che
git conosce: un file reso eseguibile sul disco, e un nuovo contenuto pronto per il commit di un file che non è sul
disco.

Emberdoor non avvia i filtri di un progetto. Un file convertito da un filtro o da una regola sulla fine delle righe
può risultare cambiato anche se è stato solo salvato di nuovo, e una modifica in una parte che un filtro toglie può
non essere vista. Anche un file che non viene letto, come `id_rsa` o uno troppo grande, può risultare cambiato dopo
essere stato solo salvato di nuovo.

## Controlla i fatti che ne derivano

```bash
emberdoor inventory facts
```

Quando `emberdoor-init` avvia la memoria del progetto a partire dal codice, ogni fatto ha `source: code` e nomina il file
da cui è stato letto, per esempio `src/server.js:12`. Questo comando confronta quei nomi con l'inventario.

| Uscita | Significato |
|---|---|
| 0 | Ogni fatto attivo letto dal codice nomina un file dell'inventario che è stato letto, e una riga che il file ha |
| 1 | Un fatto non lo fa. Il comando ne mostra l'identificativo e il motivo, mai il testo |
| 2 | Non c'è un inventario utilizzabile, o nessun fatto di quel tipo, oppure un file nominato non si può leggere |

Il comando dimostra che il file e la riga esistono. Se la riga dica davvero ciò che dice il fatto, lo deve leggere una
persona.

## Che cosa non fa

- I documenti esistenti sono elencati e non convertiti.
- Le interfacce pubbliche non sono misurate per alcun linguaggio. I comandi di test, build ed esecuzione
  sono letti solo da `package.json`; per gli altri stack l'inventario dice `not measured`.
- Le letture di una variabile sono trovate confrontando il testo: conta anche una citazione in un
  commento, e un nome composto durante l'esecuzione è elencato come lettura dinamica. Quando ce n'è una,
  i due elenchi delle differenze sono segnati come forse incompleti.
- Dopo una riga che non capisce, il lettore dei file `.env` non prende nomi fino a una riga vuota o a un
  commento; dopo una virgoletta che non si chiude non prende altro da quel file. I due elenchi delle differenze lo
  segnalano.
- Senza git, un progetto con più di 5.000 file o 10.000 cartelle dà uscita 2 e nessun inventario. Un repository
  dentro il progetto è allora letto come ogni altra cartella.
- Un disco montato dentro il progetto è letto come ogni altra cartella.
- I file d'ambiente dentro `node_modules` non sono elencati quando git li ignora. Quelli dentro un sottomodulo non
  sono elencati.
- L'elenco di lettura è un elenco: nessun agente lo legge ancora per te, e una lettura interrotta non si
  può riprendere.
- La regola sui valori vincola questo comando. Un agente può comunque aprire un file `.env` con i propri
  strumenti.
- Non è mai stato eseguito su Windows.
