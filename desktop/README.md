# Foundry Desktop

A window on a project that uses Foundry. It shows what is installed, runs `foundry doctor`, keeps the
project's configuration, and shows the promotions that wait for a person.

**State: a walking skeleton. It is not distributed.** The approvals are invented data, marked as a
demo. It was run on macOS arm64; Windows and Linux are built only by a workflow that has not run yet.

It needs no account and sends no data about you. A released copy asks this repository's site and releases
for a newer version, and can be told not to; a development copy asks nobody. You use your own accounts,
plans and Claude Code; the app never asks for a sign-in or a token. It is not made or endorsed by Anthropic.

## Run it

You need Node.js 22.12 or later.

```bash
cd desktop
npm ci --ignore-scripts
node node_modules/electron/install.js   # downloads Electron and checks it
npm start
```

## Test and build

```bash
npm test                          # the core, the shell and the texts, without a window
npm run test:e2e                  # starts the real app in a temporary home
npm run licences                  # THIRD-PARTY-NOTICES.md is up to date
npm run package                   # an unsigned app for this system, in out/
node scripts/check-package.mjs    # starts the package and checks its hardening
npm run prove                     # builds, starts, uses and closes the app; pictures in out/proof/
```

`npm run prove` exits with 0 when all is well, 1 when something is wrong, and 2 when it could not
measure. The finished app refuses to be driven by another program, so the script starts and closes it
as it is, then drives the same `app.asar` with the Electron it was built from.

## Releases and updates

`node scripts/rehearse-update.mjs` rehearses an update on this computer: exit 0, 1, or 2 when nothing was
measured. How a release is made, withdrawn and signed: `.foundry/runbooks/desktop-release.md`.

## Where things are

| Folder | What it holds |
|---|---|
| `src/core` | the rules, in plain Node.js |
| `src/main` | Electron: the window, the system dialogs, the list of commands |
| `src/preload` | the one function the page can call |
| `src/renderer` | the page |
| `src/locales` | the texts, in English and Italian |

Why it is built this way: [ADR-0010](../docs/adr/0010-build-the-desktop-app-with-electron.md). What it
must do: [requirements](../docs/requirements/desktop-app.md). What can go wrong:
[threat model](docs/threat-model.md).
