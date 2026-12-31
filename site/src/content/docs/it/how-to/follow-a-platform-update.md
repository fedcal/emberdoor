---
title: Segui un aggiornamento di una piattaforma
description: Scopri che cosa è cambiato in un framework o in uno strumento dalla versione che hai controllato, e dimostra che ogni modifica è stata vista.
sidebar:
  order: 21
last_reviewed: "2026-12-31"
---

Usa questa pagina quando il tuo progetto si basa su qualcosa che pubblica un elenco delle modifiche, come un framework, un
ambiente di esecuzione o uno strumento, ed è uscita una nuova versione. `emberdoor platform` confronta le versioni, registra ogni
modifica parola per parola e controlla che qualcuno abbia dato una classe a ciascuna. Servono Node.js 22 o successivo e un progetto
in cui è già stato eseguito `emberdoor init`.

Il comando non scarica nulla e non esegue nessun file del progetto. L'elenco delle modifiche lo salvi tu. Gli esempi
scrivono `emberdoor`; il comando completo è nel [riferimento della CLI](/it/reference/cli/). "Acme UI" è inventata.

## 1. Indica la piattaforma e dove sono le sue versioni

Salva l'elenco delle modifiche della piattaforma come file del progetto. Poi scrivi `.emberdoor/platforms.json`:

```json
{
  "platforms": [
    {
      "id": "acme-ui",
      "names": ["Acme UI"],
      "pinned": { "file": "package.json", "after": "\"acme-ui\":" },
      "installed": { "file": "node_modules/acme-ui/package.json", "after": "\"version\":" },
      "checked": { "file": "docs/platform.md", "after": "Last checked on Acme UI" },
      "changelog": { "file": "vendor/acme-ui-changelog.md" }
    }
  ]
}
```

| Campo | Che cosa dice |
|---|---|
| `id` | un nome breve, in minuscolo, per i comandi |
| `names` | le parole che nei tuoi file precedono una versione; `places` cerca queste |
| `pinned`, `installed`, `checked` | il file da leggere e il testo subito prima della versione. Conta la prima riga che contiene il testo |
| `changelog` | l'elenco delle modifiche salvato, in Markdown, con un titolo per ogni versione |

Al posto di un file, `installed` può nominare un programma a cui chiedere la versione: `{ "program": "node" }`. Si interrogano solo
questi: `claude`, `node`, `npm`, `python3`, `go`, `java`, `rustc`, `ruby`, `php`, `dotnet`, `swift`, `docker`.

Se la piattaforma non ha mai pubblicato un certo numero di versione, aggiungilo a `"skipped"` dentro `changelog`, per esempio
`["3.0.2"]`.

## 2. Confronta le versioni

```bash
emberdoor platform status
```

```text
acme-ui:
  pinned        3.0.1  (package.json:1)
  installed     3.0.1  (node_modules/acme-ui/package.json:1)
  last checked  3.0.0  (docs/platform.md:1)
  newest        3.0.1  (vendor/acme-ui-changelog.md, its newest heading)
  they differ
```

"Newest" è il titolo più recente del file che hai salvato. Se quel file è vecchio, lo è anche la risposta.

## 3. Registra ogni modifica

```bash
emberdoor platform delta acme-ui
```

```text
acme-ui: 2 entries after 3.0.0 up to 3.0.1, word for word, in .emberdoor/platform/acme-ui-3.0.0-3.0.1.json
```

Ogni voce ha un identificativo, come `3.0.1#1`, la versione, la riga e il testo. Quando nell'elenco delle modifiche manca una versione
fra le due, il comando la nomina, non scrive nessuna registrazione ed esce con 2.

## 4. Dai una classe a ogni modifica

Scrivi un file con una riga per ogni voce. Puoi chiederlo a un agente e poi leggere le sue risposte.

```json
{
  "3.0.1#1": {
    "class": "native",
    "quote": "- `formatDate` is now built in.",
    "files": ["src/dates.js"],
    "action": "kept",
    "tests": { "command": "npm test", "exit": 1, "output": "1 failed", "failed": "dates in another time zone" }
  },
  "3.0.1#2": { "class": "not-relevant", "quote": "- Fixed a colour in the calendar." }
}
```

| Classe | Quando usarla | Che cosa serve nella riga |
|---|---|---|
| `breaks` | qualcosa di tuo smette di funzionare | `files` |
| `native` | la piattaforma ora fa ciò che faceva il tuo codice | `files`, `action` (`removed` o `kept`) e `tests` |
| `opportunity` | potresti usare qualcosa di nuovo | `files` |
| `documentation` | deve cambiare solo un tuo testo | `files` |
| `not-relevant` | non tocca nulla di tuo | nient'altro |

`quote` è il testo della voce, identico a quello registrato. `files` sono i file del progetto toccati dalla modifica. Per `native`,
esegui i tuoi test con la funzione della piattaforma: il tuo codice può essere `removed` (tolto) solo se passano, e se lo tieni
la riga nomina il test che non è passato. Quando una voce successiva annulla una precedente, aggiungi `"reverses"` con
l'identificativo della precedente: le due devono avere la stessa classe.

```bash
emberdoor platform check .emberdoor/platform/acme-ui-3.0.0-3.0.1.json classes.json
```

```text
2 entries, 0 finding(s). A class is the judgement of whoever wrote it.
```

**Una classe è un giudizio, spesso di un modello.** Il controllo conferma che ogni voce ne ha una, che la citazione è esatta e che i
file nominati esistono. Non può dire se la classe è giusta.

## 5. Correggi ciò che dice il progetto

```bash
emberdoor platform places
```

```text
acme-ui  README.md:1  3.0  current
acme-ui  docs/platform.md:1  3.0.0  STALE
2 place(s), 1 stale.
```

Una riga con una data è indicata come `dated, left as written`: dice che cosa era vero quel giorno. Si leggono solo le righe che
nominano la piattaforma, quindi una versione da sola sulla sua riga non viene trovata.

Se scrivi che cosa fa la nuova versione, tieni le affermazioni in un file e controllale:

```json
{
  "statements": [
    {
      "text": "formatDate writes the local time",
      "version": "3.0.1",
      "date": "2026-12-31",
      "basis": "run",
      "command": "node try.mjs",
      "output": "2026-12-31 10:00"
    }
  ]
}
```

`basis` è `run`, con `command` e `output`; `read`, con l'indirizzo della pagina in `address`; oppure `not verified`, con `settle`, cioè
che cosa chiarirebbe il dubbio. Il comando è `emberdoor platform statements statements.json`.

## Codici di uscita

| Comando | 0 | 1 | 2 |
|---|---|---|---|
| `status` | le quattro versioni coincidono | sono diverse | una non si è potuta leggere, o nessuna piattaforma è configurata |
| `delta` | la registrazione è stata scritta, o non c'è nulla di nuovo | mai | l'elenco delle modifiche non è completo, o una versione non è nota |
| `check` | ogni voce ha una classe con ciò che serve | una voce non ne ha, o il testo o i file sono sbagliati | un file non si è potuto leggere |
| `statements` | ogni affermazione ha versione, data e base | almeno una non le ha | il file non si è potuto leggere, o non ne contiene |
| `places` | nessun punto è superato | almeno uno lo è | non è stata trovata nessuna versione, o nessuna è nota |

## Limiti

- Le versioni si leggono quando sono scritte in numeri, sotto un titolo Markdown dell'elenco delle modifiche.
- `delta` rifiuta un elenco delle modifiche in cui una voce sembra contenere una credenziale.
- Nulla viene aggiornato al posto tuo: né la piattaforma, né il codice, né le pagine.

Il resto è nella [pagina dei limiti](/it/start/limits/#che-cosa-emberdoor-platform-non-fa).
