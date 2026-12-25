# Node.js and TypeScript: how this stack is written well

Read this when you write or review code in a project the `node-typescript` pack matches. The project's own
conventions come first: where its configuration or its existing code decides something, follow that.
Every statement names the page it rests on, read on 2026-12-24; in the sections marked 2026-12-25, on that day.

## Install and build

- **CI installs with `npm ci`**, not `npm install`. It needs a lockfile, stops when the lockfile and
  `package.json` disagree, and never writes either. [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci)
- **Commit the lockfile**, of one package manager only. Install scripts run code of the packages:
  `--ignore-scripts` turns them off.
  [Security best practices](https://nodejs.org/en/learn/getting-started/security-best-practices)
- **Do not write a Node.js version from memory.** Read which ones are supported from the dated table, with
  the `eol` command.

## Compiler options

- **`strict` is on.** It is on by default from TypeScript 6.0 and off before, so write it down when the
  project may be compiled with either. [strict](https://www.typescriptlang.org/tsconfig/strict.html)
- **For code Node.js runs, `module` is `nodenext`, `node16` or `node18`.** These follow `"type"` in `package.json`
  file by file; `commonjs` forces one format whatever the package says.
  [Modules reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html)
- **A list of `extends` is read in order and the last one wins**; the file itself wins over all of them.
  [extends](https://www.typescriptlang.org/tsconfig/extends.html)

## Which options go with who runs the code (2026-12-25)

- **A bundler builds it**: `module` `esnext` with `moduleResolution` `bundler`, which never asks for a
  file extension in a relative import. **Node.js runs the compiled files**: `module` `nodenext`. **A library**: `module`
  `node18`, `declaration` on, and `target` the lowest one it supports.
  [Choosing compiler options](https://www.typescriptlang.org/docs/handbook/modules/guides/choosing-compiler-options.html),
  [moduleResolution](https://www.typescriptlang.org/tsconfig/moduleResolution.html)
- **`verbatimModuleSyntax`** keeps every import that has no `type` and drops every one that has it: what is written is what runs.
  [verbatimModuleSyntax](https://www.typescriptlang.org/tsconfig/verbatimModuleSyntax.html)
- **`noUncheckedIndexedAccess` is not among the options `strict` turns on.** It has to be set: it adds `undefined` to the type of a
  key nobody declared. [strict](https://www.typescriptlang.org/tsconfig/strict.html), [noUncheckedIndexedAccess](https://www.typescriptlang.org/tsconfig/noUncheckedIndexedAccess.html)
- **`tsc` does not build the projects listed in `references`** unless it is started with `--build`; that writes
  output. [Project references](https://www.typescriptlang.org/docs/handbook/project-references.html)

## Node.js running TypeScript files itself (2026-12-25)

All from [Node.js, TypeScript](https://nodejs.org/api/typescript.html), which also lists the versions that do this.

- Types are replaced with spaces. **Nothing is checked, and `tsconfig.json` is ignored**, `paths` included: `tsc` still has to run.
- `enum`, a `namespace` with code, parameter properties and import aliases stop with an error. The option
  [erasableSyntaxOnly](https://www.typescriptlang.org/tsconfig/erasableSyntaxOnly.html) makes the compiler refuse them first.
- A type is imported with `type`, or the import fails when the program runs. The file extension is written: `./a.ts`.
- `.ts` files inside `node_modules` are refused: publish JavaScript with its `.d.ts` files.

## Types at the edge of the program

- **A type assertion checks nothing.** It is removed when the code is compiled, and `any` switches checking
  off. Data from a request, a file, the environment or a database is `unknown` until code has checked it.
  [Everyday types](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html)
- Check once, where the data comes in, with the validation library the project already has. Do not add a
  second one.

## Types inside the program (2026-12-25)

- **A union whose members share a literal field is narrowed by that field**, and assigning what is left to `never` makes
  the compiler report a case nobody handled.
  [Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- **`satisfies` checks an expression against a type and keeps the expression's own type.**
  [TypeScript 4.9](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html)
- **`@ts-expect-error` is reported when there is no error left to hide; `@ts-ignore` never is.**
  [TypeScript 3.9](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-9.html)

## Promises and errors

- **Every promise is awaited, returned or given a `catch`.** An unhandled rejection is raised as an uncaught
  exception. [process](https://nodejs.org/api/process.html)
- Where the project uses typescript-eslint, the rule
  [no-floating-promises](https://typescript-eslint.io/rules/no-floating-promises/) finds these; it needs type
  information.
- **`uncaughtException` is for cleaning up and ending**, not for going on: the state of the process is
  unknown afterwards. [process](https://nodejs.org/api/process.html)

## The event loop

- **A server never calls a function ending in `Sync` while it answers requests**, and bounds the size of
  what it parses, sorts or matches with a regular expression.
  [Do not block the event loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)

## Running the project's own tools (2026-12-25)

- **`npm exec` downloads a package that is missing**, without asking when no terminal is attached or in CI. `--no` makes it stop
  instead. [npm exec](https://docs.npmjs.com/cli/v11/commands/npm-exec)
- `pnpm exec` and `yarn run` start a tool of the project's dependencies.
  [pnpm exec](https://pnpm.io/cli/exec), [yarn run](https://yarnpkg.com/cli/run)
- One test file: `node --test <file>` ([Node.js](https://nodejs.org/api/test.html)), `vitest run <text in the path>`
  ([Vitest](https://vitest.dev/guide/cli)), `jest --runTestsByPath <file>` ([Jest](https://jestjs.io/docs/cli)), `mocha <file>`
  ([Mocha](https://mochajs.org/running/test-globs/)), `ava <file>` ([AVA](https://github.com/avajs/ava/blob/main/docs/05-command-line.md)),
  `bun test ./<file>` ([Bun](https://bun.com/docs/test)).
- Vitest checks no types unless `--typecheck` is on. [Vitest](https://vitest.dev/guide/cli)

## Publishing a package

- **Adding `exports` to a package closes every path it does not name**, which will likely break somebody. In each entry `types` comes first.
  [Packages](https://nodejs.org/api/packages.html)
- Publish from CI with trusted publishing: it adds provenance by itself and needs `id-token: write`.
  [Trusted publishing](https://docs.npmjs.com/trusted-publishers)
- `repository` in `package.json` must match the repository that publishes, letter case included.
  [Provenance](https://docs.npmjs.com/generating-provenance-statements)
- Look at what `npm pack --dry-run` lists before the first release.
