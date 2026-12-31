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

È provato soltanto su file generati. Non è ancora stato provato su file salvati da Microsoft Word, Excel
o PowerPoint.

Prerequisiti: il plugin `emberdoor-core` e Node.js 22 o successivo.

## Eseguilo

```bash
emberdoor document check offerta.docx
```

| Uscita | Significato |
|---|---|
| `0` | Nelle classi controllate non è stato trovato nulla, nelle parti che il comando legge (vedi sotto). L'esito è **review** (da rivedere): il file va comunque letto |
| `1` | È stato trovato qualcosa. Ogni riga indica la classe, la parte del file e la posizione. Resta `1` anche se un file incorporato non è stato controllato, e la riga dell'esito dice entrambe le cose |
| `2` | Il file, o un file incorporato in esso, non è stato controllato. Non significa che il file sia pulito |

L'uscita `2` copre: un PDF, i vecchi formati `.doc`, `.xls` e `.ppt`, il formato `.xlsb`, un file protetto
da password; un archivio troncato o danneggiato; byte nell'archivio che il suo indice non giustifica, compreso
un commento dell'archivio; una parte di un tipo che il comando non conosce; un documento che importa un altro
file nel testo; una parte richiamata e mancante; una parte che non è XML ben formato o che dichiara una
codifica diversa da quella reale; un metodo di compressione che il lettore non conosce; un file oltre i limiti
(16 MiB per una parte XML, un milione di elementi XML in tutto); un elenco di segnaposto vuoto o illeggibile;
e un'esecuzione interrotta dopo 60 secondi.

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

`--allow` accetta un altro nome, `embedded-files`: vedi la sezione seguente.

## Che cosa non guarda

- Testo bianco su bianco, testo dentro le immagini e tutto ciò che è coperto da un'altra forma.
- Dati dentro oggetti incorporati, per esempio la cartella di lavoro dietro un grafico. L'output indica
  ogni file incorporato come non controllato. Se nel resto non c'è nulla il controllo esce con `2`; se c'è
  qualcosa esce con `1` e dice entrambe le cose.
  Controlla da solo ogni file incorporato, poi accettali con `--allow embedded-files`.
- Metadati delle immagini, comprese le immagini in formato SVG.
- Disegni VML, il tipo più vecchio di forma, e i dati che altri programmi conservano come XML personalizzato.
- Le copie dei valori conservate da grafici e tabelle pivot.
- In Word, il testo nascosto da uno stile di tabella, o il testo nascosto dove uno stile di carattere toglie di
  nuovo l'attributo.
- I commenti XML dentro le parti, e i commenti e i campi aggiuntivi che l'archivio ZIP conserva per ogni voce.

Un modello 3D inserito in un documento è una parte che il comando non conosce, quindi il controllo esce con `2`.

I file esportati da Fogli e Presentazioni Google contengono una parte binaria, `xl/metadata` o
`ppt/metadata`. Non viene aperta: l'output la indica come non guardata, e il codice di uscita dipende dal resto
del file.

Un collegamento simbolico al file viene seguito: si controlla il file a cui punta.

## Regola un'esecuzione

- `--allow tracked-changes` lascia una classe nell'output senza far fallire l'esecuzione, per esempio per la
  revisione di un contratto. Più classi vanno separate da virgole.
- `--allow-name "La tua azienda"` accetta un nome come autore o azienda. Ripetilo per altri nomi.
- `--placeholder "[cliente]"` aggiunge un segnaposto. `--placeholders elenco.txt` sostituisce l'intero
  elenco, uno per riga, in UTF-8 o UTF-16. L'elenco è `TODO`, `TBD`, `FIXME`, `XXX` (o più), `Lorem ipsum`, `[insert`, `<insert` e `{{`.
- `--show` stampa nomi, indirizzi e testi. Senza, sono sostituiti dalla loro lunghezza, così l'output può
  finire in un log.
- `--record` conserva l'esito come file `check-result.v1` in `.emberdoor/blackboard/checks/`. Registra gli
  argomenti dell'esecuzione, comprese classi e nomi ammessi, e mai il testo trovato.
