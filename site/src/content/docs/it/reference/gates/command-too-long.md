---
title: command-too-long
description: "Nega un comando Bash o PowerShell più lungo di 100000 caratteri senza controllarlo."
sidebar:
  order: 11
last_reviewed: "2026-12-25"
---

Nega un comando Bash o PowerShell più lungo di 100000 caratteri senza controllarlo.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | deny |
| Id di override | nessuno |
| Chiave di configurazione | `enforcement: "off"` |

## Quando scatta

La stringa del comando supera `MAX_COMMAND_CHARS` (100000). Ogni regola è lineare nella lunghezza e il limite tiene il controllo dentro il timeout di 15 s dell'hook, perché un gate che scade lascia passare la chiamata.

## Esempio

Input:

```text
echo aaaa... (100001 characters)
```

Risultato (exit 2, stderr):

```text
Emberdoor gate `guard-bash` denied this command without checking it: it is 100006 characters long, above the 100000-character limit a gate can check inside its timeout.
Write the commands to a script file, read it, and run the script instead.
This limit has no override: an override would let through a command no rule has read.
```

## Cosa non intercetta

Nulla viene giudicato per un comando così, quindi la via d'uscita è scrivere i comandi in uno script, leggerlo ed eseguirlo. È un gate senza override, come `secrets` e `verify-before-claiming`: la metrica registra l'id di gate `command-too-long` e `guard-bash.mjs` non consulta `overrides.json` per esso, perché un override lascerebbe passare un comando che nessuna regola ha letto. Una voce `command-too-long` in `overrides.json` non ha alcun effetto.
