---
name: check-mobile
description: Checks an Android, iOS, React Native or Flutter app for store rules, privacy, signing and versions. Use before a store submission or when writing its release plan. It uploads nothing.
allowed-tools: Read Grep Glob
disallowed-tools: mcp__*
argument-hint: "[project folder]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: mobile
  emberdoor.io: "project folder -> findings per row, exit 0/1/2"
license: Apache-2.0
---

# Check a mobile project

Each script answers **0** (no defect), **1** (defects) or **2** (could not measure). A 2 is never
reported as success, and a `REVIEW` line is never reported as a pass. What each row reads is in
[references/checks.md](../../references/checks.md): read it before explaining a result.

## What it covers and when to use it

Check a mobile project or a store release before it is uploaded. Android target API, manifest and network security, tracked keystores; iOS transport security, export compliance, privacy manifest, purpose strings, deployment target and Xcode version; React Native and Flutter settings; store listing limits in each store's own unit; account deletion; and release plans that wrongly assume a store build can be rolled back. Use before a store submission or when writing a mobile release plan. It reads repository files only; it uploads and publishes nothing.

## When not to use

To review application code for security flaws, to judge an app on a device, to test accessibility
(a static pass is not conformance), or to decide what a store's policy or a law requires of this app.
Nothing here uploads, publishes or changes a rollout.

## Android

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-android.mjs <project>
```

Say in the report that the merged manifest was not seen, and that the Play Console was not read.

## iOS

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-ios.mjs <project>
```

A clean answer is for review: some rows only match names in source text. Say that App Store Connect was
not read, and name every binary framework the check could not look into.

## React Native and Flutter

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-cross-platform.mjs <project>
```

The native folders are Android and iOS projects: run those two checks on the project as well. If
`node_modules` is absent the React Native dependencies are not measured; ask before installing anything.

## Store listing, account deletion, release plan

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-store-listing.mjs <project>
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-account-deletion.mjs <project>
node ${CLAUDE_PLUGIN_ROOT}/scripts/check-release-plan.mjs <plan.json>
```

Neither store describes a way to move an installed app back to an older build. When you write or correct a mobile release plan, give it a kill switch
for what the release turns on, a staged or phased rollout that can be halted, and a hotfix lane (a new
build with a higher version through review). Never write a rollback step for the store build: the `rollback` field
of the plan takes only `halt-rollout`, `forward-fix` and `server-switch`, comma separated, with free text after
`; note:`, for example `halt-rollout, forward-fix; note: the remote flag hides the new screen`. Do not
publish, halt or change a rollout: those are the user's acts in the store console.

## Reporting

Give the row, the file and the message of each line, then the result. For a value that comes from the
dated table, give the day it was read; if that day is months old, read the source page again first.
