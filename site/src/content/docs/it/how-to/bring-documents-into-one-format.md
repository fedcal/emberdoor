---
title: Porta i documenti esistenti a un solo formato
description: Elenca i documenti di un progetto, guarda che cosa cambierebbe una conversione, applicala e scrivi i nuovi documenti nello stesso formato.
sidebar:
  order: 6
last_reviewed: "2026-12-31"
---

Usa questa pagina quando un progetto ha documenti in più formati, o con nomi e cartelle senza una regola. Servono
Node.js 22 o successivo, il plugin `emberdoor-research` e un [inventario](/it/how-to/inventory-a-repository/). Non viene
installato nulla e non viene eseguito nulla del progetto. Nessun modello viene chiamato, se non lo attivi tu.

Lo script è nella skill `docs-site`. Chiedi a Claude Code di usare quella skill, oppure eseguilo tu dalla sua cartella.

## Prima guarda

```bash
emberdoor inventory build
node scripts/doc-normalise.mjs detect
node scripts/doc-normalise.mjs plan
```

`detect` elenca ogni documento, il suo formato e il perché. `plan` mostra ogni modifica riga per riga e non cambia alcun
documento. Un progetto tiene il proprio formato, se non ne imposti un altro.

## Di' che cosa vuoi

In `.emberdoor/config.json`; ogni chiave è facoltativa e, se manca, non cambia nulla di quel tipo:

```json
{ "research": { "documents": {
  "format": "markdown",
  "names": "kebab-case",
  "layout": { "docs/adr-*.md": "docs/adr" },
  "frontMatter": ["title", "owner"],
  "never": ["docs/legal/**"]
} } }
```

| Chiave | Che cosa fa |
|---|---|
| `format` | Il formato di arrivo: i documenti in reStructuredText, AsciiDoc, HTML, Org e MediaWiki diventano Markdown |
| `names` | Nomi dei file in `kebab-case` o `snake_case`. Le cartelle tengono il loro nome |
| `layout` | La cartella per i documenti che corrispondono a un modello di percorso. Decide il primo modello che corrisponde |
| `frontMatter` | Le chiavi che ogni documento ha. Quella che manca viene aggiunta |
| `never` | I documenti che nessuno tocca |

Una chiave aggiunta non ha valore, perché nessuno l'ha dato. L'unica eccezione è `title`, quando il documento ha un solo
titolo di primo livello, in parole semplici. Il piano nomina ogni chiave aggiunta.

## Applica

```bash
node scripts/doc-normalise.mjs apply
```

Scrive ciò che l'ultimo piano ha mostrato e non crea alcun commit. Si rifiuta quando un documento non è nel commit o è
cambiato dopo il piano. I link tra i documenti, e i percorsi in file come `mkdocs.yml`, `sidebars.js` o `package.json`,
cambiano nella stessa esecuzione. `.emberdoor/moved-documents.json` conserva il vecchio e il nuovo percorso di ogni
documento: usalo per i reindirizzamenti del tuo sito.

| Uscita | Significato |
|---|---|
| 0 | Fatto, oppure nulla da cambiare |
| 1 | Un documento non si può convertire, o avrebbe perso qualcosa. È indicato per nome |
| 2 | Manca l'inventario o il piano, due dichiarazioni sono in contrasto, o qualcosa lo impedisce |

## Perché un documento resta dov'è

- **Viene trovato per nome**, come `README.md`, `index.md` o `CONTRIBUTING.md`.
- **Qualcosa lo nomina ancora** dopo l'esecuzione: una frase, uno script, un indirizzo del sito. Il piano dice dove.
  Cambia quel punto ed esegui di nuovo.
- **Contiene un link o un import che funziona solo dalla sua cartella**, come `<img src="img/a.png">`.
- **Due documenti prenderebbero lo stesso nome.**
- **Cambiano solo le maiuscole del nome** e il tuo disco non distingue i due. Usa `git mv`.

## Quando un documento resta com'è

`plan` indica che cosa non ha potuto convertire, con la riga. Due impostazioni permettono un secondo tentativo. Sono
entrambe spente, e non viene mai installato nulla:

```json
{ "research": { "documents": { "format": "markdown", "converter": "pandoc", "modelPass": true } } }
```

- **`converter`** avvia [pandoc](https://pandoc.org/), se è già sul tuo computer. Lavora nella sua sandbox, quindi
  un'inclusione in un documento non legge altri file. Se pandoc manca, il comando termina con uscita 2 e lo dice.
- **`modelPass`** permette a un modello di convertire il documento. `plan` stampa prima quanti token servirebbero circa, e
  non invia nulla. `plan --model` invia i documenti tramite `claude`, con il tuo account e a tue spese. Il modello non ha
  strumenti e non vede altro del progetto. Un documento che sembra contenere un segreto non viene mai inviato.

Il piano segna questi file con `BY PANDOC` o `BY A MODEL`: leggili prima di applicare. Per entrambi decide lo stesso
controllo. Se una parola, un link o un blocco di codice manca, è cambiato o è nuovo, il risultato viene scartato e il
documento resta com'è.

## Documenti nuovi

Le skill che scrivono un documento lo mettono al suo posto con `doc-write.mjs`:

```bash
node scripts/doc-write.mjs draft.md --to docs/adr/0007-outbox
```

La bozza è in Markdown. Dove il progetto usa reStructuredText, il risultato è un file `.rst`. Prima di scriverlo, lo
script lo rilegge: ogni parola, link e blocco di codice deve esserci. Ciò che non si può scrivere senza perdite è
indicato con la sua riga, e non viene scritto nulla. Il grassetto o il corsivo intorno a del codice è scritto in più
parti, perché reStructuredText non può mettere l'uno dentro l'altro. Non c'è uno strumento che scriva AsciiDoc.

Sono rifiutati anche un elenco i cui numeri non crescono di uno alla volta e un a capo fatto con due spazi:
reStructuredText li leggerebbe come un solo paragrafo. La bozza deve essere in UTF-8. Un percorso indicato in
`protectedPaths` è rifiutato, perché serve il consenso di una persona. Questa regola viene da `emberdoor-core`, che
deve essere attivo.

## Limiti

- Sono rinominati o spostati solo i documenti che dopo l'esecuzione sono in Markdown.
- Il controllo confronta parole, segni, numeri, link, codice e celle delle tabelle, non il resto della punteggiatura. L'aspetto di una pagina lo devi guardare tu.
  L'allineamento delle colonne non si conserva in reStructuredText.
- Il reStructuredText convertito è stato letto dal convertitore di Emberdoor, non da Sphinx o docutils.
- pandoc e il passaggio con un modello sono stati provati con programmi sostitutivi, non con quelli veri.
- Una skill è un'istruzione per un modello. Non è stato misurato se un modello la segue.
