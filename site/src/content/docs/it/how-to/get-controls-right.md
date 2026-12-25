---
title: Curare menu a tendina, pulsanti ed etichette
description: Regole per i dettagli di un'interfaccia, un riferimento da cui partire e un controllo che trova etichette assenti, pulsanti vaghi e stati mancanti.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina quando scrivi un modulo, un menu a tendina, un pulsante o un messaggio, oppure quando
un'interfaccia funziona ma sembra ancora incompiuta.

Prerequisiti: il plugin `emberdoor-dev` e Node.js 22 o successivo. Non si installa nulla.

## Costruire con le regole

Chiedi ciò che ti serve. Claude usa la skill da solo quando il lavoro tocca questi elementi; puoi anche
chiamarla:

```text title="Prompt di Claude Code"
/emberdoor-dev:design-controls  Aggiungi il campo cliente al modulo della fattura. I clienti sono circa 400.
```

Le regole sono brevi e si può rispondere con un sì o un no. Eccone alcune:

| Dettaglio | Regola |
|---|---|
| Menu a tendina | Poche scelte si mostrano, non si nascondono. Un elenco breve e noto usa la select del browser. Uno lungo diventa un campo con suggerimenti. |
| Pulsante | Una sola azione principale per vista. Il testo è un verbo con il suo oggetto: "Salva la fattura", non "Invia". |
| Eliminazione | Se si può annullare, eseguila e offri il modo di tornare indietro. Se non si può, chiedi conferma e di' che cosa verrà eliminato. |
| Etichetta | Sempre visibile. Il placeholder non è un'etichetta. |
| Errore | Accanto al suo campo. Dice come rimediare e conserva ciò che è stato scritto. |
| Feedback | Ogni pressione riceve subito una risposta. Un messaggio dice di che tipo è con una parola e un'icona, non solo con un colore. |

Ogni regola riporta il motivo e la fonte, e dice se la fonte è uno standard, una linea guida o un giudizio
di Emberdoor.

## Partire dal riferimento

La cartella `templates` della skill contiene una pagina con un menu, un campo con suggerimenti, pulsanti,
campi e messaggi, in ogni stato, in tema chiaro e scuro. È HTML, CSS e JavaScript semplice, senza dipendenze.
Apri `index.html` in un browser e provala con la tastiera. Copia ciò che ti serve e metti i tuoi colori in
`tokens.css`.

## Controllare una pagina

Chiedi a Claude di controllare una pagina già costruita, oppure esegui `check-controls.mjs` dalla cartella
`scripts` della skill:

```bash
node check-controls.mjs dist/join/index.html --root dist
```

Una parte dell'output reale per un modulo fatto male:

```text
FINDING  placeholder-as-label  bad-form.html:9  input#email: the placeholder "Email address" is the only visible label, and it goes when a person types
FINDING  error-not-tied  bad-form.html:11  input#vat: aria-invalid is set and nothing says what is wrong (aria-describedby)
FINDING  vague-text  bad-form.html:13  button: "Submit" does not say what happens: a verb and its object do
```

| Codice di uscita | Significato |
|---|---|
| 0 | non è stato trovato nulla |
| 1 | almeno un problema |
| 2 | nessun problema, ma qualcosa non è stato controllato; in CI trattalo come un fallimento |

Se lo script non riconosce il tuo pulsante principale, indicalo: `--main '.mio-pulsante'`.

Alcune cose non si possono decidere dal sorgente, perché dipendono dalla disposizione o dal significato: due
pulsanti principali in parti separate di una pagina, o un'etichetta che gli stili nascondono solo a certe
larghezze. Sono segnalate come `NOT CHECKED`, con il motivo. Guarda la pagina, poi correggila, oppure
rispondi a quella sola riga con la regola, il file, l'elemento e il tuo motivo:

```bash
node check-controls.mjs dist/post.html --allow 'no-visible-label::dist/post.html::#comment=lo dice il pulsante'
```

Un problema trovato non si può escludere. Una risposta che non corrisponde a nessuna riga viene segnalata, così una
risposta vecchia non passa inosservata.

## Limiti

- Lo script legge la pagina. Non preme tasti e non ascolta uno screen reader: fallo a mano.
- Un menu che uno script disegna più tardi non viene visto, e nemmeno un elemento cliccabile senza ruolo.
- Senza il controllo di pagina di Emberdoor e un browser Chromium, le misure vengono dagli stili. Una misura che
  gli stili non stabiliscono è segnalata come `NOT CHECKED`.
- Negli stili sono riconosciuti i modi più comuni di nascondere un'etichetta, non tutti.
- Lo stesso verbo sugli elementi di un elenco conta come una sola azione. "OK" passa in una finestra di dialogo che
  chiede qualcosa senza punto interrogativo.
- Gli elenchi di parole vaghe coprono inglese, italiano, francese, tedesco, spagnolo e portoghese, e sono un
  giudizio di Emberdoor. Puoi aggiungere i tuoi con `--words`.
- Un risultato pulito non è una dichiarazione di accessibilità. Per quella usa
  `/emberdoor-dev:audit-accessibility`.
- Non c'è un riferimento per calendari, tabelle o caricamento di file.
