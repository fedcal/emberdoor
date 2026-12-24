---
title: foundry-delivery
description: "Incubating. Checks the delivery your own platforms run: what is configured, what is missing, what your plan does not enforce and what costs money."
sidebar:
  order: 6.5
last_reviewed: "2026-12-24"
---

`foundry-delivery` is for a team whose tracker, chat, CI and environments already exist, and where nobody can say
in one place whether they are ready to take a task to production. You describe them in one file. One command
says what is configured, what is missing, what your plan does not enforce and what will cost money.

:::caution[Incubating]
This plugin is not finished and is off by default. The format of its file and of its output can change until the
first release of the delivery cycle. The cycle itself is **not available**: see
[what it does not do yet](#what-it-does-not-do-yet).
:::

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `foundry-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/foundry
/plugin install foundry-delivery@foundry
/plugin enable foundry-delivery@foundry
```
<!-- gen:enable:end -->

## What it does today

- Reads `.foundry/delivery.json`, the description of your delivery, and refuses it when a key is unknown, when two
  environments are production, or when a value looks like a credential. The value is never printed.
- Lists every part with its state and with who does it: your platform, Foundry, a person or nobody.
- Says which plan of your vendor offers what is missing, with the page that says so and the day it was read.
- With `--online`, reads from GitHub whether an environment really holds a deployment for a person. It makes read-only
  calls, with your own token.
- Asks you before Claude writes `.foundry/delivery.json`, every time. An override does not remove the question.

[Check a delivery](/foundry/en/how-to/check-a-delivery/) goes through it step by step.

## What it does not do yet

- It keeps no record of tasks and releases.
- It does not refuse a build that was not tested. Until it does, only the rules of your forge protect production.
- It gives no database or files to each task.
- `--online` reads GitHub only. GitLab and Azure DevOps are reported as unsupported, with exit code 2.

## What it will never do

Your platforms run the delivery, on your accounts and at your cost. The plugin does not deploy, approve, merge, move a
ticket or send a message. It holds no account of its own and no shared key, and it calls no server of Foundry.

## Agents

<!-- gen:agents:start -->
This plugin has no agents.
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `check-delivery` | `/foundry-delivery:check-delivery [--online]` | `/foundry-delivery:check-delivery --online` |

| Skill | Use it when | Input → output |
|---|---|---|
| `check-delivery` | Use when a project is about to get its first environments, when nobody can say whether the approval of production is enforced, or before a release. Do not use it to deploy, to approve, to write a pipeline or to change a platform's settings. | project + tenant.v1 -> delivery check report |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `check-delivery` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

The question about `.foundry/delivery.json` comes from the write gates of
[`foundry-core`](/foundry/en/plugins/core/), so it works even when this plugin is off. A program that writes the file
itself, such as `node -e` or `python -c`, is not seen by those gates.

## Contracts

The file follows `tenant.v1`, and each environment in it follows `environment.v1`. The fields are in
[Contracts](/foundry/en/reference/contracts/). An example for Spring Boot, Angular and three environments is in
`plugins/foundry-delivery/examples/spring-boot-angular/delivery.json`. The output of `--json` is described in
`plugins/foundry-delivery/references/json-output.md`.
