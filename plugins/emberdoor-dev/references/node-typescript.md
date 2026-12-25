# Node.js and TypeScript: how this stack is written well

Read this when you write or review code in a project the `node-typescript` pack matches. The project's own
conventions come first: where its configuration or its existing code decides something, follow that.
Every statement names the page it rests on, read on 2026-12-24.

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

## Types at the edge of the program

- **A type assertion checks nothing.** It is removed when the code is compiled, and `any` switches checking
  off. Data from a request, a file, the environment or a database is `unknown` until code has checked it.
  [Everyday types](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html)
- Check once, where the data comes in, with the validation library the project already has. Do not add a
  second one.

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

## Publishing a package

- Publish from CI with trusted publishing: it adds provenance by itself and needs `id-token: write`.
  [Trusted publishing](https://docs.npmjs.com/trusted-publishers)
- `repository` in `package.json` must match the repository that publishes, letter case included.
  [Provenance](https://docs.npmjs.com/generating-provenance-statements)
- Look at what `npm pack --dry-run` lists before the first release.
