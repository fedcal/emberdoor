---
title: Guardare prima di scrivere codice nuovo
description: Trova che cosa fa già il lavoro nel tuo repository, trova le copie con i nomi cambiati e decidi se condividerle.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina prima di scrivere una funzione di supporto, un componente o un design token, e quando la
stessa logica sembra esistere due volte.

Prerequisiti: il plugin `foundry-dev` e Node.js 22 o successivo. Non viene installato nulla e nulla passa
dalla rete.

## Chiedi che cosa esiste

```text title="Prompt di Claude Code"
/foundry-dev:find-existing-code format a date for display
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
Looked at 3 functions, types and design tokens.
```

Un candidato è un punto da leggere, non una prova. Due o tre parole funzionano meglio di una frase.

Se una riga comincia con `NOT SEARCHED`, il repository contiene un linguaggio che la ricerca non sa
leggere e il comando esce con 2. In quel caso «non trovato» non vale per quei file. Legge JavaScript,
TypeScript, Python, Go, Java, Kotlin, C#, Rust, PHP e le proprietà personalizzate CSS.

## Trova le copie

```text title="Prompt di Claude Code"
/foundry-dev:find-existing-code --copies
```

Riporta i tratti di almeno 80 token, circa otto righe, che sono uguali, anche quando nomi o valori sono
stati cambiati. I file generati, quelli di terze parti e i dati di prova sono esclusi e contati. Il CSS non
viene confrontato.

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
