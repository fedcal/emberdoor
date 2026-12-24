---
title: foundry-graph
description: "Un grafo dei file del progetto: chi importa cosa, con la riga da cui è stato letto, e nessuna risposta se l'albero è cambiato."
sidebar:
  order: 14
last_reviewed: "2026-12-24"
---

`foundry-graph` costruisce un grafo dei file di un progetto e risponde alle domande a partire da
quello: quali file importano questo, cosa importa questo file, a cosa puntano un workflow o un
documento. Ogni riga di risposta porta il file e la riga da cui è stata letta. Non usa modelli, non
usa la rete e non ha dipendenze oltre a Node e git.

È **in incubazione** e disattivato di default.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `foundry-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/foundry
/plugin install foundry-graph@foundry
/plugin enable foundry-graph@foundry
```
<!-- gen:enable:end -->

## Usarlo

Chiedilo all'agente, oppure lancia tu lo script del plugin installato:

```bash
node scripts/graph.mjs build --root /percorso/del/progetto
node scripts/graph.mjs importers src/orders.ts --root /percorso/del/progetto
```

| Comando | Risposta |
|---|---|
| `build` | scrive `.foundry/graph/graph.json`; `--check` non scrive nulla ed esce 1 se il file salvato è diverso |
| `status` | aggiornato o superato, cosa è stato escluso e perché, cosa ogni estrattore non vede |
| `importers <file>`, `imports <file>` | gli import verso un file, o dal file |
| `show <file>` | tutte le relazioni di un file, compresi i riferimenti di workflow, manifest e documenti |
| `outline <file>` | i titoli di un file Markdown con i loro intervalli di righe |
| `find <testo>` | file, cartelle, pacchetti e titoli per nome |

`--budget <token>` limita la risposta e dice quante righe ha lasciato fuori; la cifra è una stima
(caratteri diviso quattro). Il comando `foundry graph` non esiste ancora.

| Uscita | Significato |
|---|---|
| 0 | risposta data; `status`: aggiornato |
| 1 | nessun file con quel nome, o più di uno; `status`: superato |
| 2 | non misurabile: nessun grafo, albero cambiato dopo la costruzione, o parte dell'ambito non leggibile |

Ogni domanda ricostruisce il grafo dall'albero e riceve risposta solo se il file salvato è identico,
byte per byte, a quella ricostruzione. Un albero cambiato, o un file del grafo che dice altro, non
riceve risposta, e i file cambiati vengono nominati. `--allow-stale` risponde dal file salvato sotto
una prima riga con scritto `STALE`, che dice che non è stato verificato.

Un import che non si può provare non genera una relazione: specificatore calcolato, alias, nome che
nessun manifest dichiara, pacchetto del workspace senza un punto di ingresso certo, o qualunque cosa
scritta dopo il primo tag JSX di un file. La risposta li conta in una nota.

## Cosa non viene mai letto

I file ignorati da git, i collegamenti simbolici, i repository annidati, `node_modules`, i file più
grandi di `graph.maxFileBytes` e i nomi che di solito contengono segreti (`.env`, chiavi, file di
credenziali, una cartella `secrets`). Un file con un nome sensibile non viene aperto e il suo nome
non viene stampato. Il grafo contiene nomi, non il contenuto dei file. Front matter, commenti HTML e
blocchi di codice non generano titoli, e un titolo o un nome di pacchetto con la forma di una
credenziale, o con un `NOME=valore`, viene sostituito da `[redacted]` e contato.

Il checkout è trattato come non fidato: le impostazioni di git che farebbero eseguire un programma
durante l'elenco dei file sono forzate spente, una configurazione git che punta a un altro albero di
lavoro ferma la costruzione, una cartella `.foundry/graph` che è un collegamento non viene né scritta
né letta, e un albero oltre il limite di file, di voci o di tempo risulta non misurato invece che
tagliato. Le impostazioni del progetto possono abbassare un limite, non alzarlo.

## Il file del grafo

`graph.v1` è un contratto del kernel: un file si controlla con
`foundry validate graph.v1 .foundry/graph/graph.json`. Lo stesso albero produce gli stessi byte.
Il file non va salvato nel repository: `build` scrive accanto un `.gitignore` che esclude la cartella.
Si può ricostruire in qualsiasi momento.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|

| Agente | Quando usarlo | Scrive |
|---|---|---|
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `query-project-graph` | `/foundry-graph:query-project-graph importers\|imports\|show\|outline <file> \| find <text> \| status \| build` | `/foundry-graph:query-project-graph importers src/orders.ts` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `query-project-graph` | Use before reading many files to orient, before moving or deleting a file, or when a change needs the list of its direct importers. Not for symbol or call analysis, not for languages other than JavaScript and TypeScript imports, and an empty answer is not proof that nothing depends on a file. | project tree -> graph.v1 -> lines with path:line |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `query-project-graph` | `sonnet` | `low` | tu o Claude | Strumenti consentiti: `Read`, `Bash` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Le relazioni vengono da uno scanner e da espressioni, non da un albero sintattico: possono
  sbagliare in entrambi i sensi.
- Le relazioni di import esistono solo per JavaScript e TypeScript, e solo per specificatori scritti
  per esteso. Un import calcolato o con alias viene contato, non seguito.
- Non esistono relazioni di simboli, chiamate o ereditarietà.
- La ricerca per nome non capisce il significato.
- Una lista di impatto è un posto dove guardare, non la prova che nient'altro si rompa.
- I file `.vue`, `.svelte`, `.astro` e HTML possono importare e non vengono letti per gli import.
  `require.resolve` e i worker avviati con `new URL()` non sono visti.
- Fuori da un repository git non si applica nessuna regola di esclusione.
- Non si afferma nulla su quanto spende una sessione con il grafo: nessuna esecuzione con un modello
  l'ha misurato.
