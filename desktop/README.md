# Foundry Desktop

A window on a project that uses Foundry. It shows what is installed, runs `foundry doctor`, keeps the
project's configuration, and shows the promotions that wait for a person.

**State: a walking skeleton. It is not distributed.** The approvals are invented data, marked as a
demo. It was run on macOS arm64; Windows and Linux are built only by a workflow that has not run yet.

It needs no account and sends nothing anywhere. You use your own accounts, plans and Claude Code; the
app never asks for a sign-in or a token.

Created by [federicocalo.dev](https://federicocalo.dev). It is an independent project, not affiliated with or
endorsed by Anthropic.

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
npm test                          # the rules, the screens without a browser, the texts
npm run test:coverage             # the same, with a threshold for the core and the services
npm run vulnerabilities           # asks the npm registry about the locked packages
npm run window                    # builds the screens into build/window
npm run test:e2e                  # uses the real app in a temporary home, with no window shown
npm run test:shown                # shows windows and takes the keyboard for about a minute: agree first
npm run licences                  # THIRD-PARTY-NOTICES.md is up to date
npm run package                   # an unsigned app for this system, in out/
node scripts/check-package.mjs    # starts the package and checks its hardening
npm run prove                     # builds, starts, uses and closes the app; pictures in out/proof/
```

The end-to-end tests never take the keyboard, the Dock or the front from who is using the computer, and one of
them checks it. `test/quiet` holds how: windows are drawn and not shown, and on macOS the tests start a copy
of Electron that is marked as an agent, made once in `node_modules/.cache/quiet-engine`. Full screen and maximised are
pretended there. What only a shown window can prove is listed at the top of `test/shown/window.test.mjs`.
`check-package.mjs` and `prove` also start the finished app as it is. It shows no window, but on macOS it may
take the front for a moment.

`npm run prove` exits with 0 when all is well, 1 when something is wrong, and 2 when it could not
measure. The finished app refuses to be driven by another program, so the script starts and closes it
as it is, then drives the same `app.asar` with the Electron it was built from.

## Where things are

| Folder | What it holds | What it may use |
|---|---|---|
| `src/core` | the rules, and the lists of platforms, places for credentials, languages and guides | nothing outside itself |
| `src/locales` | the texts, in English and Italian | nothing |
| `src/services` | what the app remembers, behind one port | `core` |
| `src/ui` | the screens, in React Native. All of the look is in `theme.mjs`, `colours.mjs` and `kit.jsx` | `core`, `locales` |
| `src/web` | the adapter that shows the screens in the window | `ui`, `core` |
| `src/computer` | files and programs of this computer | `core`, Node.js |
| `src/main` | Electron: the window, the system dialogs, the list of commands | all but the screens |
| `src/preload` | the one function the page can call, and the one notice it gets | Electron |

`test/unit/boundaries.test.mjs` reads the imports and fails when a folder uses another it may not.

- **To add a platform:** an entry in `src/core/platforms.mjs` and its texts in `src/locales`.
- **To add a language:** `src/core/preferences.mjs`, a file of texts, and `src/locales/index.mjs`.
- **To keep data in another way:** a store with the port described in `src/services/records.mjs`, and one line in `test/unit/data-store.test.mjs`.
- **To follow the window in a screen:** `useWindow()` in `src/ui/window-state.mjs` gives the width class, the zoom and full screen.
- **To change what is stored:** raise the format and add a migration beside it, with a test that starts from the old file.

Why it is built this way: [ADR-0010](../docs/adr/0010-write-the-desktop-interface-in-react-native.md). What it
must do: [requirements](../docs/requirements/desktop-app.md). What can go wrong:
[threat model](docs/threat-model.md).
