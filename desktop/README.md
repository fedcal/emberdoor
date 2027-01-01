# Emberdoor

A window on a project that uses the Emberdoor plugins. It shows what is installed, runs `emberdoor doctor`, has a
form for the project's delivery file, and shows the promotions that wait for a person.

**State: a first preview, for Linux and Windows.** Home and Cycle show what the
project's own delivery file says. When a person presses the button, they also show what GitHub says: the last release, what is on each
environment and what waits for an approval, read through that person's own `gh`. Nobody has tried that yet with a release that was
really waiting. Decisions work only in an example with invented data, marked as such. It is tried on macOS arm64 and on Ubuntu 24.04; on Windows nobody has used it yet.

It needs no account and sends no data about you. A released copy asks this repository's site and releases
for a newer version, and can be told not to; a development copy, or one from a store, asks nobody. Claude Code
is a separate program, with its own rules. You use your own accounts, plans and Claude Code; the app never asks
for a sign-in or a token.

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

These steps were tried from a fresh clone on macOS arm64 only. On a Linux that restricts user namespaces (Ubuntu 24.04), Electron's sandbox helper needs
`sudo chown root:root node_modules/electron/dist/chrome-sandbox` and `sudo chmod 4755` on the same
file; never start the app with `--no-sandbox`.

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
scripts/linux/container.sh <dir>  # all of it on Linux, in Docker, with the .deb installed and removed; pictures in <dir>
```

On a Mac the checks of the finished app start a copy that does not come to the front. In CI they start the finished one.

`npm run prove` exits with 0 when all is well, 1 when something is wrong, and 2 when it could not
measure. The finished app refuses to be driven by another program, so the script starts and closes it
as it is, then drives the same `app.asar` with the Electron it was built from.

The end-to-end tests never take the keyboard, the Dock or the front from who is using the computer, and one of
them checks it. `test/quiet` holds how. Full screen and maximised are pretended there; what only a shown window can
prove is listed at the top of `test/shown/window.test.mjs`. On Linux a window that is not shown hears of everything two
seconds late once its page has changed, so there the tests need a display that nobody sees: `env -u WAYLAND_DISPLAY UNSEEN_DISPLAY=1
xvfb-run npm run test:e2e`. The variable shows nothing on an ordinary desktop; do not
set it in one that is itself an `xvfb-run` and is watched from elsewhere (`test/quiet/unseen.cjs`).

## The two switches

`src/data/switches.json` holds `tasks` (the task pages) and `engine` (the work of the agents, which needs `tasks`), both
off. With a switch off, what it holds is not in the package (`src/core/switches.mjs`). Two files go with them:

- **Your own choice**, `out/switches.json`, ignored by git, with only what you change: `{ "format": 1, "tasks": true }`.
  It is for a run of the sources. Remove it before `npm run package`, which refuses to run while it is there.
- **Anthropic's answer**, `docs/anthropic-answer.json`, committed. It is not there yet. Without it a release with
  `engine` on is refused, a dry run too, and so is `npm run package -- --distribute`:
  `{ "allows": true, "answeredOn": "YYYY-MM-DD", "answer": "what Anthropic said, in at least five words" }`.
  Only the maintainer writes it, from an answer really received.

## Releases and updates

`node scripts/rehearse-update.mjs` rehearses an update on this computer: exit 0, 1, or 2 when nothing was
measured. How a release is made, withdrawn and signed: the runbook `desktop-release`.

## Where things are

| Folder | What it holds | What it may use |
|---|---|---|
| `src/core` | the rules, and the lists of platforms, places for credentials, languages and guides | nothing outside itself |
| `src/locales` | the shared texts, in English and Italian, and those of the parts put together | `core`, `parts` |
| `src/services` | what the app remembers, behind one port | `core` |
| `src/ui` | the screens, in React Native. The look is in the tokens (`palette.mjs`, `aspect.mjs`, `look.mjs`, `layout.mjs`) and in `theme.mjs`, which makes styles of them; `kit.jsx` has the components | `core`, `locales` |
| `src/web` | the adapter that shows the screens in the window | `ui`, `core` |
| `src/computer` | files and programs of this computer | `core`, Node.js |
| `src/main` | Electron: the window, the system dialogs, the list of commands | all but the screens |
| `src/parts` | one folder for each part of the app: its page, texts, state and commands | by file: see [how to add a part](docs/add-a-part.md) |
| `src/preload` | the two functions the page has: one asks, one hears that something changed | Electron |

`test/unit/boundaries.test.mjs` reads the imports and fails when a folder uses another it may not.

- **To add a page, or anything with a command:** [one folder and one line](docs/add-a-part.md).
- **To add a platform:** its guide is in the shared file, `plugins/emberdoor-core/data/integrations.json`. In the form, its name and what it needs are in `src/core/delivery-fields.mjs`, and have to be those of the command line (`test/unit/delivery-contract.test.mjs`).
- **To add a language:** `src/core/preferences.mjs`, a file of texts, and `src/locales/index.mjs`.
- **To keep data in another way:** a store with the port described in `src/services/records.mjs`, and one line in `test/unit/data-store.test.mjs`.
- **To draw something about the window:** `platform.useWindowState()` gives the zoom and full screen, and `platform.changeWindow()` asks for another. `src/main/window.mjs` is the one place that changes them.
- **To reach a host from the app itself**, never from a page: a session of its own, and the host in `resolverRules()` of `src/main/hardening.mjs`. Without it no name is found.
- **To change what is stored:** raise the format and add a migration beside it, with a test that starts from the old file. A field or a platform added without a new format is safe too: an app that does not know it says so, and keeps the old file beside the one it saves (`.kept`). It does the same when another program changed the file after the app read it.
- **To read more of a project's delivery:** `src/core/delivery-file.mjs`, the only place that knows the format of `.emberdoor/delivery.json`.
- **Before a release:** `FIRST_GOOD` in `src/core/emberdoor-version.mjs` is the version of the plugin that the app asks for. It has to be one that people can install.

How it looks and why: [design](../docs/design/desktop-app.md). What can go wrong:
[threat model](docs/threat-model.md). What only a real Windows can prove: [the list](docs/windows.md).
