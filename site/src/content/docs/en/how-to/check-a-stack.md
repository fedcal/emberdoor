---
title: Check a project with its stack pack
description: Run the stack pack of a project with the tools it already has, know what code it runs, and read what was found and what could not be measured.
sidebar:
  order: 5
last_reviewed: "2026-12-31"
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
| 2 | something could not be measured; it wins over 1, and the findings are still printed |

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
| `php` | `php -l`, and the PHPStan in `vendor/bin` | the Composer autoloader, and the bootstrap files and extensions that the PHPStan configuration names |
| `ruby` | `ruby`, which compiles each file and runs none; the RuboCop and the Brakeman of the bundle | the Gemfile, and the extensions and files that the RuboCop configuration requires |
| `vue` | the `vue-tsc` and the ESLint of the project | the ESLint configuration and its plugins, and the plugins that `vueCompilerOptions` names |
| `django` | `manage.py check`, with the Python of the project | the settings, the apps, the models and the URLs of the project. It serves no request and opens no database by itself |
| `go` | `go vet`; the `golangci-lint` on `PATH`, when the project has a configuration for it | nothing of the project, except the C compiler for a package with cgo, with the options in its files, and the plugins that the golangci-lint configuration names |
| `dotnet` | `dotnet build`, with its output in a temporary folder | what the project files tell the build to do: targets, commands before and after it, analyzers and source generators. The application is not started |
| `angular`, `jvm`, `python`, `react-next` | no tool, only the checks of the pack | none |

Emberdoor passes no option that changes a file, and asks the tools for no download. It cannot promise the same for
code of the project: a build script or a configuration that is a program can write a file or use the network.

Where the pack can see beforehand that a tool would use the network, write into the project or run another program in
its place, it does not start it. The answer is UNKNOWN, exit code 2, with the setting that is the reason:

| Pack | It does not start the tool when |
|---|---|
| `rust` | `.cargo/config.toml` has an alias named `clippy`, a `rustc`, `rustc-wrapper` or `rustc-workspace-wrapper`, or an `include`; or `rust-toolchain.toml` names a toolchain by `path`; or Rust flags, `build.warnings` or an alias would hide every warning, also in the environment, in a folder above or in Cargo's home |
| `flutter` | an `analysis_options.yaml`, or a file it includes, names an analyzer plugin or could |
| `swift` | a `.swiftlint.yml` takes its `parent_config` or `child_config` from an address, names one that is not there, or sets `write_baseline` or `check_for_updates` |
| `ruby` | a file `.rubocop` or `RUBOCOP_OPTS` holds an option that could rewrite files or change what is reported; a `.rubocop.yml` inherits from an address or from a file that is not there, or holds ERB; `config/brakeman.yml` sets `output_files`; `.bundle/config` lets Bundler install gems or write `Gemfile.lock` |
| `go` | `GOFLAGS` holds `-mod=mod`; `.golangci.yml` sets `output.formats`, which can write reports into the project, or leaves out every Go file or every text; the configuration is in TOML or JSON |
| `dotnet` | a project file, or `global.json`, names an SDK with its version, which dotnet asks of a server; a project sets where the build writes, such as `OutputPath`; the build would write a `packages.lock.json` that is not there |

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
- A lint, or a group of lints such as `clippy::style`, that is allowed in the sources, in the `lints` table of `Cargo.toml` or in `rustflags`: Clippy does not report it, and does not say so.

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

### PHP (`php`)

- What the bootstrap files, the autoloader and the PHPStan extensions of the project do.
- Problems the project tells PHPStan to leave out, with its level, `ignoreErrors`, `excludePaths` or a baseline.
- The cache of PHPStan when its configuration sets `tmpDir`: PHPStan writes there, also inside the project.
- Known vulnerabilities in the packages. `stacks show` prints the audit command, which asks a registry.
- Templates of Blade or Twig, and PHP in files that do not end in `.php` or `.phtml`.
- Whether the PHP on `PATH` is the version the project runs on: `php -l` judges by the one it finds.
- Types and calls in a project that does not have PHPStan: there only `php -l` runs.
- Psalm, PHP_CodeSniffer and PHP-CS-Fixer.

### Ruby and Rails (`ruby`)

- What the Gemfile and the extensions of RuboCop do.
- Problems the project tells RuboCop or Brakeman to leave out: disabled cops, `.rubocop_todo.yml`, `Exclude`, skipped checks and `config/brakeman.ignore`.
- What a configuration taken from a gem with `inherit_gem` asks for: the pack does not open the gem.
- Security checks in an application without Brakeman in its bundle, and in an engine. Check the folder of the application, with `--at`.
- Whether the Ruby on `PATH` is the one of the project, when neither `.ruby-version` nor `.tool-versions` says it. When they name another version, the answer is UNKNOWN.
- Ruby inside ERB, Haml and Slim templates: only Brakeman reads it, for security.
- Known vulnerabilities in the gems. `stacks show` prints the audit command, which asks a database.
- The support dates of Ruby and Rails.

### Vue and Nuxt (`vue`)

- What the ESLint configuration, its plugins and the plugins in `vueCompilerOptions` do.
- Components that `tsconfig.json` leaves out while it takes others, and those that the ESLint configuration ignores: neither tool says what it did not read. When no component was read, the answer is UNKNOWN.
- Types in a project without `tsconfig.json`, and templates written in Pug without its plugin.
- A total to compare the findings of `vue-tsc` with: it prints none. A line with an error in another form makes the answer UNKNOWN.
- Lockfile, CI install and Node.js version. The Node.js and TypeScript pack checks them, and runs beside this one.
- How the pages behave in a browser: hydration, speed and accessibility.
- The support dates of Vue and Nuxt.

### Django (`django`)

- What the settings and the apps do when Django loads them: they are programs, and could write a file, such as a log.
- Settings other than those read. `manage.py` names them, and `DJANGO_SETTINGS_MODULE` replaces them. With development settings, the check `deploy` speaks of those.
- What Django would say of the checks that `SILENCED_SYSTEM_CHECKS` switches off. The result names them and how many issues they hid, and is REVIEW, not clean. Checks that need a database are left out too.
- A migration that is missing. `stacks show` prints the command, which may open the database.
- Views, forms, templates and queries: they are in the reading list.
- Dependencies, build and Python version. The Python pack checks them, and runs beside this one.
- The support dates of Django.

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

- Kotlin, Micronaut and Jakarta EE coding conventions.
- Micronaut support dates.
- Properties given on the command line, in `settings.xml` or by a plugin.
- Whether a Gradle toolchain of one script applies to another.
- Which JDK distribution is used and under which licence.

### Go (`go`)

- Style: no rule comes from Effective Go or from the Go code review comments.
- Whether `govulncheck.json` belongs to the commit that is checked.
- Calls made through `reflect`, which govulncheck does not see.
- `go.work` workspaces and modules in a folder below: check each module with `--at`.
- Files for another system, or with a build tag that is not set: `go vet` and golangci-lint leave them out and do not say so.
- What the golangci-lint configuration leaves out with `exclusions`, and what `//nolint` hides.
- A golangci-lint configuration in TOML or JSON, in a folder above, or of version 1. `issues.fix` and the settings for new problems only have no effect here: nothing is rewritten, and every problem is reported.

### .NET and C# (`dotnet`)

- C# coding conventions.
- What `rollForward` in `global.json` selects: the version it names is judged by the support dates only.
- `packages.config` projects.
- An audit source left undefined: a silent restore may have had no data.
- Whether `obj/project.assets.json` is from the commit that is checked.
- Properties that only MSBuild can work out.
- What the project makes its build do: targets, commands, analyzers and source generators are programs, and could change a file or use the network. Packages that are not on this machine are not fetched, and the answer is UNKNOWN.
- Warnings the project switches off, with `NoWarn`, `#pragma` or `.editorconfig`, and those about documentation when it sets `DocumentationFile`. With `WarningLevel` 0 the answer is UNKNOWN.
- Projects in the folder that the solution leaves out, and F#: a project in F# alone answers UNKNOWN.
- Settings in a file imported from outside the folder, except the `Directory.Build` files above it.
