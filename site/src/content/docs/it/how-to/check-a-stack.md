---
title: Controllare un progetto con il suo pacchetto di stack
description: Esegui il pacchetto di stack di un progetto con gli strumenti che ha già, sappi quale codice esegue, e leggi che cosa è stato trovato e che cosa non si è potuto misurare.
sidebar:
  order: 5
last_reviewed: "2026-12-31"
---

Usa questa pagina per controllare un progetto con il pacchetto della sua tecnologia, e per avere gli errori del suo
compilatore e del suo linter come rilievi con file e riga. Gli esempi usano un progetto Node.js e TypeScript; ogni
pacchetto funziona allo stesso modo.

Prerequisiti: i plugin `emberdoor-core` e `emberdoor-dev`, Node.js 22 o successivo, lo strumento che il pacchetto avvia
e le dipendenze del progetto già scaricate. Uno strumento che manca non viene installato: la risposta è UNKNOWN. Negli esempi `<emberdoor-core>` è la cartella del plugin installato.

:::caution
Il controllo avvia strumenti sul tuo progetto, e alcuni ne eseguono il codice: uno script di build, una macro, una
configurazione che è un programma. È sicuro quanto eseguire quegli strumenti da te, non di più. Usalo su un progetto di
cui eseguiresti il codice tu stesso. L'elenco è in [Che cosa esegue e che cosa rifiuta](#che-cosa-esegue-e-che-cosa-rifiuta).
:::

## Vedere che cosa è stato riconosciuto

`emberdoor init` lo stampa alla fine; puoi chiederlo di nuovo quando vuoi:

```bash
node <emberdoor-core>/bin/emberdoor.mjs stacks
```

```text
Stacks found here, and the files that show it:
  Node.js and TypeScript: package.json
    pack node-typescript, in the plugin emberdoor-dev
      try it:  emberdoor stacks check node-typescript
To keep a pack for this project, add this to .emberdoor/config.json:  "stacks": {"packs":["node-typescript"]}
Nothing was switched on.
```

Viene nominato anche uno stack riconosciuto che non ha un pacchetto. L'elenco completo è nella
[pagina dei limiti](/it/start/limits/#stack-senza-pacchetto).

Uno stack viene cercato in cima e fino a due cartelle più in basso. In un repository git l'elenco dei file è quello
di git, quindi un file che git ignora non viene visto.

## Eseguire il pacchetto

```bash
node <emberdoor-core>/bin/emberdoor.mjs stacks check node-typescript
```

Questo è l'output del 24 dicembre 2026 per un piccolo progetto con quattro errori, abbreviato:

```text
  FOUND     support: A version this project declares is out of support (1)
  FOUND     lockfile: Dependencies are declared and no lockfile fixes their versions (1)
  SKIPPED   ci-install: A CI workflow installs with npm install, which may change the lockfile
            it needs .github/workflows/*.{yml,yaml}
  NOT FOUND provenance: The package is published without proof of where it was built
  FOUND     tsc: The TypeScript compiler reports an error (1)

Findings:
  high     package.json  Node.js 18: support ended 2025-04-30
  high     package.json:1  devDependencies is not empty and there is no lockfile here or above
  high     src/a.ts:1  TS2322: Type 'string' is not assignable to type 'number'.
  medium   src/b.js:1  no-undef: 'foo' is not defined.

Result: at least one finding.
```

| Parola | Significato |
|---|---|
| FOUND | il difetto c'è; ognuno è elencato sotto Findings |
| NOT FOUND | il controllo ha guardato e il difetto non c'è |
| REVIEW | non ha trovato nulla un controllo che non può dimostrare l'assenza: lo conferma una persona |
| SKIPPED | nel progetto non c'è nulla a cui questo controllo si applichi |
| UNKNOWN | non si è potuto misurare, con il motivo |

| Codice di uscita | Significato |
|---|---|
| 0 | tutto ciò che si applica è stato guardato e non è stato trovato nulla |
| 1 | almeno un rilievo |
| 2 | qualcosa non si è potuto misurare; prevale su 1, e i rilievi sono stampati lo stesso |

- `--at web` controlla un progetto in una sottocartella. I nomi dei file nei rilievi partono comunque dalla cima
  del repository.
- `--json` stampa i rilievi come record `finding.v1`.
- `--timeout 600` concede a ogni controllo e strumento fino a dieci minuti. Senza, uno strumento ne ha cinque, un
  controllo uno.

Per eseguirlo senza nominare il pacchetto, aggiungi a `.emberdoor/config.json` la riga stampata da `emberdoor stacks`.

## Che cosa esegue e che cosa rifiuta

Il pacchetto avvia uno strumento del tuo progetto, e alcuni strumenti eseguono codice del progetto mentre lavorano. Il
comando lo dice sul flusso degli errori prima di avviare qualsiasi cosa, e `stacks show` stampa la stessa riga:

```text
rust runs code of this project: Cargo compiles and runs the build scripts (build.rs) and the procedural macros of the project and of its crates, with the linker that .cargo/config.toml names, as any cargo build does.
```

| Pacchetto | Che cosa avvia | Codice del progetto che viene eseguito |
|---|---|---|
| `node-typescript` | `tsc`, ESLint | la configurazione di ESLint e i suoi plugin |
| `rust` | `cargo clippy` | gli script di build e le macro procedurali, anche quelli dei crate che usa |
| `cpp` | `cppcheck` | nessuno |
| `flutter` | `dart analyze` | nessuno: con un plugin dell'analizzatore non parte |
| `swift` | `swiftlint lint` | nessuno |
| `php` | `php -l`, e il PHPStan in `vendor/bin` | l'autoloader di Composer, e i file di bootstrap e le estensioni che la configurazione di PHPStan nomina |
| `ruby` | `ruby`, che compila ogni file e non ne esegue nessuno; il RuboCop e il Brakeman del bundle | il Gemfile, e le estensioni e i file che la configurazione di RuboCop richiede |
| `vue` | il `vue-tsc` e l'ESLint del progetto | la configurazione di ESLint e i suoi plugin, e i plugin che `vueCompilerOptions` nomina |
| `django` | `manage.py check`, con il Python del progetto | le impostazioni, le app, i modelli e gli URL del progetto. Da solo non risponde a richieste e non apre database |
| `go` | `go vet`; il `golangci-lint` nel `PATH`, quando il progetto ha una sua configurazione | niente del progetto, tranne il compilatore C per un pacchetto con cgo, con le opzioni nei suoi file, e i plugin che la configurazione di golangci-lint nomina |
| `dotnet` | `dotnet build`, con il risultato in una cartella temporanea | ciò che i file di progetto dicono alla build di fare: target, comandi prima e dopo, analizzatori e generatori di sorgenti. L'applicazione non viene avviata |
| `angular`, `jvm`, `python`, `react-next` | nessuno strumento, solo i controlli del pacchetto | nessuno |

Emberdoor non passa alcuna opzione che modifichi un file, e non chiede agli strumenti di scaricare nulla. Non può
promettere lo stesso per il codice del progetto: uno script di build, o una configurazione che è un programma, può
scrivere un file o usare la rete.

Quando il pacchetto può vedere prima che uno strumento userebbe la rete, scriverebbe nel progetto o eseguirebbe un altro
programma al suo posto, non lo avvia. La risposta è UNKNOWN, codice di uscita 2, con l'impostazione che ne è il motivo:

| Pacchetto | Non avvia lo strumento quando |
|---|---|
| `rust` | `.cargo/config.toml` ha un alias di nome `clippy`, un `rustc`, `rustc-wrapper` o `rustc-workspace-wrapper`, o un `include`; oppure `rust-toolchain.toml` indica una toolchain con `path`; oppure i flag di Rust, `build.warnings` o un alias nasconderebbero ogni avviso, anche nell'ambiente, in una cartella superiore o in quella di Cargo |
| `flutter` | un `analysis_options.yaml`, o un file che include, nomina un plugin dell'analizzatore o potrebbe farlo |
| `swift` | un `.swiftlint.yml` prende `parent_config` o `child_config` da un indirizzo, ne indica uno che non c'è, o imposta `write_baseline` o `check_for_updates` |
| `ruby` | un file `.rubocop` o `RUBOCOP_OPTS` contiene un'opzione che potrebbe riscrivere file o cambiare ciò che viene segnalato; un `.rubocop.yml` eredita da un indirizzo o da un file che non c'è, o contiene ERB; `config/brakeman.yml` imposta `output_files`; `.bundle/config` permette a Bundler di installare gem o scrivere `Gemfile.lock` |
| `go` | `GOFLAGS` contiene `-mod=mod`; `.golangci.yml` imposta `output.formats`, che può scrivere rapporti nel progetto, oppure esclude ogni file Go o ogni testo; la configurazione è in TOML o JSON |
| `dotnet` | un file di progetto, o `global.json`, indica un SDK con la sua versione, che dotnet chiede a un server; un progetto imposta dove scrive la build, per esempio `OutputPath`; la build scriverebbe un `packages.lock.json` che non c'è |

Le impostazioni in YAML vengono lette quando sono semplici: una chiave per riga, con valori ed elenchi semplici.
Un'ancora, un alias, un tag, una mappa fra parentesi graffe o una variabile non vengono letti, e ciò che non viene letto
conta come sconosciuto: codice di uscita 2, prima che lo strumento parta. Lo stesso vale per una stringa su più righe
nelle impostazioni di Cargo.

Se uno strumento dice quanti problemi ha trovato, il numero viene confrontato con quelli letti dal pacchetto. Quando sono
diversi la risposta è UNKNOWN, non un elenco più corto.

## Che cosa controlla il pacchetto Node.js e TypeScript

| Controllo | Come viene misurato |
|---|---|
| versione di Node.js fuori supporto | la [tabella datata del supporto](/it/how-to/check-runtime-support/) |
| dipendenze senza un lockfile | i file, fino alla cima del repository |
| `npm install` in un workflow di CI | un pattern sul testo, quindi un risultato pulito è REVIEW |
| un pacchetto pubblicato senza provenance | `package.json`, `.npmrc` e i workflow |
| `strict` spento, seguendo `extends` | `tsconfig.json` e la versione di TypeScript installata |
| moduli ES in `package.json`, CommonJS in `tsconfig.json` | i due file |
| errori di tipo | il `tsc` del progetto, senza scrivere file |
| errori di lint | l'ESLint del progetto, solo dove è configurato |

Altre sei voci restano a chi legge, per esempio una promise che nessuno attende. Qui nessuno strumento le segnala,
quindi il comando le elenca e non le conta mai come rilievi. Leggile, con il modo di cercarle, con:

```bash
node <emberdoor-core>/bin/emberdoor.mjs stacks show node-typescript
```

## Quando la risposta è UNKNOWN

| Motivo stampato | Che cosa fare |
|---|---|
| `typescript is not in node_modules` | installa i pacchetti del progetto, poi ripeti |
| `the project declares no version for it` | aggiungi `engines.node` a `package.json`, o un `.nvmrc` |
| `it ran and looked at no file of the project` | la configurazione non seleziona file: controlla `include` e `files` |
| `tsconfig.json lists a project in ./packages/a` | eseguilo anche lì, con `--at packages/a` |
| `may use trusted publishing` | guarda le impostazioni del pacchetto su npmjs.com |

## Che cosa non fa

- Non dice che il codice è corretto o sicuro.
- Non cerca vulnerabilità note. `stacks show` stampa il comando di audit, che interroga un registro.
- Non trova ciò che nessuno strumento segnala: è l'elenco di lettura del pacchetto.

## Che cosa lascia fuori ogni pacchetto

Lo stesso elenco, con le parole del pacchetto, è stampato da `stacks show`. Una risposta pulita non dice nulla su queste voci.

### Node.js e TypeScript (`node-typescript`)

- Che cosa fanno la configurazione di ESLint e i suoi plugin quando vengono caricati: sono programmi.
- Le vulnerabilità note nei pacchetti installati. `stacks show` stampa il comando di audit, che interroga un registro.
- I framework sopra Node.js, come React, Vue, Angular o NestJS.
- Deno e Bun come ambienti di esecuzione.
- Il modello del workflow di CI e l'esame di un'immagine di container.

### Rust (`rust`)

- Il codice dietro una feature spenta per default, o per un altro target: Clippy vede solo ciò che compila.
- Le vulnerabilità note nei crate. `stacks show` stampa il comando di audit, che interroga un database.
- Che cosa fa uno script di build o una macro procedurale.
- Un crate sotto la cartella che non è membro del suo workspace, per esempio uno per il fuzzing: controllalo con `--at`.
- Le regole permesse nei sorgenti, nella tabella `lints` di `Cargo.toml` o in `rustflags`, una o un gruppo come `clippy::style`: Clippy non le segnala, e non lo dice.

### C e C++ (`cpp`)

- Le cartelle `build`, `third_party`, `vendor`, `external`, `node_modules` e `subprojects`: di solito contengono codice generato o di altri.
- clang-tidy e gli avvisi del compilatore: servono entrambi una build configurata.
- I difetti che si vedono solo mentre il programma gira: usa i sanitizer per la memoria e per il comportamento indefinito.
- Le regole MISRA e CERT.
- Se ogni rilievo è stato letto: Cppcheck non stampa un totale con cui confrontarsi.
- Più di 12 combinazioni di `#if` in un file: Cppcheck si ferma a 12 se non riceve `--force`.

### Dart e Flutter (`flutter`)

- I file che `analysis_options.yaml` esclude. Quando le esclusioni non lasciano alcun file, o non si possono leggere, la risposta è UNKNOWN.
- `flutter analyze` e l'SDK di Flutter: il pacchetto è stato provato solo con l'SDK di Dart.
- Le date di supporto di Flutter, che la maggior parte dei progetti non dichiara.
- Il codice nativo in `android` e `ios`, e le regole degli store.

### Swift (`swift`)

- Se il codice compila: prima esegui la build.
- I pacchetti scaricati in `.build`, `Pods` o `Carthage`: SwiftLint legge anche quelli, se `.swiftlint.yml` non li esclude.
- Le impostazioni del progetto Xcode, la firma, le versioni di sistema richieste e le regole dell'App Store.
- Quali cartelle `.swiftlint.yml` lascia fuori: SwiftLint nomina solo i file che ha letto.

### PHP (`php`)

- Che cosa fanno i file di bootstrap, l'autoloader e le estensioni di PHPStan del progetto.
- I problemi che il progetto dice a PHPStan di tralasciare, con il livello, `ignoreErrors`, `excludePaths` o una baseline.
- La cache di PHPStan quando la configurazione imposta `tmpDir`: PHPStan scrive lì, anche dentro il progetto.
- Le vulnerabilità note nei pacchetti. `stacks show` stampa il comando di audit, che interroga un registro.
- I template di Blade o Twig, e il PHP nei file che non finiscono in `.php` o `.phtml`.
- Se il PHP nel `PATH` è la versione su cui gira il progetto: `php -l` giudica con quello che trova.
- Tipi e chiamate in un progetto che non ha PHPStan: lì gira solo `php -l`.
- Psalm, PHP_CodeSniffer e PHP-CS-Fixer.

### Ruby e Rails (`ruby`)

- Che cosa fanno il Gemfile e le estensioni di RuboCop.
- I problemi che il progetto dice a RuboCop o a Brakeman di tralasciare: cop disattivati, `.rubocop_todo.yml`, `Exclude`, controlli saltati e `config/brakeman.ignore`.
- Che cosa chiede una configurazione presa da una gem con `inherit_gem`: il pacchetto non apre la gem.
- I controlli di sicurezza in un'applicazione senza Brakeman nel bundle, e in un engine. Controlla la cartella dell'applicazione, con `--at`.
- Se il Ruby nel `PATH` è quello del progetto, quando né `.ruby-version` né `.tool-versions` lo dicono. Quando indicano un'altra versione, la risposta è UNKNOWN.
- Il Ruby dentro i template ERB, Haml e Slim: lo legge solo Brakeman, per la sicurezza.
- Le vulnerabilità note nelle gem. `stacks show` stampa il comando di audit, che interroga un database.
- Le date di supporto di Ruby e Rails.

### Vue e Nuxt (`vue`)

- Che cosa fanno la configurazione di ESLint, i suoi plugin e i plugin in `vueCompilerOptions`.
- I componenti che `tsconfig.json` esclude mentre ne prende altri, e quelli che la configurazione di ESLint ignora: nessuno dei due strumenti dice che cosa non ha letto. Quando non è stato letto nessun componente, la risposta è UNKNOWN.
- I tipi in un progetto senza `tsconfig.json`, e i template scritti in Pug senza il suo plugin.
- Un totale con cui confrontare i problemi di `vue-tsc`: non ne stampa. Una riga con un errore in un'altra forma rende la risposta UNKNOWN.
- Lockfile, installazione in CI e versione di Node.js. Le controlla il pacchetto Node.js e TypeScript, che gira accanto a questo.
- Come si comportano le pagine in un browser: idratazione, velocità e accessibilità.
- Le date di supporto di Vue e Nuxt.

### Django (`django`)

- Che cosa fanno le impostazioni e le app quando Django le carica: sono programmi, e potrebbero scrivere un file, per esempio un log.
- Impostazioni diverse da quelle lette. Le indica `manage.py`, e `DJANGO_SETTINGS_MODULE` le sostituisce. Con le impostazioni di sviluppo, il controllo `deploy` parla di quelle.
- Che cosa direbbe Django dei controlli che `SILENCED_SYSTEM_CHECKS` spegne. Il risultato li nomina e dice quanti problemi hanno nascosto, ed è REVIEW, non pulito. Restano fuori anche i controlli che hanno bisogno di un database.
- Una migrazione che manca. `stacks show` stampa il comando, che può aprire il database.
- Viste, form, template e query: sono nella lista di lettura.
- Dipendenze, build e versione di Python. Le controlla il pacchetto Python, che gira accanto a questo.
- Le date di supporto di Django.

### Angular (`angular`)

- Componenti, routing, form e change detection.
- L'accessibilità.
- Le impostazioni in `angular.json`.
- I file `tsconfig` diversi da `tsconfig.json` e `tsconfig.app.json`.

### React e Next.js (`react-next`)

- Gli avvisi di sicurezza medi e bassi, quelli pubblicati dopo la data della tabella del pacchetto e quelli di altri pacchetti.
- La copia di React Server Components dentro Next.js: i suoi avvisi sono abbinati alla versione di `next`.
- Cache e idratazione.
- Le Server Function dichiarate dentro un'altra funzione, e quelle costruite da funzioni che le avvolgono.
- La configurazione costruita dal codice, o importata in `next.config`.

### Python (`python`)

- Le vulnerabilità note nei pacchetti installati: pip-audit interroga un servizio, quindi il pacchetto non lo esegue.
- Lo stile: nessuna regola viene dalla PEP 8.
- Le tabelle di dipendenze e i lockfile propri di Poetry.
- `pip-audit .` legge solo un elenco statico `project.dependencies`; senza, il comando di audit fallisce.
- Se ciò a cui punta l'indirizzo di un archivio può cambiare.
- I caricamenti raggiunti con un altro nome, come `from yaml import load`.

### Java, Kotlin e la JVM (`jvm`)

- Le convenzioni di codice di Kotlin, Micronaut e Jakarta EE.
- Le date di supporto di Micronaut.
- Le proprietà date da riga di comando, in `settings.xml` o da un plugin.
- Se la toolchain Gradle di uno script vale per un altro.
- Quale distribuzione del JDK si usa e con quale licenza.

### Go (`go`)

- Lo stile: nessuna regola viene da Effective Go o dai commenti di revisione del codice Go.
- Se `govulncheck.json` appartiene al commit che si controlla.
- Le chiamate fatte con `reflect`, che govulncheck non vede.
- I workspace `go.work` e i moduli in una cartella sottostante: controlla ogni modulo con `--at`.
- I file per un altro sistema, o con un build tag non impostato: `go vet` e golangci-lint li tralasciano e non lo dicono.
- Che cosa esclude la configurazione di golangci-lint con `exclusions`, e che cosa nasconde `//nolint`.
- Una configurazione di golangci-lint in TOML o JSON, in una cartella superiore, o della versione 1. `issues.fix` e le impostazioni per i soli problemi nuovi qui non hanno effetto: niente viene riscritto, e ogni problema viene segnalato.

### .NET e C# (`dotnet`)

- Le convenzioni di codice di C#.
- Che cosa seleziona `rollForward` in `global.json`: la versione che nomina è giudicata solo con le date di supporto.
- I progetti con `packages.config`.
- Una fonte di audit non definita: un ripristino silenzioso può non aver avuto dati.
- Se `obj/project.assets.json` viene dal commit che si controlla.
- Le proprietà che solo MSBuild può calcolare.
- Che cosa il progetto fa fare alla sua build: target, comandi, analizzatori e generatori di sorgenti sono programmi, e potrebbero cambiare un file o usare la rete. I pacchetti che non sono su questa macchina non vengono scaricati, e la risposta è UNKNOWN.
- Gli avvisi che il progetto spegne, con `NoWarn`, `#pragma` o `.editorconfig`, e quelli sulla documentazione quando imposta `DocumentationFile`. Con `WarningLevel` 0 la risposta è UNKNOWN.
- I progetti nella cartella che la soluzione lascia fuori, e F#: un progetto solo in F# risponde UNKNOWN.
- Le impostazioni in un file importato da fuori della cartella, tranne i file `Directory.Build` sopra di essa.
