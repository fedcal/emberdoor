---
title: foundry-platforms
description: "Vendor platforms: which ones a project touches, whose tenants they are, and every customisation with its upgrade impact."
sidebar:
  order: 13
last_reviewed: "2026-12-24"
---

`foundry-platforms` is `incubating` and off by default.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `foundry-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/foundry
/plugin install foundry-platforms@foundry
/plugin enable foundry-platforms@foundry
```
<!-- gen:enable:end -->

## Record a platform

Run `/foundry-platforms:record-platform`. It keeps two registers.

| Register | One row is |
|---|---|
| `platform-profile` | one environment of a platform: product, edition, purpose, whose tenant, export tool |
| `customisations` | one departure from the standard product: reason, decision, owner, upgrade impact |

The known families are `sap`, `oracle`, `salesforce`, `servicenow`, `workday` and `microsoft-business`. A platform
you cannot identify is written `not-known` and reported; it is never guessed. A production tenant that is not yours
needs a record of the authorisation.

```bash
foundry.mjs register check platform-profile
foundry.mjs register check customisations
```

The checks exit 0 when clean, 1 with findings and 2 when they cannot measure.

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
| `record-platform` | `/foundry-platforms:record-platform` (no arguments) | `/foundry-platforms:record-platform` |

| Skill | Use it when | Input → output |
|---|---|---|
| `record-platform` | Use before working on a packaged platform or before the vendor's next release. It reads project files only and never signs in to a tenant. | repository and owner answers -> platform-profile and customisations registers |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `record-platform` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Never

It never states what a vendor's licence, roadmap or support terms are without a dated source you can open. It does
not sign in to a tenant, and the register is not compared with the tenant.

Not there yet: the access check from an exported list, the release plan and the regression pack.
