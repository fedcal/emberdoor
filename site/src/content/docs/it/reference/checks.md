---
title: Controlli e copertura dei task
description: "Il runner dei controlli del kernel, il contratto check-result.v1, la copertura dei task reali per plugin e lo stato stable o incubating di ogni plugin."
sidebar:
  order: 8
last_reviewed: "2026-12-08"
---

Un controllo Emberdoor è uno script che usa solo la libreria standard di Node ed esce con uno di tre
codici. Il kernel lo esegue, registra l'esito come `check-result.v1` e non trasforma mai «non ho
potuto guardare» in «ho guardato e non c'è nulla». Questa pagina descrive il runner, il contratto, il
catalogo dei task che misura i progressi e lo stato dichiarato da ogni plugin.

## Codici di uscita

| Uscita | Significato | `status` |
|---|---|---|
| `0` | pulito | `pass`, oppure `review` per un controllo euristico |
| `1` | violazioni trovate | `fail` |
| `2` | impossibile misurare: input mancante, non leggibile o fuori portata | `could-not-measure` |

Qualsiasi altra terminazione è anch'essa `could-not-measure`, con un `reason`. Nessuna è mai `pass`.

### Controlli euristici

Un controllo euristico deduce «assente, quindi a posto», per cui la sua uscita 0 non può valere come
`pass` (ROADMAP §2.3). Un controllo è euristico quando la sua voce di catalogo o di pack imposta
`heuristic: true`, oppure quando stampa su stdout un unico oggetto JSON con `"heuristic": true`. Lo
stdout può solo rendere euristico un controllo, mai declassare una voce che lo dichiara tale. Per un
controllo euristico:

| Uscita | `status` | `reason` |
|---|---|---|
| `0` | `review`: una persona deve giudicare l'esito | `heuristic` |
| `1` | `fail` | `null` |
| `2` | `could-not-measure` | `exit-2` |

Nessun percorso del codice trasforma `review` in `pass`. Il risultato registra `heuristic: true`.

## Il runner

`plugins/emberdoor-core/lib/checks.mjs` esegue un controllo e restituisce un oggetto `check-result.v1`:

```js
import { runCheck, writeCheckResult } from './lib/checks.mjs';

const result = await runCheck(
  { plugin: 'emberdoor-business', checkId: 'review-due', kind: 'script',
    target: 'scripts/review-due.mjs', args: ['--root', projectDir] },
  { pluginDir, timeoutMs: 60000 },
);
writeCheckResult(projectDir, result); // .emberdoor/blackboard/checks/emberdoor-business.review-due.json
```

- Il controllo viene eseguito come `node --import lib/check-preload.mjs <target> <args>`, tramite
  `execFile` e senza shell. Gli argomenti sono voci di argv, quindi `$(...)`, `;` o `%PATH%` arrivano
  al controllo così come sono. Il comando è il binario `node` in esecuzione, per cui su Windows non
  serve cercare in `PATHEXT`.
- Node esce con 1 su un'eccezione non gestita, esattamente come per «violazioni trovate». Il preload
  trasforma un errore non gestito, una promise rifiutata senza gestore, un errore di sintassi o un
  import fallito in uscita `70` più un marcatore su stderr, e il runner lo riporta come `crash`.
- `target` deve essere un file `.mjs`, `.js` o `.cjs` dentro il plugin. Un percorso assoluto, uno che
  esce dal plugin o un file mancante vengono riportati senza avviare alcun processo.
- `writeCheckResult` valida il risultato rispetto allo schema e alle regole fra campi descritte sotto,
  e si rifiuta di scriverne uno non valido.

La forma della specifica è quella dei `checks[]` di `pack.v2`: `kind` vale `script`, `glob`, `regex`
o `json-path`, e tutti e quattro vengono eseguiti (M12). `glob`, `regex` e `json-path` girano nel
processo (`lib/check-kinds.mjs`) sulla radice del progetto, con gli stessi tre codici: l'attesa è
rispettata `0`, non lo è `1`, l'input manca o non si legge `2`.

| Tipo | Campi | `0` | `1` | `2` |
|---|---|---|---|---|
| `glob` | `target` (un glob: `*` `?` `**` `{a,b}`), `expect` | un file corrisponde | nessuno corrisponde | la radice del progetto manca |
| `regex` | `target` (un glob di file), `pattern`, `flags` (`i` `m` `s` `u`), `expect` | il pattern trova | non trova | nessun file corrisponde o è leggibile |
| `json-path` | `target` (un file), `path` (`$` `.key` `['key']` `[n]`), `equals` o `expect` | il percorso esiste (con il valore) | non esiste | il file manca o non è JSON |

`expect: "absent"` che non trova nulla deduce "assente, quindi pulito", perciò è euristico: `review`,
mai `pass`. I target sono relativi, con barre in avanti e confinati nella radice del progetto; la
visita salta `.git` e `node_modules`, non segue link simbolici e oltre 50 000 voci riporta
`output-overflow`. Ogni risultato è un'evidenza per un controllo, mai un verdetto.

### Codici di `reason`

| `reason` | Quando |
|---|---|
| `heuristic` | un controllo euristico è uscito con 0; lo stato è `review` |
| `exit-2` | il controllo è uscito con 2 |
| `unexpected-exit-code` | un codice di uscita diverso da 0, 1 e 2 |
| `crash` | un errore non gestito, intercettato dal preload |
| `timeout` | il controllo ha superato `timeoutMs` (predefinito 60 000 ms) ed è stato fermato |
| `signal` | un segnale ha chiuso il processo, oppure è terminato senza codice di uscita |
| `output-overflow` | più output di quanto il runner conservi (predefinito 16 MiB) |
| `spawn-error` | il processo non è partito, per esempio per una directory di lavoro mancante |
| `script-missing` | il target non è un file dentro il plugin |
| `unsupported-kind` | un tipo che questo runner non esegue; oggi nessuno, resta per un tipo aggiunto da un contratto futuro |
| `invalid-spec` | un target malformato, argomenti non stringa o un tipo sconosciuto |

## `check-result.v1`

Campi obbligatori: `schema`, `producedBy`, `checkId`, `plugin`, `kind`, `target`, `status`,
`exitCode`, `reason`, `evidence`, `startedAt`, `finishedAt`, `durationMs`, `tool`. Facoltativi:
`args`, `heuristic`, `signal`, `reasonDetail`, `timeoutMs`, `runtime`. `status` vale `pass`, `review`,
`fail` o `could-not-measure`. Ogni enum è chiuso. L'elenco dei campi è in
[Contratti](/it/reference/contracts/).

`tool.version` viene letto dal manifest di `emberdoor-core` al momento dell'esecuzione. `evidence`
contiene il comando eseguito e gli ultimi 600 caratteri di stdout e stderr: si conserva la coda perché
un controllo stampa il verdetto per ultimo.

Il sottoinsieme del validatore non ha parole chiave condizionali, quindi `checkResultProblems()`
applica le regole che legano i campi fra loro:

- `pass` richiede `exitCode` 0 e `fail` richiede `exitCode` 1; entrambi richiedono `reason: null`.
- `review` richiede `exitCode` 0 e `reason: "heuristic"`, e un controllo euristico non è mai `pass`.
- `could-not-measure` richiede un `reason` e non porta mai `exitCode` 0 o 1.
- `exitCode` 2 e `reason: "exit-2"` compaiono sempre insieme.
- `finishedAt` non precede mai `startedAt`.

`review` è stato aggiunto prima della prima pubblicazione di `check-result.v1`, quindi il contratto
pubblicato ha quattro stati. `check-result.v1` è stato pubblicato, quindi cambiare i suoi stati richiede `check-result.v2`.

## Controlli dei pack dalla CLI

I `checks[]` di un controllo di pack passano dallo stesso runner:

```bash
node plugins/emberdoor-core/bin/emberdoor.mjs packs check <ref> [--control <id>] [--plugins-dir <dir>]
```

Stampa un array JSON di `check-result.v1`. Exit `0` pulito, `1` se un controllo è fallito, `2` se uno non ha potuto misurare o il pack è ignoto (`no loaded pack "jurisdiction/nope"`). Nessun pack distribuito dichiara ancora `checks[]`, quindi `packs check jurisdiction/it` stampa `[]` ed esce con `0`.

## Copertura dei task

La copertura si misura per task reale, non per asset. Vedi [Come si misura la copertura dei task](/it/concepts/task-coverage/).

## Stable e incubating

Ogni manifest di plugin dichiara il proprio stato (ROADMAP §2.5):

```json
"metadata": { "emberdoor": { "status": "stable" } }
```

`scripts/validate-assets.mjs` fallisce quando:

- un plugin non ha `metadata.emberdoor.status`, o ha un valore diverso da `stable` o `incubating`;
- la descrizione nel marketplace di un plugin incubating non inizia con `[incubating]`;
- un plugin incubating non mantiene `defaultEnabled: false`;
- la descrizione di un plugin stable inizia con `[incubating]`.

Tutti i plugin tranne `emberdoor-delivery` e `emberdoor-workflow` sono `stable`, come stabilisce il §2.5; quei due sono `incubating`. Prima della `1.0.0`,
«stable» significa *dentro il perimetro del congelamento*, non *collaudato*. Ogni plugin che la
roadmap aggiunge parte come `incubating`.
