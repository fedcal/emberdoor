---
title: subagent-firewall
description: "Rimanda indietro un subagente il cui messaggio finale supera tre volte handoffSummaryTokenBudget."
sidebar:
  order: 19
last_reviewed: "2026-12-24"
---

Rimanda indietro un subagente il cui messaggio finale supera tre volte `handoffSummaryTokenBudget`.

## In breve

| | |
|---|---|
| Script dell'hook | `subagent-firewall.mjs` |
| Registrato su | `SubagentStop` (matcher `-`, 15 s) |
| Decisione | block (strike-check: aggiunge contesto con `warn`) |
| Id di override | nessuno |
| Chiave di configurazione | `enforcement: "off"` |

## Quando scatta

Il messaggio è più lungo di `3 x handoffSummaryTokenBudget` token stimati (caratteri / 4, arrotondato per eccesso; 900 con il valore predefinito 300), il progetto ha eseguito `foundry init` ed `enforcement` non è `off`. Gira anche con `warn`. Ogni ritorno è registrato come `subagent_return`.

## Esempio

Input:

```text
SubagentStop with a 3700-character last message
```

Risultato (exit 0, stdout):

```text
{"decision":"block","reason":"Foundry context firewall: this subagent returned ~925 tokens, over the 900-token hard limit (target: 300).\n\nWrite the full output to the blackboard with the `blackboard_write` tool of the `foundry` MCP server, then reply with only:\n- the artifact path\n- a summary of at most 300 tokens\n- any blocking question\n\nDo not paste file contents, diffs or long listings into your reply."}
```

## Cosa non intercetta

Misura la dimensione, non il contenuto: una risposta di 900 token di riempitivo passa. Non legge il file della blackboard. Nessun id di override; alza `handoffSummaryTokenBudget` o usa `enforcement: "off"`.
