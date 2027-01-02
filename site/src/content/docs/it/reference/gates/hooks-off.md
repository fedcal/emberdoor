---
title: hooks-off
description: "Chiede conferma prima di una modifica alle impostazioni di Claude Code che spegne gli hook o un plugin di Emberdoor."
sidebar:
  order: 22
last_reviewed: "2027-01-02"
---

Chiede conferma prima di una modifica alle impostazioni di Claude Code che spegne gli hook o un plugin di Emberdoor.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-write.mjs`, `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | ask con `gate` e con `warn` (comando iniettato da una skill: deny) |
| Id di override | nessuno |
| Chiave di configurazione | `enforcement: "off"` |

## Quando scatta

Una Write o una Edit lascia un file di impostazioni con `disableAllHooks` attivo, o con un plugin di Emberdoor a `false` in `enabledPlugins` o senza più la sua voce, quando prima era attivo; oppure lo lascia come JSON non valido. La domanda arriva anche per un file di cui non si può leggere il testo precedente, a meno che la modifica lasci attivi i plugin di Emberdoor. Per un comando di shell che scrive un file del genere la domanda arriva negli stessi casi, e anche quando il comando non dice che cosa conterrà il file (`cp`, `sed -i`, `jq … > file`): gli strumenti Write ed Edit lo dicono. La domanda arriva anche per un file di impostazioni nominato in una cartella che il comando non dice. Arriva anche per un comando che sostituisce, riempie o toglie per intero la cartella `.claude` (`cp -r a/. .claude/`, `rm -r .claude`), e per `claude plugin disable`, `uninstall` o `marketplace remove` di un plugin di Emberdoor, anche quando lo avvia un altro programma, come `timeout` o `npx`, o quando il comando non dice il nome. I file sono quelli che valgono nella sessione: `.claude/settings.json` e `.claude/settings.local.json` del progetto e delle cartelle sopra, quello dell'utente e quelli gestiti. Ogni altra modifica passa.

Ogni gate di Emberdoor è un hook: con gli hook spenti niente controlla più niente, nemmeno questo gate. In una sessione che nessuno guarda (`claude -p`) la domanda è un rifiuto.

## Esempio

Input:

```text
Write .claude/settings.local.json
{"disableAllHooks": true}
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `hooks-off`: This change to `.claude/settings.local.json` sets `disableAllHooks`. Every gate of Emberdoor is a hook, so from then on none of them checks a command or a write, and nothing says so. This rule has no override. If the gates are in the way, say which one and why, and let the person decide.\nIn a session that nobody watches, this question is a refusal."}}
```

## Cosa non intercetta

Un file scritto da un programma che il comando avvia, una patch, un archivio estratto nella cartella, un collegamento a essa, `claude --settings` per un'altra sessione, un modo di eseguire `claude plugin` che il testo del comando non mostra, la cartella in cui Claude Code tiene i plugin svuotata o modificata, e una modifica fatta a mano. Una modifica avvenuta non viene registrata: lo è solo la domanda. Dopo, nessun hook gira che possa dirlo.
