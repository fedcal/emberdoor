---
title: Verificare se un runtime è ancora supportato
description: Confronta le versioni dichiarate da un progetto con le date pubblicate da ciascun produttore, e ottieni una data di fine o un esplicito "non misurabile".
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Usa questa pagina per sapere se le versioni di Node.js, Python, .NET, Spring Boot o altro dichiarate da un
progetto ricevono ancora correzioni, e fino a quando.

Prerequisiti: il plugin `emberdoor-core` e Node.js 22 o successivo. Non si installa nulla e nulla viene inviato
in rete: le date vengono da una tabella distribuita con il plugin.

## Controllare un progetto

Chiedi a Claude di eseguire `emberdoor eol check` sul tuo progetto, oppure eseguilo tu. `<emberdoor-core>` è la
cartella del plugin installato:

```bash
node <emberdoor-core>/bin/emberdoor.mjs eol check
```

Questo è l'output del 24 dicembre 2026 per un progetto con `"node": ">=22"`, `"next": "^15.1.0"` e
`requires-python = ">=3.10"`, senza le righe che indicano le fonti:

```text
ENDED      Python (CPython) 3.10: support ended 2026-10-01
           declared as >=3.10; 3.10 is the lowest version it admits
           in pyproject.toml
ENDS SOON  Node.js 22: supported until 2027-04-30, 127 days away
ENDS SOON  Next.js 15.1.0: supported until 2027-01-31, 38 days away

Result: at least one version is out of support; 2 end within 180 days, the first on 2027-01-31.
```

Un intervallo è giudicato dalla versione più bassa che ammette. `>=3.10` dice a chiunque usi il progetto che
la 3.10 va bene, anche se tu esegui la 3.14. Per risolvere la segnalazione, alza il limite inferiore.

Un vincolo Dart o Flutter in `pubspec.yaml` è trattato in modo diverso, perché quasi ogni progetto vi accetta
versioni vecchie. È segnalato come finito solo quando lo sono tutte le versioni che ammette. Altrimenti la
risposta è "non misurabile". Per risolverla, alza i limiti inferiori alla versione stabile corrente, per esempio
`sdk: ^3.14.0` e `flutter: ">=3.50.0"` al 24 dicembre 2026. Anche una versione fissata in `.fvmrc` viene
giudicata, ma non risolve il vincolo.

| Codice di uscita | Significato |
|---|---|
| 0 | ogni versione letta dal controllo è supportata; "ends soon" (scade a breve) vale ancora come supportata, e l'ultima riga dice quante sono |
| 1 | almeno una versione è fuori supporto, o sotto un minimo imposto da uno store |
| 2 | nessuna segnalazione, e qualcosa non è misurabile. Se c'è anche una segnalazione è 1, e ciò che non è stato misurato viene comunque nominato |

"Ends soon" significa entro 180 giorni. Si cambia con `--soon <giorni>`.

## Chiedere di una sola versione

```bash
node <emberdoor-core>/bin/emberdoor.mjs eol query node 20
node <emberdoor-core>/bin/emberdoor.mjs eol list
```

`query` non legge alcun progetto. `list` stampa ogni prodotto della tabella con la fonte e il giorno in cui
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
| PHP | `composer.json` (`require`, `config.platform`), `.php-version` |
| Go | `go.mod` |
| .NET | i framework di destinazione nei file di progetto e in `Directory.Build.props`, `global.json` |
| Java, Spring Boot, Spring Cloud, Quarkus, Kotlin | `pom.xml`, gli script Gradle, il catalogo delle versioni, `.java-version`, `.sdkmanrc` |
| Gradle, Maven | le proprietà del wrapper |
| Plugin Gradle di Android, targetSdk | gli script Gradle, il catalogo delle versioni |
| Flutter, Dart | `pubspec.yaml`, `.fvmrc` |
| Xcode, versione minima di iOS | `.xcode-version`, il progetto Xcode, `Podfile` |
| PostgreSQL e immagini dei runtime | `Dockerfile`, file Compose |

Legge anche `.tool-versions`.

## Che cosa vede e non giudica

Queste voci appaiono come `NOT JUDGED` e non cambiano il codice di uscita: progetti Ruby e Rust, `setup.py`,
`setup.cfg`, `Pipfile`, `requirements.txt`, le versioni installate da una pipeline di CI, TypeScript, Hibernate,
Micronaut, altre immagini di container e le cartelle dietro un collegamento simbolico.

## Quando la risposta è "non misurabile"

- **Il produttore non pubblica una data o non si esprime.** React non indica alcuna data di fine, e non dice se
  la versione 18 è supportata. La tabella lo registra e non lo sostituisce mai con una stima.
- **La tabella è troppo vecchia.** Ogni voce vale 90 giorni dal giorno in cui è stata letta. Dopo, la risposta
  "supportata" non viene più data. Una fine pubblicata e ormai passata viene ancora segnalata, con l'avviso che
  una proroga successiva non risulterebbe. Aggiorna il plugin.
- **Il file non lo dice.** Un intervallo senza limite inferiore, `latest`, una versione impostata in un POM
  padre o in una variabile di build, oppure un `package.json` senza `engines`.

## Limiti

- Go, Flutter, Dart, Gradle, Maven, React e React Native non pubblicano una data di fine: una versione nuova chiude
  la precedente. Per loro "supportata" vale nel giorno in cui la fonte è stata letta, e l'output indica quale.
- I lock file non vengono letti: un intervallo è giudicato dalla versione più bassa anche se il lock file ne
  contiene una più recente.
- Il controllo giudica ciò che un file dichiara, non ciò che è installato o in produzione.
- Le cartelle annidate oltre 40 livelli, o un progetto con più di 50.000 elementi, non vengono letti per intero:
  uscita 2.
- Gli script Gradle e il `Podfile` sono letti per ricerca di testo. Se un risultato pulito si basa su valori di
  questo tipo, viene segnalato perché una persona lo confermi.
- "Supportata" significa ciò che dice ciascun produttore. L'output lo riporta. Per Java le date sono quelle di
  Eclipse Temurin; altri produttori hanno date diverse.
- La fine del supporto gratuito è segnalata come fine. Se il produttore vende un supporto più lungo, viene
  mostrata anche quella data.
- TypeScript, Hibernate e Micronaut non sono nella tabella.
- Per Micronaut la risposta ne dice il motivo: il 2027-01-01 non è stata trovata una pagina di Micronaut con una politica
  di supporto datata. L'ultima riga allora non dice che ogni versione letta è supportata.
