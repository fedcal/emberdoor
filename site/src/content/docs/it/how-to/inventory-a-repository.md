---
title: Fai l'inventario di un repository esistente
description: Registra ogni file di un repository che hai già, i moduli, i punti di ingresso e i nomi delle variabili d'ambiente, senza copiare alcun valore.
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
git, e ogni percorso non tracciato che git non ignora, ha una voce. Ne ha una anche ogni file d'ambiente
ignorato, come `.env`. Una voce è `scanned` (letta) oppure `skipped` (saltata), con il motivo. Gli altri
percorsi ignorati sono in un elenco a parte, con una riga per un'intera cartella. I collegamenti, i
sottomoduli e i repository contenuti in questo sono elencati e non vengono seguiti.

| Uscita | Significato |
|---|---|
| 0 | Ogni file è registrato |
| 2 | Un file non è leggibile, ed è indicato per nome; oppure non è stato possibile creare l'inventario |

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

Un valore non compare mai: né nell'output, né nell'inventario, né in un errore. Di un file che ne
contiene uno, l'inventario non conserva nemmeno la dimensione e l'hash.

## Crea un elenco di lettura

Un modello non può leggere un intero repository in una volta. Indica un budget in token stimati:

```bash
emberdoor inventory build --budget 60000
```

L'elenco prende prima le istruzioni per gli agenti, poi il README, i registri delle decisioni, le regole
di contribuzione, i manifesti, i punti di ingresso e infine il resto. Si ferma al budget e indica ogni
file lasciato fuori, con il motivo. Un file che contiene un valore, o che sembra contenere una
credenziale, non è mai nell'elenco.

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
| 2 | Non c'è un inventario utilizzabile, oppure è incompleto |

Un file che contiene un valore è confrontato solo per data di modifica: salvarlo senza cambiarlo conta
come una modifica.

## Che cosa non fa

- I documenti esistenti sono elencati e non convertiti.
- Le interfacce pubbliche non sono misurate per alcun linguaggio. I comandi di test, build ed esecuzione
  sono letti solo da `package.json`; per gli altri stack l'inventario dice `not measured`.
- Le letture di una variabile sono trovate confrontando il testo: conta anche una citazione in un
  commento, e un nome composto durante l'esecuzione è elencato come lettura dinamica. Quando ce n'è una,
  i due elenchi delle differenze sono segnati come forse incompleti.
- Un valore predefinito scritto nel codice, come `process.env.PORT || 3000`, conta come un valore. Il file
  che lo contiene resta fuori dall'elenco di lettura, anche quando è un punto di ingresso.
- Senza git, un progetto con più di 5.000 file dà uscita 2 e nessun inventario.
- I file d'ambiente dentro `node_modules` o dentro un altro repository non sono elencati.
- L'elenco di lettura è un elenco: nessun agente lo legge ancora per te, e una lettura interrotta non si
  può riprendere.
- La regola sui valori vincola questo comando. Un agente può comunque aprire un file `.env` con i propri
  strumenti.
- Non è mai stato eseguito su Windows.
