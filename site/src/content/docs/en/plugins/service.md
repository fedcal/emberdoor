---
title: emberdoor-service
description: "Service management: what each running service promises, and a readiness review before it is declared in service."
sidebar:
  order: 12
last_reviewed: "2026-12-24"
---

`emberdoor-service` is `incubating` and off by default. It needs the `landscape` register of `emberdoor-dev`, which it
installs as a dependency.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core, emberdoor-dev`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-service@emberdoor
/plugin enable emberdoor-service@emberdoor
```
<!-- gen:enable:end -->

## Take a system into operation

Run `/emberdoor-service:transition-to-run`. It keeps two registers.

| Register | One row is |
|---|---|
| `services` | a service: its system, owner, hours, objectives, support path, restore runbook, dependencies |
| `readiness` | one of seven things a service needs: objectives, alert route, tested restore, rehearsed rollback, runbook, reachable owner, known errors |

```bash
emberdoor.mjs register check services
emberdoor.mjs register check readiness
```

A system marked `run` in the landscape with no service entry is a finding. In the readiness review a line is either
`evidence-present`, with a file or a command output, or a `gap`. A gap is a finding until a person accepts it with a
reason and an end date. A service declared `in-service` with no review is a finding too.

The checks exit 0 when clean, 1 with findings and 2 when they cannot measure.

When a run has both findings and something it could not measure, it exits 2 and the findings are still printed.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `service-manager` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `service-manager` | Use when a system is about to be, or already is, relied on by someone other than its author: its service definition, readiness review and periodic review. Do not use to set objectives (sre-planner), deploy, run an incident, or write a change record. | `handoff.v2` → `.emberdoor/blackboard/<wave>/service-manager.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `review-service` | `/emberdoor-service:review-service` (no arguments) | `/emberdoor-service:review-service` |
| `transition-to-run` | `/emberdoor-service:transition-to-run` (no arguments) | `/emberdoor-service:transition-to-run` |

| Skill | Use it when | Input → output |
|---|---|---|
| `review-service` | Use for a monthly service review, after a deployment, or when the same thing broke twice. It deploys and repairs nothing. | tracker-item.v1 export, incident rows, addresses to look at -> report, live check, problems register, exit codes |
| `transition-to-run` | Use before declaring a system in service, or when a system others use has no written contract. Not for writing the objectives (use define-slo), deploying, or running an incident. | landscape, runbooks and SLO files -> services and readiness registers |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `review-service` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `transition-to-run` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Never

It never states an availability figure it did not compute from your own records, and it operates nothing while you
are away. A clean check does not say the evidence is good enough.

## Review a running service

`/emberdoor-service:review-service` looks back. Every limit is your choice, and none has a default.

- `service-level-report.mjs --file <items.json>` reads a saved export of your tracker: incidents by severity, the time to a
  first response and to a restore, and the changes followed by an incident. Each figure stands with its number of cases.
  An item belongs to a service by the label `service:<id>`. Times are the minutes inside `service.hours`:
  `"always"`, or for example `{ "timeZone": "Europe/Rome", "days": ["mon", "tue", "wed", "thu", "fri"], "from": "09:00", "to": "18:00", "closedOn": ["2026-12-25"] }`.
  Public holidays count unless you list them in `closedOn`. Each objective of `service.review.objectives`, for example
  `{ "service": "shop", "figure": "restore", "statistic": "p85", "atMostMinutes": 240 }`, is reported as met or missed with its measured
  value. The SLO documents of a service are named as not measured: a tracker does not show them.
- `live-verify.mjs` sends one GET to each address of the register `live-probes`. It is off until you write
  `service.liveVerify.enabled`, and asks only the hosts of `service.targets.production`. Each request is written in
  `.emberdoor/audit/live-verify.jsonl` before it is sent, without what follows `?`: keep no key in the path. A host whose name leads
  to your computer or to a private network is refused, unless you write `service.liveVerify.allowPrivate: true`.
- `problem-check.mjs` finds a cause that came back with no problem record, and a permanent fix that did not hold.

Each answers 0 when there is nothing to correct and 2 when it could not measure. The last two answer 1 with findings.

## Ask before a change in production

`emberdoor-core` has a gate for this, `production-change`, asked by the hook `guard-test-authorization.mjs`. It is off until you switch it on and list your own commands:

```json title=".emberdoor/config.json"
{
  "service": {
    "changeGate": {
      "enabled": true,
      "commands": [
        { "command": "kubectl apply", "target": "shop", "when": ["shop-prod"], "unless": ["--dry-run=client"] },
        { "command": "npm run deploy:prod", "target": "shop" }
      ]
    }
  }
}
```

| Key | What to write |
|---|---|
| `command` | the program and the words that make it a change |
| `target` | the name of the system, as you write it in the register `production-changes` |
| `when` | words of which one stands in the command when it is about production. Leave it out and every such command counts |
| `unless` | words with which the command changes nothing |

`enabled` is `true` or `false`, without quotes. When it is missing or `null`, the gate is off. With any other value it is not taken as off: it
asks about every shell command, and says what to put right.

A command that stands before the listed one, such as `git switch main`, counts for `when`. The text of a commit message between quotes
does not, and neither does the branch a new one starts from. A command started inside the message with `$( … )` does.

Write each change in the register `production-changes`: what and why, the way back, from when until when, who asked and who
agreed. `emberdoor.mjs register show production-changes` lists the fields, `register example` prints a first row.

- With an agreed change that names the target and is inside its time, the command runs, and one line with the id of the change goes to
  `.emberdoor/audit/actions.jsonl`.
- Without one, Claude Code asks you, and the question says what is missing. Where nobody can answer (`claude -p`, a command that a skill
  injects), the command is refused.
- An emergency needs a row with the kind `emergency`, the state `open`, a time and a reason, and no agreement. `service-level-report.mjs`
  counts these rows as `emergency changes`.

What it does not see: a command you did not list, what a script or a task runs inside, a renamed program, and the context a tool
chose before, unless you leave `when` out. When the word that decides stands in a variable, it asks. It compares what is written
down, and whoever can write in the project can write a change.

`emberdoor.mjs gates corpus` prints how often it asks for nothing: with its example list of commands, 2 of 27 ordinary commands, both with a
branch or a task in a variable. Your own list gives another figure.
