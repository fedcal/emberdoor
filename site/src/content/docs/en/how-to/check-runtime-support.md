---
title: Check whether a runtime is still supported
description: Compare the versions a project declares with dates read from each vendor's own page, and get an end date or an explicit "could not be measured".
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Use this page to find out whether the Node.js, Python, .NET, Spring Boot or other versions a project
declares still get fixes, and until when.

Prerequisites: the `emberdoor-core` plugin and Node.js 22 or later. Nothing is installed and nothing is sent
over the network: the dates come from a table that ships with the plugin.

## Check a project

Ask Claude to run `emberdoor eol check` on your project, or run it yourself. `<emberdoor-core>` is the folder of
the installed plugin:

```bash
node <emberdoor-core>/bin/emberdoor.mjs eol check
```

This is the output on 24 December 2026 for a project with `"node": ">=22"`, `"next": "^15.1.0"` and
`requires-python = ">=3.10"`, without the lines that name each source:

```text
ENDED      Python (CPython) 3.10: support ended 2026-10-01
           declared as >=3.10; 3.10 is the lowest version it admits
           in pyproject.toml
ENDS SOON  Node.js 22: supported until 2027-04-30, 127 days away
ENDS SOON  Next.js 15.1.0: supported until 2027-01-31, 38 days away

Result: at least one version is out of support; 2 end within 180 days, the first on 2027-01-31.
```

A range is judged by the lowest version it admits. `>=3.10` tells every user of the project that 3.10 is
fine, even if you run 3.14 yourself. To clear the finding, raise the lower bound.

A Dart or Flutter constraint in `pubspec.yaml` is treated differently, because almost every project accepts old
versions there. It is reported as ended only when every version it admits has ended. Otherwise the answer is
"could not be measured". To clear it, raise the lower bounds to the current stable release, for example
`sdk: ^3.14.0` and `flutter: ">=3.50.0"` on 24 December 2026. A version pinned in `.fvmrc` is judged as well, but
does not settle the constraint.

| Exit code | Meaning |
|---|---|
| 0 | every version the check read is supported; "ends soon" still counts as supported, and the last line says how many |
| 1 | at least one version is out of support, or below a minimum that a store enforces |
| 2 | nothing was found, and something could not be measured. With a finding too it is 1, and what was not measured is still named |

"Ends soon" means within 180 days. Change it with `--soon <days>`.

## Ask about one version

```bash
node <emberdoor-core>/bin/emberdoor.mjs eol query node 20
node <emberdoor-core>/bin/emberdoor.mjs eol list
```

`query` reads no project. `list` prints every product in the table with its source and the day it was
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
| PHP | `composer.json` (`require`, `config.platform`), `.php-version` |
| Go | `go.mod` |
| .NET | target frameworks in project files and `Directory.Build.props`, `global.json` |
| Java, Spring Boot, Spring Cloud, Quarkus, Kotlin | `pom.xml`, Gradle scripts, the version catalogue, `.java-version`, `.sdkmanrc` |
| Gradle, Maven | the wrapper properties |
| Android Gradle plugin, targetSdk | Gradle scripts, the version catalogue |
| Flutter, Dart | `pubspec.yaml`, `.fvmrc` |
| Xcode, iOS deployment target | `.xcode-version`, the Xcode project, `Podfile` |
| PostgreSQL and runtime images | `Dockerfile`, Compose files |

It also reads `.tool-versions`.

## What it sees and does not judge

These appear as `NOT JUDGED` and do not change the exit code: Ruby and Rust projects, `setup.py`, `setup.cfg`,
`Pipfile`, `requirements.txt`, the versions a CI pipeline installs, TypeScript, Hibernate, Micronaut, other
container images, and directories behind a symbolic link.

## When the answer is "could not be measured"

- **The vendor publishes no date or no statement.** React names no end date, and says nothing about whether
  version 18 is supported. The table records that and never fills it with an estimate.
- **The table is too old.** Each entry is valid for 90 days from the day it was read. After that a
  "supported" answer is withheld. A published end that has passed is still reported, with a warning that a
  later extension would not show. Update the plugin.
- **The file does not say.** A range with no lower bound, `latest`, a version set in a parent POM or a
  build variable, or a `package.json` with no `engines`.

## Limits

- Go, Flutter, Dart, Gradle, Maven, React and React Native publish no end date: a newer release ends the older
  one. For them "supported" is true on the day the source was read, and the output says which day.
- Lock files are not read: a range is judged by its lowest version even when the lock file holds a newer one.
- The check judges what a file declares, not what is installed or deployed.
- Directories nested more than 40 levels, or a project with more than 50,000 entries, are not read whole: exit 2.
- Gradle scripts and a `Podfile` are read by pattern. With only such values behind it, a clean result is
  marked for a person to confirm.
- "Supported" means what each vendor says it means. The output quotes it. For Java the dates are those of
  Eclipse Temurin; other vendors differ.
- An end of free support is reported as an end. If the vendor sells longer support, its date is shown too.
- TypeScript, Hibernate and Micronaut are not in the table.
- For Micronaut the answer names the reason: no dated support policy page of Micronaut was found on 2027-01-01. The
  last line then does not say that every version read is supported.
