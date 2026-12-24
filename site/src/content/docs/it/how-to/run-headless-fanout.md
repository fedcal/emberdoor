---
title: Eseguire un fan-out headless
description: "Esegui un processo Claude Code per ogni voce di un elenco con plugins/foundry-core/scripts/fanout.mjs e leggi il file dei risultati e il codice di uscita."
last_reviewed: "2026-12-24"
---

Usalo quando un elenco è troppo grande per il contesto di una sola sessione, o quando la CI deve eseguire lo stesso prompt su molti file. Ogni voce ha il proprio processo `claude -p`, il proprio contesto e una lista di strumenti consentiti. I risultati vanno in un file JSON, mai di nuovo in una conversazione padre.

## Prerequisiti

- Node.js e una CLI `claude` autenticata nel `PATH`. Senza, ogni voce fallisce con ``the `claude` CLI was not found on PATH``.
- Un file JSON con un array non vuoto di stringhe o oggetti (o l'array su stdin con `--items -`).

## Passi

1. Crea l'elenco.

   ```bash
   echo '["src/a.js","src/b.js"]' > files.json
   ```

2. Controlla i comandi senza eseguirli. `--dry-run` stampa ogni chiamata `claude` su stderr e scrive comunque il file dei risultati.

   ```bash test=true
   node plugins/foundry-core/scripts/fanout.mjs --items files.json \
     --prompt "Audit {{item}} for missing auth checks" --concurrency 2 --dry-run
   ```

   Output reale, in una cartella pulita:

   ```text
   fanout: 2 items, concurrency 2, tools "Read,Grep,Glob"
   [dry-run] claude -p "Audit src/a.js for missing auth checks" --output-format json --allowedTools Read,Grep,Glob
   [dry-run] claude -p "Audit src/b.js for missing auth checks" --output-format json --allowedTools Read,Grep,Glob
   fanout: wrote fanout-results.json — 2 succeeded, 0 failed
   ```

3. Eseguilo davvero: togli `--dry-run`. Ogni processo gira con `--output-format json` e con la lista di strumenti indicata.

4. Leggi `fanout-results.json` e controlla il codice di uscita.

## Opzioni

| Flag | Predefinito | Significato |
|---|---|---|
| `--items <file\|->` | obbligatorio | Array JSON di stringhe o oggetti; `-` legge stdin |
| `--prompt "<modello>"` | obbligatorio | `{{item}}` diventa la stringa, o il JSON di un oggetto; `{{index}}` diventa la posizione da zero |
| `--concurrency <n>` | `4` | Processi paralleli. Un valore che non è un intero positivo stampa un avviso e usa 4 |
| `--allowed-tools "<elenco>"` | `Read,Grep,Glob` | Passato a `claude --allowedTools` |
| `--mcp-config <file>` | nessuno | Passato a `claude --mcp-config` |
| `--model <modello>` | nessuno | Passato a `claude --model` |
| `--out <file>` | `fanout-results.json` | Dove scrivere i risultati |
| `--dry-run` | spento | Stampa i comandi, non esegue nulla |
| `--help` | | Stampa l'uso ed esce con 0. Senza `--prompt` o `--items` stampa l'uso ed esce con 1 |

## File dei risultati e codice di uscita

Il file è `{ "items": <n>, "failures": <n>, "results": [...] }`. Ogni risultato, in ordine di input, è:

- successo: `{ "item": <etichetta>, "ok": true, "result": ... }`, dove `result` è il campo `result` del JSON della CLI, o l'intero payload se manca, o `{ "raw": <testo> }` se stdout non è JSON;
- errore: `{ "item": <etichetta>, "ok": false, "error": <primi 2000 caratteri di stderr, oppure "exit <codice>"> }`.

L'etichetta di una voce oggetto è `id`, altrimenti `name`, altrimenti `item-<indice>`.

Lo script esce con 1 se almeno una voce è fallita, altrimenti con 0. Un dry run esce con 0 e scrive voci `{ "item", "dryRun": true }`.

## Limiti

- Le voci sono indipendenti. Non ci sono retry, timeout né stato condiviso tra processi.
- I gate di Foundry girano in ogni processo figlio come in una sessione, ma nessuno può rispondere a un `ask`: in `claude -p` la conferma del gate dei connettori diventa un rifiuto (misurato su Claude Code 2.1.337, modalità di permesso `default` e `dontAsk`; vedi [connector](/foundry/it/reference/gates/connector/)).
- Tieni minima la lista di strumenti. Quella predefinita è di sola lettura; aggiungi `Write` o `Bash` solo per voci di cui ti fidi.
