---
title: emberdoor-mobile
description: "Checks for Android, iOS, React Native and Flutter projects, store listing limits and store release plans, read from the repository files."
sidebar:
  order: 16
last_reviewed: "2026-12-25"
---

`emberdoor-mobile` is **incubating** and off by default. It reads the files of a mobile project before
an upload. It does not build the app, upload it, publish it or change a rollout.

:::caution
The checks have been tried on fixtures only, never on a real app. They read repository files: not the
merged manifest, the built bundle or the store consoles.
:::

Each check ends the same way: **0** no defect, **1** there are defects, **2** something could not be
measured. A line marked for review is never a pass. The skill is `emberdoor-mobile:check-mobile`.

| Check | What it looks at |
|---|---|
| `check-android.mjs` | target API level, manifest and network security settings, tracked keystores |
| `check-ios.mjs` | transport security, export compliance, privacy manifest, purpose strings, deployment target, Xcode version |
| `check-cross-platform.mjs` | the React Native New Architecture opt-out and native dependencies; Flutter pubspec, version and lock file |
| `check-store-listing.mjs` | listing fields against each store's limit, in bytes where the store counts bytes |
| `check-account-deletion.mjs` | whether an app that creates accounts shows a way to delete them; always for review |
| `check-release-plan.mjs` | a release plan that counts on rolling back a store build, or has no kill switch or hotfix lane |

Levels, limits and versions are dated data with their source; read the source again when the date is old.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-mobile@emberdoor
/plugin enable emberdoor-mobile@emberdoor
```
<!-- gen:enable:end -->

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `mobile-engineer` | `sonnet` | `medium` | 60 | all tools | memory: project |

| Agent | Use it when | Writes |
|---|---|---|
| `mobile-engineer` | Delegate here before a store submission or when writing a mobile release plan. It uploads and publishes nothing. For an adversarial security review use appsec-reviewer; for web React or Angular use the web engineers. | `review.v1` → `.emberdoor/blackboard/<wave>/mobile-engineer.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `check-mobile` | `/emberdoor-mobile:check-mobile [project folder]` | `/emberdoor-mobile:check-mobile ./my-app` |

| Skill | Use it when | Input → output |
|---|---|---|
| `check-mobile` | Use before a store submission or when writing a mobile release plan. It reads repository files only; it uploads and publishes nothing. | project folder -> findings per row, exit 0/1/2 |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `check-mobile` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->
