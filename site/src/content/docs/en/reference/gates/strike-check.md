---
title: strike-check
description: "Notices a pilot subagent whose reply lacks the STRIKE: trace line of the lateral protocol."
sidebar:
  order: 22
last_reviewed: "2026-12-24"
---

Notices a pilot subagent whose reply lacks the `STRIKE:` trace line of the lateral protocol.

## At a glance

| | |
|---|---|
| Hook script | `strike-check.mjs` |
| Registered on | `SubagentStop` (matcher `-`, 10 s) |
| Decision | by `lateralStrike`: `block` blocks, `warn` adds context |
| Override id | none |
| Config switch | `lateralStrike: "off"` (default) |

## When it fires

Only when all hold: `emberdoor init` ran, `lateral.enabled` is `true`, `lateralStrike` is `warn` or `block`, the agent is listed in `data/lateral-pilot.json`, `stop_hook_active` is not set, and the reply has neither `STRIKE: skip (clear) - <why>` nor `STRIKE: scan - <path>`. At `warn` it adds context for the subagent; at `block` it denies the stop. It records `strike_trace`.

## Example

Input:

```text
SubagentStop for emberdoor-dev:solution-architect, reply "Done. I recommend option B.", lateralStrike "warn"
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"SubagentStop","additionalContext":"Emberdoor lateral protocol: this reply has no `STRIKE:` line. End it with `STRIKE: skip (clear) - <why, 15 words or fewer>` if the task was clear, or `STRIKE: scan - <path>` after writing the strike.v1 record with blackboard_write under the agent name \"solution-architect.strike\". See emberdoor-core references/lateral-strike.md."}}
```

## Does not catch

It ships at `lateralStrike: "off"` and does nothing. It checks that the line exists, not that the scan behind it is sound (`strikeProblems` in `lib/strike.mjs` does that for records). Agents outside the pilot list are never checked. The `block` mode is not enabled anywhere by default.
