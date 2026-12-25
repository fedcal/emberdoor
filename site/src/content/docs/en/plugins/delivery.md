---
title: emberdoor-delivery
description: "Incubating. Checks the delivery your own platforms run: what is configured, what is missing, what your platform does not enforce and what costs money."
sidebar:
  order: 6.5
last_reviewed: "2026-12-24"
---

`emberdoor-delivery` answers one question in one place: is a person really asked before production? It is for a team whose tracker,
chat, pipeline and environments already exist. You describe them in one file. One command says what is configured, what is missing,
what your platform does not enforce and what costs money.

:::caution[Incubating]
This plugin is off by default, and today it is a check. The delivery cycle it prepares is **not available**: see
[what it does not do yet](#what-it-does-not-do-yet). The format of the file is fixed; more parts will use it.
:::

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-delivery@emberdoor
/plugin enable emberdoor-delivery@emberdoor
```
<!-- gen:enable:end -->

## What it does today

- Reads `.emberdoor/delivery.json`, the description of your delivery. It refuses an unknown key, two productions, and a value that
  looks like a credential, without printing it. It recognises known kinds of credentials, not every one.
- Looks whether the folders, scripts and runbooks named in the file are in the project, and whether the file names the repository
  that this folder comes from. It runs nothing.
- Lists every part with its state and with who does it: your platform, Emberdoor, a person or nobody.
- Says which plan of your vendor offers what is missing, with the page that says so and the day it was read.
- With `--online`, reads from GitHub whether an environment has a rule that holds a job until a person approves. It makes read-only
  calls, with your own token. It does not read your workflows: only a job that names the environment waits.
- Asks you before Claude writes `.emberdoor/delivery.json` with a file tool or with a shell command that names the file. An override
  does not remove the question. [Some ways are not seen](#hooks).

[Check a delivery](/en/how-to/check-a-delivery/) goes through it step by step.

When a run has both findings and something it could not measure, it exits 1.

## What it does not do yet

- It keeps no record of tasks and releases.
- It does not refuse a build that was not tested. Until it does, only the rules of your code platform protect production.
- It gives no database or files to each task.
- `--online` reads GitHub's public site only. GitLab, Azure DevOps, a server of your own and another pipeline give exit code 2.
- It does not read whether the automations of your tracker and your chat are active. It lists them for you to look at.
- It accepts one production environment.

## What it will never do

Your platforms run the delivery, on your accounts and at your cost. The plugin does not deploy, approve, merge, move a
ticket or send a message. It holds no account of its own and no shared key, and it calls no server of Emberdoor.

## Agents

<!-- gen:agents:start -->
This plugin has no agents.
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `check-delivery` | `/emberdoor-delivery:check-delivery [--online]` | `/emberdoor-delivery:check-delivery --online` |

| Skill | Use it when | Input → output |
|---|---|---|
| `check-delivery` | Use when a project is about to get its first environments, when nobody can say whether the approval of production is enforced, or before a release. Do not use it to deploy, to approve, to write a pipeline or to change a platform's settings. | project + tenant.v1 -> delivery check report |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `check-delivery` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

The question about `.emberdoor/delivery.json` comes from the write gates of
[`emberdoor-core`](/en/plugins/core/), so it works even when this plugin is off. Those gates read the text of a command, so they do
not ask when a program writes the file itself (`node -e`, `python -c`), when the name of the file comes from a variable or from another
command, or when git changes it (`git apply`, `git checkout`). Review the file like any other in a pull request.

## Contracts

The file follows `tenant.v1`, and each environment in it follows `environment.v1`. The fields are in
[Contracts](/en/reference/contracts/). Both are published: a change to them is a new version. For a field they do not
have, use `extra`: nothing reads it, and the check names it. An example for Spring Boot, Angular and three environments is in
`plugins/emberdoor-delivery/examples/spring-boot-angular/delivery.json`. The output of `--json` is described in
`plugins/emberdoor-delivery/references/json-output.md`.
