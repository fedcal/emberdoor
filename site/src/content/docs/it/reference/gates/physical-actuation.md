---
title: physical-actuation
description: "Chiede conferma prima dei comandi di shell in elenco che possono raggiungere una macchina: scrivere il firmware su una scheda, avviare il programma di un robot, mandare un messaggio su un bus o su una porta seriale."
sidebar:
  order: 20
last_reviewed: "2026-12-31"
---

Chiede conferma prima dei comandi di shell in elenco che possono raggiungere una macchina: scrivere il firmware su una scheda, avviare il programma di un robot, mandare un messaggio su un bus o su una porta seriale.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | ask a ogni livello di `enforcement`; deny con `industry.actuation: "deny"` |
| Id di override | nessuno |
| Chiave di configurazione | `product.physical-actuation: false`, decided by a person |

## Quando scatta

Il comando contiene un programma di `data/actuation-patterns.json` con la parola che lo fa agire (`esptool.py write_flash`, `pio run -t upload`, `ros2 launch`, `cansend`, `make flash`), oppure scrive su una porta seriale, un bus o un pin sotto `/dev` o `/sys/class`. Virgolette, `bash -c`, `ssh`, `$( … )`, `sudo`, `env`, `timeout`, `docker exec`, `npx` e `uv run` vengono attraversati, e una variabile assegnata nella stessa riga viene sostituita. Per un programma indicato con un'altra variabile la conferma viene chiesta quando le sue parole dicono che cosa fa (`$TOOL write_flash`), e sempre in un progetto che ha dichiarato una macchina. Per `emberdoor robotics simulate` viene chiesta quando il comando che hai configurato avvia il programma di un robot. Parole generiche come `make upload` contano solo se il profilo del progetto dice che muove qualcosa, che produce firmware o che è un robot. La conferma viene chiesta a ogni livello di `enforcement`, anche con `off`, perché la regola ha una sua impostazione: `industry.actuation` vale `ask` o `deny`. La richiesta nomina le decisioni ancora aperte dei pacchetti di settore che hai scelto e dice se una simulazione copre il codice di controllo così com'è ora. Per un progetto finisce quando una persona scrive `product.physical-actuation: false` nel profilo, con il suo nome, il giorno e il motivo; anche per la scrittura di quel profilo da parte di un agente viene chiesta conferma, e così per una cartella spostata, copiata, collegata o estratta al suo posto.

## Esempio

Input:

```text
esptool.py write_flash 0x0 fw.bin
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `physical-actuation`: `esptool.py` writes or erases the flash of an ESP board. It can move, heat, switch or restart something in the physical world.\nEmberdoor sees the command, not the machine: it cannot tell a simulator from hardware, or whether somebody is near it. Say yes only if you are ready to stop it.\nIf nothing here can move, a person writes \"product.physical-actuation\": false with their name, the day and the reason in .emberdoor/compliance/profile.json (\"provenance\": decidedBy, decidedOn, reason), and this question ends."}}
```

## Cosa non intercetta

Un programma che non è in elenco, uno avviato da uno script (`./flash.sh`, `python drive.py`), un comando passato a una shell come testo (`echo west flash | bash`), e quello che fa uno strumento diverso dalla shell. Aggiungi i tuoi comandi a `industry.actuationCommands`. Un repository che cloni può portare un profilo che dice già di no, con un nome: il gate legge il nome e non può dimostrare chi lo ha scritto. Con `enforcement: "off"` per la scrittura del profilo non viene chiesta conferma. La regola vede il comando e non la macchina: non distingue un simulatore dall'hardware e non sa se c'è qualcuno vicino. In modalità headless (`claude -p`) la richiesta è un diniego. Non esiste un override. Più variabili dello stesso comando che insieme hanno oltre 400 combinazioni di valori vengono lette con ogni valore una volta, non in ogni combinazione.
