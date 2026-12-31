---
title: emberdoor-industry
description: "Che cosa si aspettano quattordici settori da un progetto: le domande, i documenti da tenere e i controlli su di essi. Non giudica nessun prodotto."
sidebar:
  order: 32
last_reviewed: "2026-12-31"
---

`emberdoor-industry` è **in incubazione** e spento per impostazione predefinita. Serve quando costruisci qualcosa per la
sanità, i robot, gli alimenti, i negozi, la finanza o un altro campo con regole proprie, oppure quando tieni un
registro, per esempio un catalogo, e vuoi trovarne gli errori.

:::caution[Non giudica nessun prodotto]
Non dice mai che un prodotto è sicuro, valido, conforme o autorizzato, non decide mai come lo chiama la legge e non
risponde mai a una domanda che spetta a una persona. Nessun professionista di questi settori ha ancora letto i suoi elenchi.
:::

## Comincia da un file

Puoi controllare un registro senza configurare nulla:

```bash
emberdoor.mjs industry check retail-consumer catalogue data/prodotti.csv
```

```text
data/prodotti.csv:4  sku: is the same as on line 3
data/prodotti.csv:3  gtin: the check digit is 2 and should be 1: one digit was mistyped
data/prodotti.csv:4  price: is not an amount
Catalogue with product identifiers: 3 to settle. For the catalogue owner.
```

Legge un CSV salvato da un foglio di calcolo, con virgole, punti e virgola o tabulazioni, oppure un elenco JSON, e
conosce le intestazioni in italiano e in inglese. Indica la riga e la colonna e non stampa il contenuto della cella.

| Pacchetto | Documenti con un controllo |
|---|---|
| `agriculture-food` | lotti, un passo indietro e uno avanti; sensori |
| `retail-consumer` | catalogo dei prodotti con codici a barre; storico dei prezzi |
| `transport-logistics` | unità di spedizione e container, con la cifra di controllo |
| `real-estate-construction` | annunci, fonti dei dati, modelli dell'edificio |
| `healthcare` | dati di prova, versioni di scambio, sistemi di codifica, schede dei modelli, pericoli |
| `robotics` | pericoli, simulazione, workspace, build del firmware |

`emberdoor.mjs industry packs` li elenca. Per trovare ogni lotto in cui è finito un altro lotto:
`emberdoor.mjs industry lot lotti.csv L-104`.

## Scegli un pacchetto

`emberdoor init` nomina i pacchetti suggeriti dai tuoi file e non ne accende nessuno. Aggiungi quello che vuoi a
`.emberdoor/config.json`:

```json
{ "industry": { "packs": ["healthcare"] } }
```

Poi `emberdoor.mjs industry profile` stampa le domande. Risponde una persona, con il suo nome, il giorno e,
per un «no», il motivo. Una risposta sconosciuta resta una domanda: non viene mai letta come un no. Un «no» senza questi
tre dati non conta.

## Vedi che cosa c'è e che cosa manca

```bash
emberdoor.mjs industry index
```

Ogni documento che il settore si aspetta riceve uno di sette stati: presente, mancante, non aggiornato, attestato da una
persona, non determinato, non applicabile, non misurato. Un documento che dal progetto nessuno può vedere è non
determinato, con la domanda da fare. **0** vuol dire che ogni documento c'è e niente va sistemato, **1** che qualcosa va
sistemato, **2** che qualcosa non si è potuto leggere. Uno 0 non è un'approvazione.

## Segui un pericolo fino alla sua prova

`emberdoor.mjs industry hazards` controlla che ogni pericolo abbia una misura, ogni misura un test che esiste, e ogni
rischio che resta una persona che lo ha accettato. Con un pacchetto per le macchine segnala anche un livello di
sicurezza o un tempo di arresto che nessuno ha deciso, nei file dei pericoli, nei requisiti, nel README e in `docs/`. `emberdoor.mjs industry lifecycle` fa lo stesso dal requisito al test
e al rilascio.

## Le tre regole che porta

- [physical-actuation](/it/reference/gates/physical-actuation/): chiede conferma ogni volta per i programmi in
  elenco che possono raggiungere una macchina. Un programma che non è in elenco, o avviato da uno script, passa senza
  domanda: aggiungi i tuoi in `industry.actuationCommands`.
- [protected-data-path](/it/reference/gates/protected-data-path/): le cartelle che dichiari come dati personali reali non
  vengono lette nella conversazione da una lettura, una ricerca o un comando di shell che conosce. Un programma che apre
  il file da solo non si vede.
- [open-decision](/it/reference/gates/open-decision/): chiede conferma per i comandi di rilascio in elenco finché
  è aperta una domanda che trattiene il rilascio. Un rilascio fatto da una pagina web o da una pipeline non si vede.

Stanno in `emberdoor-core`, quindi spegnere questo plugin non ne toglie nessuna.

## Che cosa non fa

Non prepara pratiche per un'autorità, non dà consigli clinici o legali e non scrive nessuno dei documenti che un percorso
lascia a una persona. [Quali settori non hanno un pacchetto](/it/start/limits/#settori-senza-pacchetto) è scritto nella pagina dei
limiti.
