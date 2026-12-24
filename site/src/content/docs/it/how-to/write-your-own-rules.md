---
title: Scrivere le proprie regole
description: Trasformare una regola del progetto in una che i gate applicano a ogni scrittura e comando, provarla con esempi e sapere che cosa non vede.
sidebar:
  order: 3
last_reviewed: "2026-12-24"
---

Usa questa pagina quando una frase in `CLAUDE.md` non basta: "non modificare mai `generated/`", "non
pubblicare da una sessione". Una regola in `.foundry/rules.json` è controllata dai gate di scrittura e
di shell a ogni chiamata, qualunque cosa l'agente ricordi.

Prerequisiti: un progetto con `.foundry/` (esegui `foundry init`) e un editor di testo. Il file lo
scrivi tu. Quando un agente vuole cambiarlo, gli strumenti Write ed Edit chiedono prima a te e un
comando di shell viene negato.

## Scrivere la prima regola

1. Parti dall'esempio: `foundry rules example > .foundry/rules.json`. Eseguilo nel tuo terminale.
2. Tieni le regole che ti servono e modificale:

   ```json
   {
     "schema": "rules.v1",
     "rules": [{
       "id": "no-generated-edits",
       "kind": "path",
       "action": "block",
       "paths": ["generated/**"],
       "message": "I file sotto generated/ li scrive la build. Cambia il sorgente ed esegui la build.",
       "reason": "Una modifica a mano si perde alla build successiva.",
       "examples": { "stops": ["generated/client.ts"], "passes": ["src/client.ts"] }
     }]
   }
   ```

3. Esegui `foundry rules check`. Esce con `0` se il file si può applicare e ogni esempio fa quello che
   dice, con `1` e una riga per problema, con `2` se non c'è un file da leggere o se gli esempi, tutti
   insieme, richiedono più di 5 secondi. `foundry doctor` fa lo stesso controllo con lo stesso limite.
4. Fai il commit del file, così tutto il team ha le stesse regole.

L'agente riceve `message` e poi `reason`, esattamente come li hai scritti. `foundry rules list` ti mostra
il motivo accanto a ogni regola.

## I quattro tipi

| `kind` | Ferma | Richiede | Può avere |
|---|---|---|---|
| `path` | la scrittura di un file, da strumento o da un comando di shell di cui si legge la destinazione | `paths` | `except` |
| `command` | un comando Bash o PowerShell che corrisponde | `pattern` | `ignoreCase` |
| `content` | una scrittura che aggiunge testo corrispondente. Il testo già presente nel file non conta | `pattern` | `paths`, `except`, `ignoreCase` |
| `mode` | ogni scrittura di file finché il file dice `"mode": "<nome>"` | `mode` | `except` |

`paths` ed `except` sono glob, come in `protectedPaths`. Partono dalla cartella che contiene la
`.foundry/` del file, dovunque si trovi la sessione. `pattern` è un'espressione regolare JavaScript.

Un file può avere più di un nome, perché un link porta altrove. `paths` vale quando corrisponde uno dei
nomi. `except` libera il file solo quando corrispondono tutti: un link dentro una cartella esclusa non
apre la cartella a cui porta.

`action` vale `block` o `warn`. `block` nega la chiamata. `warn` la lascia eseguire e aggiunge il tuo
messaggio a ciò che l'agente legge. Non esiste un'azione che consente: una regola può solo restringere
e non libera mai un gate incorporato.

Una modalità (`mode`) è il modo di dire "per ora solo lettura": aggiungi `"mode": "review"` al file per
entrarci e togli la riga per uscirne. La cartella temporanea del sistema resta scrivibile.

## Lasciar andare una regola

- `"expires": "2027-03-31"` nella regola: dopo quel giorno non si applica più, e `foundry rules check` lo dice.
- Una sola eccezione: una voce con `"gate": "rule:no-generated-edits"` in `.foundry/overrides.json`, con
  un motivo e una data di fine. Vedi [Aggirare o disattivare un gate](/foundry/it/how-to/override-a-gate/).
- `enforcement: "off"` ferma ogni gate, comprese le tue regole. `enforcement: "warn"` non le ammorbidisce:
  è già la regola a dire se blocca o avvisa.

Con progetti annidati valgono insieme le regole di ogni `.foundry/` che governa.

## Quando il file è sbagliato

Un file di regole illeggibile o non valido non viene ignorato: ogni scrittura e ogni comando di shell
vengono negati con il problema esatto, finché il file non è corretto. L'agente può comunque proporre la
correzione con lo strumento Write o Edit, e prima di scriverla viene chiesto a te.

Lo stesso vale per un file che supera uno di questi limiti: 128 KB, 200 regole, 500 glob, 200 caratteri
per un glob e 16.384 per tutti insieme, 1.000 caratteri per un pattern.

I gate incorporati giudicano una chiamata prima delle tue regole. Qualunque cosa contenga, il file non
ritarda e non nasconde un loro divieto. Quando un gate incorporato ha una domanda per te, le tue regole
`block` rispondono prima.

Un pattern ha 250 ms su un testo, e tutte le tue regole hanno 3 secondi su una chiamata, compresa la
lettura dei file. Ciò che non è controllato in quel tempo conta come una corrispondenza per una regola
`block`. Con `"onTimeout": "report"`, su una regola con un `pattern`, la chiamata viene invece eseguita e
registrata. I limiti sono tempi di orologio, misurati solo su macOS: una macchina molto carica può
raggiungerli con un pattern innocuo.

## Vedere che cosa è scattato

`foundry gates report --rules` aggiunge una riga per regola. Senza `--rules` il report tralascia i tuoi
id, perché è fatto per essere incollato in pubblico. Quando il file delle regole non si può applicare,
`--rules` lo dice ed esce con `2`.

## Che cosa una regola non vede

- **Altri programmi.** `node build.js` per il gate è un solo comando; i file scritti da quello script non sono giudicati.
- **Testo composto mentre il comando gira.** Una variabile o una sostituzione può nascondere una corrispondenza a una regola `command`.
- **File scritti da strumenti MCP.**
- **Il significato.** Una regola confronta testi e percorsi. "Tieni piccole le funzioni" qui non si può scrivere.

Un file di regole è anche un testo che un repository dà al tuo agente. Quando apri un progetto scritto da
altri, i suoi messaggi arrivano all'agente come sono scritti, come il suo `CLAUDE.md`. Foundry li
introduce con "A rule of this project" e non li filtra. Leggi `.foundry/rules.json` prima di lavorare in
un repository di cui non ti fidi.

## Verificare

Chiedi all'agente di modificare `generated/client.ts`. La chiamata è negata e mostra
`rule:no-generated-edits` e il tuo messaggio. `foundry doctor` ha una riga che dice quante regole sono in vigore.
