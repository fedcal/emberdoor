---
title: emberdoor-security
description: "Defensive security operations: every alert ends in one disposition and every escalation is complete."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`emberdoor-security` is `incubating` and off by default. Its first part is the alert queue. It contains no offensive
tool and no offensive skill.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-security@emberdoor
/plugin enable emberdoor-security@emberdoor
```
<!-- gen:enable:end -->

## Triage your alerts

Run `/emberdoor-security:triage-alerts` with the alerts you saved or pasted. Each alert ends as `true-positive`,
`benign-true-positive`, `false-positive`, `duplicate` or `escalated`, with one line saying what was looked at.

First choose three limits under `security.alertQueue` in your project configuration: `maxOpenAgeHours`,
`maxFalsePositives` and `escalationMaxHours`. There is no default. Then:

```bash
emberdoor.mjs register check alert-queue
```

| Finding | Meaning |
|---|---|
| `open-too-long` | no disposition within your limit |
| `disposed-without-evidence` | closed with nothing that says why |
| `rule-needs-tuning` | the same rule was a false positive more often than your limit, with no change recorded |
| `escalation-incomplete` | missing who has it, what is affected, what was collected or what was not done |
| `escalation-unanswered` | escalated longer ago than your limit, with no incident record and not closed |

The check exits 0 when clean, 1 with findings and 2 when it cannot measure.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|

| Agent | Use it when | Writes |
|---|---|---|
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `triage-alerts` | `/emberdoor-security:triage-alerts` (no arguments) | `/emberdoor-security:triage-alerts` |

| Skill | Use it when | Input → output |
|---|---|---|
| `triage-alerts` | Use when alerts arrive and nobody can tell the ignored ones from the judged ones. Defensive only, it reads saved alerts and logs, changes nothing and probes nothing. Not for writing detection rules or running an incident. | saved alerts -> alert-queue register, escalations as handoffs |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `triage-alerts` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `mcp:blackboard_write`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Never

It never claims that a system is secure, monitored or free of compromise. A clean check does not say a disposition
is correct or that every alert reached the queue.

Not there yet: the security programme plan, the cloud posture check, hunt and tabletop records, the purple loop and
the cryptographic inventory.
