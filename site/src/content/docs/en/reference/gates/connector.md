---
title: connector
description: "Asks you to confirm an MCP tool call classified outward or irreversible; under scale: enterprise it denies without a two-person attestation."
sidebar:
  order: 21
last_reviewed: "2026-12-24"
---

Asks you to confirm an MCP tool call classified outward or irreversible; under `scale: enterprise` it denies without a two-person attestation.

## At a glance

| | |
|---|---|
| Hook script | `connector-gate.mjs` |
| Registered on | `PreToolUse` (matcher `mcp__.*`, 15 s) |
| Decision | ask at `gate` and at `warn`; deny under `scale: enterprise` without an approver |
| Override id | none |
| Config switch | `connectors.gate: false` |

## When it fires

Matcher `mcp__.*`. `data/outward-tools.json` classifies the tool name; `outward` and `irreversible` ask, `local` and `read` give no opinion, and a name the table does not know is outward. `connectors.toolClasses` in `config.json` adds patterns. The metric ids are `connector` (ask) and `connector-approver` (deny). Under `enterprise`, `.emberdoor/approvals.json` must hold an unexpired `{tool, preparer, approver, expires, ref}` entry with an approver different from the preparer, in every governing `.emberdoor/`; the call is then still asked.

## Example

Input:

```text
mcp__acme__send_invoice
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor connector gate (Tier 2): mcp__acme__send_invoice is classified outward — its operation \"send_invoice\" carries a write or send verb. A third party can observe this call. Confirm it only if you meant it; when it runs, emberdoor-business writes one action-ledger row (tool name and outcome, never its arguments).\nIn headless mode (claude -p) this confirmation cannot be shown, so the call is denied: run it in an interactive session, or, if this tool only reads, classify it under connectors.toolClasses.read in .emberdoor/config.json, a change reviewed in git."}}
```

## Does not catch

Off only with `connectors.gate: false` or `enforcement: "off"`; `warn` still asks. In headless mode (`claude -p`, `default` and `dontAsk` modes, measured on Claude Code 2.1.337) the ask becomes a denial; `bypassPermissions` was not measured. An attestation records who said they approved; it does not authenticate them. Tool arguments never appear in the message or in any file the hook writes.
