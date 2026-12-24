---
title: Controlla un documento prima di inviarlo
description: Trova commenti, revisioni, fogli nascosti, note del relatore, nomi e altro contenuto che un file Word, Excel o PowerPoint mostrerebbe al destinatario.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina prima che un file Word, Excel o PowerPoint lasci il tuo computer. Il comando legge il
file ed elenca ciò che il destinatario troverebbe e che forse non volevi inviare. Non modifica il file,
non avvia altri programmi e non apre connessioni.

È stato provato su file generati dai suoi stessi test e su un file Word scritto dal programma `textutil`
di macOS. Non è ancora stato provato su file salvati da Microsoft Word, Excel o PowerPoint.

Prerequisiti: il plugin `foundry-core` e Node.js 22 o successivo.

## Eseguilo

```bash
foundry document check offerta.docx
```

| Uscita | Significato |
|---|---|
| `0` | Nelle classi controllate non è stato trovato nulla. L'esito è **review** (da rivedere): il file va comunque letto |
| `1` | È stato trovato qualcosa. Ogni riga indica la classe, la parte del file e la posizione |
| `2` | Il file non è stato controllato. Non significa che il file sia pulito |

L'uscita `2` copre, tra l'altro: un PDF, i vecchi formati `.doc`, `.xls` e `.ppt`, un file protetto da
password, un archivio troncato o danneggiato, una parte oltre il limite (16 MiB per una parte letta come
XML) e un metodo di compressione che il lettore non conosce.

## Che cosa cerca

| Classe | Nome per `--allow` | Formati |
|---|---|---|
| Autore, ultimo autore delle modifiche, azienda, responsabile, nomi sui commenti | `author` | tutti |
| Proprietà personalizzate | `custom-properties` | tutti |
| Commenti | `comments` | tutti |
| Collegamenti a un file, o a un computer o a una rete privata | `local-links` | tutti |
| Macro | `macros` | tutti |
| Segnaposto rimasti, da un elenco | `placeholders` | tutti |
| Revisioni (modifiche tracciate) | `tracked-changes` | Word |
| Testo formattato come nascosto | `hidden-text` | Word |
| Fogli nascosti e "molto nascosti" | `hidden-sheets` | Excel |
| Righe e colonne nascoste | `hidden-rows-columns` | Excel |
| Note del relatore | `speaker-notes` | PowerPoint |
| Diapositive nascoste | `hidden-slides` | PowerPoint |

## Che cosa non guarda

Testo bianco su bianco, testo dentro le immagini, dati dentro oggetti incorporati (per esempio la cartella
di lavoro dietro un grafico), metadati delle immagini e tutto ciò che è coperto da un'altra forma. In Word
non viene rilevato nemmeno il testo nascosto da uno stile di tabella.

## Regola un'esecuzione

- `--allow tracked-changes` lascia una classe nell'output senza far fallire l'esecuzione, per esempio per la
  revisione di un contratto. Più classi vanno separate da virgole.
- `--allow-name "La tua azienda"` accetta un nome come autore o azienda. Ripetilo per altri nomi.
- `--placeholder "[cliente]"` aggiunge un segnaposto. `--placeholders elenco.txt` sostituisce l'intero
  elenco, uno per riga. L'elenco è `TODO`, `TBD`, `FIXME`, `XXXX`, `Lorem ipsum`, `[insert`, `<insert` e `{{`.
- `--show` stampa nomi, indirizzi e testi. Senza, sono sostituiti dalla loro lunghezza, così l'output può
  finire in un log.
- `--record` conserva l'esito come file `check-result.v1` in `.foundry/blackboard/checks/`. Registra gli
  argomenti dell'esecuzione, comprese classi e nomi ammessi, e mai il testo trovato.
