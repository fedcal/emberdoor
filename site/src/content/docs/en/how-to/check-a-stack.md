---
title: Check a Node.js and TypeScript project
description: Run the Node.js and TypeScript stack pack with the tools your project already has, and read what was found and what could not be measured.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Use this page to check how a Node.js or TypeScript project installs, compiles and publishes, and to get the
errors of its own compiler and linter as findings with a file and a line.

Prerequisites: the `emberdoor-core` and `emberdoor-dev` plugins, Node.js 22 or later, and the packages of the
project installed. Nothing is downloaded. In the examples, `<emberdoor-core>` is the folder of the installed
plugin.

:::caution
The check runs the TypeScript compiler and ESLint found in the project's `node_modules`. ESLint loads the
project's configuration, which is code. Use it on a project whose code you would run yourself.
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

## What it checks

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
- It knows nothing about frameworks such as React, Angular or NestJS.
