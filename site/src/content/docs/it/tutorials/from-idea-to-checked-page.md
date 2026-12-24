---
title: Da "voglio un sito" alla pagina controllata
description: Di' a che cosa serve il sito, approva una direzione, fatti fare la pagina e falla controllare su telefono, tablet e computer. Non serve sapere di design.
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

Vuoi un sito e non sei né un designer né un programmatore. Questa pagina ti porta da quella frase a una pagina
aperta a tre larghezze e senza prove inventate. L'esempio è un forno inventato.

Parli con Claude con parole tue. Lui esegue i controlli e ti dice che cosa hanno trovato. La tua parte è
piccola: rispondere a poche domande, scegliere, dire sì e guardare.

| Passo | Che cosa fai tu | Che cosa hai alla fine |
|---|---|---|
| 1. Direzione | rispondi, scegli, dici sì | cinque risposte in un file |
| 2. Colori e testo | scegli | colori e caratteri che puoi usare |
| 3. La pagina | aspetti | una pagina nel tuo browser |
| 4. Guardarla | guardi tre immagini | nessun guasto che il controllo sappia misurare |
| 5. Le prove | dici da dove viene ogni numero | nessun numero e nessuna recensione inventati |
| 6. Ultimo sguardo | rispondi a una o due domande, o a nessuna | una pagina che è tua |

Gli output qui sotto sono reali: gli script hanno letto i file del forno in fondo a questa pagina, il
2026-12-24. La conversazione con Claude non è stata registrata, quindi è descritta e non citata. I messaggi degli
script sono in inglese; sotto ognuno trovi che cosa vuol dire.

## Prima di iniziare

Servono Claude Code, Node.js 22 o successivo e, per il passo 4, Chrome, Chromium, Edge o Brave. Emberdoor non
installa browser. In Claude Code:

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
/plugin install emberdoor-dev@emberdoor
/plugin install emberdoor-growth@emberdoor
/plugin enable emberdoor-dev@emberdoor
/plugin enable emberdoor-growth@emberdoor
/reload-plugins
```

## 1. Di' a che cosa serve il sito

```text title="Prompt di Claude Code"
/emberdoor-dev:design-direction "un sito per il mio forno, la gente ordina per telefono"
```

Claude scrive quello che hai già detto e chiede, in un solo messaggio, soltanto quello che manca: chi apre la
pagina, l'unica cosa che deve fare, che cosa è vero solo di te, che cosa il sito non deve sembrare e che cosa deve
restare in mente. Se non hai un'immagine precisa, scegli tra due prime schermate raccontate a parole.

Poi di' sì, oppure di' che cosa cambiare. Il tuo sì finisce nel file con il tuo nome, la data e le tue parole. Il
controllo risponde:

```text
approved by Maria Rossi on 2026-12-20: "sì, quella con l'orologio"
five answers, none empty. Whether they are concrete, and the right ones, is for a person to say.
```

Vuol dire: approvata da una persona, con cinque risposte, nessuna vuota. Se siano concrete e giuste lo dice una
persona, non lo script. Prima di questo punto non si scrive nessuna pagina. Altro in
[Dare una direzione a un sito](/it/how-to/give-a-site-a-direction/).

## 2. Scegli i colori e il testo

Se hai un logo o un colore del tuo marchio, parti da lì:
[Scegliere e verificare una palette](/it/how-to/choose-a-palette/). Se non ne hai, chiedi due colori presi
dalla tua direzione, come la crosta o il furgone, e scegline uno. Poi il testo:

```text title="Prompt di Claude Code"
/emberdoor-dev:design-typography
```

I caratteri già presenti sui dispositivi dei visitatori sono una buona scelta e non richiedono una licenza. Se ne
preferisci un altro, ti verrà chiesto dov'è la sua licenza.

## 3. Fatti fare la pagina

```text title="Prompt di Claude Code"
Costruisci la pagina iniziale da docs/direction.md. Siamo aperti dal lunedì al sabato, dalle 7:00 alle 19:00. Il pane di segale costa 6 euro, quello bianco 3.
Non mettere fatti, numeri, recensioni o loghi che non ti ho dato.
```

Intanto Claude controlla il testo della pagina. Nel forno la prima versione non limitava la lunghezza delle
righe, e il controllo non l'ha data per buona:

```text
NOT MEASURED  line length: no rule for reading text sets a max-width (body holds at least 111 characters a line, about 129, but the text in it may be narrower). Set one, or name the selectors under "reading" in the manifest
```

Vuol dire: la lunghezza delle righe non si è potuta misurare, perché nessuno l'ha stabilita. È bastata una riga di
stile: `max-width: 62ch`.

## 4. Guardala su telefono, tablet e computer

```text title="Prompt di Claude Code"
/emberdoor-dev:check-rendered-page site/index.html --root site
```

Un browser che hai già apre la pagina a tre larghezze. Il listino del forno era più largo di un telefono:

```text
FINDING  sideways-scroll  [phone 390]  main > table: the page is 664 px wide in a 390 px window; this element reaches 664 px
```

Dopo la correzione:

```text
result: clean: no breakage measured. Measurements do not say how the page looks: open the pictures.
```

Vuol dire: nessun guasto misurato; che aspetto abbia la pagina lo dicono le immagini. **Apri tu le tre immagini,**
tenendo accanto le tue cinque risposte: ci sono tutte nella pagina? Un agente tende ad approvare la pagina che ha costruito. Poi apri la pagina sul tuo telefono: un browser a una
larghezza fissa non è un telefono vero.

## 5. Di' da dove viene ogni numero

```text title="Prompt di Claude Code"
/emberdoor-growth:check-claim-sources site
```

La prima versione della pagina diceva "Oltre 2.000 clienti soddisfatti". Nessuno li aveva contati:

```text
FINDING  no source  site/index.html:22:8 <p>  a count of people or things: "2.000 clienti"
```

Se il numero è vero, di' da dove viene e finisce in un file. Se non lo è, si toglie. Dove manca ancora una frase
vera, la pagina tiene un posto vuoto e visibile, e il controllo te lo ricorda:

```text
EMPTY SLOT  site/index.html:22:5  for the owner: "[vuoto: la frase di un cliente]"
```

Un posto vuoto non fa fallire il controllo. **Riempilo o toglilo prima di pubblicare.** Altro in
[Controllare una pagina prima di pubblicarla](/it/how-to/check-a-page/).

## 6. Dai un ultimo sguardo

Chiedi a `/emberdoor-dev:design-direction` i segnali di un aspetto generico. Alcune soluzioni compaiono su molte pagine
generate, come una fascia colorata accanto a un riquadro. L'elenco è un consiglio: ogni segnale porta una
domanda e nulla fallisce. Il forno ha quella fascia per scelta, e la sua direzione dice perché:

```text
OFF  side-stripe: la fascia rossa è sui nostri furgoni dal 1998
```

## Che cosa puoi dire adesso, e che cosa no

La pagina ha una direzione che hai approvato, un testo impostato con regole, nessun guasto misurato a tre
larghezze e nessun numero, citazione, logo o voto che il controllo abbia trovato senza fonte. **Non** vuol dire che:

- **la pagina è bella, o giusta per te.** Lo giudichi tu;
- **quello che dice è vero.** Il controllo cerca una fonte, non la legge;
- **tutti possono usarla.** Nessun passo ha misurato se il testo si distingue dallo sfondo. Per questo, per la tastiera
  e per il lettore di schermo chiedi `/emberdoor-dev:audit-accessibility`;
- **la sua versione scura funziona.** È stata aperta solo quella chiara;
- **è veloce, in regola con la legge o pubblicata.** Per la velocità c'è `/emberdoor-quality:perf-budget`, in un altro plugin. Per privacy
  e condizioni chiedi a un avvocato. La pubblicazione è un passo a parte.

## Se qualcosa ti ferma

| Che cosa vedi | Che cosa fare |
|---|---|
| Claude continua a fare domande | di' "decidi tu e fammi vedere". Propone una risposta e tu la correggi |
| "Emberdoor does not install a browser" | installa uno dei quattro browser, oppure guarda tu la pagina a tre larghezze |
| `NOT MEASURED` | non è un via libera. Chiedi che cosa manca |
| Hai già un sito | chiedi `/emberdoor-dev:design-direction --refine` e indica la pagina. Se c'è poco che non va, lo dice e si ferma |

## I file dell'esempio

<details>
<summary>La direzione, la pagina e il suo stile, come sono dopo tutte le correzioni</summary>

```markdown title="docs/direction.md"
# Direzione: Forno Rossi

Approvato da: Maria Rossi, 2026-12-20, "sì, quella con l'orologio"

## A chi serve

Chi abita nella valle, compra il pane prima del lavoro e guarda gli orari dal telefono.

## L'unica azione

Ordinare il pane per telefono prima delle sei di sera.

## Che cosa è solo di questa attività

La farina di tre poderi vicini e un forno acceso dal 1961.

## Che cosa non deve sembrare

Un'app di consegne, o un'enoteca con le pareti nere.

## L'elemento da ricordare

L'orologio del forno in alto, che dice quando escono i pani: 7:30 e 11:30.

## Scelte volute

- side-stripe: la fascia rossa è sui nostri furgoni dal 1998
```

```html title="site/index.html"
<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Forno Rossi, il pane della valle</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <p class="clock">I pani escono dal forno alle 7:30 e alle 11:30</p>
    <h1>Il pane con la farina di tre poderi vicini</h1>
    <p>Il forno è acceso dal 1961. Chiama prima delle sei di sera e il tuo pane ti aspetta alle sette.</p>
    <p><a class="button" href="tel:+390000000000">Chiama per ordinare</a></p>
    <p>Aperto dal lunedì al sabato, dalle 7:00 alle 19:00.</p>
    <h2>I nostri pani</h2>
    <table>
      <tr><td>Pane di segale, un chilo</td><td>6 euro</td></tr>
      <tr><td>Pane bianco, mezzo chilo</td><td>3 euro</td></tr>
    </table>
    <h2>Che cosa dicono i clienti</h2>
    <p data-proof-slot="empty">[vuoto: la frase di un cliente]</p>
  </main>
</body>
</html>
```

```css title="site/style.css"
:root { --font-text: Georgia, "Times New Roman", serif; }
body { font-family: var(--font-text); font-size: 1.0625rem; line-height: 1.55; margin: 0 auto; padding: 1.5rem; max-width: 60rem; color: #2b211c; background: #fffaf3; }
p { margin: 0 0 1em; max-width: 62ch; }
h1 { font-size: clamp(2rem, 1.5rem + 2.5vw, 3rem); line-height: 1.1; margin: 0 0 1rem; }
h2 { font-size: 1.625rem; line-height: 1.2; margin: 2.5rem 0 0.75rem; }
.clock { font-size: 1.625rem; padding: 1rem 1.25rem; border-left: 6px solid #b3261e; border-radius: 8px; background: #fff; }
.button { display: inline-block; padding: 0.75rem 1.25rem; color: #fff; background: #8c1d18; }
table { width: 100%; max-width: 40rem; }
td { padding: 0.5rem 0; }
```

</details>
