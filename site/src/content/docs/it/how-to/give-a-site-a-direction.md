---
title: Dare una direzione a un sito prima del codice
description: Cinque risposte che dicono che cosa rende tuo un sito, caratteri che puoi usare e segnali datati dell'aspetto generato, solo come consiglio.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina quando vuoi far costruire un sito o una pagina e non sei un designer. Rispondi a poche
domande semplici, scegli tra due direzioni che riesci a immaginare e dici sì prima che si scriva il codice. Il
percorso intero, da qui alla pagina controllata, è in
[Da "voglio un sito" alla pagina controllata](/it/tutorials/from-idea-to-checked-page/).

Prerequisiti: il plugin `emberdoor-dev` e Node.js 22 o successivo. Non si installa nulla e nulla viene
inviato in rete.

## Stabilire la direzione

```text title="Prompt di Claude Code"
/emberdoor-dev:design-direction "un sito per un forno che prende ordini per telefono"
```

Emberdoor compila un breve file con quello che hai già detto e chiede, in un solo messaggio, soltanto quello
che manca:

| Risposta | La domanda che c'è dietro |
|---|---|
| A chi serve | Chi apre questa pagina, e che cosa stava facendo un minuto prima? |
| L'unica azione | Se un visitatore fa una cosa sola, quale deve essere? |
| Che cosa è solo di questa attività | Che cosa è vero qui e non potrebbe dirlo l'attività accanto? |
| Che cosa non deve sembrare | Con quale sito o tipo di posto nessuno dovrebbe confonderti? |
| L'elemento da ricordare | Quale cosa sola dovrebbe raccontare a un amico chi ha chiuso la pagina? |

Uno script legge il file. Questo è il suo output reale per la prima bozza di un forno inventato, scritta in
inglese. Se scrivi il file in italiano, le domande sono in italiano:

```text
MORE THAN ONE  The one action: 2 are listed. Keep the first that matters and drop the rest. ask: If a visitor does only one thing here, what should it be?
GENERIC  What is specific to this business: "Quality products and a modern, professional service." would fit any business. ask: What is true here that the place down the road could not say?
EMPTY  The one memorable element. ask: What one thing should people describe to a friend after they close the page?
NOT APPROVED  no person, past date and words after "Approved by:"; write no code for this page yet
```

Se non hai un'idea precisa, ricevi due direzioni tra cui scegliere, ognuna raccontata come la prima schermata
del sito: il titolo, il pulsante, l'immagine, l'elemento da ricordare. Il tuo sì viene scritto nel file con il
tuo nome, la data e le tue parole.

## Cambiare una pagina che hai già

Chiedi `--refine` e indica la pagina. Emberdoor dice prima di tutto quanto deve cambiare:

- **lasciarla com'è**: la pagina è chiara e nessun controllo trova un difetto. Non si cambia nulla;
- **rifinirla**: si correggono alcuni dettagli, mentre la tua identità e le tue parole restano. Uno script
  confronta il testo prima e dopo;
- **ridisegnarla**: solo quando la pagina non dice a chi serve, o quando lo chiedi tu.

## Impostare il testo e i caratteri

```text title="Prompt di Claude Code"
/emberdoor-dev:design-typography --check src/styles
```

I caratteri già presenti sui dispositivi dei visitatori sono una buona prima scelta: sono veloci e non
richiedono una licenza. Se vuoi un carattere tuo, Emberdoor chiede dov'è la licenza prima di usarlo. Una parte
dell'output reale per un foglio di stile con cinque difetti:

```text
FAMILIES  3 text families (Georgia, Brand Serif, Verdana), at most 2: keep the one that carries the character and one for reading
LICENCE  "Brand Serif" is sent to visitors and has no licence row: add { "family", "licence", "source" } under "fonts" in type.manifest.json, read from the font's own licence
SCALE  sizes too close to look different, less than 1.1 times apart: 16px (body) and 17px (h2), 1.06 times. Use one size of each pair
LINE LENGTH  p: holds at least 120 characters a line, about 132; at most 80: give reading text a narrower max-width
HEADING SPACE  h2: 16px above and 24px below, with the paragraphs around it. A heading belongs to the text under it, so give it more space above
```

Nell'ordine: troppe famiglie di caratteri, un carattere senza licenza registrata, dimensioni troppo simili,
righe troppo lunghe, un titolo più vicino al testo che lo precede che al suo.

Lo script legge il CSS che arriva ai visitatori, qualunque strumento l'abbia prodotto. Un'app per telefono
elenca i suoi valori in un piccolo file.

## Leggere i segnali dell'aspetto generato

Dopo la costruzione, Emberdoor può elencare alcuni segnali comuni a molte pagine generate, come un gradiente
viola o le emoji al posto delle icone. Ogni segnale ha un motivo, le sue fonti e una domanda per te:

```text
LOOK  side-stripe: a coloured band along one edge of a box with round corners
      where: src/s.css .card
      why: It looks like a message or a selected item, and here it marks neither, so the emphasis is spent on nothing.
      ask: Does the band say something, such as "urgent" or "open today"? If not, take it away.
```

È un consiglio e non fa mai fallire una build. Ogni regola ha una data di scadenza, perché questi segnali
cambiano; dopo quel giorno non viene più applicata, e lo script lo dice. Se il segnale fa parte del tuo brand, scrivilo sotto
"Scelte volute" con il motivo, e la regola viene spenta.

## Codici di uscita

| Codice | Direzione e testo | Segnali dell'aspetto generato |
|---|---|---|
| 0 | tutto è stato misurato e va bene | i file sono stati letti, qualunque cosa sia stata trovata |
| 1 | almeno un problema | mai |
| 2 | qualcosa non si è potuto misurare; in CI trattalo come un errore | alcuni file non si sono potuti leggere, o sono stati saltati |

## Limiti

- Il controllo trova una risposta vuota, o fatta solo delle parole generiche che conosce. Non distingue una buona risposta da una debole, né una
  vera da una inventata.
- Registra un'approvazione. Non impedisce a nessuno di scrivere prima il codice e non sa chi ha digitato il
  nome.
- I limiti per il testo sono di Emberdoor, e un progetto può cambiarli. Nessuno standard li richiede. Solo la
  segnalazione sul testo che non cresce con lo zoom ne cita uno (WCAG 2.2 SC 1.4.4).
- Le parole generiche sono note in inglese e in italiano. Per un'altra lingua il progetto fornisce un elenco.
- Gli script leggono i file, non la pagina nel browser. Guarda la pagina anche su un telefono.
