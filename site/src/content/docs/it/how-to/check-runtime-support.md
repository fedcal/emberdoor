---
title: Verificare se un runtime è ancora supportato
description: Confronta le versioni dichiarate da un progetto con le date lette sulla pagina di ciascun produttore, e ottieni una data di fine o un esplicito "non misurabile".
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina per sapere se le versioni di Node.js, Python, .NET, Spring Boot o altro dichiarate da un
progetto ricevono ancora correzioni, e fino a quando.

Prerequisiti: il plugin `foundry-dev` e Node.js 22 o successivo. Non si installa nulla e nulla viene inviato
in rete: le date vengono da una tabella distribuita con il plugin.

## Controllare un progetto

Chiedi a Claude di eseguire `eol-check.mjs`, nella cartella `scripts` del plugin, sul tuo progetto, oppure
eseguilo tu:

```bash
node <foundry-dev>/scripts/eol-check.mjs --root .
```

Questo è l'output del 24 dicembre 2026 per un progetto con `"node": ">=22"`, `"next": "^15.1.0"` e
`requires-python = ">=3.10"`, senza le righe che indicano le fonti:

```text
ENDED      Python (CPython) 3.10: support ended 2026-10-01
           declared as >=3.10; 3.10 is the lowest version it admits
           in pyproject.toml
ENDS SOON  Node.js 22: supported until 2027-04-30, 127 days away
ENDS SOON  Next.js 15.1.0: supported until 2027-01-31, 38 days away

Result: at least one version is out of support.
```

Un intervallo è giudicato dalla versione più bassa che ammette. `>=3.10` dice a chiunque usi il progetto che
la 3.10 va bene, anche se tu esegui la 3.14. Per risolvere la segnalazione, alza il limite inferiore.

| Codice di uscita | Significato |
|---|---|
| 0 | ogni versione dichiarata è supportata; "ends soon" (scade a breve) viene stampato e vale ancora come supportata |
| 1 | almeno una versione è fuori supporto, o sotto un minimo imposto da uno store |
| 2 | qualcosa non è misurabile; prevale su 1, e le segnalazioni vengono comunque stampate |

"Ends soon" significa entro 180 giorni. Si cambia con `--soon <giorni>`.

## Chiedere di una sola versione

```bash
node <foundry-dev>/scripts/eol-check.mjs --query node 20
node <foundry-dev>/scripts/eol-check.mjs --list
```

`--query` non legge alcun progetto. `--list` stampa ogni prodotto della tabella con la fonte e il giorno in cui
è stata letta. Aggiungi `--json` per usare la risposta in un altro controllo.

## Restringere il controllo

- `--only node,python` giudica solo quei prodotti. Se uno non è dichiarato da nessun file, l'uscita è 2.
- `--exclude test/fixtures` esclude una cartella.

## Che cosa legge

| Prodotto | File |
|---|---|
| Node.js | `package.json` (`engines`, `volta`), `.nvmrc`, `.node-version` |
| React, Next.js, React Native, Angular | le dipendenze in `package.json` |
| Python | `pyproject.toml`, `.python-version` |
| Go | `go.mod` |
| .NET | i framework di destinazione nei file di progetto e in `Directory.Build.props`, `global.json` |
| Java, Spring Boot, Spring Cloud, Quarkus, Kotlin | `pom.xml`, gli script Gradle, il catalogo delle versioni, `.java-version`, `.sdkmanrc` |
| Gradle, Maven | le proprietà del wrapper |
| Plugin Gradle di Android, targetSdk | gli script Gradle, il catalogo delle versioni |
| Flutter, Dart | `pubspec.yaml`, `.fvmrc` |
| Xcode, versione minima di iOS | `.xcode-version`, il progetto Xcode, `Podfile` |
| PostgreSQL e immagini dei runtime | `Dockerfile`, file Compose |

Legge anche `.tool-versions`.

## Quando la risposta è "non misurabile"

- **Il produttore non pubblica una data o non si esprime.** React non indica alcuna data di fine, e non dice se
  la versione 18 è supportata. La tabella lo registra e non lo sostituisce mai con una stima.
- **La tabella è troppo vecchia.** Ogni voce vale 90 giorni dal giorno in cui è stata letta. Dopo, la risposta
  "supportata" non viene più data; una fine già passata resta una fine. Aggiorna il plugin.
- **Il file non lo dice.** Un intervallo senza limite inferiore, `latest`, una versione impostata in un POM
  padre o in una variabile di build, oppure un `package.json` senza `engines`.

## Limiti

- Il controllo giudica ciò che un file dichiara, non ciò che è installato o in produzione.
- Gli script Gradle e il `Podfile` sono letti per ricerca di testo. Se un risultato pulito si basa su valori di
  questo tipo, viene segnalato perché una persona lo confermi.
- "Supportata" significa ciò che dice ciascun produttore. L'output lo riporta. Per Java le date sono quelle di
  Eclipse Temurin; altri produttori hanno date diverse.
- La fine del supporto gratuito è segnalata come fine. Se il produttore vende un supporto più lungo, viene
  mostrata anche quella data.
- TypeScript, Hibernate e Micronaut non sono nella tabella.
