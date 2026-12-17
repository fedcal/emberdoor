---
title: subagent-firewall
description: "Sends a subagent back when its final message is over three times handoffSummaryTokenBudget."
sidebar:
  order: 19
last_reviewed: "2026-12-17"
---

Sends a subagent back when its final message is over three times `handoffSummaryTokenBudget`.

## At a glance

| | |
|---|---|
| Hook script | `subagent-firewall.mjs` |
| Registered on | `SubagentStop` (matcher `-`, 15 s) |
| Decision | block (strike-check: add context at `warn`) |
| Override id | none |
| Config switch | `enforcement: "off"` |

## When it fires

The message is longer than `3 x handoffSummaryTokenBudget` estimated tokens (characters / 4, rounded up; 900 with the default 300), the project ran `foundry init`, and `enforcement` is not `off`. It also runs at `warn`. Every return is recorded as `subagent_return`.

## Example

Input:

```text
SubagentStop with a 3700-character last message
```

Result (exit 0, stdout):

```text
{"decision":"block","reason":"Foundry context firewall: this subagent returned ~925 tokens, over the 900-token hard limit (target: 300).\n\nWrite the full output to the blackboard with the `blackboard_write` tool of the `foundry` MCP server, then reply with only:\n- the artifact path\n- a summary of at most 300 tokens\n- any blocking question\n\nDo not paste file contents, diffs or long listings into your reply."}
```

## Does not catch

It measures size, not content: a 900-token reply of padding passes. It does not read the blackboard file. No override id; set `handoffSummaryTokenBudget` higher or `enforcement: "off"`.
