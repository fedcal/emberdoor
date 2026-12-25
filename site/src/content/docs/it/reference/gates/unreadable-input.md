---
title: unreadable-input
description: "Nega una chiamata il cui payload dell'hook non si può leggere."
sidebar:
  order: 13
last_reviewed: "2026-12-24"
---

Nega una chiamata il cui payload dell'hook non si può leggere.

## In breve

| | |
|---|---|
| Script dell'hook | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` |
| Registrato su | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s); `PreToolUse` (matcher `Write\|Edit\|NotebookEdit`, 15 s); `PreToolUse` (matcher `mcp__.*`, 15 s) |
| Decisione | deny con `gate` e con `warn` |
| Id di override | nessuno |
| Chiave di configurazione | `enforcement: "off"` |

## Quando scatta

stdin è vuoto, non è JSON valido, non è un oggetto JSON, o manca il campo che il gate legge (`tool_input.command` per Bash, `tool_input.file_path` e il campo di testo per Write, `tool_name` per i connettori). Un gate che lancia un'eccezione viene negato allo stesso modo, citando solo il tipo di errore.

## Esempio

Input:

```text
{"tool_name":"Bash","tool_input":{}}
```

Risultato (exit 2, stderr):

```text
Emberdoor gate `guard-bash` denied this tool call because its hook input was unreadable: tool_input.command is missing or not a string.
A gate that cannot see what it is gating fails closed instead of letting the call through.
Top-level fields received: tool_name, tool_input.
Claude Code sends a JSON object carrying every field this gate reads. If this session runs in another tool that imports .claude/ hooks (its payload is not the Claude Code shape), Emberdoor's gates do not support that tool yet. Tell the person running this session; what they can do is described at https://emberdoor.federicocalo.dev/en/reference/hooks/.
```

## Cosa non intercetta

Non scatta mai prima di `emberdoor init`, con `enforcement: "off"` o (per il gate dei connettori) con `connectors.gate: false`. `enforcement: "warn"` non lo ammorbidisce. Non esiste un id di override. Il payload di uno strumento diverso da Claude Code è fuori da ciò che i gate supportano. Un payload illeggibile non nomina alcuna directory di lavoro, quindi il progetto viene cercato in `CLAUDE_PROJECT_DIR` e poi nella directory di lavoro del processo dell'hook. Quando nessuna delle due sta in un progetto inizializzato il gate resta in silenzio, per scelta: non si trova alcun progetto le cui regole possano valere. Dentro un progetto, o con `CLAUDE_PROJECT_DIR` che ne nomina uno, ogni payload illeggibile viene negato.
