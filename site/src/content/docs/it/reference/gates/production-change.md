---
title: production-change
description: "Chiede conferma prima di un comando che cambia la tua produzione, come l'ha elencato il tuo progetto, quando nessuna modifica concordata lo copre in quel momento."
sidebar:
  order: 29
last_reviewed: "2027-01-02"
---

Chiede conferma prima di un comando che cambia la tua produzione, come l'ha elencato il tuo progetto, quando nessuna modifica concordata lo copre in quel momento.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-test-authorization.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | ask, qualunque sia `enforcement` (comando iniettato da una skill: deny) |
| Id di override | nessuno |
| Chiave di configurazione | `service.changeGate.enabled: false` (default) |

## Quando scatta

È spento finché `service.changeGate` in `.emberdoor/config.json` non ha `"enabled": true` e un elenco dei tuoi comandi, ciascuno con il suo sistema. Un comando Bash, Monitor o PowerShell che ne esegue uno è allora confrontato con il registro `production-changes`. Con una modifica concordata, o un'emergenza aperta con un motivo, che nomina il sistema ed è nel suo orario, il comando prosegue senza domande da questo gate, e una riga con l'id della modifica va in `.emberdoor/audit/actions.jsonl`. Senza, la conferma viene chiesta, e la domanda dice che cosa manca. Viene chiesta anche quando la parola che decide sta in una variabile, quando l'esecuzione parte più tardi, e quando il comando è troppo lungo per essere letto e contiene le parole di uno elencato. Un'impostazione che non si può usare fa chiedere conferma per ogni comando di shell, finché non è corretta.

Un comando che una skill inietta mentre si carica non può chiedere conferma, quindi lì è un diniego; in modalità headless (`claude -p`) la richiesta è un diniego. `enforcement` e `overrides.json` non cambiano questo gate. [Il plugin per i servizi](/it/plugins/service/#chiedere-prima-di-una-modifica-in-produzione) spiega l'elenco e il registro.

## Esempio

Input:

```text
npm run deploy:prod
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `production-change`: this changes production, as this project has written it (\"npm run deploy:prod\" on shop), and no agreed change covers it now.\n- no change is recorded: the register production-changes does not exist\nWhat to do: write the change in the register production-changes (`emberdoor register show production-changes`) and let a person agree to it, or say yes here if this change is meant now. For an emergency, write a row of the kind \"emergency\" with its reason."}}
```

## Cosa non intercetta

Un comando che non hai elencato, ciò che uno script o un task esegue al suo interno, un programma rinominato, un nome composto a pezzi, e il contesto scelto prima da uno strumento, a meno che tu non ometta `when`. Giudica il momento in cui il comando è dato. Confronta ciò che è scritto: chi può scrivere nel progetto può scrivere una modifica.
