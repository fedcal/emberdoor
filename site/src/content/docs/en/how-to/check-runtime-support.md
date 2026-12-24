---
title: Check whether a runtime is still supported
description: Compare the versions a project declares with dates read from each vendor's own page, and get an end date or an explicit "could not be measured".
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Use this page to find out whether the Node.js, Python, .NET, Spring Boot or other versions a project
declares still get fixes, and until when.

Prerequisites: the `foundry-dev` plugin and Node.js 22 or later. Nothing is installed and nothing is sent
over the network: the dates come from a table that ships with the plugin.

## Check a project

Ask Claude to run `eol-check.mjs` from the plugin's `scripts` folder on your project, or run it yourself:

```bash
node <foundry-dev>/scripts/eol-check.mjs --root .
```

This is the output on 24 December 2026 for a project with `"node": ">=22"`, `"next": "^15.1.0"` and
`requires-python = ">=3.10"`, without the lines that name each source:

```text
ENDED      Python (CPython) 3.10: support ended 2026-10-01
           declared as >=3.10; 3.10 is the lowest version it admits
           in pyproject.toml
ENDS SOON  Node.js 22: supported until 2027-04-30, 127 days away
ENDS SOON  Next.js 15.1.0: supported until 2027-01-31, 38 days away

Result: at least one version is out of support.
```

A range is judged by the lowest version it admits. `>=3.10` tells every user of the project that 3.10 is
fine, even if you run 3.14 yourself. To clear the finding, raise the lower bound.

| Exit code | Meaning |
|---|---|
| 0 | every declared version is supported; "ends soon" is printed and still counts as supported |
| 1 | at least one version is out of support, or below a minimum that a store enforces |
| 2 | something could not be measured; it wins over 1, and the findings are still printed |

"Ends soon" means within 180 days. Change it with `--soon <days>`.

## Ask about one version

```bash
node <foundry-dev>/scripts/eol-check.mjs --query node 20
node <foundry-dev>/scripts/eol-check.mjs --list
```

`--query` reads no project. `--list` prints every product in the table with its source and the day it was
read. Add `--json` to use the answer in another check.

## Narrow the check

- `--only node,python` judges only those products. One that nothing declares is then exit 2.
- `--exclude test/fixtures` leaves a directory out.

## What it reads

| Product | Files |
|---|---|
| Node.js | `package.json` (`engines`, `volta`), `.nvmrc`, `.node-version` |
| React, Next.js, React Native, Angular | dependencies in `package.json` |
| Python | `pyproject.toml`, `.python-version` |
| Go | `go.mod` |
| .NET | target frameworks in project files and `Directory.Build.props`, `global.json` |
| Java, Spring Boot, Spring Cloud, Quarkus, Kotlin | `pom.xml`, Gradle scripts, the version catalogue, `.java-version`, `.sdkmanrc` |
| Gradle, Maven | the wrapper properties |
| Android Gradle plugin, targetSdk | Gradle scripts, the version catalogue |
| Flutter, Dart | `pubspec.yaml`, `.fvmrc` |
| Xcode, iOS deployment target | `.xcode-version`, the Xcode project, `Podfile` |
| PostgreSQL and runtime images | `Dockerfile`, Compose files |

It also reads `.tool-versions`.

## When the answer is "could not be measured"

- **The vendor publishes no date or no statement.** React names no end date, and says nothing about whether
  version 18 is supported. The table records that and never fills it with an estimate.
- **The table is too old.** Each entry is valid for 90 days from the day it was read. After that a
  "supported" answer is withheld; an end that had already passed stays an end. Update the plugin.
- **The file does not say.** A range with no lower bound, `latest`, a version set in a parent POM or a
  build variable, or a `package.json` with no `engines`.

## Limits

- The check judges what a file declares, not what is installed or deployed.
- Gradle scripts and a `Podfile` are read by pattern. With only such values behind it, a clean result is
  marked for a person to confirm.
- "Supported" means what each vendor says it means. The output quotes it. For Java the dates are those of
  Eclipse Temurin; other vendors differ.
- An end of free support is reported as an end. If the vendor sells longer support, its date is shown too.
- TypeScript, Hibernate and Micronaut are not in the table.
