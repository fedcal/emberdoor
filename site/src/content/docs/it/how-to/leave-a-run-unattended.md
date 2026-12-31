---
title: Lasciare un'esecuzione senza nessuno presente
description: Fai lavorare Claude Code a orari fissati senza nessuno presente, autorizza in anticipo singole azioni per una sola esecuzione, e leggi che cosa è stato fatto e che cosa ti aspetta.
sidebar:
  order: 22
last_reviewed: "2026-12-31"
---

Usa questa pagina per far lavorare una sessione mentre non ci sei. Ciò che va verso l'esterno, costa denaro, non si può
annullare o appartiene a una professione regolamentata ti aspetta, a meno che tu abbia autorizzato quella singola azione per quella singola esecuzione.

Prerequisiti: i plugin `emberdoor-core` ed `emberdoor-ops`, Node.js 22 o successivo, un progetto in cui hai eseguito
`emberdoor init`, e un tuo pianificatore (cron, launchd, un job di CI). Emberdoor non ha un demone.
`<emberdoor-core>` ed `<emberdoor-ops>` sono le cartelle dei plugin installati.

:::caution
È stato provato con un programma che imita Claude Code, non con una vera sessione `claude -p`. Provalo prima su un progetto
in cui nulla può andare storto, e leggi [che cosa non fa](/it/start/limits/#che-cosa-fa-e-non-fa-unesecuzione-senza-nessuno-presente).
:::

## 1. Scrivi il foglio di esecuzione

Salvalo come `.emberdoor/run-sheets/weekly-review.json`:

```json
{
  "schema": "run-sheet.v1",
  "name": "weekly-review",
  "goal": "Review the open decisions and write reports/week.md",
  "tokenBudget": 50000,
  "schedule": "0 7 * * 1",
  "heartbeatSeconds": 900,
  "tools": ["Read", "Grep", "Write", "Bash"],
  "commands": ["npm test"],
  "actions": [
    {
      "tool": "mcp__mail__send_email",
      "input": { "to": "ann@example.com" },
      "free": ["subject", "body"],
      "howMuch": "once",
      "toWhom": "ann@example.com"
    }
  ],
  "regulated": [{ "path": "reports/vat.md", "act": "tax-return-filing" }]
}
```

- `commands` sono comandi di shell interi che l'esecuzione può usare. Un comando che invia qualcosa all'esterno qui è rifiutato: va in `actions`.
- `actions` sono richieste, non autorizzazioni. `input` contiene i valori esatti a cui la chiamata è vincolata; `free` nomina i valori non controllati. `toWhom` (a chi) e `howMuch` (quanto) devono comparire in `input`, così ciò che leggi è ciò che viene controllato. Per un pagamento, `howMuch` è l'importo.
- `regulated` nomina i file che sono bozze per un professionista.
- `schedule` è un promemoria per te: il tuo pianificatore legge la propria configurazione.

```bash
node <emberdoor-core>/scripts/run-sheet-lint.mjs weekly-review
```

Codice di uscita 0: si può usare. 1: qualcosa non va, per esempio manca `tokenBudget`. 2: il foglio non esiste.

## 2. Autorizza un'azione per la prossima esecuzione

In un tuo terminale, non attraverso Claude Code:

```bash
node <emberdoor-core>/bin/emberdoor.mjs decisions
node <emberdoor-core>/bin/emberdoor.mjs decide d-0123456789 --choose allow --by "Your Name" --expires 2027-01-31
```

La domanda mostra l'esecuzione, lo strumento, l'importo, il destinatario e ogni valore controllato. La risposta vale solo
per quella esecuzione, una volta, fino al giorno che indichi. Se il foglio cambia, non conta più. L'esecuzione successiva chiede di nuovo.

## 3. Avviala dal tuo pianificatore

```bash
cd /path/to/project
node <emberdoor-ops>/scripts/supervise-run.mjs \
  --heartbeat .emberdoor/unattended/weekly-review/heartbeat --seconds 900 --grace 10 \
  -- node <emberdoor-core>/scripts/unattended-run.mjs start weekly-review
[ $? -eq 124 ] && node <emberdoor-core>/scripts/unattended-run.mjs wrap-up weekly-review
```

Se per 900 secondi non c'è alcuna chiamata a uno strumento, il supervisore termina il programma e tutto ciò che ha avviato nel
suo gruppo, e l'ultima riga scrive il resoconto dell'esecuzione fermata. Indica più secondi di quanti ne richieda il tuo comando
più lungo. Per fermare tu un'esecuzione, invia TERM al supervisore.

## 4. Leggi che cosa è successo

L'esecuzione stampa il resoconto e lo conserva in `.emberdoor/unattended/weekly-review/wrap-up-1.json`: i file scritti, ogni
azione autorizzata con la persona che l'ha autorizzata, che cosa aspetta, i file in attesa di un professionista, e i token
quando Claude Code li comunica. Codice di uscita 0: niente richiede il tuo intervento. 1: qualcosa sì. 2: l'esecuzione non è partita.

Ciò che aspetta è anche in `emberdoor decisions`. Fallo tu, oppure chiedilo in un foglio successivo, poi rispondi `noted`.
