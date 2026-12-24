---
title: Controllare una pagina prima di pubblicarla
description: Trova l'impaginazione rotta a tre larghezze e verifica che numeri, citazioni, loghi e voti abbiano una fonte.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Usa questa pagina quando una pagina web sta per essere dichiarata finita. Vale per qualunque stack:
entrambi i controlli leggono una pagina compilata o un indirizzo, non un framework. I passi precedenti sono in
[Da "voglio un sito" alla pagina controllata](/it/tutorials/from-idea-to-checked-page/).

Prerequisiti: Node.js 22 o successivo. Il primo controllo richiede `emberdoor-dev` e un browser della
famiglia Chromium già presente sulla macchina (Chrome, Chromium, Edge o Brave); Emberdoor non ne installa.
Il secondo richiede `emberdoor-growth` e nessun browser.

## Guardare la pagina vera

```text title="Prompt di Claude Code"
/emberdoor-dev:check-rendered-page dist/index.html --root dist
```

Lo script apre la pagina a 390, 820 e 1440 pixel CSS, nomina ciò che è rotto e salva un'immagine per
larghezza. Questa è una parte dell'output reale sulla home page italiana di questo sito di
documentazione, compilato il 2026-12-24, a 820 pixel:

```text
FINDING  cut-text  [tablet 820]  div.header > ... > a.site-title.sl-flex > span: text "Emberdoor" is cut by ... (sideways, 44 px outside)
FINDING  cut-text  [tablet 820]  nav.site-nav.site-nav--bar > ul > li:nth-of-type(1) > a: text "Documentazione" is cut by the top of the window (above, 9 px outside)
```

`--root` indica la cartella di build e `--base /percorso/` il percorso sotto cui viene pubblicata, così
le risorse il cui indirizzo inizia con `/` vengono caricate. Senza `--root` il browser parte con la risoluzione dei nomi disattivata,
perché la cartella in cui si trova un file può contenere file privati: ciò che la pagina chiedeva
all'esterno è elencato come non misurato. Usa `--root` solo per una build di cui ti fidi, perché la pagina può
leggere quella cartella e raggiungere la rete.

| Uscita | Significato |
|---|---|
| 0 | nessun guasto misurato; non dice che la pagina ha un bell'aspetto |
| 1 | ci sono rilievi, ciascuno con il suo elemento |
| 2 | non misurata: manca il browser, oppure la pagina non si è caricata, è rimasta vuota, stava ancora caricando o ha portato il browser a un altro indirizzo |

Poi la skill apre le immagini e scrive che cosa vede, separatamente da ciò che è stato misurato.
Guardarle costa token. Un agente tende ad approvare una pagina che ha costruito lui: fai giudicare le
immagini a un altro agente o a una persona.

Le immagini mostrano tutto quello che mostra la pagina, e Claude le legge. Usa dati di prova se la pagina contiene
dati personali, e cancella la cartella indicata alla fine quando non ti serve più.

## Verificare che le prove abbiano una fonte

```text title="Prompt di Claude Code"
/emberdoor-growth:check-claim-sources dist --sources claims.json
```

Scrivi ogni affermazione della pagina insieme alla sua provenienza:

```json
{ "claims": [ { "claim": "10.000 clienti", "source": "esportazione CRM del 2026-12-01, evidence/clienti.csv" } ] }
```

Un numero usato come prova, una citazione di un cliente, un logo di un cliente o un voto senza riga
corrispondente è un rilievo, con il suo `percorso:riga:colonna`. Riporta la citazione intera: la fonte di una recensione non
vale per quella accanto, né per una frase aggiunta. Dove non c'è ancora nulla da mostrare,
lascia uno spazio che lo dica, per esempio `[vuoto: la frase di un cliente]`: viene elencato per il
proprietario e non è un errore.

Il controllo legge l'italiano e l'inglese. **Un programma non può sapere se un'affermazione è vera**, né
se la fonte la dice davvero: la fonte la legge una persona.

## Che cosa nessuno dei due fa

La conformità WCAG è compito di `audit-accessibility`, la velocità di `perf-budget`, e capire se le
persone riescono a fare ciò che devono è compito di `ux-review`. Frame, shadow root dei web component, la
versione scura di una pagina e tutto ciò che sta dietro un clic o un accesso non vengono misurati. Alcune forme di
prova sfuggono, per esempio "9 clienti su 10".
