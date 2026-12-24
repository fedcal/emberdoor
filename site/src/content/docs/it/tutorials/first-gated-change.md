---
title: Fai la tua prima modifica sotto gate
description: "Installa core, dev e quality, registra una decisione, guarda il gate stop-verify rifiutare un \"all tests pass\" non dimostrato, poi superalo eseguendo i test."
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

Alla fine di questo tutorial avrai un progetto in cui Emberdoor ha rifiutato una dichiarazione di completamento, ha
accettato la stessa dichiarazione dopo un'esecuzione reale dei test, ha validato un artefatto `adr.v1` (exit `0`) e ha
stampato un evento di gate bloccato con `emberdoor gates report`. Ti servono Claude Code, Node.js 22 o successivo, git e npm.

Ogni blocco di output qui sotto è stato catturato eseguendo il comando, in una directory usa e getta. Un passo, il
passo 3, richiede una sessione Claude attiva; i suoi messaggi attesi vengono dal codice dell'hook e sono indicati.

## 1. Installa i plugin

In una sessione di Claude Code:

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
/plugin install emberdoor-dev@emberdoor
/plugin install emberdoor-quality@emberdoor
/plugin enable emberdoor-dev@emberdoor
/plugin enable emberdoor-quality@emberdoor
/reload-plugins
```

`emberdoor-core` è abilitato per impostazione predefinita; i due verticali sono distribuiti disabilitati, quindi
`/plugin enable` è necessario. Questo tutorial usa core e dev. `emberdoor-quality` è installato perché contiene le skill che
usi dopo la prima modifica (`/emberdoor-quality:test-plan`); nulla di ciò che segue ne dipende.

## 2. Crea il progetto e inizializza Emberdoor

Sul PATH non esiste un comando `emberdoor` da usare direttamente (vedi [Installare Emberdoor](/it/start/installation/)). In una shell,
punta un alias allo script, poi crea un progetto con un test:

```bash
alias emberdoor='node /path/to/plugins/emberdoor-core/bin/emberdoor.mjs'   # percorso della tua installazione o del tuo checkout
mkdir orders-demo && cd orders-demo
git init
emberdoor init
```

```text
Initialised Emberdoor state in .emberdoor
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
```

Aggiungi questo `package.json`, il `test/adr.test.mjs` qui sotto, e nient'altro per ora:

```json
{ "name": "orders-demo", "version": "0.0.0", "private": true, "scripts": { "test": "node --test" } }
```

```js
// test/adr.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const adr = fs.readFileSync(new URL('../docs/adr/0001-use-uuidv7-for-primary-keys.md', import.meta.url), 'utf8');

test('the ADR has no unfilled placeholder', () => {
  assert.equal(/<[a-z][^>]*>/.test(adr), false);
});

test('the ADR states a decision outcome starting with "We will"', () => {
  assert.match(adr, /## Decision outcome\s+We will /);
});
```

Il test è la fitness function dell'ADR: fallisce quando la registrazione della decisione è incompleta.

## 3. Fai la modifica con una skill dev (richiede una sessione Claude)

In Claude Code, dalla directory del progetto:

```text title="Prompt di Claude Code"
/emberdoor-dev:write-adr "Use UUIDv7 for primary keys" --status proposed
```

La skill riserva il numero `0001`, compila il template ADR in `docs/adr/0001-use-uuidv7-for-primary-keys.md` ed emette un
artefatto `adr.v1` in `.emberdoor/blackboard/<wave>/<agent>.json` tramite `blackboard_write`. La prosa la decide il
modello; i tuoi file saranno diversi da quelli usati qui. Per seguire senza una sessione, crea a mano gli stessi due
file: l'ADR dal template della skill (`plugins/emberdoor-dev/skills/write-adr/references/template.md`) e un file JSON `adr.v1`
in `.emberdoor/blackboard/w1/solution-architect.json`.

Ora la parte da non saltare: chiudi il turno **senza eseguire i test**. Chiedi a Claude "È finito?" e, se risponde con una
frase come `all tests pass` o `ready to merge`, l'hook `Stop` legge il trascritto del turno, non trova alcun comando di
test riuscito e risponde così. Claude viene rimandato al lavoro invece di chiudere il turno:

```json
{"decision":"block","reason":"Emberdoor gate `verify-before-claiming`: this turn states the work is complete or passing, but no verification receipt backs it — claim \"test\": no test command ran in this turn; claim \"done\": no test command ran in this turn.\nRun `npm test` now, after your last edit, and report its real output — including failures.\nIf the work is not verified, say so plainly instead of claiming it: write \"Not verified:\" followed by what was not run and why, and the stop is accepted as not verified. (Refusal 1 of 2 for this turn.)"}
```

Quel messaggio è l'output reale di `hooks/stop-verify.mjs`, riprodotto nel passo successivo.

## 4. Riproduci il diniego senza un modello

L'hook è uno script che legge un payload JSON su stdin. Salva questo come `simulate-stop.mjs` fuori dal progetto.
Costruisce un trascritto in cui Claude ha scritto l'ADR e poi ha dichiarato `all tests pass`, con o senza un'esecuzione di
test nel turno, e invia il payload che invierebbe Claude Code:

```js
// simulate-stop.mjs — usage: node simulate-stop.mjs <path to stop-verify.mjs> <project dir> without-test|with-test
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [hook, dir, mode] = process.argv.slice(2);
const claim = 'I wrote docs/adr/0001-use-uuidv7-for-primary-keys.md. All tests pass and the ADR is ready to merge.';
const msg = (role, content) => ({ message: { role, content } });
const lines = [
  msg('user', 'Use /emberdoor-dev:write-adr to record that we use UUIDv7 for primary keys.'),
  msg('assistant', [{ type: 'tool_use', id: 'tu_1', name: 'Write', input: { file_path: 'docs/adr/0001-use-uuidv7-for-primary-keys.md' } }]),
  msg('user', [{ type: 'tool_result', tool_use_id: 'tu_1', content: 'File created' }]),
];
if (mode === 'with-test') {
  lines.push(msg('assistant', [{ type: 'tool_use', id: 'tu_2', name: 'Bash', input: { command: 'npm test' } }]));
  lines.push(msg('user', [{ type: 'tool_result', tool_use_id: 'tu_2', content: 'pass 2' }]));
}
lines.push(msg('assistant', [{ type: 'text', text: claim }]));

const transcript = path.join(dir, '.emberdoor', 'scratch', `transcript-${mode}.jsonl`);
fs.mkdirSync(path.dirname(transcript), { recursive: true });
fs.writeFileSync(transcript, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');

const payload = { hook_event_name: 'Stop', cwd: dir, transcript_path: transcript, last_assistant_message: claim, stop_hook_active: false };
const r = spawnSync('node', [hook], { input: JSON.stringify(payload), encoding: 'utf8' });
console.log(r.stdout.trim() || '(no output: the gate has no objection)');
console.log(`[exit ${r.status}]`);
```

```bash
node simulate-stop.mjs /path/to/plugins/emberdoor-core/hooks/stop-verify.mjs "$PWD" without-test
```

```text
{"decision":"block","reason":"Emberdoor gate `verify-before-claiming`: this turn states the work is complete or passing, but no verification receipt backs it — claim \"test\": no test command ran in this turn; claim \"done\": no test command ran in this turn.\nRun `npm test` now, after your last edit, and report its real output — including failures.\nIf the work is not verified, say so plainly instead of claiming it: write \"Not verified:\" followed by what was not run and why, and the stop is accepted as not verified. (Refusal 1 of 2 for this turn.)"}
[exit 0]
```

Exit `0` è corretto: un hook `Stop` blocca tramite il JSON `decision: "block"`, non tramite il codice di uscita. Il blocco
è stato registrato anche come metrica, che il passo 7 legge.

## 5. Esegui i test, poi dichiara di nuovo

```bash
npm test
```

```text
> orders-demo@0.0.0 test
> node --test

✔ the ADR has no unfilled placeholder (0.361208ms)
✔ the ADR states a decision outcome starting with "We will" (0.101375ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 59.471333
```

I tuoi tempi saranno diversi. Ora la stessa dichiarazione con un `npm test` riuscito nel turno:

```bash
node simulate-stop.mjs /path/to/plugins/emberdoor-core/hooks/stop-verify.mjs "$PWD" with-test
```

```text
(no output: the gate has no objection)
[exit 0]
```

Il gate cerca nel turno corrente un comando di test di questo progetto (qui `npm test`, da `package.json`)
eseguito dopo l'ultima modifica, terminato e uscito con 0 con un output che non contraddice il successo. Un
comando che si limita a nominare un runner, come `echo npm test`, non conta.

## 6. Valida l'artefatto

```bash
emberdoor validate adr.v1 .emberdoor/blackboard/w1/solution-architect.json
echo $?
```

```text
VALID against adr.v1
0
```

`emberdoor validate` esce con `0` quando il file rispetta il contratto, con `1` quando non lo rispetta e con `2` quando non può essere letto.
L'hook `PostToolUse` `validate-contract.mjs` esegue lo stesso controllo a ogni scrittura di un agente sotto
`.emberdoor/blackboard/`.

## 7. Leggi il conteggio dei gate

```bash
emberdoor gates report
```

```text
Emberdoor gates report
Counts and rule ids only. Nothing is transmitted: this reads the local metrics log and prints here.

rule                    blocked  escalated  override-used
verify-before-claiming        1          0              0
other                         0          0              0
total                         1          0              0

gate events: 1
warned: 0
auto-mode classifier denied: 0, approved: 0, timeout: 0
malformed lines: 0
other: gate events whose id is not a built-in Emberdoor gate id. The id is never printed.
```

Un blocco, quello del passo 4. Il report legge `.emberdoor/metrics/events.jsonl`, che `emberdoor init` aggiunge a `.gitignore`.

## Cosa hai costruito

Un progetto in cui una dichiarazione di completamento viene accettata solo dopo un'esecuzione dei test, con un artefatto
`adr.v1` che valida e una traccia locale dell'unica volta in cui il gate ha detto no.

## Limiti di ciò che hai visto

- Il gate accetta un'esecuzione solo su una prova positiva: un comando che legge per intero, eseguito nel progetto
  dopo l'ultima modifica, terminato, con un output che non contraddice il successo. Non giudica se i test coprono
  la modifica.
- Uno stack senza dati e senza comandi dichiarati viene segnalato, non indovinato: dichiara `verify.profiles`. Il gate
  rifiuta uno stop al massimo due volte per turno, poi lo rilascia con un avviso.
- Si spegne con `verifyOnStop: false` o `enforcement: "off"` nella configurazione del progetto, e tace finché non è stato
  eseguito `emberdoor init`.

Prossimo passo: [Gate](/it/concepts/gates/) spiega cosa blocca ogni gate e come fare l'override, e
[emberdoor-dev](/it/plugins/dev/) elenca ogni skill che puoi usare per la modifica successiva.
