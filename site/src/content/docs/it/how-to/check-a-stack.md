---
title: Controllare un progetto Node.js e TypeScript
description: Esegui il pacchetto Node.js e TypeScript con gli strumenti che il progetto ha già, e leggi che cosa è stato trovato e che cosa non si è potuto misurare.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Usa questa pagina per controllare come un progetto Node.js o TypeScript si installa, si compila e si pubblica, e
per avere gli errori del suo compilatore e del suo linter come rilievi con file e riga.

Prerequisiti: i plugin `emberdoor-core` e `emberdoor-dev`, Node.js 22 o successivo, e i pacchetti del progetto
installati. Non si scarica nulla. Negli esempi `<emberdoor-core>` è la cartella del plugin installato.

:::caution
Il controllo esegue il compilatore TypeScript ed ESLint trovati in `node_modules` del progetto. ESLint carica la
configurazione del progetto, che è codice. Usalo su un progetto di cui eseguiresti il codice tu stesso.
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
| 2 | nessun rilievo, e qualcosa non si è potuto misurare. Se c'è anche un rilievo è 1, e ciò che non è stato misurato viene comunque nominato |

- `--at web` controlla un progetto in una sottocartella. I nomi dei file nei rilievi partono comunque dalla cima
  del repository.
- `--json` stampa i rilievi come record `finding.v1`.
- `--timeout 600` concede a ogni controllo e strumento fino a dieci minuti. Senza, uno strumento ne ha cinque, un
  controllo uno.

Per eseguirlo senza nominare il pacchetto, aggiungi a `.emberdoor/config.json` la riga stampata da `emberdoor stacks`.

## Che cosa controlla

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
- Non sa nulla di framework come React, Angular o NestJS.
