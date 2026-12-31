---
title: emberdoor-deals
description: "Prepara una vendita, un acquisto o una raccolta di fondi: l'indice della data room, con una risposta per ogni documento. In incubazione."
sidebar:
  order: 7.2
last_reviewed: "2026-12-31"
---

`emberdoor-deals` è **in incubazione** e spento di default. Prima che un acquirente o un investitore guardi i tuoi
documenti, trova che cosa manca, che cosa è cambiato e che cosa non dovrebbe esserci. Quando sei tu a comprare,
tiene le tue domande e le risposte.

Non dà mai una valutazione, un parere di congruità o un consiglio di investimento, e non negozia. Non invia
nulla: è una persona ad aprire la stanza.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-deals@emberdoor
/plugin enable emberdoor-deals@emberdoor
```
<!-- gen:enable:end -->

Con `emberdoor-business` attivo, le skill di questo plugin partono solo su un lavoro che una persona ha accettato: `/emberdoor-business:open-engagement`
scrive chi lo ha chiesto, perché e fino a quando. Senza, proseguono, e dicono in una riga che il lavoro non è legato a un incarico.

## Costruire l'indice

```text title="Prompt di Claude Code"
/emberdoor-deals:build-data-room sale
```

La skill parte da un elenco di 36 richieste in sei sezioni: numeri, tasse, società e contratti, tecnologia e
licenze, persone, protezione dei dati. Se l'altra parte ha mandato il suo elenco, usa quello. Ogni voce finisce
in uno di tre stati:

| Stato | Che cosa serve |
|---|---|
| `open` | nessuno ha ancora risposto |
| `in-room` | il file, chi può aprirlo e se mostra dati personali |
| `none-exists` | il nome della persona che ha cercato |

## Controllarlo

Prima scegli la cartella che gli altri apriranno, in `.emberdoor/config.json`:

```json
{ "deals": { "dataRoomFiles": ["data-room/**"] } }
```

Poi:

```bash
node <plugin>/scripts/index-data-room.mjs
emberdoor.mjs register check data-room
```

Il primo comando registra l'impronta di ogni documento. Da quel momento una modifica viene segnalata, e
l'impronta cambia solo quando una persona la accetta con `--accept <id della riga>`. Il secondo controlla tutto
l'indice. Questo è il suo output reale con una voce aperta e un file di troppo:

```text
.emberdoor/registers/data-room.json:18  financial-trial-balance  state  item-open: state "open". Better that you find this gap than the other side.
.emberdoor/registers/data-room.json  (whole register)  document  file-not-indexed: data-room/salaries.csv has no row. This file is where others can open it, and nobody indexed it.
data-room: 36 rows, 2 findings -> there is something to look at
```

Il risultato è **0** quando ogni voce ha una risposta, **1** quando c'è qualcosa da guardare, **2** quando non si è
potuto misurare, per esempio con un elenco vuoto o senza una cartella scelta.

Quando una esecuzione ha sia segnalazioni sia qualcosa che non ha potuto misurare, esce con 2 e le segnalazioni vengono comunque stampate.

## Esaminare una società da comprare

`/emberdoor-deals:run-diligence` scrive le domande prima che qualcuno legga, nelle stesse sei parti, e mette a confronto un
documento con un altro: i conti con la banca, l'elenco dei contratti con le fatture. Una risposta ha bisogno di un documento
e del punto in cui si trova. Un segnale di allarme ha bisogno anche di una persona e di un prossimo passo. Ciò che nessuno ti
ha dato è `not-provided`, mai a posto.

```bash
emberdoor.mjs register check diligence-items
```

## Controllare i conti di chiusura

`/emberdoor-deals:check-completion-statement` lega ogni riga del conto a una definizione del contratto. Il controllo trova la
riga che nessuna definizione ammette, quella senza un documento che la mostri e due valute nello stesso conto. Non fa la
somma: la fa la skill con un comando, e mostra i due totali.

```bash
emberdoor.mjs register check completion-definitions
emberdoor.mjs register check completion-lines
```

## Un valore per te

`/emberdoor-deals:indicative-valuation` dà un minimo e un massimo, mai una cifra sola. Ogni ipotesi ha una fonte con il giorno in
cui è stata letta, oppure il nome di chi l'ha scelta. Se il numero lo leggerà un acquirente, un giudice, una banca o il
fisco, la skill si ferma: quel lavoro è di un professionista.

```bash
emberdoor.mjs register check valuation-ranges
emberdoor.mjs register check valuation-assumptions
```

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|
| `transaction-coordinator` | `sonnet` | `medium` | 40 | tutti gli strumenti |  |

| Agente | Quando usarlo | Scrive |
|---|---|---|
| `transaction-coordinator` | Use to keep a data room index consistent before a sale, purchase or funding round: each requested item with its document and fingerprint or the person who says none exists. Do not use for valuation, negotiation, or to share files. | `handoff.v2` → `.emberdoor/blackboard/<wave>/transaction-coordinator.json` |
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `build-data-room` | `/emberdoor-deals:build-data-room [sale\|purchase\|funding]` | `/emberdoor-deals:build-data-room sale` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `build-data-room` | Use when someone says "we are selling", "a buyer wants to look at our documents", "prepare the data room" or "are we ready for due diligence". | project documents -> .emberdoor/registers/data-room.json |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `build-data-room` | `sonnet` | `medium` | tu o Claude | tutti gli strumenti |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Limiti

- Un controllo pulito non dice che i documenti siano giusti, né che non verrà chiesto altro.
- Tiene l'indice. Non ospita la stanza, e `mayOpen` è una nota, non una serratura.
- Se un documento mostra dati personali è ciò che hai scritto tu, non qualcosa che rileva da solo.
- `diligence-analyst` e `valuation-modeler` seguono istruzioni. Nessuna misura dice ancora quanto spesso si lascino sfuggire
  qualcosa.
- Nulla ferma una cifra di valutazione in un documento che salta questi passi. `claims-lint.mjs` di `emberdoor-core`, quando lo
  lanci, trova le frasi inglesi tipiche di un parere.
