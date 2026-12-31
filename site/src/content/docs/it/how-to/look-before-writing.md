---
title: Guardare prima di scrivere codice nuovo
description: Trova che cosa fa già il lavoro nel tuo repository, trova le copie con i nomi cambiati e fai refactor invece di copiare.
sidebar:
  order: 4
last_reviewed: "2026-12-31"
---

Usa questa pagina prima di scrivere una funzione di supporto, un componente o un design token, e quando la
stessa logica sembra esistere due volte.

Prerequisiti: il plugin `emberdoor-dev` e Node.js 22 o successivo. Non viene installato nulla e nulla passa
dalla rete.

## Chiedi che cosa esiste

```text title="Prompt di Claude Code"
/emberdoor-dev:find-existing-code format a date for display
```

Scrivi le parole nella lingua del codice, di solito l'inglese. La skill cerca nel repository e apre i
candidati migliori. La ricerca stampa questo:

```text
2 possible matches for: format, date
  src/ui/labels.js:2  prettyDay(value)
      its name appears 3 more times, in 1 files; "pretty" in its name (for "format"); "day" in its name (for "date")
  src/orders.js:2  row(o)
      its name appears 0 more times, in 0 files; "pretty" in its body (for "format"); "day" in its body (for "date")
Reuse before writing: call it, extend it, or extract the part that both need, in the same task when it is in its scope.
Read 3 files (3 .js).
Looked at 3 functions, types, named values and design tokens.
```

Un candidato è un punto da leggere, non una prova. Due o tre parole funzionano meglio di una frase.

La ricerca legge JavaScript, TypeScript, Python, Go, Java, Kotlin, C#, Rust, PHP, CSS e SCSS. Quando non
ha potuto leggere tutto esce con 2 e dice dove guardare a mano:

- `NOT SEARCHED` indica i file che nessuno ha letto: un altro linguaggio, un file oltre 1 MB, uno che non si
  può aprire, un altro repository dentro questo. Con `--exclude` li lasci fuori di proposito.
- `NOT READ` indica le righe in cui le tue parole compaiono in codice di forma che la ricerca non riconosce.

`Left out` conta ciò che è stato saltato di proposito. Ci sono anche i file JSON e le pagine MDX senza codice: se
il tuo progetto tiene i design token in JSON, apri tu quei file.

## Trova le copie

```text title="Prompt di Claude Code"
/emberdoor-dev:find-existing-code --copies
```

Riporta i tratti di almeno 80 token, circa otto righe, che sono uguali, anche quando nomi o valori sono
stati cambiati. I file generati, quelli di terze parti e i dati di prova sono esclusi e contati. I fogli
di stile coincidono solo quando le regole sono identiche.

## Fai refactor, o spiega perché no

Dalla seconda copia in poi, la skill propone un refactor. Indica il punto e uno di tre modi:

- **Chiamare** ciò che esiste.
- **Estenderlo**, se la modifica va bene a tutti quelli che lo usano.
- **Estrarre** la parte uguale e chiamarla da entrambi i punti. Dalle un nome nelle parole del tuo dominio.

Che cosa succede dipende da dove si trova la copia:

| La copia | Che cosa succede |
|---|---|
| nel codice che stai scrivendo, o in codice che la tua attività tocca | si fa il refactor in quella attività |
| altrove, o troppo grande per l'attività | si annota come lavoro successivo, con i punti in cui si trova. Non viene riscritta senza che tu lo chieda |

Non viene bloccato nulla.

C'è una sola eccezione. Due pezzi che si somigliano ma cambiano per motivi diversi non sono un duplicato. Un esempio è un
controllo dell'indirizzo deciso dal corriere e uno deciso dall'ufficio delle imposte. Restano separati e il motivo si scrive.

## Lascia una nota e controllala

Metti le risposte nella tua pull request. Le parole prima dei due punti restano in inglese, perché il controllo le cerca:

```text title="note.md"
Looked for: format date; round a total
Found: src/ui/labels.js:2 prettyDay, not used: always Italian, this page follows the reader's language
Found: src/orders.js:9 roundTotal, refactored: both now call roundMoney in src/money.js
Found: src/old/table.js:4 sortRows, not used: outside this task; follow-up: issue #412
```

Chiedi a Claude Code di controllarla con `check-reuse-note.mjs`. Il controllo confronta la nota con la tua modifica. Segnala un
candidato che la nota non nomina, una risposta senza motivo e un refactor rimandato senza dire dove è annotato.

Da solo non ferma nulla. Per fermare un merge, eseguilo nella tua CI: quando trova qualcosa esce con 1.

## Che cosa non fa

- Confronta parole e forme. Due funzioni che fanno la stessa cosa in modi diversi si trovano solo se lo
  dicono i loro nomi o i loro commenti.
- Non è stato misurato quante volte trova ciò che serve in progetti reali.
