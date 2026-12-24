---
title: Rispondere a ciò che ti aspetta
description: Vedi ogni domanda su cui gli agenti ti aspettano, registra la tua decisione, firma un documento così come lo hai letto e metti un avviso sui testi da far rivedere.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Gli agenti si fermano quando una scelta spetta a te. Questa pagina mostra come vedere che cosa ti aspetta,
come rispondere e come sapere più avanti che un documento è ancora quello che hai firmato.

Prerequisiti: `foundry-core` e un progetto in cui è stato eseguito `foundry init`.

## Vedere che cosa aspetta

```bash
foundry decisions
```

```text
d-3f9a1c20be  Which budget may we use?
    .foundry/blackboard/w1/risk-manager.json, from risk-manager
    foundry decide d-3f9a1c20be --choose "your answer" --by "Your Name"
```

L'elenco nasce da tre posti: i passaggi di consegne rivolti a `user` che sono bloccati o attendono una
risposta, le decisioni di architettura ancora proposte e i documenti presentati per la firma. Il codice di
uscita 0 significa che non ti aspetta nulla, 1 che qualcosa ti aspetta, 2 che un file non si è potuto leggere.

## Rispondere

Esegui il comando nel **tuo terminale**. Mostra la domanda e ti chiede di riscrivere l'id.

```bash
foundry decide d-3f9a1c20be --choose "dieci ore a settimana" --by "Ada Example"
```

- La shell che usa un agente non ha un terminale, quindi lì il comando rifiuta. È una protezione, non una
  serratura: vedi [Limiti](#limiti).
- La tua risposta è una riga in `.foundry/decisions.jsonl`. Un agente che prova a scrivere quel file viene
  fermato e la domanda arriva a te.
- "Approvato dall'utente" scritto in un resoconto non vale nulla. Vale solo quella riga.
- Quando rifiuti, di' perché con `--reason`. Aggiungi `--expires 2027-01-31` se la risposta deve tornare da
  te: dopo quel giorno la domanda aspetta di nuovo.
- Una nuova domanda nello stesso file è una voce nuova. La vecchia risposta non la copre.

## Firmare un documento

Metti il documento nel registro `sign-offs`, oppure chiedi a Claude Code di farlo:

```text title="Prompt di Claude Code"
/foundry-core:request-sign-off docs/terms.md
```

Leggi il documento, poi rispondi con `sign` o `refuse`. Per vedere a che punto è ogni documento:

```bash
foundry signoff check
```

| Stato stampato | Significato |
|---|---|
| `signed` | una persona con nome lo ha firmato e da allora non è cambiato di un carattere |
| `waits for a person` | nessuno ha risposto |
| `changed after a person answered` | va letto di nuovo |
| `refused` | rifiutato, con il motivo |
| `the signature has expired` | la data che avevi fissato è passata |

Il codice di uscita è 0 solo quando ogni documento è firmato così com'è ora. Chi ha preparato un documento
non può firmarlo.

## Documenti che deve leggere un professionista

Alcuni lavori spettano a una professione: un giudizio di revisione, un parere legale, una dichiarazione dei
redditi. Foundry prepara questo lavoro e non lo compie mai. `foundry notice list` elenca gli atti, a chi
spettano e l'avviso che ciascuno porta.

```bash
foundry notice stamp docs/terms.md --acts legal-advice   # aggiunge l'avviso, una volta sola
foundry notice check docs/terms.md --acts legal-advice   # 1 se manca l'avviso o una frase rivendica l'atto
```

```text
docs/terms.md:12  legal-advice  "this clause is enforceable": only a lawyer admitted where the question arises can say this
```

## Limiti

- Il controllo cerca le frasi elencate, che sono in inglese. Non trovarne nessuna non rende un testo
  affidabile, e l'avviso non sostituisce la persona che lo deve leggere.
- Una firma dice che una persona con quel nome ha risposto. Foundry non verifica chi ha scritto il nome.
- La protezione ferma un agente che lavora in buona fede. Un programma che gira con il tuo account e vuole
  imitarti può farlo, e nessun file sul tuo computer può impedirlo.
- Gli atti sono l'elenco prudente di Foundry. Solo le righe che nominano un paese riportano che cosa dice un'autorità.
