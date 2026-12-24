---
title: Fai l'inventario di un repository esistente
description: Registra ogni file di un repository che hai già, i moduli, i punti di ingresso e i nomi delle variabili d'ambiente, e tieni fuori dall'elenco di lettura i file che possono contenere valori.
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
1.000.000 di byte, il nome di un file non è utilizzabile, oppure un solo file contiene più nomi del limite di
5.000. Il resto viene scritto lo stesso, e ogni vista comincia con "Not complete". Per leggere file più grandi
aumenta [`inventory.maxFileBytes`](/it/reference/configuration/). La creazione si ferma dopo 300 secondi e in
quel caso non scrive nulla.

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

## Che cosa succede ai file che possono contenere valori

Il comando non cerca valori da nascondere. Si chiede se un file è riconosciuto come sicuro, e solo in quel caso
ne conserva hash e dimensione e lo ammette nell'elenco di lettura. Un file è sicuro quando tutto questo è vero:

- è un tipo noto di codice o di documento. Non lo sono i file di dati, i file compose, i file di CI e i tipi
  sconosciuti;
- niente nel nome o nella cartella richiama un ambiente, credenziali o impostazioni, come `config`, `secrets`,
  `token` o `production`;
- è un testo, non ha un secondo nome sul disco, e il lettore ha capito ogni riga che dichiara una variabile;
- non assegna un valore a un nome che richiama una credenziale, come `password` o `api_key`, non ha un valore
  predefinito accanto alla lettura di una variabile e non contiene nulla con la forma di una credenziale nota.

Ogni altro file è elencato solo con il percorso, come "not read, may hold values" (non letto, può contenere
valori), con il motivo. L'inventario non ne conserva l'hash, la dimensione o il testo. Un file d'ambiente è sempre
elencato così, qualunque cosa contenga.

"Non letto" significa che a nessun modello viene detto di leggerlo. Il comando invece apre questi file, sul tuo
computer, per trovare i nomi delle variabili. Conserva, mostra e registra solo quei nomi, le loro righe e se un
valore è presente. I file con il nome di un archivio di credenziali, come `id_rsa`, `.npmrc` o `.pgpass`, non
vengono aperti.

Un nome è conservato solo se il lettore capisce la riga. Ogni altra riga dà il suo numero e nient'altro, e il
file è segnato come capito solo in parte.

Queste regole hanno dei limiti:

- Un pezzo di valore scritto esattamente come una dichiarazione, per esempio in una chiave incollata senza
  virgolette su più righe, può ancora essere preso per un nome.
- Un valore nel codice o in un testo comune, sotto un nome che non richiama una credenziale, non viene
  riconosciuto. Quel file ha un hash e può essere nell'elenco di lettura.
- La regola preferisce lasciare fuori un file. Può restare fuori anche una pagina che spiega soltanto un token.
- I nomi dei file, dei pacchetti e degli script sono mostrati così come sono.

## Crea un elenco di lettura

Un modello non può leggere un intero repository in una volta. Indica un budget in token stimati:

```bash
emberdoor inventory build --budget 60000
```

L'elenco prende prima le istruzioni per gli agenti, poi il README, i registri delle decisioni, le regole
di contribuzione, i manifesti, i punti di ingresso e infine il resto. Si ferma al budget e indica ogni
file lasciato fuori, con il motivo. Possono esserci solo i file riconosciuti come sicuri.

Non esiste un budget predefinito. Se manca, il comando mostra una stima e non crea l'elenco. Per
conservarne uno, imposta [`inventory.readingBudget`](/it/reference/configuration/) in
`.emberdoor/config.json`.

## Controlla che sia ancora vero

```bash
emberdoor inventory status
```

| Uscita | Significato |
|---|---|
| 0 | Nessun file è cambiato dalla creazione |
| 1 | Un file è stato modificato, aggiunto o rimosso, ed è indicato per nome |
| 2 | Non c'è un inventario utilizzabile, oppure non è completo |

Un file sicuro è confrontato per contenuto. Ogni altro file è confrontato con due date tenute dal file system:
quella dell'ultima modifica e quella dell'ultimo cambiamento della sua scheda. Salvarlo, copiarlo o cambiarne i
permessi conta come una modifica, anche se il contenuto è lo stesso. Un programma che sposta indietro l'orologio
può nascondere una modifica. Un sottomodulo è confrontato per commit. Una modifica dentro un altro repository
contenuto in questo non viene vista.

## Che cosa non fa

- I documenti esistenti sono elencati e non convertiti.
- Le interfacce pubbliche non sono misurate per alcun linguaggio. I comandi di test, build ed esecuzione
  sono letti solo da `package.json`; per gli altri stack l'inventario dice `not measured`.
- Le letture di una variabile sono trovate confrontando il testo: conta anche una citazione in un
  commento, e un nome composto durante l'esecuzione è elencato come lettura dinamica. Quando ce n'è una,
  i due elenchi delle differenze sono segnati come forse incompleti.
- Un valore predefinito scritto nel codice, come `process.env.PORT || 3000`, conta come un valore. Il file
  che lo contiene resta fuori dall'elenco di lettura, anche quando è un punto di ingresso.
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
