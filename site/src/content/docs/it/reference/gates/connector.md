---
title: connector
description: "Chiede conferma per una chiamata a uno strumento MCP classificato outward o irreversible; con scale: enterprise nega senza un'attestazione a due persone."
sidebar:
  order: 21
last_reviewed: "2026-12-24"
---

Chiede conferma per una chiamata a uno strumento MCP classificato outward o irreversible; con `scale: enterprise` nega senza un'attestazione a due persone.

## In breve

| | |
|---|---|
| Script dell'hook | `connector-gate.mjs` |
| Registrato su | `PreToolUse` (matcher `mcp__.*`, 15 s) |
| Decisione | ask con `gate` e con `warn`; deny con `scale: enterprise` senza approvatore |
| Id di override | nessuno |
| Chiave di configurazione | `connectors.gate: false` |

## Quando scatta

Matcher `mcp__.*`. `data/outward-tools.json` classifica il nome dello strumento; `outward` e `irreversible` chiedono, `local` e `read` non danno parere, e un nome ignoto alla tabella è outward. `connectors.toolClasses` in `config.json` aggiunge pattern. Gli id nelle metriche sono `connector` (ask) e `connector-approver` (deny). Con `enterprise`, `.emberdoor/approvals.json` deve avere una voce `{tool, preparer, approver, expires, ref}` non scaduta con approvatore diverso dal preparatore, in ogni `.emberdoor/` che governa; la chiamata viene poi comunque chiesta.

## Esempio

Input:

```text
mcp__acme__send_invoice
```

Risultato (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor connector gate (Tier 2): mcp__acme__send_invoice is classified outward — its operation \"send_invoice\" carries a write or send verb. A third party can observe this call. Confirm it only if you meant it; when it runs, emberdoor-business writes one action-ledger row (tool name and outcome, never its arguments).\nIn headless mode (claude -p) this confirmation cannot be shown, so the call is denied: run it in an interactive session, or, if this tool only reads, classify it under connectors.toolClasses.read in .emberdoor/config.json, a change reviewed in git."}}
```

## Cosa non intercetta

Si spegne solo con `connectors.gate: false` o `enforcement: "off"`; `warn` chiede comunque. In modalità headless (`claude -p`, modi `default` e `dontAsk`, misurato su Claude Code 2.1.337) la richiesta diventa un rifiuto; `bypassPermissions` non è stato misurato. Un'attestazione registra chi ha dichiarato di approvare; non lo autentica. Gli argomenti dello strumento non compaiono mai nel messaggio né in file scritti dall'hook.
