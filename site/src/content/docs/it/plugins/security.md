---
title: emberdoor-security
description: "Sicurezza operativa difensiva: ogni allarme arriva a un esito e ogni escalation è completa."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`emberdoor-security` è `incubating` e spento di default. La sua prima parte è la coda degli allarmi. Non contiene
strumenti né skill offensive.

## Abilitarlo

<!-- gen:enable:start -->
Installalo e abilitalo con le tre righe qui sotto. Il plugin ha `defaultEnabled: false`: finché non esegui `/plugin enable` non carica nulla, e dipende da `emberdoor-core`, che l'installazione porta con sé. Poi riavvia Claude Code o esegui `/reload-plugins`.

```text title="Prompt di Claude Code"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-security@emberdoor
/plugin enable emberdoor-security@emberdoor
```
<!-- gen:enable:end -->

## Smistare gli allarmi

Esegui `/emberdoor-security:triage-alerts` con gli allarmi che hai salvato o incollato. Ogni allarme finisce come
`true-positive`, `benign-true-positive`, `false-positive`, `duplicate` o `escalated`, con una riga che dice cosa è
stato guardato.

Prima scegli tre limiti sotto `security.alertQueue` nella configurazione del progetto: `maxOpenAgeHours`,
`maxFalsePositives` ed `escalationMaxHours`. Non esiste un valore predefinito. Poi:

```bash
emberdoor.mjs register check alert-queue
```

| Rilievo | Significato |
|---|---|
| `open-too-long` | nessun esito entro il tuo limite |
| `disposed-without-evidence` | chiuso senza nulla che dica perché |
| `rule-needs-tuning` | la stessa regola è stata un falso positivo più volte del tuo limite, senza una modifica registrata |
| `escalation-incomplete` | manca chi lo ha in carico, cosa è coinvolto, cosa è stato raccolto o cosa non è stato fatto |
| `escalation-unanswered` | inoltrato da più tempo del tuo limite, senza scheda di incidente e non chiuso |

Il controllo esce con 0 se è pulito, 1 con rilievi e 2 quando non può misurare.

## Agenti

<!-- gen:agents:start -->
| Agente | Modello | Effort | Turni max | Strumenti | Note |
|---|---|---|---|---|---|

| Agente | Quando usarlo | Scrive |
|---|---|---|
<!-- gen:agents:end -->

## Skill

<!-- gen:skills:start -->
| Skill | Invocazione | Esempio |
|---|---|---|
| `triage-alerts` | `/emberdoor-security:triage-alerts` (nessun argomento) | `/emberdoor-security:triage-alerts` |

| Skill | Quando usarlo | Input → output |
|---|---|---|
| `triage-alerts` | Use when alerts arrive and nobody can tell the ignored ones from the judged ones. Defensive only, it reads saved alerts and logs, changes nothing and probes nothing. Not for writing detection rules or running an incident. | saved alerts -> alert-queue register, escalations as handoffs |

| Skill | Modello | Effort | Invocata da | Strumenti | Agente dichiarato | Fork |
|---|---|---|---|---|---|---|
| `triage-alerts` | `sonnet` | `medium` | tu o Claude | Strumenti consentiti: `Read`, `Grep`, `Glob`, `mcp:blackboard_write`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code legge `agent` insieme a `context: fork`. Dove la colonna Fork dice no, la skill nomina l'agente soltanto nel proprio testo.
<!-- gen:skills:end -->

## Hook

<!-- gen:hooks:start -->
Questo plugin non registra hook.
<!-- gen:hooks:end -->

## Mai

Non afferma mai che un sistema è sicuro, sorvegliato o non compromesso. Un controllo pulito non dice che un esito è
corretto né che ogni allarme è arrivato in coda.

Non ci sono ancora: il piano del programma di sicurezza, il controllo della postura cloud, le schede di caccia e
delle esercitazioni, il ciclo purple e l'inventario crittografico.
