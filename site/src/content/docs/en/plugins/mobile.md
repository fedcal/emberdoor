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
<!-- gen:enable:end -->

## Agents

<!-- gen:agents:start -->
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
<!-- gen:hooks:end -->
