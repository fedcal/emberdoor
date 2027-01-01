---
title: Check a project with its stack pack
description: Run the stack pack of a project with the tools it already has, know what code it runs, and read what was found and what could not be measured.
sidebar:
  order: 5
last_reviewed: "2027-01-01"
---

Use this page to check a project with the pack for its technology, and to get the errors of its own compiler and linter
as findings with a file and a line. The examples use a Node.js and TypeScript project; every pack works the same way.

Prerequisites: the `emberdoor-core` and `emberdoor-dev` plugins, Node.js 22 or later, the tool the pack starts, and the
packages of the project already fetched. A missing tool is not installed: the answer is UNKNOWN. In the examples, `<emberdoor-core>` is the folder of the installed
plugin.

:::caution
The check starts tools on your project, and some of them run its code: a build script, a macro, a configuration that is
a program. It is as safe as running those tools yourself, and no safer. Use it on a project whose code you would run
yourself. [What it runs, and what it refuses](#what-it-runs-and-what-it-refuses) has the list.
:::

## See what was recognised

`emberdoor init` prints this at the end; you can ask again at any time:

```bash
node <emberdoor-core>/bin/emberdoor.mjs stacks
```

```text
Stacks found here, and the files that show it:
  Node.js and TypeScript: package.json
    pack node-typescript, in the plugin emberdoor-dev
      try it:  emberdoor stacks check node-typescript
To keep a pack for this project, add this to .emberdoor/config.json:  "stacks": {"packs":["node-typescript"]}
Nothing was switched on.
```

A stack that is recognised and has no pack is named too. The full list is on the
[limits page](/en/start/limits/#stacks-with-no-pack).

A stack is looked for at the top and two folders down. In a git repository the list of files is git's, so a file
that git ignores is not seen.

## Run the pack

```bash
node <emberdoor-core>/bin/emberdoor.mjs stacks check node-typescript
```

This is the output on 24 December 2026 for a small project with four mistakes in it, shortened:

```text
  FOUND     support: A version this project declares is out of support (1)
  FOUND     lockfile: Dependencies are declared and no lockfile fixes their versions (1)
  SKIPPED   ci-install: A CI workflow installs with npm install, which may change the lockfile
            it needs .github/workflows/*.{yml,yaml}
  NOT FOUND provenance: The package is published without proof of where it was built
  FOUND     tsc: The TypeScript compiler reports an error (1)

Findings:
  high     package.json  Node.js 18: support ended 2025-04-30
  high     package.json:1  devDependencies is not empty and there is no lockfile here or above
  high     src/a.ts:1  TS2322: Type 'string' is not assignable to type 'number'.
  medium   src/b.js:1  no-undef: 'foo' is not defined.

Result: at least one finding.
```

| Word | Meaning |
|---|---|
| FOUND | the defect is there; each one is listed under Findings |
| NOT FOUND | the check looked and the defect is not there |
| REVIEW | nothing was found by a check that cannot prove absence: a person confirms it |
| SKIPPED | the project has nothing this check applies to |
| UNKNOWN | it could not be measured, with the reason |

| Exit code | Meaning |
|---|---|
| 0 | everything that applies was looked at and nothing was found |
| 1 | at least one finding |
| 2 | nothing was found, and something could not be measured. With a finding too it is 1, and what was not measured is still named |

- `--at web` checks a project in a subdirectory. File names in the findings still start at the top of the
  repository.
- `--json` prints the findings as `finding.v1` records.
- `--timeout 600` gives each check and tool up to ten minutes. Without it a tool has five, a check one.

To run it without naming the pack, add the line that `emberdoor stacks` printed to `.emberdoor/config.json`.

## What it runs, and what it refuses

The pack starts a tool of your project, and some tools run code of the project while they work. The command says so
on the error stream before anything starts, and `stacks show` prints the same line:

```text
rust runs code of this project: Cargo compiles and runs the build scripts (build.rs) and the procedural macros of the project and of its crates, with the linker that .cargo/config.toml names, as any cargo build does.
```

| Pack | What it starts | Code of the project that runs |
|---|---|---|
| `node-typescript` | `tsc`, ESLint | the ESLint configuration and its plugins |
| `rust` | `cargo clippy` | build scripts and procedural macros, also those of the crates it uses |
| `cpp` | `cppcheck` | none |
| `flutter` | `dart analyze` | none: with an analyzer plugin it does not start |
| `swift` | `swiftlint lint` | none |
| `angular`, `dotnet`, `go`, `jvm`, `python`, `react-next` | no tool, only the checks of the pack | none |

Emberdoor passes no option that changes a file, and asks the tools for no download. It cannot promise the same for
code of the project: a build script or a configuration that is a program can write a file or use the network.

Where the pack can see beforehand that a tool would use the network, write into the project or run another program in
its place, it does not start it. The answer is UNKNOWN, exit code 2, with the setting that is the reason:

| Pack | It does not start the tool when |
|---|---|
| `rust` | `.cargo/config.toml` has an alias named `clippy`, a `rustc`, `rustc-wrapper` or `rustc-workspace-wrapper`, or an `include`; or `rust-toolchain.toml` names a toolchain by `path`; or Rust flags, `build.warnings` or an alias would hide every warning, also in the environment, in a folder above or in Cargo's home |
| `flutter` | an `analysis_options.yaml`, or a file it includes, names an analyzer plugin or could |
| `swift` | a `.swiftlint.yml` takes its `parent_config` or `child_config` from an address, names one that is not there, or sets `write_baseline` or `check_for_updates` |

The settings in YAML are read when they are plain: one key on each line, with plain values and lists. An anchor, an
alias, a tag, a map in braces or a variable is not read, and what is not read counts as unknown: exit code 2, before
the tool starts. The same holds for a string over several lines in the settings of Cargo.

A tool that says how many problems it found is checked against the number the pack read. When the two differ the answer
is UNKNOWN, not a shorter list.

## What the Node.js and TypeScript pack checks

| Check | How it is measured |
|---|---|
| Node.js version out of support | the [dated support table](/en/how-to/check-runtime-support/) |
| dependencies without a lockfile | files, up to the top of the repository |
| `npm install` in a CI workflow | a text pattern, so a clean result is REVIEW |
| a package published without provenance | `package.json`, `.npmrc` and the workflows |
| `strict` off, `extends` followed | `tsconfig.json` and the installed TypeScript version |
| ES modules in `package.json`, CommonJS in `tsconfig.json` | both files |
| type errors | the project's own `tsc`, without writing files |
| lint errors | the project's own ESLint, only where it is configured |

Six more items are left to a reader, for example a promise nobody waits for. No tool reports them here, so
the command lists them and never counts them as findings. Read them, with how to look for each one, with:

```bash
node <emberdoor-core>/bin/emberdoor.mjs stacks show node-typescript
```

## Coding conventions in JVM frameworks

The `jvm` pack checks a few conventions of Kotlin, Quarkus, Micronaut and Jakarta EE. Each one applies to the versions
its source was read for, on 1 January 2027, and the version is the one the build file declares. A project that does not
use the framework gets none of its checks: they are reported as not applicable.

| Finding | Applies to | Source |
|---|---|---|
| `for (i in 0..n - 1)` instead of `0..<n` | Kotlin 1.9 or later | [Kotlin coding conventions](https://kotlinlang.org/docs/coding-conventions.html), [Kotlin 1.9.0](https://kotlinlang.org/docs/whatsnew19.html) |
| a Kotlin package name with an underscore | any Kotlin version: the page names none | [Kotlin coding conventions](https://kotlinlang.org/docs/coding-conventions.html) |
| a private observer or producer | Quarkus 2.16 to 4.0 | [Quarkus CDI reference](https://quarkus.io/version/3.40/guides/cdi-reference) |
| a `javax.*` import of a Jakarta package | Quarkus 3.0 or later | [Quarkus 3.0 migration guide](https://github.com/quarkusio/quarkus/wiki/Migration-Guide-3.0) |
| a private injected field | Micronaut 4 and 5 | [Micronaut guide](https://docs.micronaut.io/5.2.x/core/) |
| an import of `io.micronaut.core.annotation.Nullable` or `NonNull` | Micronaut 5 or later | [Micronaut guide](https://docs.micronaut.io/5.2.x/core/) |
| an empty `beans.xml` | Jakarta EE 10 or later | [Jakarta CDI 4.0](https://jakarta.ee/specifications/cdi/4.0/jakarta-cdi-spec-4.0.html) |

Where a check has something to report and the version cannot be told, the answer is UNKNOWN: for example when a parent
POM that is not in the project can set it, when a profile sets it, or when no build file writes it as a number. A clean
result of a check that reads source code is REVIEW, because a pattern can miss a form.

## When the answer is UNKNOWN

| Reason printed | What to do |
|---|---|
| `typescript is not in node_modules` | install the project's packages, then run it again |
| `the project declares no version for it` | add `engines.node` to `package.json`, or an `.nvmrc` |
| `it ran and looked at no file of the project` | the configuration selects no file: check `include` and `files` |
| `tsconfig.json lists a project in ./packages/a` | run it there too, with `--at packages/a` |
| `may use trusted publishing` | look at the settings of the package on npmjs.com |

## What it does not do

- It does not say that the code is correct or secure.
- It does not look for known vulnerabilities. `stacks show` prints the audit command, which asks a registry.
- It does not find what no tool reports: that is the reading list of the pack.

## What each pack leaves out

The same list, in the words of the pack, is printed by `stacks show`. A clean answer says nothing about these.

### Node.js and TypeScript (`node-typescript`)

- What the ESLint configuration and its plugins do when they are loaded: they are programs.
- Known vulnerabilities in the installed packages. `stacks show` prints the audit command, which asks a registry.
- Frameworks on top of Node.js, such as React, Vue, Angular or NestJS.
- Deno and Bun as runtimes.
- The CI workflow template and the review of a container image.

### Rust (`rust`)

- Code behind a feature that is off by default, or for another target: Clippy sees only what it compiles.
- Known vulnerabilities in the crates. `stacks show` prints the audit command, which asks a database.
- What a build script or a procedural macro does.
- A crate below the folder that is not a member of its workspace, such as one for fuzzing: check it with `--at`.
- A single lint that is allowed in the sources, in the `lints` table of `Cargo.toml` or in `rustflags`: Clippy does not report it, and does not say so.

### C and C++ (`cpp`)

- Folders named `build`, `third_party`, `vendor`, `external`, `node_modules` and `subprojects`: they usually hold generated or foreign code.
- clang-tidy and the warnings of the compiler: both need a configured build.
- Defects that show only while the program runs: use the address and undefined-behaviour sanitizers.
- MISRA and CERT rules.
- Whether every finding was read: Cppcheck prints no total to compare with.
- More than 12 combinations of `#if` in one file: Cppcheck stops at 12 unless it is given `--force`.

### Dart and Flutter (`flutter`)

- Files that `analysis_options.yaml` excludes. When the exclusions leave no file, or cannot be read, the answer is UNKNOWN.
- `flutter analyze` and the Flutter SDK: the pack was tried with the Dart SDK only.
- The support dates of Flutter, which most projects do not declare.
- The native code under `android` and `ios`, and the rules of the stores.

### Swift (`swift`)

- Whether the code compiles: build first.
- Packages fetched into `.build`, `Pods` or `Carthage`: SwiftLint reads them too unless `.swiftlint.yml` excludes them.
- Xcode project settings, signing, deployment targets and the rules of the App Store.
- Which folders `.swiftlint.yml` leaves out: SwiftLint names only the files it read.

### Angular (`angular`)

- Components, routing, forms and change detection.
- Accessibility.
- Settings in `angular.json`.
- `tsconfig` files other than `tsconfig.json` and `tsconfig.app.json`.

### React and Next.js (`react-next`)

- Medium and low advisories, those published after the date in the pack's table, and those of other packages.
- The copy of React Server Components inside Next.js: its advisories are matched on the version of `next`.
- Caching and hydration.
- Server Functions declared inside another function, and functions built by wrappers.
- Configuration built by code, or imported into `next.config`.

### Python (`python`)

- Known vulnerabilities in the installed packages: pip-audit asks a service, so the pack does not run it.
- Style: no rule comes from PEP 8.
- Poetry's own dependency tables and lockfiles.
- `pip-audit .` reads only a static `project.dependencies` list; without one the audit command fails.
- Whether what an archive address points to can change.
- Loads reached through another name, such as `from yaml import load`.

### Java, Kotlin and the JVM (`jvm`)

- Most coding conventions of Kotlin, Quarkus, Micronaut and Jakarta EE: only the ones in [the table above](#coding-conventions-in-jvm-frameworks) are checked.
- Micronaut support dates: on 1 January 2027 no dated support policy page of Micronaut was found.
- A version of Kotlin, Quarkus or Micronaut set by a settings plugin, a convention plugin or the command line.
- Properties given on the command line, in `settings.xml` or by a plugin.
- Whether a Gradle toolchain of one script applies to another.
- Which JDK distribution is used and under which licence.

### Go (`go`)

- Style: no rule comes from Effective Go or from the Go code review comments.
- Whether `govulncheck.json` belongs to the commit that is checked.
- Calls made through `reflect`, which govulncheck does not see.
- `go.work` workspaces: check each module with `--at`.

### .NET and C# (`dotnet`)

- C# coding conventions.
- What `rollForward` in `global.json` selects: the version it names is judged by the support dates only.
- `packages.config` projects.
- An audit source left undefined: a silent restore may have had no data.
- Whether `obj/project.assets.json` is from the commit that is checked.
- Properties that only MSBuild can work out.
