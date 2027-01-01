---
title: Rispondere a ciò che ti aspetta
description: Vedi ogni domanda su cui gli agenti ti aspettano, rispondi, firma un documento così come lo hai letto e metti un avviso sui testi da far rivedere.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Gli agenti si fermano quando una scelta spetta a te. Questa pagina mostra come vedere che cosa ti aspetta,
come rispondere e come sapere più avanti che un documento è ancora quello che hai firmato.

Prerequisiti: `emberdoor-core` e un progetto in cui è stato eseguito `emberdoor init`.

## Vedere che cosa aspetta

```bash
emberdoor decisions
```

```text
d-3f9a1c20be  Which budget may we use?
    .emberdoor/blackboard/w1/risk-manager.json, from risk-manager
    emberdoor decide d-3f9a1c20be --choose "your answer" --by "Your Name"
```

L'elenco nasce da tre posti: i passaggi di consegne rivolti a `user` che sono bloccati o attendono una
risposta, le decisioni di architettura ancora proposte e i documenti presentati per la firma. Il codice di
uscita 0 significa che non ti aspetta nulla, 1 che qualcosa ti aspetta. 2 significa che qualcosa non si è
potuto leggere, e lo nomina: un file rovinato, un collegamento, una cartella senza permessi o troppo annidata,
un file nominato da una domanda, firme tenute in un file che non si chiama `sign-offs`. Non viene mai presentato come "non ti aspetta nulla".

Per `decisions` e `notice`: quando c'è sia qualcosa in attesa sia qualcosa che non si è potuto leggere, il codice di uscita è 1, e ciò che non si è potuto leggere viene nominato.

## Rispondere

Esegui il comando nel **tuo terminale**, non in quello aperto da Claude Code. Mostra la domanda e tutto ciò che
registrerà, e ti chiede di riscrivere l'id.

```bash
emberdoor decide d-3f9a1c20be --choose "dieci ore a settimana" --by "Ada Example"
```

- Quando un agente esegue `emberdoor decide`, Emberdoor chiede prima a te e mostra la domanda e la risposta scelta.
  Rispondi di no. Il comando rifiuta anche una shell aperta da Claude Code. È una protezione, non una
  serratura: vedi [Limiti](#limiti).
- In `--by` vengono rifiutati il nome di un agente installato qui e quello di un modello molto noto. Emberdoor non può
  conoscere tutti questi nomi.
- La tua risposta è una riga in `.emberdoor/decisions.jsonl`. Quando un agente modifica quel file con lo strumento
  Write o Edit, viene chiesta conferma a te. Un comando di shell che lo scrive viene negato. Uno script che lo
  scrive dal proprio codice non viene visto.
- "Approvato dall'utente" scritto in un resoconto non vale nulla. Vale solo quella riga.
- Quando rifiuti, di' perché con `--reason`. Aggiungi `--expires 2027-01-31` se la risposta deve tornare da
  te: dopo quel giorno la domanda aspetta di nuovo.
- La tua risposta vale per la domanda e per i file che il passaggio di consegne elenca in `artifacts`, ciascuno con lo
  SHA-256 mostrato dal comando. Se uno cambia, la domanda aspetta di nuovo. Ogni altro file di cui parla il testo non è
  coperto, e non lo è nessun file di una decisione proposta: il comando lo dice. Per quelli, chiedi una firma.

## Firmare un documento

Metti il documento nel registro `sign-offs`, oppure chiedi a Claude Code di farlo:

```text title="Prompt di Claude Code"
/emberdoor-core:request-sign-off docs/terms.md
```

Leggi il documento, poi rispondi con `sign` o `refuse`. Per vedere a che punto è ogni documento:

```bash
emberdoor signoff check
```

| Stato stampato | Significato |
|---|---|
| `signed` | una persona, indicata per nome, lo ha firmato, e il file, la domanda, l'autore e il lettore previsto sono gli stessi di allora |
| `waits for a person` | nessuno ha risposto |
| `changed after a person answered` | va letto di nuovo |
| `refused` | rifiutato, con il motivo |
| `the signature has expired` | la data che avevi fissato è passata |

La riga in `decisions.jsonl` conserva l'impronta SHA-256 del file che hai letto, la stessa che stampa
`shasum -a 256 docs/terms.md`. Il codice di uscita è 0 solo quando ogni documento è firmato così com'è ora. Chi ha preparato un documento
non può firmarlo.

## Documenti che deve leggere un professionista

Alcuni lavori spettano a una professione: un giudizio di revisione, un parere legale, una dichiarazione dei
redditi. Emberdoor prepara questo lavoro e non lo compie mai. `emberdoor notice list` elenca gli atti, a chi
spettano e l'avviso che ciascuno porta. Un avviso dentro un commento, dove nessun lettore lo vede, conta come
mancante.

```bash
emberdoor notice stamp docs/terms.md --acts legal-advice   # aggiunge l'avviso, una volta sola
emberdoor notice check docs/terms.md --acts legal-advice   # 1 se manca l'avviso o una frase rivendica l'atto
```

```text
docs/terms.md:12  legal-advice  "this clause is enforceable": only a lawyer admitted where the question arises can say this
```

## Limiti

- Il controllo cerca le frasi elencate, che sono in inglese. Per le tasse trova anche i modi più comuni di dare un importo o una
  deduzione ("You owe 1200 EUR of VAT", "Tax due: 1200 EUR", "You can deduct the car"), e non segnala un giorno, una domanda o una
  frase dopo "whether" o "if". Non vede la cella di una tabella, altre formulazioni, né di chi è una citazione. Non trovarne nessuna non rende un testo
  affidabile, e l'avviso non sostituisce la persona che lo deve leggere.
- Una firma dice che una persona con quel nome ha risposto. Emberdoor non verifica chi ha scritto il nome, e a
  posteriori quel file non può mostrare se la riga l'ha scritta una persona o un programma.
- `decisions.jsonl` è tracciato da git, quindi una pull request può portare con sé una firma. Leggi le modifiche
  a quel file come leggeresti una firma.
- Chi compila il registro dichiara chi ha preparato un documento. Emberdoor non può accorgersi se quel nome è
  sbagliato.
- La protezione ferma un agente che lavora in buona fede. Un programma che gira con il tuo account e vuole
  imitarti può farlo, e nessun file sul tuo computer può impedirlo.
- L'elenco degli atti è una scelta prudente di Emberdoor. Solo le righe che nominano un paese riportano che cosa dice un'autorità.
