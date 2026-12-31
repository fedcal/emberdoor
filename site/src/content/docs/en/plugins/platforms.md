---
title: emberdoor-platforms
description: "Vendor platforms: which ones a project touches, whose tenants they are, and every customisation with its upgrade impact."
sidebar:
  order: 13
last_reviewed: "2026-12-24"
---

`emberdoor-platforms` is `incubating` and off by default.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-platforms@emberdoor
/plugin enable emberdoor-platforms@emberdoor
```
<!-- gen:enable:end -->

## Record a platform

Run `/emberdoor-platforms:record-platform`. It keeps two registers.

| Register | One row is |
|---|---|
| `platform-profile` | one environment of a platform: product, edition, purpose, whose tenant, export tool |
| `customisations` | one departure from the standard product: reason, decision, owner, upgrade impact |

The known families are `sap`, `oracle`, `salesforce`, `servicenow`, `workday` and `microsoft-business`. A platform
you cannot identify is written `not-known` and reported; it is never guessed. A production tenant that is not yours
needs a record of the authorisation.

```bash
emberdoor.mjs register check platform-profile
emberdoor.mjs register check customisations
```

These checks of the registers exit 0 when clean, 1 with findings and 2 when they cannot measure.

When a run has both findings and something it could not measure, it exits 2 and the findings are still printed.
The two scripts below exit 1 in that case, and also say what they could not measure.

## Who has which rights

Export the list of users from the platform, then:

```bash
node <plugin>/scripts/check-platform-access.mjs --users users.csv --policy access-policy.json
```

You write which two roles one person must never hold, which roles are those of an administrator, and after how many days
without a login their account is a finding. It connects to nothing. An export older than you allow answers 2.
So does a role of yours that nobody in the export holds, because it may be written another way there: list it in `unusedRoles` once you
have checked.

## Before the vendor's next version

The register `platform-retests` holds one retest for each customisation, with the vendor's page for the day.

```bash
emberdoor.mjs register check platform-retests
node <plugin>/scripts/plan-platform-release.mjs --release "<name>" --out plan.json
```

The check finds a customisation nobody tests again, a retest that is late or failed, and one that ran in production. The script
writes the plan only when each customisation has its retest, and each piece of code or integration has a test file that names it.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `platform-configuration-engineer` | `sonnet` | `medium` | 40 | all tools |  |
| `platform-fit-analyst` | `opus` | `high` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `platform-configuration-engineer` | Use when metadata, configuration or extension code of a packaged platform is being changed, in the project's files, to record it with its reason and a test. Do not use to deploy, to sign in to a tenant, or to decide whether to customise (platform-fit-analyst). | `handoff.v2` → `.emberdoor/blackboard/<wave>/platform-configuration-engineer.json` |
| `platform-fit-analyst` | Use when a requirement is about to be met by customising a packaged platform (SAP, Salesforce, ServiceNow and the like): use the standard, configure, extend, or change the process. Do not use to make the change (platform-configuration-engineer) or choose a platform. | `handoff.v2` → `.emberdoor/blackboard/<wave>/platform-fit-analyst.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `record-platform` | `/emberdoor-platforms:record-platform` (no arguments) | `/emberdoor-platforms:record-platform` |

| Skill | Use it when | Input → output |
|---|---|---|
| `record-platform` | Use before working on a packaged platform or before the vendor's next release. It reads project files only and never signs in to a tenant. | repository and owner answers -> platform-profile and customisations registers |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `record-platform` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Never

It never states what a vendor's licence, roadmap or support terms are without a dated source you can open. It does
not sign in to a tenant, and the register is not compared with the tenant.
