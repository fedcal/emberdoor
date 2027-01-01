---
title: Scegliere e controllare una palette
description: Da un colore del brand a una palette misurata, con più opzioni, e il controllo che gli avvisi restino distinti per chi vede i colori in modo diverso.
sidebar:
  order: 3
last_reviewed: "2026-12-31"
---

Usa questa pagina quando un prodotto ha il colore del brand o del logo e gli manca il resto: superfici,
testo, pulsanti e i colori di ogni avviso, in tema chiaro, scuro e ad alto contrasto. La seconda metà
serve quando la palette esiste già e vuoi sapere se funziona.

Prerequisiti: il plugin `emberdoor-dev` e Node.js 22 o successivo. Non si installa nulla e nulla viene
inviato in rete.

## Creare una palette

```text title="Prompt di Claude Code"
/emberdoor-dev:design-palette --seed '#ffe600'
```

La skill esegue uno script e mostra fino a tre opzioni. Questa è una parte dell'output reale per un brand giallo:

```text
separated
  fills [light]: success #006f61  warning #bf8000  error #be270c  information #3993e6  neutral #908f87
  closest states: error and neutral, 0.089 (protan vision, hc theme; the limit is 0.08)
  NOTE  the brand action colour is close to "warning" (0.064): a main button will look like that state, …

  ADAPTED  [light] --color-action-primary: #ffe600 reaches 1.18:1 against the surfaces, needs 3:1;
           nearest step that passes #a09000 (distance 0.275)
```

Leggilo in quest'ordine:

1. **`ADAPTED`**: il tuo giallo resta nella palette come `--brand-seed`, senza modifiche. Non può fare da
   pulsante su fondo bianco, quindi il pulsante usa un altro token, e la riga dice quanto è lontano dal tuo.
2. **`NOTE`**: un pulsante giallo sembra un avviso di attenzione. La palette non può risolverlo. Dai
   un'etichetta al pulsante e riserva quel colore ai messaggi.
3. **closest states**: i due avvisi più facili da confondere, e per chi.

| Opzione | Quando sceglierla |
|---|---|
| `conventional` | i colori devono essere riconosciuti subito; va bene per la maggior parte dei prodotti |
| `harmonised` | la pagina è guidata dal brand e mostra pochi avvisi |
| `separated` | gli avvisi si leggono a colpo d'occhio, uno accanto all'altro, come in una dashboard |

Finché non scegli non viene scritto nulla. Poi la skill scrive tre file:

| File | A cosa serve |
|---|---|
| `palette.css` | proprietà CSS per ogni tema, con le preferenze di sistema per il tema scuro e per più contrasto |
| `palette.tokens.json` | gli stessi valori per app mobili, strumenti di design o una build, nel formato del Design Tokens Community Group, che non è uno standard W3C |
| `tokens.manifest.json` | ciò che leggono i due controlli |

Un colore di stato è già deciso? Passalo e gli altri vengono disposti attorno a esso: `--state error=#b3261e`.

## Controllare una palette che esiste già

Il controllo funziona su qualsiasi palette. Un prodotto senza CSS elenca i suoi valori nel manifest:

```json title="tokens.manifest.json"
{
  "tokens": { "light": { "page": "#ffffff", "ink": "#1b1b1f", "ok": "#3f8f3c", "error": "#c14b42" } },
  "pairs": [{ "foreground": "ink", "background": "page" }],
  "states": {
    "success": { "solid": "ok", "cue": { "icon": "check", "label": "Saved" } },
    "error": { "solid": "error" }
  }
}
```

Chiedi a Claude di controllarla con `/emberdoor-dev:design-palette --check`, oppure esegui `check-palette.mjs`
dalla cartella `scripts` della skill con `--manifest tokens.manifest.json`. Le prime due righe per quel file:

```text
TOO CLOSE  [light] success and error, simulated deutan vision: 0.004 is below 0.08
COLOUR ALONE  error has no cue besides its colour  [WCAG 2.2 SC 1.4.1 Use of Color (A)]
```

Quel verde e quel rosso si distinguono bene per la maggior parte delle persone, e sono quasi lo stesso
colore per una persona con deuteranopia. Cambia la luminosità di uno dei due, e dai all'errore un'icona e
una parola.

| Codice di uscita | Significato |
|---|---|
| 0 | tutto è stato misurato e passa |
| 1 | almeno un problema |
| 2 | nessun problema, ma qualcosa non è stato misurabile; in CI trattalo come un fallimento |

## Trovare i colori che un prodotto usa già

Chiedi a Claude i colori presenti nel codice, oppure esegui `extract-colours.mjs` dalla cartella `scripts` della
skill su una cartella. Elenca ogni colore con i punti in cui compare e raggruppa quelli quasi uguali.

Esce con 0 solo quando ha letto per intero ogni file che può disegnare qualcosa. Vale per i fogli di stile, i
file JSON e di token, un tema scritto come soli dati, e HTML o SVG senza programmi al loro interno. In ogni altro
script, componente o template elenca i colori che trova, segnala il file come `NOT READ` ed esce con 2, perché un
programma può creare un colore in modi che nessun lettore copre. Anche ogni altro file sorgente viene segnalato,
qualunque cosa contenga. Su un'applicazione aspettati quindi 2, e guarda i file indicati.

Se alcune cartelle non contengono interfacce, per esempio un back end, indicale una volta sola nelle impostazioni
del progetto:

```json title=".emberdoor/config.json"
{ "architecture": { "foldersWithoutInterface": ["backend", "tools/import"] } }
```

Vengono lasciate fuori, e ogni esecuzione le elenca come escluse dal progetto, con il numero di file. I percorsi
partono dalla radice del progetto. I caratteri jolly e l'intero progetto vengono rifiutati.

## Mettere testo sul vetro

Per una superficie traslucida e sfocata usa `/emberdoor-dev:apply-visual-style glassmorphism`. Il suo controllo
misura il testo sopra lo sfondo più scuro e quello più chiaro che la superficie può incontrare, e stampa
l'opacità minima che passa. La ricetta diventa opaca dove la sfocatura non è supportata e per chi chiede
meno trasparenza, più contrasto o colori forzati. Safari non segnala la richiesta di meno
trasparenza, quindi offri anche un'impostazione nel prodotto.

Il budget di disegno della stessa skill copre anche le animazioni. In `budget.json` puoi limitare le animazioni e le
transizioni che richiedono layout o ridisegno, quante partono all'apertura della pagina e su quanta parte della
finestra, quelle senza fine e ciò che si muove ancora quando si chiede di ridurre il movimento. I limiti sono tuoi:
nessuno ha un valore predefinito. Un canvas, un riquadro di un altro sito e un movimento che uno script continua a produrre nella prima schermata vengono nominati come non letti, e l'esecuzione non passa. Un movimento prodotto da uno script che è lento, che finisce appena la pagina si è aperta, o che parte più tardi o dopo un clic, può sfuggire. Sotto la prima schermata si notano solo animazioni, riquadri, canvas e cambi rapidi dello stile proprio di un
elemento: un'immagine animata, o altro che uno script muove lì, può sfuggire.

## Limiti

- Il controllo sulla visione dei colori usa modelli alla massima gravità: Machado, Oliveira e Fernandes (2009)
  per le visioni protan e deutan, Brettel, Viénot e Mollon (1997) per la visione tritan. Non sostituisce una prova
  con le persone.
- Il limite di 0,08 è il valore predefinito di Emberdoor, scelto in base a misure. Nessuno standard ne fissa
  uno, e un progetto può cambiarlo nel manifest. Un valore sotto 0,08 richiede anche
  `loweredBy` (persona, data, motivo), altrimenti il controllo esce con 2.
- I controlli leggono i token, non la pagina. Guarda la pagina per verificare che l'icona ci sia davvero.
- Il costo della sfocatura su un dispositivo debole non è misurato.
- Emberdoor non disegna loghi. Da un logo in SVG ricava le versioni per fondo chiaro, fondo scuro e un solo colore.
- L'elenco dei colori non comprende quelli dentro le immagini, tranne gli SVG.
