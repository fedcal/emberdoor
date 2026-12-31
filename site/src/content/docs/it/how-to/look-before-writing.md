---
title: Guardare prima di scrivere codice nuovo
description: Trova che cosa fa già il lavoro nel tuo repository, trova le copie con i nomi cambiati e decidi se condividerle.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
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

## Decidi

Condividi le copie solo se è vero tutto questo:

1. Cambiano per lo stesso motivo.
2. Sono usate in tre punti, oppure sono una sola decisione che non deve mai differire, come una regola fiscale.
3. La parte condivisa ha un nome nelle parole del tuo dominio.

Altrimenti lasciale separate e scrivi che cosa ti farebbe cambiare idea. La skill consiglia e non blocca.

## Che cosa non fa

- Confronta parole e forme. Due funzioni che fanno la stessa cosa in modi diversi si trovano solo se lo
  dicono i loro nomi o i loro commenti.
- Non è stato misurato quante volte trova ciò che serve in progetti reali.
