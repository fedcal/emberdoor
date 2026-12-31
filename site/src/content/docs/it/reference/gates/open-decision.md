---
title: open-decision
description: "Chiede conferma prima dei comandi in elenco che preparano un rilascio mentre è aperta una decisione che trattiene i rilasci."
sidebar:
  order: 22
last_reviewed: "2026-12-31"
---

Chiede conferma prima dei comandi in elenco che preparano un rilascio mentre è aperta una decisione che trattiene i rilasci.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decisione | ask con `gate` e con `warn` |
| Id di override | nessuno |
| Chiave di configurazione | `industry.packs` unset (default) |

## Quando scatta

Il progetto nomina un pacchetto di settore in `industry.packs`, quel pacchetto ha una domanda a cui risponde solo una persona (per il software sanitario: a che cosa è destinato?), nessuno ha registrato una risposta con nome e giorno (una risposta che toglie le altre domande deve anche dire su che cosa si basa), e il comando crea un tag, un rilascio o un pacchetto pubblicato: `git tag v1.0.0`, `git push --tags`, `gh release create`, `npm publish`, `docker push`, uno script chiamato `release` o `publish`, e simili. Lo trattiene anche una risposta registrata che dice no, e un profilo che dice il contrario della decisione.

## Esempio

Input:

```text
git tag v1.0.0
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `open-decision`: This command prepares a release, and a question that holds releases is open:\n- healthcare d1: What is this software intended for? Is it a medical purpose: diagnosis, prevention, monitoring, prediction, prognosis, treatment or alleviation of disease; the same, or compensation, for an injury or a disability; the study or change of the body or of a process in it; information from samples of the body? For the product owner. Nobody has recorded an answer.\nThe person named there writes the answer in .emberdoor/industry/decisions/ (`emberdoor industry decisions new <pack> <decision>` makes the empty form). Emberdoor never answers it."}}
```

## Cosa non intercetta

Un rilascio fatto da una pagina web o da una pipeline, e un comando di pubblicazione che non conosce. Legge il nome nel documento e non può dimostrare chi lo ha scritto. `enforcement: "off"` lo spegne. In modalità headless (`claude -p`) la richiesta è un diniego.
