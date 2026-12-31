---
title: Controlla le lingue di un'app
description: Trova le chiavi che mancano a una traduzione, i segnaposto che ha cambiato e le forme plurali di cui la sua lingua ha bisogno, nei file JSON e ARB.
sidebar:
  order: 30
last_reviewed: "2026-12-31"
---

Usa questa pagina prima di pubblicare un'app o un sito in più lingue. Il comando confronta ogni lingua con quella in cui
scrivi. Non modifica nulla, non usa né la rete né un modello, e stampa le chiavi, mai il testo.

Prerequisiti: il plugin `emberdoor-core` e Node.js 22 o successivo.

## Eseguilo

```bash
emberdoor locales check src/locales --source en
```

| Uscita | Significato |
|---|---|
| `0` | Ogni lingua corrisponde a quella di partenza in ciò che è elencato sotto |
| `1` | Ci sono differenze. Ogni riga indica il file e la chiave |
| `2` | Qualcosa non si è potuto misurare: un file che non si legge o in un formato che il comando non legge, una lingua che non c'è, oppure nulla da confrontare. Le differenze trovate altrove vengono stampate lo stesso |

Riconosce le lingue dal nome: `en.json` e `it.json`, `app_en.arb` e `app_it.arb`, oppure una cartella per lingua, come in
`en/common.json`. `--target it,fr` controlla solo quelle, e lo dice se ne manca una. I file che non sembrano di una
lingua vengono elencati come lasciati fuori.

## Che cosa cerca

| Differenza | Esempio |
|---|---|
| Una chiave che manca alla lingua, o un intero file | `it.json: cart.empty is missing` |
| Una chiave che c'è solo nella traduzione | `it.json: old.title is not in the source` |
| Un segnaposto perso o rinominato: `{name}`, `{{name}}`, `%s`, `%(name)s` | `it.json: files does not have the placeholder {count}` |
| Una forma plurale di cui la lingua ha bisogno, scritta come `item_few` o dentro un messaggio ICU | `pl.json: item_many is missing` |
| Un testo che non è nella forma Unicode scelta | `it.json: city is not in NFC` |

Le forme plurali sono quelle dei dati CLDR contenuti nel tuo Node.js, di cui viene stampata la versione.

La stessa lettera si può memorizzare in due modi che sembrano uguali e nel confronto non lo sono. Emberdoor non ha una
forma preferita, quindi il controllo si fa solo se ne scegli una: `--form NFC`, `NFD`, `NFKC` o `NFKD`.

Una cartella di pagine, per esempio Markdown, viene confrontata solo per nome dei file.

## Che cosa non fa

- **Non giudica una traduzione.** Una chiave presente conta, anche se il suo testo è vuoto, sbagliato o ancora quello di
  partenza.
- **Legge JSON e ARB.** PO, YAML, XLIFF e gli altri formati vengono nominati e danno uscita `2`.
- **Non guarda nel codice** se c'è del testo mai trasformato in una chiave.

`--record` conserva il risultato come `check-result.v1`, per un rapporto o un gate.
